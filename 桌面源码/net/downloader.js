'use strict';
/**
 * HTTP 下载引擎（Ghost Downloader 3 的 HTTP 引擎逻辑移植）
 *
 * 结构对照 upstream（features/http_pack/task.py）：
 *   - Subworker：start / position / end 三段式分片，position 即已写入位置
 *   - _splitSlowest(count)：挑剩余字节最多的分片，切成 count 段，新段接在右侧
 *   - _reassignSubworker()：分片过大时继续拆
 *   - _autoSpeedUp()：5 个 1 秒采样，波动 ≤15% 才判定稳定；先记基线并拆 4 次，
 *     5 秒后比较「分片增幅」和「速度增幅」，速度没跟上就停止加速
 *   - _supervise()：每秒统计速度 / 进度，并把 (start, position, end) 写进 .ghd 断点文件
 *
 * 本项目的约束：线程上限 256；整体失败才回落到固定 8 线程；下一次新下载仍从 256 上限开始。
 * upstream 为 GPL-3.0，这里按算法与结构做独立 JS 实现，未拷贝其源码。
 */
const fs = require('fs');
const path = require('path');

const MAX_SUBWORKERS = 256;
const FALLBACK_THREADS = 8;
const RETRY_DELAY = 5000;
const FATAL = new Set(['ENOSPC', 'EACCES', 'EPERM', 'EROFS']);

function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

async function request(url, headers, ms){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try{
    return await fetch(url, { headers, redirect:'follow', signal:ctrl.signal });
  }finally{
    clearTimeout(timer);
  }
}

/** 探测文件大小与是否支持 Range */
async function probe(url){
  try{
    const res = await request(url, { 'accept-encoding':'identity' }, 15000);
    const len = Number(res.headers.get('content-length') || 0);
    const m = (res.headers.get('content-range') || '').match(/\/(\d+)/);
    if(res.status === 206 && m){
      try{ await res.arrayBuffer(); }catch(e){}
      return { size:Number(m[1]), ranges:true, finalUrl:res.url || url };
    }
    if(res.status === 200 && len){
      try{ await res.arrayBuffer(); }catch(e){}
      return { size:len, ranges:true, finalUrl:res.url || url };
    }
    try{ await res.arrayBuffer(); }catch(e){}
  }catch(e){}

  const res = await request(url, { range:'bytes=0-0', 'accept-encoding':'identity' }, 20000);
  if(res.status === 206){
    const m = (res.headers.get('content-range') || '').match(/\/(\d+)/);
    try{ await res.arrayBuffer(); }catch(e){}
    if(m) return { size:Number(m[1]), ranges:true, finalUrl:res.url || url };
  }
  if(res.status === 200){
    const len = Number(res.headers.get('content-length') || 0);
    try{ await res.arrayBuffer(); }catch(e){}
    return { size:len, ranges:false, finalUrl:res.url || url };
  }
  throw new Error('无法访问下载地址：HTTP ' + res.status);
}

class Subworker {
  constructor(index, start, end){
    this.index = index;
    this.start = start;
    this.end = end;          // 闭区间
    this.position = start;   // 已写入到的位置
  }
  get remaining(){ return this.end - this.position + 1; }
}

class HttpTask {
  constructor(url, dest, opts = {}){
    this.url = url;
    this.dest = dest;
    this.part = dest + '.part';
    this.record = dest + '.ghd';
    this.subworkerCount = Math.max(2, Math.min(MAX_SUBWORKERS, opts.threads || MAX_SUBWORKERS));
    this.autoSpeedUp = opts.ai !== false;
    this.onProgress = opts.onProgress || (() => {});
    this.subworkers = [];
    this.size = 0;
    this.speed = 0;
    this.received = 0;
    this.speedHistory = [];
    this.accelInitialWorkers = 0;
    this.accelInitialSpeed = 0;
    this.accelCheckTime = 0;
    this.isAccelerated = false;
    this.fd = null;
    this.aborted = false;
    this.failures = 0;
  }

