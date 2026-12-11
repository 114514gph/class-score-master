const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');
const accelerator = require('./net/accelerator');
const localtts = require('./net/localtts');
const downloader = require('./net/downloader');

let mainWin = null;
let floatWin = null;
let isQuitting = false;

app.setName('班级积分大师');
// 语音是在点击加减分后异步合成的，允许应用内直接播放。
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const FLOAT_W = 96;
const FLOAT_H = 96;
let floatZoom = 1;

function configPath(){
  return path.join(app.getPath('userData'), 'app-window.json');
}
function readConfig(){
  try{
    const data = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return {
      floatVisible: data.floatVisible !== false,
      netAccel: data.netAccel !== false,
      autoUpdate: data.autoUpdate !== false,
      netAccelHosts: data.netAccelHosts === true,
      cloudToken: typeof data.cloudToken === 'string' ? data.cloudToken : ''
    };
  }catch(e){
    return { floatVisible: true, netAccel: true, autoUpdate: true, netAccelHosts: false, cloudToken: '' };
  }
}
function writeConfig(patch){
  try{
    const current = readConfig();
    fs.writeFileSync(configPath(), JSON.stringify({ ...current, ...patch }, null, 2));
  }catch(e){}
}

function appIndexFile(){
  const overlay = updater.overlayIndex();
  return overlay || path.join(__dirname, 'index.html');
}

