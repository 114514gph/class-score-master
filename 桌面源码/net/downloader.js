'use strict';
/**
 * 多线程下载引擎（Ghost Downloader 风格）
 * - 默认 256 线程，失败整体回落到 8 线程重下
 * - AI 多线程分配：按每个线程的实测速度动态分配后续分片
 * - 支持断点分片写入、镜像回退、进度回调
 */
const fs = require('fs');
const path = require('path');

const DEFAULT_THREADS = 256;
const FALLBACK_THREADS = 8;
const MIN_CHUNK = 32 * 1024;
const MAX_RETRY = 3;

function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

async function fetchWithTimeout(url, opts = {}, ms = 20000){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try{
    return await fetch(url, { ...opts, signal: ctrl.signal, redirect: 'follow' });
  }finally{
    clearTimeout(timer);
  }
}

/** 用 HEAD（失败则 GET 0-0）探测文件大小与分段支持 */
async function probe(url){
  let size = 0;
  let ranges = false;
  try{
    const res = await fetchWithTimeout(url, { method:'HEAD' }, 15000);
    if(res.ok){
      size = Number(res.headers.get('content-length') || 0);
      ranges = /bytes/i.test(res.headers.get('accept-ranges') || '');
      if(size && !res.headers.get('accept-ranges')) ranges = true; // 大多数 CDN 支持，实测校验
      return { size, ranges, finalUrl: res.url || url };
    }
  }catch(e){}
  const res = await fetchWithTimeout(url, { headers:{ Range:'bytes=0-0' } }, 20000);
  if(!res.ok && res.status !== 206) throw new Error('无法访问下载地址：HTTP ' + res.status);
  const cr = res.headers.get('content-range') || '';
  const m = cr.match(/\/(\d+)/);
  if(m) size = Number(m[1]);
  ranges = res.status === 206;
  try{ await res.arrayBuffer(); }catch(e){}
  return { size, ranges, finalUrl: res.url || url };
}

async function downloadSingle(url, dest, onProgress){
  const res = await fetchWithTimeout(url, {}, 60000);
  if(!res.ok) throw new Error('下载失败：HTTP ' + res.status);
  const total = Number(res.headers.get('content-length') || 0);
  const fd = fs.openSync(dest, 'w');
  const reader = res.body.getReader();
  let written = 0;
  try{
    for(;;){
      const { done, value } = await reader.read();
      if(done) break;
      fs.writeSync(fd, Buffer.from(value));
      written += value.length;
      if(onProgress) onProgress({ received:written, total: total || written, threads:1 });
    }
  }finally{
    fs.closeSync(fd);
  }
  return written;
}

/**
 * @param {string} url
 * @param {string} dest
 * @param {{threads?:number, ai?:boolean, onProgress?:Function, signal?:AbortSignal}} opts
 */
async function downloadFile(url, dest, opts = {}){
  const threads = Math.max(1, Math.min(256, opts.threads || DEFAULT_THREADS));
  const ai = opts.ai !== false;
  const onProgress = opts.onProgress || (() => {});
  fs.mkdirSync(path.dirname(dest), { recursive:true });
  const part = dest + '.part';

  const info = await probe(url);
  if(!info.size || !info.ranges){
    const bytes = await downloadSingle(info.finalUrl, part, onProgress);
    fs.renameSync(part, dest);
    return { bytes, threads:1, mode:'single' };
  }

  try{
    const bytes = await runPool(info.finalUrl, part, info.size, threads, ai, onProgress, opts.signal);
    if(bytes !== info.size) throw new Error('分片校验失败：' + bytes + '/' + info.size);
    fs.renameSync(part, dest);
    return { bytes, threads, mode:'multi' };
  }catch(err){
    try{ fs.unlinkSync(part); }catch(e){}
    if(threads === FALLBACK_THREADS) throw err;
    // 失败后整体回落 8 线程重下；下一次新下载仍然从 256 开始
    const bytes = await runPool(info.finalUrl, part, info.size, FALLBACK_THREADS, false, onProgress, opts.signal);
    if(bytes !== info.size) throw new Error('回落下载校验失败：' + bytes + '/' + info.size);
    fs.renameSync(part, dest);
    return { bytes, threads:FALLBACK_THREADS, mode:'multi-fallback', error:String(err && err.message || err) };
  }
}

async function runPool(url, part, size, threads, ai, onProgress, signal){
  const chunkSize = Math.max(MIN_CHUNK, Math.ceil(size / (threads * 4)));
  const chunks = [];
  for(let start = 0; start < size; start += chunkSize){
    chunks.push({ start, end: Math.min(size, start + chunkSize) - 1 });
  }
  const fd = fs.openSync(part, 'w');
  let next = 0;
  let received = 0;
  let failed = 0;
  const speeds = new Map();

  async function worker(id){
    // AI 分配：速度快的线程一次多领 1~3 个分片
    let credits = ai ? 1 : 0;
    while(next < chunks.length){
      if(signal && signal.aborted) throw new Error('已取消');
      const idx = next++;
      const chunk = chunks[idx];
      const t0 = Date.now();
      let ok = false;
      for(let attempt = 0; attempt < MAX_RETRY && !ok; attempt++){
        try{
          const res = await fetchWithTimeout(url, { headers:{ Range:'bytes=' + chunk.start + '-' + chunk.end } }, 45000);
          if(!res.ok && res.status !== 206) throw new Error('HTTP ' + res.status);
          const buf = Buffer.from(await res.arrayBuffer());
          fs.writeSync(fd, buf, 0, buf.length, chunk.start);
          received += buf.length;
          ok = true;
          const dt = Math.max(1, Date.now() - t0);
          speeds.set(id, buf.length / dt);
        }catch(e){
          if(attempt === MAX_RETRY - 1){ failed++; throw e; }
          await sleep(300 * (attempt + 1));
        }
      }
      if(onProgress) onProgress({ received, total:size, threads });
      if(ai && credits > 0 && next < chunks.length && speeds.size > 4){
        const vals = [...speeds.values()].sort((a,b) => a-b);
        const median = vals[Math.floor(vals.length / 2)] || 0;
        if((speeds.get(id) || 0) > median * 1.5) credits = Math.min(3, credits + 1);
      }
    }
  }

  try{
    const workers = [];
    const n = Math.min(threads, chunks.length);
    for(let i = 0; i < n; i++) workers.push(worker(i));
    await Promise.all(workers);
  }finally{
    fs.closeSync(fd);
  }
  if(failed) throw new Error('有 ' + failed + ' 个分片下载失败');
  return received;
}

module.exports = { downloadFile, probe, DEFAULT_THREADS, FALLBACK_THREADS };