  checkpoint(){
    const buf = Buffer.alloc(this.subworkers.length * 24);
    this.subworkers.forEach((sw, i) => {
      const base = i * 24;
      buf.writeBigUInt64LE(BigInt(sw.start), base);
      buf.writeBigUInt64LE(BigInt(sw.position), base + 8);
      buf.writeBigUInt64LE(BigInt(sw.end), base + 16);
    });
    try{
      fs.writeFileSync(this.record + '.tmp', buf);
      fs.renameSync(this.record + '.tmp', this.record);
    }catch(e){}
  }

  loadCheckpoint(){
    try{
      const buf = fs.readFileSync(this.record);
      if(buf.length < 24) return false;
      const count = Math.floor(buf.length / 24);
      const list = [];
      for(let i = 0; i < count; i++){
        const base = i * 24;
        const start = Number(buf.readBigUInt64LE(base));
        const position = Number(buf.readBigUInt64LE(base + 8));
        const end = Number(buf.readBigUInt64LE(base + 16));
        if(!(start <= position && position <= end + 1)) return false;
        const sw = new Subworker(i, start, end);
        sw.position = position;
        list.push(sw);
      }
      if(!list.length) return false;
      this.subworkers = list;
      this.received = list.reduce((n, sw) => n + (sw.position - sw.start), 0);
      return true;
    }catch(e){ return false; }
  }

  /** 挑剩余最多的分片切成 count 段，新段接在右侧 */
  _splitSlowest(count = 2){
    if(!this.subworkers.length) return [];
    const slowest = this.subworkers.reduce((a, b) => (b.remaining > a.remaining ? b : a));
    const remainingBytes = slowest.remaining;
    count = Math.min(count, remainingBytes);
    if(count < 2) return [];
    const base = Math.floor(remainingBytes / count);
    if(base < 1) return [];
    const remainder = remainingBytes - base * (count - 1);
    const oldEnd = slowest.end;
    slowest.end = slowest.position + remainder - 1;
    const created = [];
    let start = slowest.end + 1;
    for(let i = 0; i < count - 1; i++){
      const end = (i === count - 2) ? oldEnd : start + base - 1;
      created.push(new Subworker(0, start, end));
      start = end + 1;
    }
    const at = this.subworkers.indexOf(slowest) + 1;
    this.subworkers.splice(at, 0, ...created);
    this.subworkers.forEach((sw, i) => { sw.index = i; });
    return created;
  }

  /** 右侧分片尚未收到数据时返回它（对应 upstream _emptyRightOf） */
  _emptyRightOf(sw){
    const i = this.subworkers.indexOf(sw) + 1;
    const right = this.subworkers[i];
    if(right && right.position === right.start) return right;
    return null;
  }

  /** 剩余分片仍然过大时继续拆（对应 _reassignSubworker） */
  _reassignSubworker(){
    if(this.size <= 0 || this.subworkers.length >= MAX_SUBWORKERS) return [];
    const slowest = this.subworkers.reduce((a, b) => (b.remaining > a.remaining ? b : a));
    if(slowest.remaining < 1024 * 1024) return [];
    const created = this._splitSlowest();
    for(const sw of created) this._runSubworker(sw);
    return created;
  }

  /** 5 次 1 秒采样稳定后才加速；速度增幅跟不上分片增幅就停 */
  _autoSpeedUp(){
    if(this.isAccelerated || !this.autoSpeedUp) return;
    this.speedHistory.push(this.speed);
    if(this.speedHistory.length > 5) this.speedHistory.shift();
    if(this.speedHistory.length < 5) return;
    const avg = this.speedHistory.reduce((a, b) => a + b, 0) / this.speedHistory.length;
    if(!avg) return;
    const maxDeviation = Math.max(...this.speedHistory.map(s => Math.abs(s - avg) / avg));
    if(maxDeviation > 0.15) return;

    if(!this.accelCheckTime){
      this.accelInitialWorkers = this.subworkers.length;
      this.accelInitialSpeed = avg;
      this.accelCheckTime = Date.now();
      for(let i = 0; i < 4; i++) this._reassignSubworker();
      return;
    }
    if(Date.now() - this.accelCheckTime <= 5000) return;

    const workerRatio = (this.subworkers.length - this.accelInitialWorkers) / this.accelInitialWorkers;
    const speedRatio = this.accelInitialSpeed ? (avg - this.accelInitialSpeed) / this.accelInitialSpeed : 0;
    if(workerRatio <= 0 || speedRatio < 0.8 * workerRatio){
      this.isAccelerated = true;      // 加速无效，锁定当前分片数
    }else{
      this.accelCheckTime = 0;        // 有效，继续下一轮
    }
  }