function createMainWindow(){
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1440, Math.max(800, area.width - 40));
  const height = Math.min(900, Math.max(600, area.height - 60));
  mainWin = new BrowserWindow({
    width,
    height,
    minWidth: 800,
    minHeight: 600,
    title: '班级积分大师',
    backgroundColor: '#f7f3fd',
    show: false,
    useContentSize: true,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  mainWin.loadFile(appIndexFile());
  mainWin.once('ready-to-show', () => {
    mainWin.show();
    mainWin.focus();
  });
  mainWin.on('close', (e) => {
    if(isQuitting) return;
    // 有浮标时关闭主界面只收进浮标，避免“关闭主界面就全退掉”。
    if(floatWin && !floatWin.isDestroyed() && floatWin.isVisible()){
      e.preventDefault();
      mainWin.hide();
      return;
    }
    isQuitting = true;
    app.quit();
  });
  mainWin.on('closed', () => {
    mainWin = null;
  });
  return mainWin;
}

function showMainWindow(){
  if(mainWin && !mainWin.isDestroyed()){
    if(mainWin.isMinimized()) mainWin.restore();
    mainWin.show();
    mainWin.focus();
    return;
  }
  createMainWindow();
}

function createFloatWindow(show){
  if(!floatWin || floatWin.isDestroyed()){
    const area = screen.getPrimaryDisplay().workArea;
    floatWin = new BrowserWindow({
      width: Math.round(FLOAT_W * floatZoom),
      height: Math.round(FLOAT_H * floatZoom),
      x: Math.round(area.x + area.width - FLOAT_W * floatZoom - 24),
      y: Math.round(area.y + area.height - FLOAT_H * floatZoom - 24),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      show: false,
      title: '班级积分大师',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    floatWin.setAlwaysOnTop(true, 'screen-saver');
    floatWin.loadFile(path.join(__dirname, 'float.html'));
    floatWin.once('ready-to-show', () => {
      applyFloatZoom(floatZoom);
      if(show){ floatWin.showInactive(); floatWin.setAlwaysOnTop(true, 'screen-saver'); floatWin.moveTop(); }
    });
    floatWin.on('closed', () => {
      floatWin = null;
      if(!mainWin || mainWin.isDestroyed()){
        isQuitting = true;
        app.quit();
      }
    });
  }else if(show){
    floatWin.showInactive();
  }
  return floatWin;
}

/** 浮标跟随主界面 DPI / 字号缩放：按同样比例放大窗口并设置 zoomFactor */
function applyFloatZoom(zoom){
  floatZoom = Math.min(2.2, Math.max(0.7, Number(zoom) || 1));
  if(!floatWin || floatWin.isDestroyed()) return floatZoom;
  try{
    floatWin.webContents.setZoomFactor(floatZoom);
    floatWin.setSize(Math.round(FLOAT_W * floatZoom), Math.round(FLOAT_H * floatZoom), false);
  }catch(e){}
  return floatZoom;
}

function floatVisible(){
  return !!(floatWin && !floatWin.isDestroyed() && floatWin.isVisible());
}

function setupMenu(){
  // 明确移除 Electron 默认的 File / Edit / View 等英文菜单。
  Menu.setApplicationMenu(null);
}

/* ---------- 本地语音缓存 ---------- */
function voiceCacheDir(){
  const dir = path.join(app.getPath('userData'), 'voice-cache');
  fs.mkdirSync(dir, { recursive:true });
  return dir;
}
function safeKey(key){
  return String(key || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'x';
}
function cacheInfo(){
  const dir = voiceCacheDir();
  let bytes = 0, files = 0;
  try{
    for(const f of fs.readdirSync(dir)){
      const st = fs.statSync(path.join(dir, f));
      if(st.isFile()){ bytes += st.size; files++; }
    }
  }catch(e){}
  let free = 0, total = 0;
  try{
    const st = fs.statfsSync(dir);
    free = st.bavail * st.bsize;
    total = st.blocks * st.bsize;
  }catch(e){}
  return { files, bytes, free, total, dir };
}

function registerIpc(){
  ipcMain.handle('float:state', () => floatVisible());
  ipcMain.handle('float:toggle', () => {
    const config = readConfig();
    if(floatVisible()){
      floatWin.hide();
      writeConfig({ floatVisible:false });
      return false;
    }
    createFloatWindow(true);
    writeConfig({ floatVisible:true });
    return true;
  });
  ipcMain.handle('float:show', () => {
    createFloatWindow(true);
    writeConfig({ floatVisible:true });
    return true;
  });
  ipcMain.handle('float:open', () => {
    showMainWindow();
    return true;
  });
  ipcMain.handle('float:zoom', (e, zoom) => applyFloatZoom(zoom));
  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
    return true;
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    netAccel: readConfig().netAccel,
    autoUpdate: readConfig().autoUpdate,
    floatZoom
  }));
  ipcMain.handle('shell:open-external', (e, url) => {
    const target = String(url || '');
    if(!/^https?:\/\//i.test(target)) throw new Error('只允许打开网页链接');
    return shell.openExternal(target);
  });
  ipcMain.handle('legacy:open', async () => {
    // 旧版网页的数据存在浏览器 localStorage 里，Electron 读不到；
    // 把导出页复制到桌面，交给用户用“以前打开旧版的浏览器”打开。
    const src = path.join(__dirname, 'legacy-export.html');
    if(!fs.existsSync(src)) throw new Error('安装包缺少旧版数据导出页');
    let dst;
    try{
      dst = path.join(app.getPath('desktop'), '班级积分大师-旧版数据导出.html');
      fs.copyFileSync(src, dst);
    }catch(e){
      dst = path.join(app.getPath('temp'), '班级积分大师-旧版数据导出.html');
      fs.copyFileSync(src, dst);
    }
    const err = await shell.openPath(dst);
    if(err) throw new Error(err);
    return dst;
  });

  ipcMain.handle('voice:cache-get', (e, key) => {
    try{
      const file = path.join(voiceCacheDir(), safeKey(key) + '.wav');
      const buf = fs.readFileSync(file);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }catch(e){ return null; }
  });
  ipcMain.handle('voice:cache-put', (e, key, data) => {
    try{
      const info = cacheInfo();
      // 磁盘低于 1GB 时停止写入，避免把系统盘塞满
      if(info.free && info.free < 1024 * 1024 * 1024) return { ok:false, reason:'disk' };
      const file = path.join(voiceCacheDir(), safeKey(key) + '.wav');
      fs.writeFileSync(file, Buffer.from(data));
      return { ok:true, size:fs.statSync(file).size };
    }catch(err){ return { ok:false, reason:String(err && err.message || err) }; }
  });
  ipcMain.handle('voice:cache-info', () => cacheInfo());
  ipcMain.handle('voice:cache-clear', () => {
    try{
      for(const f of fs.readdirSync(voiceCacheDir())) fs.unlinkSync(path.join(voiceCacheDir(), f));
    }catch(e){}
    return cacheInfo();
  });
  ipcMain.handle('net:download', async (e, url) => {
    const crypto = require('crypto');
    const dir = path.join(app.getPath('userData'), 'downloads');
    fs.mkdirSync(dir, { recursive:true });
    const name = crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 16);
    const dest = path.join(dir, name + '.bin');
    try{
      const info = await downloader.probe(url);
      const threads = info.size ? Math.min(256, Math.max(1, Math.floor(info.size / (256 * 1024)))) : 8;
      await downloader.downloadFile(url, dest, { threads, ai: threads > 1 });
      const buf = fs.readFileSync(dest);
      try{ fs.unlinkSync(dest); }catch(err){}
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }catch(err){
      try{ fs.unlinkSync(dest + '.part'); fs.unlinkSync(dest + '.ghd'); }catch(e2){}
      throw err;
    }
  });
  ipcMain.handle('localtts:list', () => localtts.list());
  ipcMain.handle('localtts:status', (e, id) => localtts.status(id));
  ipcMain.handle('localtts:prepare', async (e, id) => {
    const sender = e.sender;
    return localtts.download(id, p => {
      try{ if(!sender.isDestroyed()) sender.send('localtts:progress', { ...p, id }); }catch(err){}
    });
  });
  ipcMain.handle('localtts:speak', async (e, id, text, speed, sid) => {
    const buf = await localtts.speak(id, text, speed, sid);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  });
  ipcMain.handle('localtts:clear', (e, id) => localtts.clear(id));
  ipcMain.handle('voice:disk-check', (e, need) => {
    const info = cacheInfo();
    const required = Number(need) || 256 * 1024 * 1024;
    return { ok: !info.free || info.free > required, free: info.free };
  });

  ipcMain.handle('net:accel-status', () => {
    const st = accelerator.status();
    return { ...st, config: readConfig().netAccel, hostsAccel: readConfig().netAccelHosts };
  });
  ipcMain.handle('net:accel-set', async (e, on) => {
    try{
      if(on){
        const r = await accelerator.apply(app.getPath('userData'));
        writeConfig({ netAccel: true, netAccelHosts: true });
        return { ...r, ok:true };
      }
      const r = await accelerator.revert(app.getPath('userData'));
      writeConfig({ netAccel: false, netAccelHosts: false });
      return { ...r, ok:true };
    }catch(err){
      // 写 hosts 失败（多为没有管理员权限）时，仍保留应用内多线路加速
      const admin = err && err.code === 'ADMIN_REQUIRED';
      writeConfig({ netAccel: true, netAccelHosts: false });
      return { ok:false, applied:false, admin, error:String(err && err.message || err) };
    }
  });
  ipcMain.handle('update:check', async (e, opts) => {
    const cfg = readConfig();
    try{
      return await updater.checkAndUpdate({ accel: cfg.netAccel, auto: !!(opts && opts.auto) });
    }catch(err){
      return { updated:false, error:String(err && err.message || err) };
    }
  });
  ipcMain.handle('update:status', () => updater.getStatus());
  ipcMain.handle('config:get', () => readConfig());
  ipcMain.handle('config:set', (e, patch) => {
    writeConfig(patch || {});
    return readConfig();
  });

  ipcMain.on('float:menu', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const menu = Menu.buildFromTemplate([
      { label:'打开班级积分大师', click: () => showMainWindow() },
      { label:'隐藏浮标', click: () => {
        if(!mainWin || mainWin.isDestroyed() || !mainWin.isVisible()) showMainWindow();
        if(floatWin && !floatWin.isDestroyed()) floatWin.hide();
        writeConfig({ floatVisible:false });
      }},
      { type:'separator' },
      { label:'退出应用', click: () => { isQuitting = true; app.quit(); } }
    ]);
    menu.popup({ window: win });
  });
}

