'use strict';
/**
 * 自动升级：GitHub Release 检查 + 全量安装包更新
 * - 发现新版本直接下载安装版 exe，/S 静默安装，不再做前端增量覆盖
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

    await applyFullInstaller(release, accel);
    return { updated:true, mode:'installer', version:latest };
  }catch(err){
    emit({ state:'error', message:'更新失败：' + (err && err.message ? err.message : err), progress:0 });
    if(!auto) throw err;
    return { updated:false, error:String(err && err.message || err) };
  }
}

module.exports = { checkAndUpdate, getStatus, onStatus, overlayIndex, webDir, cmpVersion, REPO };