  report(){
    this.onProgress({
      received: this.subworkers.reduce((n, sw) => n + (sw.position - sw.start), 0),
      total: this.size,
      threads: this.subworkers.length,
      speed: this.speed
    });
  }

  startSupervisor(){
    this.timer = setInterval(() => {
      const received = this.subworkers.reduce((n, sw) => n + (sw.position - sw.start), 0);
      this.speed = received - this.received;
      this.received = received;
      this.checkpoint();
      this._autoSpeedUp();
      this.report();
    }, 1000);
  }

  stopSupervisor(){
    if(this.timer){ clearInterval(this.timer); this.timer = null; }
  }

  async _runSubworker(sw){
    while(!this.aborted && sw.position <= sw.end){
      try{
        const res = await request(this.url, {
          range: 'bytes=' + sw.position + '-' + sw.end,
          'accept-encoding': 'identity'
        }, 60000);
        if(res.status !== 206 && !(res.status === 200 && sw.start === 0 && this.subworkers.length === 1)){
          if(res.status === 416) throw new Error('服务器拒绝了范围请求');
          throw new Error('HTTP ' + res.status);
        }
        const cr = (res.headers.get('content-range') || '').match(/bytes\s+(\d+)-(\d+)\/(\d+)/);
        if(cr && Number(cr[3]) !== this.size && this.size) throw new Error('文件大小发生变化');

        const reader = res.body.getReader();
        while(true){
          const { done, value } = await reader.read();
          if(done) break;
          if(this.aborted) return;
          // 块比剩余区间大时，把右边尚未开始的分片并进来（对应 upstream 的 while 合并）
          let right;
          while(sw.remaining < value.length && (right = this._emptyRightOf(sw))){
            sw.end = right.end;
            this.subworkers.splice(this.subworkers.indexOf(right), 1);
            this.subworkers.forEach((x, i) => { x.index = i; });
          }
          const left = sw.remaining;
          if(left <= 0) break;
          const chunk = value.length > left ? value.subarray(0, left) : value;
          fs.writeSync(this.fd, Buffer.from(chunk), 0, chunk.length, sw.position);
          sw.position += chunk.length;
        }
        if(sw.position > sw.end){ try{ await reader.cancel(); }catch(e){} return; }
      }catch(err){
        if(FATAL.has(err && err.code)) throw err;
        if(this.aborted) return;
        // 还没拿到数据的非首片：留给左边分片并入（对应 _reassignSubworker 的合并逻辑）
        if(sw.position === sw.start && this.subworkers[0] !== sw){
          const idx = this.subworkers.indexOf(sw);
          if(idx > 0){
            const leftSw = this.subworkers[idx - 1];
            if(leftSw.end + 1 === sw.start) leftSw.end = sw.end;
            this.subworkers.splice(idx, 1);
            this.subworkers.forEach((x, i) => { x.index = i; });
            return;
          }
        }
        this.failures++;
        if(this.failures > 40) throw err;
        await sleep(RETRY_DELAY);
      }
    }
  }

