const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWin = null;
let floatWin = null;
let isQuitting = false;

app.setName('班级积分大师');
// 语音是在点击加减分后异步合成的，允许应用内直接播放。
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const FLOAT_W = 96;
const FLOAT_H = 96;

function configPath(){
  return path.join(app.getPath('userData'), 'app-window.json');
}
function readConfig(){
  try{
    const data = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    return { floatVisible: data.floatVisible !== false };
  }catch(e){
    return { floatVisible: true };
  }
}
function writeConfig(patch){
  try{
    const current = readConfig();
    fs.writeFileSync(configPath(), JSON.stringify({ ...current, ...patch }, null, 2));
  }catch(e){}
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
  mainWin.loadFile(path.join(__dirname, 'index.html'));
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
      width: FLOAT_W,
      height: FLOAT_H,
      x: Math.round(area.x + area.width - FLOAT_W - 24),
      y: Math.round(area.y + area.height - FLOAT_H - 24),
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

function floatVisible(){
  return !!(floatWin && !floatWin.isDestroyed() && floatWin.isVisible());
}

function setupMenu(){
  // 明确移除 Electron 默认的 File / Edit / View 等英文菜单。
  Menu.setApplicationMenu(null);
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
  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
    return true;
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
    app.on('activate', () => showMainWindow());
  });
}

app.on('before-quit', () => { isQuitting = true; });
app.on('window-all-closed', () => {
  if(process.platform !== 'darwin') app.quit();
});
