'use strict';
/**
 * 本地语音引擎（多模型）
 * sherpa-onnx + VITS 中文模型，模型逐个下载到本机，之后完全离线实时推理。
 * 模型来源：https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { app } = require('electron');

const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/';
const MIRRORS = [
  u => u,
  u => 'https://ghfast.top/' + u,
  u => 'https://gh-proxy.com/' + u
];

/** 可下载的本地模型目录（modelId 与渲染层音色一一对应） */
const CATALOG = [
  { id:'fanchen', name:'泛尘 · 女声', file:'vits-zh-hf-fanchen-C', bytes:119326431, speakers:1 },
  { id:'keqing',  name:'刻晴 · 女声', file:'vits-zh-hf-keqing',    bytes:120592220, speakers:1 },
  { id:'theresa', name:'德丽莎 · 女声', file:'vits-zh-hf-theresa', bytes:120596617, speakers:1 },
  { id:'bronya',  name:'布洛妮娅 · 女声', file:'vits-zh-hf-bronya', bytes:120595102, speakers:1 },
  { id:'eula',    name:'优菈 · 女声', file:'vits-zh-hf-eula',      bytes:120562119, speakers:1 },
  { id:'aishell3', name:'多声线 · 174 人可选', file:'vits-zh-aishell3', bytes:146922607, speakers:174 }
];

const NEED_FREE = 900 * 1024 * 1024;
const instances = new Map();
const loading = new Map();
const downloading = new Set();

function modelRoot(){ return path.join(app.getPath('userData'), 'local-tts'); }
function entry(id){ return CATALOG.find(m => m.id === id) || CATALOG[0]; }
function modelDir(id){ return path.join(modelRoot(), entry(id).file); }

function findOnnx(dir){
  try{
    const f = fs.readdirSync(dir).find(n => n.toLowerCase().endsWith('.onnx'));
    return f ? path.join(dir, f) : null;
  }catch(e){ return null; }
}
function isReady(id){
  const dir = modelDir(id);
  return !!findOnnx(dir) && fs.existsSync(path.join(dir, 'tokens.txt'));
}
function dirSize(dir){
  let n = 0;
  try{
    for(const f of fs.readdirSync(dir)){
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      n += st.isDirectory() ? dirSize(p) : st.size;
    }
  }catch(e){}
  return n;
}
function freeBytes(){
  try{
    const st = fs.statfsSync(app.getPath('userData'));
    return st.bavail * st.bsize;
  }catch(e){ return 0; }
}

function list(){
  return CATALOG.map(m => ({
    id:m.id, name:m.name, file:m.file, bytes:m.bytes, speakers:m.speakers,
    ready:isReady(m.id),
    size:isReady(m.id) ? dirSize(modelDir(m.id)) : 0,
    downloading: downloading.has(m.id)
  }));
}

function status(id){
  const m = entry(id);
  return {
    id:m.id, name:m.name, file:m.file, bytes:m.bytes, speakers:m.speakers,
    ready:isReady(m.id),
    downloading: downloading.has(m.id),
    dir:modelDir(m.id),
    size:isReady(m.id) ? dirSize(modelDir(m.id)) : 0,
    free: freeBytes(),
    need: NEED_FREE,
    models: list()
  };
}

async function download(id, progress){
  const m = entry(id);
  if(isReady(m.id)) return status(m.id);
  if(downloading.has(m.id)) throw new Error('该模型正在下载中');
  const free = freeBytes();
  if(free && free < NEED_FREE){
    throw new Error('磁盘可用空间不足：需要约 900MB，当前 ' + Math.round(free / 1048576) + 'MB');
  }
  fs.mkdirSync(modelRoot(), { recursive:true });
  const archive = path.join(modelRoot(), m.file + '.tar.bz2');
  downloading.add(m.id);
  try{
    let lastErr = null;
    const raw = BASE + m.file + '.tar.bz2';
    for(const wrap of MIRRORS){
      try{
        await fetchToFile(wrap(raw), archive, progress);
        lastErr = null;
        break;
      }catch(err){ lastErr = err; }
    }
    if(lastErr) throw lastErr;
    progress && progress({ stage:'extract', percent:100, id:m.id });
    await extract(archive, modelRoot());
    try{ fs.unlinkSync(archive); }catch(e){}
    if(!isReady(m.id)) throw new Error('模型解压后缺少文件');
    return status(m.id);
  }finally{
    downloading.delete(m.id);
  }
}

