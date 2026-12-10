'use strict';
/**
 * 本地语音引擎：sherpa-onnx + VITS 中文模型，下载到本机后完全离线实时合成。
 * 模型来源：https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { app } = require('electron');

const MODEL_NAME = 'vits-zh-hf-fanchen-C';
const MODEL_BYTES = 119326431;
const NEED_FREE = 800 * 1024 * 1024;
const URLS = [
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/' + MODEL_NAME + '.tar.bz2',
  'https://ghfast.top/https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/' + MODEL_NAME + '.tar.bz2',
  'https://gh-proxy.com/https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/' + MODEL_NAME + '.tar.bz2'
];

let tts = null;
let loading = null;
let downloading = false;

function modelRoot(){ return path.join(app.getPath('userData'), 'local-tts'); }
function modelDir(){ return path.join(modelRoot(), MODEL_NAME); }
function modelFile(){ return path.join(modelDir(), MODEL_NAME + '.onnx'); }
function isReady(){ return fs.existsSync(modelFile()) && fs.existsSync(path.join(modelDir(), 'tokens.txt')); }

function nativeRoot(){
  if(app.isPackaged) return path.join(path.dirname(app.getPath('exe')), 'native', 'node_modules');
  return path.join(__dirname, '..', '..', 'native', 'node_modules');
}

function freeBytes(){
  try{
    const st = fs.statfsSync(app.getPath('userData'));
    return st.bavail * st.bsize;
  }catch(e){ return 0; }
}

function status(){
  return {
    ready: isReady(),
    downloading,
    dir: modelDir(),
    bytes: isReady() ? dirSize(modelDir()) : 0,
    free: freeBytes(),
    need: NEED_FREE
  };
}
function dirSize(dir){
  let n = 0;
  try{
    for(const f of fs.readdirSync(dir)){
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      if(st.isDirectory()) n += dirSize(p); else n += st.size;
    }
  }catch(e){}
  return n;
}

async function download(progress){
  if(isReady()) return status();
  if(downloading) throw new Error('模型正在下载中');
  const free = freeBytes();
  if(free && free < NEED_FREE){
    throw new Error('磁盘可用空间不足：需要约 800MB，当前 ' + Math.round(free / 1048576) + 'MB');
  }
  fs.mkdirSync(modelRoot(), { recursive:true });
  const archive = path.join(modelRoot(), MODEL_NAME + '.tar.bz2');
  downloading = true;
  try{
    let lastErr = null;
    for(const url of URLS){
      try{
        await fetchToFile(url, archive, progress);
        lastErr = null;
        break;
      }catch(err){
        lastErr = err;
      }
    }
    if(lastErr) throw lastErr;
    progress && progress({ stage:'extract', percent:100 });
    await extract(archive, modelRoot());
    try{ fs.unlinkSync(archive); }catch(e){}
    if(!isReady()) throw new Error('模型解压后缺少文件');
    return status();
  }finally{
    downloading = false;
  }
}

function fetchToFile(url, dest, progress){
  return new Promise((resolve, reject) => {
    const tmp = dest + '.part';
    let start = 0;
    try{ start = fs.statSync(tmp).size; }catch(e){}
    const headers = start > 0 ? { range:'bytes=' + start + '-' } : {};
    const req = require('https').request(url, { headers, timeout:60000 }, res => {
      if([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location){
        res.resume();
        return fetchToFile(res.headers.location, dest, progress).then(resolve, reject);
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
      out.on('finish', () => {
        out.close(() => {
          try{ fs.renameSync(tmp, dest); }catch(e){ return reject(e); }
          resolve();
        });
      });
      out.on('error', reject);
    });
    req.on('timeout', () => { req.destroy(new Error('下载超时')); });
    req.on('error', reject);
    req.end();
  });
}

function extract(archive, dest){
  return new Promise((resolve, reject) => {
    // Windows 10+ 自带 bsdtar，可解 bz2；Linux/macOS 同样适用
    const child = spawn('tar', ['-xjf', archive, '-C', dest], { windowsHide:true });
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error('解压失败：' + err.slice(0, 200))));
  });
}

function getTts(){
  if(tts) return tts;
  if(!isReady()) throw new Error('本地语音引擎尚未下载');
  if(loading) return loading;
  loading = new Promise((resolve, reject) => {
    try{
      const sherpa = require(path.join(nativeRoot(), 'sherpa-onnx-node'));
      const dir = modelDir();
      const cfg = {
        model: {
          vits: {
            model: path.join(dir, MODEL_NAME + '.onnx'),
            tokens: path.join(dir, 'tokens.txt'),
            lexicon: path.join(dir, 'lexicon.txt'),
            dictDir: path.join(dir, 'dict'),
            noiseScale: 0.667,
            noiseScaleW: 0.8,
            lengthScale: 1.0
          }
        },
        numThreads: Math.max(2, Math.min(4, (os.cpus() || []).length)),
        debug: 0,
        maxNumSentences: 1,
        ruleFsts: ['date.fst', 'number.fst', 'phone.fst'].map(f => path.join(dir, f)).join(',')
      };
      tts = new sherpa.OfflineTts(cfg);
      resolve(tts);
    }catch(err){
      loading = null;
      reject(err);
    }
  });
  return loading;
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

async function speak(text, speed){
  const engine = await getTts();
  const audio = engine.generate({ text:String(text || ''), sid:0, speed:Number(speed) || 1.0 });
  return toWav(audio.samples, audio.sampleRate);
}

function clear(){
  tts = null;
  try{ fs.rmSync(modelDir(), { recursive:true, force:true }); }catch(e){}
  try{ fs.unlinkSync(path.join(modelRoot(), MODEL_NAME + '.tar.bz2')); }catch(e){}
  return status();
}

module.exports = { status, download, speak, clear, isReady, NEED_FREE };
