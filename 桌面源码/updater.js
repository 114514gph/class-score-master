'use strict';
/**
 * 自动升级：GitHub Release 检查 + 前端增量更新 + 主进程变更时静默安装
 * - 前端（index.html）变化：只下载约 1.5MB 的页面覆盖到 userData/web，重启级生效
 * - 主进程（main.js 等）变化：下载安装版并 /S 静默安装
 * - 下载统一走 256 线程引擎，失败回落 8 线程
 */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { downloadFile } = require('./net/downloader');

const REPO = '114514gph/class-score-master';
const BRANCH = 'main';
const RAW_BASE = 'https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/';
const RAW_MIRRORS = [
  'https://gh-proxy.com/https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/',
  'https://ghfast.top/https://raw.githubusercontent.com/' + REPO + '/' + BRANCH + '/'
];
const HTML_PATH = '班级积分大师.html';
const MAINJS_PATH = '桌面源码/main.js';

let status = { state:'idle', message:'', progress:0, latest:'', notes:'' };
let listeners = new Set();

function emit(patch){
  status = { ...status, ...patch, at:Date.now() };
  for(const fn of listeners){ try{ fn(status); }catch(e){} }
  for(const win of BrowserWindow.getAllWindows()){
    if(!win.isDestroyed()) win.webContents.send('update:status', status);
  }
}
function onStatus(fn){ listeners.add(fn); return () => listeners.delete(fn); }
function getStatus(){ return status; }

function sha256File(file){
  try{ return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
  catch(e){ return ''; }
}

function readConfig(){
  try{ return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'app-window.json'), 'utf8')); }
  catch(e){ return {}; }
}

function webDir(){ return path.join(app.getPath('userData'), 'web'); }

/** 覆盖层只在版本一致时有效，换安装包后自动失效，避免旧页面盖住新功能 */
function overlayIndex(){
  const dir = webDir();
  const idx = path.join(dir, 'index.html');
  const marker = path.join(dir, 'version.txt');
  try{
    const v = fs.readFileSync(marker, 'utf8').trim();
    if(v !== app.getVersion()) return '';
    if(!fs.existsSync(idx)) return '';
    return idx;
  }catch(e){ return ''; }
}