// 便携版把数据放在 exe 同目录的 data 文件夹，避免换机后数据留在系统盘。
try{
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  if(portableDir){
    const dataDir = path.join(portableDir, 'data');
    fs.mkdirSync(dataDir, { recursive:true });
    app.setPath('userData', dataDir);
  }
}catch(e){}

const gotLock = app.requestSingleInstanceLock();
if(!gotLock){
  app.quit();
}else{
  app.on('second-instance', () => showMainWindow());
  app.whenReady().then(() => {
    app.setAppUserModelId('com.classscore.master');
    setupMenu();
    registerIpc();
    createMainWindow();
    const config = readConfig();
    if(config.floatVisible) createFloatWindow(true);
    // 升级下载/安装时确保浮窗可见，并在浮窗上显示进度环与百分比
    updater.onStatus(s => {
      if(s && (s.state === 'downloading' || s.state === 'installing')){
        if(!floatVisible()) createFloatWindow(true);
      }
    });
    app.on('activate', () => showMainWindow());
    // 启动后静默检查一次更新；失败只记录状态，不打断课堂
    if(config.netAccel && config.netAccelHosts){
      // 每次启动刷新一次加速 IP，避免 hosts 里的旧地址失效
      accelerator.apply(app.getPath('userData')).catch(() => {});
    }
    if(config.autoUpdate){
      setTimeout(() => { updater.checkAndUpdate({ accel: config.netAccel, auto:true }).catch(() => {}); }, 8000);
    }
  });
}

app.on('before-quit', () => { isQuitting = true; });
app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') app.quit();
});