  async run(){
    const info = await probe(this.url);
    this.size = info.size;
    if(!info.ranges || !this.size) throw new Error('服务器不支持范围请求');

    fs.mkdirSync(path.dirname(this.dest), { recursive:true });
    const exists = fs.existsSync(this.part) && fs.statSync(this.part).size === this.size;
    const resumed = exists && this.loadCheckpoint();
    if(!resumed) fs.writeFileSync(this.part, Buffer.alloc(0));
    this.fd = fs.openSync(this.part, 'r+');
    try{ fs.ftruncateSync(this.fd, this.size); }catch(e){}

    if(!resumed || !this.subworkers.length) this.subworkers = [new Subworker(0, 0, this.size - 1)];
    // 首片先铺开成 N 个分片（对应 upstream 首个 206 后的 _splitSlowest(subworkerCount)）
    while(this.subworkers.length < this.subworkerCount){
      if(!this._splitSlowest().length) break;
    }

    this.startSupervisor();
    try{
      await Promise.all(this.subworkers.map(sw => this._runSubworker(sw)));
      const received = this.subworkers.reduce((n, sw) => n + (sw.position - sw.start), 0);
      if(received !== this.size) throw new Error('分片校验失败：' + received + '/' + this.size);
    }finally{
      this.stopSupervisor();
      try{ fs.closeSync(this.fd); }catch(e){}
      this.fd = null;
    }
    fs.renameSync(this.part, this.dest);
    try{ fs.unlinkSync(this.record); }catch(e){}
    this.report();
    return { bytes:this.size, threads:this.subworkers.length, mode:'ghost' };
  }

  abort(){
    this.aborted = true;
    this.stopSupervisor();
  }
}

/** 固定 N 线程整段切块：整体失败后的兜底 */
async function runFixed(url, dest, size, threads, onProgress){
  const part = dest + '.part';
  const chunk = Math.ceil(size / threads);
  fs.mkdirSync(path.dirname(dest), { recursive:true });
  fs.writeFileSync(part, Buffer.alloc(0));
  const fd = fs.openSync(part, 'r+');
  fs.ftruncateSync(fd, size);
  let received = 0;
  const ranges = [];
  for(let s = 0; s < size; s += chunk) ranges.push([s, Math.min(size, s + chunk) - 1]);
  try{
    await Promise.all(ranges.map(async ([start, end]) => {
      for(let attempt = 0; attempt < 3; attempt++){
        try{
          const res = await request(url, { range:'bytes=' + start + '-' + end, 'accept-encoding':'identity' }, 60000);
          if(res.status !== 206 && res.status !== 200) throw new Error('HTTP ' + res.status);
          const buf = Buffer.from(await res.arrayBuffer());
          fs.writeSync(fd, buf, 0, buf.length, start);
          received += buf.length;
          onProgress({ received, total:size, threads });
          return;
        }catch(e){
          if(attempt === 2) throw e;
          await sleep(1000 * (attempt + 1));
        }
      }
    }));
  }finally{
    fs.closeSync(fd);
  }
  if(received !== size) throw new Error('回落下载校验失败：' + received + '/' + size);
  fs.renameSync(part, dest);
  return { bytes:size, threads, mode:'fixed' };
}

/**
 * @param {string} url
 * @param {string} dest
 * @param {{threads?:number, ai?:boolean, onProgress?:Function}} opts
 */
async function downloadFile(url, dest, opts = {}){
  const threads = Math.max(1, Math.min(MAX_SUBWORKERS, opts.threads || MAX_SUBWORKERS));
  const onProgress = opts.onProgress || (() => {});
  const task = new HttpTask(url, dest, { threads, ai:opts.ai, onProgress });
  try{
    return await task.run();
  }catch(err){
    task.abort();
    try{ fs.unlinkSync(dest + '.part'); }catch(e){}
    try{ fs.unlinkSync(dest + '.ghd'); }catch(e){}
    const size = await probe(url).then(i => i.size).catch(() => 0);
    if(!size) throw err;
    const res = await runFixed(url, dest, size, FALLBACK_THREADS, onProgress);
    return { ...res, error: String(err && err.message || err) };
  }
}

module.exports = { downloadFile, probe, HttpTask, Subworker, MAX_SUBWORKERS, FALLBACK_THREADS };
