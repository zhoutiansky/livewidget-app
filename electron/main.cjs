'use strict';

/**
 * 灵境教具台 · LiveWidget — Electron 主进程（Phase 3.1 Windows 桌面端）
 *
 * 设计约束：
 *  - 只加载本地 dist/index.html（前端已构建为相对路径）；
 *  - 不内置任何 API Key，所有 AI / ASR 请求由渲染进程直连线上生产服务；
 *  - 教室大屏体验：1440×900 起步、F11 全屏、隐藏英文菜单栏；
 *  - 麦克风权限自动放行，语音输入在桌面端一键可用；
 *  - 站外链接交给系统默认浏览器，不在客户端内跳转。
 */

const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const APP_ID = 'xyz.157826.livewidget';
const APP_TITLE = '灵境教具台 · LiveWidget';

/** 仅开发调试用：LIVEWIDGET_DEV_URL=http://127.0.0.1:5180 npm run electron:dev */
const DEV_URL = process.env.LIVEWIDGET_DEV_URL || '';
const isDev = !app.isPackaged && Boolean(DEV_URL);

const ICON_PATH = path.join(__dirname, 'assets', 'icon.ico');
const DIST_DIR = path.join(__dirname, '..', 'dist');
const INDEX_PATH = path.join(DIST_DIR, 'index.html');

/**
 * 生产环境不用 file://，改用自定义 standard + secure scheme：
 *  - file:// 属于不透明来源，IndexedDB（教具库持久化）会被浏览器拒绝；
 *  - app://. 是生产服务 CORS 默认放行的 Electron 来源，且是安全上下文（麦克风可用）。
 */
const APP_SCHEME = 'app';
const APP_URL = 'app://./index.html';

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

/** 把 app://./xxx 映射到 dist/xxx（带目录穿越防护） */
function registerAppProtocol() {
  const root = path.resolve(DIST_DIR);

  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const { pathname } = new URL(request.url);
      const relative = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
      const target = path.resolve(root, `.${relative}`);

      if (target !== root && !target.toLowerCase().startsWith(root.toLowerCase() + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        return new Response('Not Found', { status: 404 });
      }

      const body = await fs.promises.readFile(target);
      return new Response(new Uint8Array(body), {
        status: 200,
        headers: { 'content-type': MIME_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream' },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

let mainWindow = null;

app.setAppUserModelId(APP_ID);
app.setName('灵境教具台');

/** 允许在客户端内部加载的地址：自定义 app:// / 本地文件 / 开发服务器 */
function isLocalUrl(url) {
  if (typeof url !== 'string') return false;
  if (url.startsWith(`${APP_SCHEME}://`)) return true;
  if (url.startsWith('file://')) return true;
  if (isDev && url.startsWith(DEV_URL)) return true;
  return false;
}

/** 外链只认真实 http(s)，交给系统默认浏览器 */
function openExternal(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    shell.openExternal(url).catch(() => {});
  } catch {
    /* 非法 URL 直接忽略 */
  }
}

/** 麦克风权限自动放行（getUserMedia / MediaRecorder 走这里） */
function installMicrophonePermissions() {
  const ses = session.defaultSession;

  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });

  // 部分 Electron 版本会先用 check handler 判断，缺了它仍可能被拒
  ses.setPermissionCheckHandler((_webContents, permission) => permission === 'media');
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    title: APP_TITLE,
    backgroundColor: '#f7f3ea',
    show: false,
    autoHideMenuBar: true,
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });

  mainWindow = win;

  // 隐藏顶部默认英文菜单栏（File / Edit / View …）
  Menu.setApplicationMenu(null);
  win.setMenu(null);
  win.setMenuBarVisibility(false);

  // 页面 <title> 不覆盖桌面端窗口标题
  win.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(APP_TITLE);
  });

  // F11 全屏切换 / Esc 退出全屏（教室大屏演示）
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === 'Escape' && win.isFullScreen()) {
      event.preventDefault();
      win.setFullScreen(false);
    }
  });

  // 外链：系统浏览器打开，不在客户端内跳转
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocalUrl(url)) return { action: 'allow' };
    openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isLocalUrl(url)) return;
    event.preventDefault();
    openExternal(url);
  });

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    mainWindow = null;
  });

  // 极端情况下 app:// 协议不可用：回退到 file://，至少保证页面能打开
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || isDev) return;
    if (validatedURL.startsWith(`${APP_SCHEME}://`)) {
      console.warn('[livewidget] app:// 加载失败，回退 file://：', errorCode, errorDescription);
      win.loadFile(INDEX_PATH);
    }
  });

  if (isDev) {
    win.loadURL(DEV_URL);
  } else {
    win.loadURL(APP_URL);
  }
}

// 单实例：重复启动时聚焦已有窗口
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    registerAppProtocol();
    installMicrophonePermissions();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
