const { app, BrowserWindow, Menu, ipcMain, screen, shell, dialog } = require('electron');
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
let floatSize = 1;
let floatOpacity = 1;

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
      cloudToken: typeof data.cloudToken === 'string' ? data.cloudToken : '',
      cloudMe: (data.cloudMe && typeof data.cloudMe === 'object' && data.cloudMe.name) ? { name:String(data.cloudMe.name), role:String(data.cloudMe.role || 'teacher'), isAdmin: !!data.cloudMe.isAdmin } : null,
      floatSize: Math.min(1.5, Math.max(0.75, Number(data.floatSize) || 1)),
      floatOpacity: Math.min(100, Math.max(40, Number(data.floatOpacity) || 100)),
      autoStart: data.autoStart === true
    };
  }catch(e){
    return { floatVisible: true, netAccel: true, autoUpdate: true, netAccelHosts: false, cloudToken: '', cloudMe: null, floatSize: 1, floatOpacity: 100, autoStart: false };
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

/* 悬浮球：主窗口没显示就弹出，已经显示就收起（2.5.0） */
function toggleMainWindow(){
  if(mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && !mainWin.isMinimized()){
    mainWin.hide();
    return false;
  }
  showMainWindow();
  return true;
}

function floatDpiOf(display){
  // 屏幕 DPI 缩放系数（100% = 1.0；125% = 1.25；150% = 1.5）
  return Math.max(1, Math.min(2.5, Number(display && display.scaleFactor) || 1));
}
function effectiveFloatZoom(display){
  const dpi = floatDpiOf(display);
  return Math.min(3.4, Math.max(0.5, floatZoom * floatSize * dpi));
}
function createFloatWindow(show){
  if(!floatWin || floatWin.isDestroyed()){
    const disp = screen.getPrimaryDisplay();
    const area = disp.workArea;
    const fz = effectiveFloatZoom(disp);
    floatWin = new BrowserWindow({
      width: Math.round(FLOAT_W * fz),
      height: Math.round(FLOAT_H * fz),
      x: Math.round(area.x + area.width - FLOAT_W * fz - 24),
      y: Math.round(area.y + area.height - FLOAT_H * fz - 24),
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
      applyFloatMetrics();
      if(show){ floatWin.showInactive(); floatWin.setAlwaysOnTop(true, 'screen-saver'); floatWin.moveTop(); }
    });
    floatWin.on('moved', () => { try{ applyFloatMetrics(); }catch(e){} });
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

/** 浮标跟随主界面字号缩放 + 用户大小设置 + 所在屏幕的 DPI 缩放 */
function applyFloatMetrics(){
  if(!floatWin || floatWin.isDestroyed()) return effectiveFloatZoom(screen.getPrimaryDisplay());
  let disp = screen.getPrimaryDisplay();
  try{ disp = screen.getDisplayMatching(floatWin.getBounds()); }catch(e){}
  const z = effectiveFloatZoom(disp);
  try{
    floatWin.webContents.setZoomFactor(z);
    floatWin.setSize(Math.round(FLOAT_W * z), Math.round(FLOAT_H * z), false);
    if(typeof floatWin.setOpacity === 'function') floatWin.setOpacity(Math.min(1, Math.max(0.35, floatOpacity)));
  }catch(e){}
  return z;
}
function applyFloatZoom(zoom){
  floatZoom = Math.min(2.2, Math.max(0.7, Number(zoom) || 1));
  applyFloatMetrics();
  return floatZoom;
}
function floatAppearance(){
  return { size: floatSize, opacity: Math.round(floatOpacity * 100), dpi: floatDpiOf(screen.getDisplayMatching(floatWin && !floatWin.isDestroyed() ? floatWin.getBounds() : screen.getPrimaryDisplay().bounds)), effectiveZoom: effectiveFloatZoom(screen.getDisplayMatching(floatWin && !floatWin.isDestroyed() ? floatWin.getBounds() : screen.getPrimaryDisplay().bounds)) };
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
  ipcMain.handle('float:open', () => toggleMainWindow());
  ipcMain.handle('float:zoom', (e, zoom) => applyFloatZoom(zoom));
  ipcMain.handle('float:appearance', (e, opts) => {
    opts = opts || {};
    if(opts.size !== undefined) floatSize = Math.min(1.5, Math.max(0.75, Number(opts.size) || 1));
    if(opts.opacity !== undefined) floatOpacity = Math.min(1, Math.max(0.35, Number(opts.opacity) || 1));
    writeConfig({ floatSize, floatOpacity: Math.round(floatOpacity * 100) });
    applyFloatMetrics();
    return floatAppearance();
  });
  const autoStartPath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  ipcMain.handle('autostart:get', () => {
    try{
      const st = app.getLoginItemSettings({ path: autoStartPath() });
      return { on: !!st.openAtLogin, supported: true };
    }catch(e){ return { on: !!readConfig().autoStart, supported: false }; }
  });
  ipcMain.handle('autostart:set', (e, on) => {
    on = !!on;
    try{
      app.setLoginItemSettings({ openAtLogin: on, path: autoStartPath(), args: [] });
      writeConfig({ autoStart: on });
      let actual = on;
      try{ actual = !!app.getLoginItemSettings({ path: autoStartPath() }).openAtLogin; }catch(e2){}
      return { on: actual, supported: true };
    }catch(err){
      writeConfig({ autoStart: on });
      return { on: on, supported: false, error: String(err && err.message || err) };
    }
  });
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
    floatZoom,
    floatAppearance: floatAppearance()
  }));
  ipcMain.handle('shell:open-external', (e, url) => {
    const target = String(url || '');
    if(!/^https?:\/\//i.test(target)) throw new Error('只允许打开网页链接');
    return shell.openExternal(target);
  });
  ipcMain.handle('legacy:info', () => {
    let userData = '';
    try{ userData = app.getPath('userData'); }catch(e){}
    return { thisRun: legacyMigratedThisRun, last: userData ? readMigrationMark(userData) : null };
  });
  ipcMain.on('legacy:state-sync', (e) => {
    try{
      const p = path.join(app.getPath('userData'), 'legacy-state.json');
      e.returnValue = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
    }catch(err){ e.returnValue = null; }
  });
  ipcMain.handle('legacy:state-consume', () => {
    try{ fs.rmSync(path.join(app.getPath('userData'), 'legacy-state.json'), { force: true }); }catch(e){}
    return true;
  });
  ipcMain.handle('legacy:pick-dir', async () => {
    let picked = '';
    try{
      const r = await dialog.showOpenDialog(mainWin, {
        title: '选择旧版「班级积分大师」数据文件夹',
        message: '可选旧版便携版 exe 旁边的 data 文件夹，或旧版应用数据文件夹',
        properties: ['openDirectory'],
        buttonLabel: '使用这个文件夹'
      });
      if(r.canceled || !r.filePaths.length) return { ok:false, message:'已取消选择' };
      picked = r.filePaths[0];
    }catch(e){
      return { ok:false, message:'无法打开选择窗口' };
    }
    if(!fs.existsSync(picked)) return { ok:false, message:'文件夹不存在：' + picked };
    const probe = scoreFolderOf(picked);
    if(!probe) return { ok:false, message:'这个文件夹里没有找到旧版班级数据（需要包含 Local Storage 或 data 文件夹）' };
    const parsed = extractLegacyState(probe);
    return {
      ok: true,
      dir: picked,
      probe,
      students: parsed && Array.isArray(parsed.students) ? parsed.students.length : null
    };
  });
  ipcMain.handle('legacy:import-dir', async (e, dir) => {
    let target = typeof dir === 'string' ? dir : '';
    if(!target){
      try{
        const r = await dialog.showOpenDialog(mainWin, {
          title: '选择旧版「班级积分大师」数据文件夹',
          message: '可选旧版便携版 exe 旁边的 data 文件夹，或旧版应用数据文件夹',
          properties: ['openDirectory'],
          buttonLabel: '使用这个文件夹'
        });
        if(r.canceled || !r.filePaths.length) return { ok:false, message:'已取消选择' };
        target = r.filePaths[0];
      }catch(err){
        return { ok:false, message:'无法打开选择窗口' };
      }
    }
    const info = migrateLegacyProfile(target);
    if(!info){
      return { ok:false, message:'这个文件夹里没有找到旧版班级数据（需要包含 Local Storage 或 data 文件夹）' };
    }
    return { ok:true, ...info };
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
      { label:'打开 / 收起班级积分大师', click: () => toggleMainWindow() },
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

/* ================= 旧版电脑端数据自动迁移 =================
 * 班级数据保存在 Electron 的 localStorage（userData/Local Storage/leveldb）里。
 * 旧版本可能把数据放在：中文 AppData、英文 AppData、便携版 exe 旁的 data、
 * 旧中文安装目录的 data 等位置。这里在 Chromium 打开数据库之前把文件搬过来，
 * 并额外解析一份 JSON 兜底，保证换安装方式（便携版 ⇄ 安装版）也不丢数据。
 */
function leveldbPathOf(dir){
  return path.join(dir, 'Local Storage', 'leveldb');
}
function leveldbStateFiles(dir){
  const p = leveldbPathOf(dir);
  try{
    return fs.readdirSync(p).filter(f => /\.(ldb|log)$/.test(f)).map(f => path.join(p, f));
  }catch(e){ return []; }
}
function dirHasScoreData(dir){
  for(const f of leveldbStateFiles(dir)){
    try{
      const buf = fs.readFileSync(f);
      if(buf.toString('latin1').includes('classScoreData')) return true;
      if(buf.toString('utf16le').includes('classScoreData')) return true;
    }catch(e){}
  }
  return false;
}
function balancedJsonAt(text, at){
  let depth = 0, inStr = false, esc = false;
  for(let i = at; i < text.length; i++){
    const c = text[i];
    if(inStr){
      if(esc) esc = false;
      else if(c === '\\') esc = true;
      else if(c === '"') inStr = false;
      continue;
    }
    if(c === '"') inStr = true;
    else if(c === '{') depth++;
    else if(c === '}'){
      depth--;
      if(depth === 0) return text.slice(at, i + 1);
    }
  }
  return '';
}
function extractLegacyState(dir){
  for(const f of leveldbStateFiles(dir)){
    let buf;
    try{ buf = fs.readFileSync(f); }catch(e){ continue; }
    for(const enc of ['utf8', 'utf16le']){
      const text = buf.toString(enc);
      const at = text.indexOf('{"students"');
      if(at < 0) continue;
      const json = balancedJsonAt(text, at);
      if(!json) continue;
      try{
        const obj = JSON.parse(json);
        if(obj && Array.isArray(obj.students)) return obj;
      }catch(e){}
    }
  }
  return null;
}
function copyLeveldbInto(srcDir, dstDir){
  const src = leveldbPathOf(srcDir);
  if(!fs.existsSync(src)) return false;
  const dst = leveldbPathOf(dstDir);
  fs.mkdirSync(dst, { recursive: true });
  let files = [];
  try{ files = fs.readdirSync(src); }catch(e){ return false; }
  for(const f of files){
    if(/^(LOCK|LOG|LOG\.old)$/.test(f)) continue;
    try{ fs.copyFileSync(path.join(src, f), path.join(dst, f)); }catch(e){}
  }
  for(const f of ['LOCK', 'LOG', 'LOG.old']){
    try{ fs.rmSync(path.join(dst, f), { force: true }); }catch(e){}
  }
  return true;
}
function scoreFolderOf(dir){
  if(!dir) return null;
  try{
    if(dirHasScoreData(dir)) return dir;
    const sub = path.join(dir, 'data');
    if(dirHasScoreData(sub)) return sub;
  }catch(e){}
  return null;
}
function legacyCandidates(){
  const out = [];
  const add = p => { if(p && !out.includes(p)) out.push(p); };
  const env = process.env;
  let appData = '';
  try{ appData = app.getPath('appData'); }catch(e){}
  if(appData){
    for(const n of ['班级积分大师', 'class-score-master', 'ClassScoreMaster', '班级积分大师-data', 'ClassScoreMaster-data']){
      add(path.join(appData, n));
    }
    try{
      for(const n of fs.readdirSync(appData)){
        if(/班级积分大师|class[-_ ]?score/i.test(n)) add(path.join(appData, n));
      }
    }catch(e){}
  }
  let exeDir = '';
  try{ exeDir = path.dirname(app.getPath('exe')); }catch(e){}
  if(exeDir){
    add(path.join(exeDir, 'data'));
    add(path.join(exeDir, '班级积分大师-data'));
  }
  if(env.LOCALAPPDATA){
    add(path.join(env.LOCALAPPDATA, 'Programs', '班级积分大师'));
    add(path.join(env.LOCALAPPDATA, 'Programs', '班级积分大师', 'data'));
  }
  const pf = env.ProgramW6432 || env.ProgramFiles;
  if(pf){
    add(path.join(pf, '班级积分大师'));
    add(path.join(pf, '班级积分大师', 'data'));
  }
  const bases = [];
  try{ bases.push(app.getPath('desktop')); }catch(e){}
  try{ bases.push(app.getPath('documents')); }catch(e){}
  try{ bases.push(app.getPath('downloads')); }catch(e){}
  if(env.USERPROFILE){
    bases.push(path.join(env.USERPROFILE, 'Desktop'), path.join(env.USERPROFILE, 'Documents'), path.join(env.USERPROFILE, 'Downloads'));
  }
  for(const base of bases){
    try{
      for(const n of fs.readdirSync(base)){
        if(!/班级积分大师|class[-_ ]?score/i.test(n)) continue;
        const full = path.join(base, n);
        let st = null;
        try{ st = fs.statSync(full); }catch(e){ continue; }
        if(!st.isDirectory()) continue;
        add(full);
        add(path.join(full, 'data'));
      }
    }catch(e){}
  }
  return out;
}
function readMigrationMark(userData){
  try{
    const p = path.join(userData, 'legacy-migration.json');
    if(fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  }catch(e){}
  return null;
}
let legacyMigratedThisRun = null;
function migrateLegacyProfile(forceSource){
  let userData = '';
  try{ userData = app.getPath('userData'); }catch(e){ return null; }
  if(!userData) return null;
  if(!forceSource){
    if(readMigrationMark(userData)) return null;        // 已迁移过，不再重复
    if(dirHasScoreData(userData)) return null;          // 本机已有数据，绝不覆盖
  }
  const sources = forceSource ? [forceSource] : legacyCandidates();
  for(const dir of sources){
    try{
      if(!dir || path.resolve(dir) === path.resolve(userData)) continue;
      if(!fs.existsSync(dir)) continue;
      const probe = scoreFolderOf(dir);
      if(!probe) continue;
      if(path.resolve(probe) === path.resolve(userData)) continue;
      // 先确认源数据可读：能解析出 JSON 或有 leveldb 文件；两者都无就换下一个
      const parsedFirst = extractLegacyState(probe);
      if(!parsedFirst && !fs.existsSync(leveldbPathOf(probe))) continue;
      // 先把当前空的 Local Storage 挪走做备份，再整份搬入旧数据
      const cur = path.join(userData, 'Local Storage');
      const bak = path.join(userData, 'Local Storage.迁移前备份');
      let didBak = false;
      if(fs.existsSync(cur)){
        try{
          fs.rmSync(bak, { recursive: true, force: true });
          fs.renameSync(cur, bak);
          didBak = true;
        }catch(e){
          try{ fs.cpSync(cur, bak, { recursive: true, force: true }); didBak = true; }catch(e2){}
          try{ fs.rmSync(cur, { recursive: true, force: true }); }catch(e3){}
        }
      }
      const legacyJsonFile = path.join(userData, 'legacy-state.json');
      try{ fs.rmSync(legacyJsonFile, { force: true }); }catch(e){}
      const copied = copyLeveldbInto(probe, userData);
      const parsed = parsedFirst;
      if(!copied && !parsed){
        // 复制和解析都失败：把备份挪回原位，别让用户看到空数据
        if(didBak){
          try{ fs.rmSync(cur, { recursive: true, force: true }); }catch(e){}
          try{ fs.renameSync(bak, cur); }catch(e){}
        }
        continue;
      }
      if(parsed){
        try{ fs.writeFileSync(legacyJsonFile, JSON.stringify(parsed)); }catch(e){}
      }
      const info = {
        migrated: true,
        from: probe,
        at: Date.now(),
        students: parsed && Array.isArray(parsed.students) ? parsed.students.length : null,
        records: parsed && Array.isArray(parsed.records) ? parsed.records.length : null
      };
      legacyMigratedThisRun = info;
      try{ fs.writeFileSync(path.join(userData, 'legacy-migration.json'), JSON.stringify(info)); }catch(e){}
      return info;
    }catch(e){}
  }
  return null;
}
try{ migrateLegacyProfile(); }catch(e){}

const gotLock = app.requestSingleInstanceLock();
if(!gotLock){
  app.quit();
}else{
  app.on('second-instance', () => showMainWindow());
  app.whenReady().then(() => {
    app.setAppUserModelId('com.classscore.master');
    setupMenu();
    registerIpc();
    const config = readConfig();
    floatSize = Math.min(1.5, Math.max(0.75, Number(config.floatSize) || 1));
    floatOpacity = Math.min(1, Math.max(0.35, (Number(config.floatOpacity) || 100) / 100));
    createMainWindow();
    if(config.floatVisible) createFloatWindow(true);
    // 屏幕 DPI / 缩放变化时立刻重算悬浮球尺寸
    const refreshFloatDpi = () => { try{ applyFloatMetrics(); }catch(e){} };
    screen.on('display-metrics-changed', refreshFloatDpi);
    screen.on('display-added', refreshFloatDpi);
    screen.on('display-removed', refreshFloatDpi);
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
