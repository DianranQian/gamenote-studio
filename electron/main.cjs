/*
 * 游戏手记桌面壳。
 *
 * 用本机 HTTP 服务加载打包后的 dist，而不是 file://：
 * - 127.0.0.1 是安全上下文，File System Access API 可以正常选文件夹；
 * - 端口固定，IndexedDB 里保存的文件夹句柄下次启动还能找回；
 * - 只监听 127.0.0.1，并限制在 dist 目录内，不对外网开放。
 */
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  screen,
  session,
  shell,
} = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const DEV_URL =
  process.env.GAMENOTE_DEV_URL ||
  (process.argv.includes('--dev') ? 'http://127.0.0.1:5173' : '');
const APP_PORT = Number(process.env.GAMENOTE_PORT || 47831);
const APP_ORIGIN = `http://127.0.0.1:${APP_PORT}`;

const MIME = {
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
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
};

let mainWindow = null;
let staticServer = null;

function resolveStaticFile(urlPath) {
  let pathname = urlPath;
  try {
    pathname = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  if (pathname === '/' || pathname === '') pathname = '/index.html';

  const filePath = path.normalize(path.join(DIST_DIR, pathname));
  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
    return null;
  }
  return filePath;
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      try {
        const requestUrl = new URL(request.url || '/', APP_ORIGIN);
        let filePath = resolveStaticFile(requestUrl.pathname);

        if (!filePath) {
          response.writeHead(403, { 'Content-Type': 'text/plain' });
          response.end('Forbidden');
          return;
        }

        let stats = await fsp.stat(filePath).catch(() => null);
        if (!stats || stats.isDirectory()) {
          // 前端没有路由，但保留 index.html 兜底，避免以后加路由时 404。
          if (path.extname(requestUrl.pathname)) {
            response.writeHead(404, { 'Content-Type': 'text/plain' });
            response.end('Not found');
            return;
          }
          filePath = path.join(DIST_DIR, 'index.html');
          stats = await fsp.stat(filePath).catch(() => null);
        }

        if (!stats) {
          response.writeHead(404, { 'Content-Type': 'text/plain' });
          response.end('Not found');
          return;
        }

        const extension = path.extname(filePath).toLowerCase();
        response.writeHead(200, {
          'Content-Type': MIME[extension] || 'application/octet-stream',
          'Content-Length': stats.size,
          'Cache-Control':
            extension === '.html' ? 'no-store' : 'public, max-age=3600',
        });

        if (request.method === 'HEAD') {
          response.end();
          return;
        }

        fs.createReadStream(filePath)
          .on('error', () => {
            if (!response.headersSent) response.writeHead(500);
            response.end();
          })
          .pipe(response);
      } catch (error) {
        console.error('[gamenote] static request failed', error);
        if (!response.headersSent) {
          response.writeHead(500, { 'Content-Type': 'text/plain' });
        }
        response.end('Internal server error');
      }
    });

    server.once('error', reject);
    server.listen(APP_PORT, '127.0.0.1', () => resolve(server));
  });
}

function configureSession(targetSession) {
  const allowed = new Set([
    'fileSystem',
    'clipboard-read',
    'clipboard-sanitized-write',
    'media',
    'fullscreen',
    'pointerLock',
    'notifications',
  ]);

  targetSession.setPermissionRequestHandler(
    (_webContents, permission, callback) => {
      callback(allowed.has(permission));
    },
  );

  targetSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowed.has(permission);
  });

  // 选中桌面、磁盘根目录等「受限目录」时，Chromium 会询问宿主是否继续。
  // 这个应用本身就是本地文件工作台，直接放行，避免选择器一直挂起。
  targetSession.on(
    'file-system-access-restricted',
    (_event, _details, callback) => {
      callback('allow');
    },
  );
}

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = Math.max(1080, Math.min(1840, workArea.width - 48));
  const windowHeight = Math.max(660, Math.min(1040, workArea.height - 48));

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    minWidth: 1080,
    minHeight: 660,
    title: '游戏手记 · GameNote Studio',
    backgroundColor: '#f7efdf',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 没有系统菜单也能打开开发者工具，方便以后排查。
  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = input.key.toLowerCase();
    if (
      input.key === 'F12' ||
      (input.control && input.shift && key === 'i') ||
      (input.meta && input.alt && key === 'i')
    ) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const currentOrigin = mainWindow.webContents.getURL();
    if (url === currentOrigin) return;
    try {
      const target = new URL(url);
      const current = new URL(currentOrigin);
      if (target.origin !== current.origin) {
        event.preventDefault();
        if (/^https?:$/i.test(target.protocol)) void shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  const startUrl = DEV_URL || APP_ORIGIN;
  void mainWindow.loadURL(startUrl);
  return mainWindow;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('studio.gamenote.app');
    Menu.setApplicationMenu(null);
    configureSession(session.defaultSession);

    if (!DEV_URL) {
      try {
        staticServer = await startStaticServer();
      } catch (error) {
        const busy = error && error.code === 'EADDRINUSE';
        dialog.showErrorBox(
          '无法启动游戏手记',
          busy
            ? `端口 ${APP_PORT} 已被占用。请关闭占用该端口的程序，或重启电脑后再试。`
            : `本地资源服务启动失败：${String(error?.message ?? error)}`,
        );
        app.quit();
        return;
      }
    }

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('will-quit', () => {
    staticServer?.close();
    staticServer = null;
  });
}