async function fetchText(url, accel){
  const urls = accel ? [...RAW_MIRRORS.map(m => m + url.slice(RAW_BASE.length)), url] : [url];
  let lastErr;
  for(const u of urls){
    try{
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(u, { signal: ctrl.signal, redirect:'follow', headers:{ 'User-Agent':'ClassScoreMaster-Updater' } });
      clearTimeout(t);
      if(!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    }catch(e){ lastErr = e; }
  }
  throw lastErr || new Error('网络不可用');
}

async function latestRelease(accel){
  const api = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  const res = await fetch(api, {
    signal: ctrl.signal,
    headers:{ 'User-Agent':'ClassScoreMaster-Updater', Accept:'application/vnd.github+json' }
  });
  clearTimeout(t);
  if(!res.ok) throw new Error('检查更新失败：HTTP ' + res.status);
  return await res.json();
}

function cmpVersion(a, b){
  const pa = String(a).replace(/^v/i,'').split('.').map(n => parseInt(n,10) || 0);
  const pb = String(b).replace(/^v/i,'').split('.').map(n => parseInt(n,10) || 0);
  for(let i = 0; i < Math.max(pa.length, pb.length); i++){
    const d = (pa[i] || 0) - (pb[i] || 0);
    if(d) return d > 0 ? 1 : -1;
  }
  return 0;
}

async function ensureVoiceAssets(dir){
  // 覆盖层需要相对路径的 voice/ 与 float-icon.png；从安装目录复制一次
  const src = path.join(__dirname);
  const voiceSrc = path.join(src, 'voice');
  const voiceDst = path.join(dir, 'voice');
  if(fs.existsSync(voiceSrc) && !fs.existsSync(voiceDst)){
    fs.mkdirSync(voiceDst, { recursive:true });
    for(const f of fs.readdirSync(voiceSrc)){
      fs.copyFileSync(path.join(voiceSrc, f), path.join(voiceDst, f));
    }
  }
  const icon = path.join(src, 'float-icon.png');
  if(fs.existsSync(icon)) fs.copyFileSync(icon, path.join(dir, 'float-icon.png'));
}

async function applyWebDelta(accel, onProgress){
  emit({ state:'downloading', message:'正在下载增量更新…', progress:0 });
  const tmp = path.join(app.getPath('temp'), 'csm-index-' + Date.now() + '.html');
  const remote = await fetchText(RAW_BASE + encodeURI(HTML_PATH), accel);
  onProgress && onProgress({ received:remote.length, total:remote.length });
  fs.mkdirSync(path.dirname(tmp), { recursive:true });
  fs.writeFileSync(tmp, remote);
  const dir = webDir();
  fs.mkdirSync(dir, { recursive:true });
  await ensureVoiceAssets(dir);
  fs.copyFileSync(tmp, path.join(dir, 'index.html'));
  fs.writeFileSync(path.join(dir, 'version.txt'), String(app.getVersion()));
  try{ fs.unlinkSync(tmp); }catch(e){}
  emit({ state:'ready', message:'前端增量更新已应用', progress:1 });
  return true;
}

async function applyFullInstaller(release, accel, onProgress){
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const asset = assets.find(a => /安装版.*\.exe$/i.test(a.name)) || assets.find(a => /setup|installer/i.test(a.name));
  if(!asset) throw new Error('Release 中没有找到安装版 exe');
  const dest = path.join(app.getPath('temp'), asset.name);
  emit({ state:'downloading', message:'正在通过 GH Proxy 下载完整安装包…', progress:0 });
  // 2.0 起 GitHub 下载一律走 GH Proxy，避免直连超时
  const proxies = ['https://gh-proxy.com/', 'https://ghfast.top/'];
  let lastErr = null, ok = false;
  for(const prefix of proxies){
    try{
      await downloadFile(prefix + asset.browser_download_url, dest, {
        threads:256,
        ai:true,
        onProgress: p => emit({ progress: p.total ? p.received / p.total : 0 })
      });
      ok = true;
      break;
    }catch(e){ lastErr = e; try{ fs.unlinkSync(dest); }catch(e2){} }
  }
  if(!ok) throw lastErr || new Error('GH Proxy 下载失败');
  emit({ state:'installing', message:'正在静默安装…', progress:1 });
  const child = spawn(dest, ['/S'], { detached:true, stdio:'ignore' });
  child.unref();
  setTimeout(() => app.quit(), 800);
  return true;
}

async function checkAndUpdate(opts = {}){
  const accel = opts.accel !== false;
  const auto = !!opts.auto;
  try{
    emit({ state:'checking', message:'正在检查新版本…', progress:0 });
    const release = await latestRelease(accel);
    const latest = String(release.tag_name || '').replace(/^v/i,'');
    status.latest = latest;
    status.notes = release.body || '';
    if(!latest || cmpVersion(latest, app.getVersion()) <= 0){
      emit({ state:'latest', message:'已是最新版本 ' + app.getVersion(), progress:1 });
      return { updated:false, version:app.getVersion() };
    }
    emit({ state:'found', message:'发现新版本 ' + latest, latest });

    // 判断是否需要动主进程：远程 main.js 与本地一致 → 只做前端增量
    let mainSame = true;
    try{
      const remoteMain = await fetchText(RAW_BASE + encodeURI(MAINJS_PATH), accel);
      const localMain = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8');
      mainSame = crypto.createHash('sha256').update(remoteMain).digest('hex') ===
                 crypto.createHash('sha256').update(localMain).digest('hex');
    }catch(e){
      mainSame = false; // 判断不了就走完整安装，确保升级成功
    }

    if(mainSame){
      await applyWebDelta(accel);
      for(const win of BrowserWindow.getAllWindows()){
        if(!win.isDestroyed() && win.webContents.getURL().includes('index.html')) win.reload();
      }
      return { updated:true, mode:'delta', version:latest };
    }
    await applyFullInstaller(release, accel);
    return { updated:true, mode:'installer', version:latest };
  }catch(err){
    emit({ state:'error', message:'更新失败：' + (err && err.message ? err.message : err), progress:0 });
    if(!auto) throw err;
    return { updated:false, error:String(err && err.message || err) };
  }
}

module.exports = { checkAndUpdate, getStatus, onStatus, overlayIndex, webDir, cmpVersion, REPO };