function fetchToFile(url, dest, progress, redirects){
  redirects = redirects || 0;
  return new Promise((resolve, reject) => {
    if(redirects > 5) return reject(new Error('重定向过多'));
    const tmp = dest + '.part';
    let start = 0;
    try{ start = fs.statSync(tmp).size; }catch(e){}
    const headers = start > 0 ? { range:'bytes=' + start + '-' } : {};
    const req = require('https').request(url, { headers, timeout:60000 }, res => {
      if([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location){
        res.resume();
        const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).toString();
        return fetchToFile(next, dest, progress, redirects + 1).then(resolve, reject);
      }
      if(res.statusCode !== 200 && res.statusCode !== 206){
        res.resume();
        return reject(new Error('下载失败：HTTP ' + res.statusCode));
      }
      const total = Number(res.headers['content-length'] || 0) + (res.statusCode === 206 ? start : 0);
      const out = fs.createWriteStream(tmp, { flags: start > 0 ? 'a' : 'w' });
      let got = start;
      res.on('data', chunk => {
        got += chunk.length;
        if(progress && total) progress({ stage:'download', percent: Math.min(99, Math.round(got / total * 100)), got, total });
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => {
        try{ fs.renameSync(tmp, dest); }catch(e){ return reject(e); }
        resolve();
      }));
      out.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('下载超时')));
    req.on('error', reject);
    req.end();
  });
}

function extract(archive, dest){
  return new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xjf', archive, '-C', dest], { windowsHide:true });
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error('解压失败：' + err.slice(0, 200))));
  });
}

function nativeRoot(){
  if(app.isPackaged) return path.join(path.dirname(app.getPath('exe')), 'native', 'node_modules');
  return path.join(__dirname, '..', '..', 'native', 'node_modules');
}

function getTts(id){
  const m = entry(id);
  if(instances.has(m.id)) return instances.get(m.id);
  if(!isReady(m.id)) throw new Error('该本地模型尚未下载');
  if(loading.has(m.id)) return loading.get(m.id);
  const p = new Promise((resolve, reject) => {
    try{
      const sherpa = require(path.join(nativeRoot(), 'sherpa-onnx-node'));
      const dir = modelDir(m.id);
      const onnx = findOnnx(dir);
      const vits = {
        model: onnx,
        tokens: path.join(dir, 'tokens.txt'),
        noiseScale: 0.667,
        noiseScaleW: 0.8,
        lengthScale: 1.0
      };
      if(fs.existsSync(path.join(dir, 'lexicon.txt'))) vits.lexicon = path.join(dir, 'lexicon.txt');
      if(fs.existsSync(path.join(dir, 'dict'))) vits.dictDir = path.join(dir, 'dict');
      const ruleFsts = ['date.fst', 'number.fst', 'phone.fst']
        .map(f => path.join(dir, f)).filter(f => fs.existsSync(f)).join(',');
      const tts = new sherpa.OfflineTts({
        model: { vits },
        numThreads: Math.max(2, Math.min(4, (os.cpus() || []).length)),
        debug: 0,
        maxNumSentences: 1,
        ruleFsts
      });
      instances.set(m.id, tts);
      resolve(tts);
    }catch(err){
      loading.delete(m.id);
      reject(err);
    }
  });
  loading.set(m.id, p);
  return p;
}

function toWav(samples, sampleRate){
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for(let i = 0; i < n; i++){
    let v = samples[i];
    v = v > 1 ? 1 : (v < -1 ? -1 : v);
    buf.writeInt16LE((v * 32767) | 0, 44 + i * 2);
  }
  return buf;
}

async function speak(id, text, speed, sid){
  const m = entry(id);
  const engine = await getTts(m.id);
  const audio = engine.generate({
    text:String(text || ''),
    sid: Math.max(0, Math.min(m.speakers - 1, Number(sid) || 0)),
    speed: Number(speed) || 1.0
  });
  return toWav(audio.samples, audio.sampleRate);
}

function clear(id){
  const m = entry(id);
  instances.delete(m.id);
  loading.delete(m.id);
  try{ fs.rmSync(modelDir(m.id), { recursive:true, force:true }); }catch(e){}
  try{ fs.unlinkSync(path.join(modelRoot(), m.file + '.tar.bz2')); }catch(e){}
  return status(m.id);
}

module.exports = { list, status, download, speak, clear, isReady, NEED_FREE, CATALOG };
