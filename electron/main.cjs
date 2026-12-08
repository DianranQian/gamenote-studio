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
  ipcMain,
  screen,
  session,
  shell,
} = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { isTrustedHost, isTrustedOrigin, CSP } = require('./security.cjs');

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
let menuLanguage = 'zh';
/** 通过文件关联 / 命令行传入、等待渲染进程接手的画布路径。 */
let pendingProjectFile = null;
/** 渲染进程是否已经装好事件监听；没装好时先排队，不能直接丢消息。 */
let rendererReady = false;

/** 只认画布文件，避免把任意路径塞给渲染进程。 */
function isCanvasFile(filePath) {
  return typeof filePath === 'string' && /\.gnote\.json$/i.test(filePath);
}

/** 从启动参数里挑出第一个存在的画布文件。 */
function projectFileFromArgv(argv) {
  for (const arg of argv.slice(1)) {
    if (!isCanvasFile(arg)) continue;
    try {
      const resolved = path.resolve(arg);
      if (fs.existsSync(resolved)) return resolved;
    } catch {
      // 参数不是合法路径就跳过。
    }
  }
  return null;
}

function sendProjectFile(target, filePath) {
  if (!target || target.isDestroyed()) return;
  target.webContents.send('gamenote:open-project-file', {
    path: filePath,
    fileName: path.basename(filePath),
    name: path.basename(path.dirname(filePath)),
  });
}

/**
 * 记录待打开文件。
 *
 * 页面还没准备好监听时只排队，等渲染进程发来 ready 再发；
 * 否则启动参数会在 React 挂载前就被丢掉，表现就是“带路径启动没反应”。
 */
function openProjectFile(filePath) {
  if (!isCanvasFile(filePath)) return;
  const resolved = path.resolve(filePath);
  const target = BrowserWindow.getFocusedWindow() || mainWindow;
  if (!rendererReady || !target || target.isDestroyed()) {
    pendingProjectFile = resolved;
    return;
  }
  pendingProjectFile = null;
  sendProjectFile(target, resolved);
}

function flushPendingProjectFile(target) {
  if (!pendingProjectFile) return;
  const filePath = pendingProjectFile;
  pendingProjectFile = null;
  sendProjectFile(target, filePath);
}

pendingProjectFile = projectFileFromArgv(process.argv);

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  openProjectFile(filePath);
});

function menuText(zh, en) {
  return menuLanguage === 'en' ? en : zh;
}

/**
 * 保存 / 撤销 / 重做这类快捷键由页面按焦点作用域处理：
 * 输入框里要保留文本撤销，画布上才走画布撤销。
 * macOS 的菜单快捷键无法关闭注册，所以只在 Windows / Linux 上显示提示。
 */
function pageShortcut(accelerator) {
  if (process.platform === 'darwin') return {};
  return { accelerator, registerAccelerator: false };
}

/** 把菜单动作交给当前窗口；渲染进程仍然负责真正执行保存、撤销等操作。 */
function sendMenuCommand(command) {
  const target = BrowserWindow.getFocusedWindow() || mainWindow;
  if (!target || target.isDestroyed()) return;
  target.webContents.send('gamenote:menu-command', command);
}

/* ------------------------------------------------------------------ */
/* 导出保存：记住上次导出目录，下次直接落在同一处。                     */
/* ------------------------------------------------------------------ */

let exportPrefsCache = null;

function exportPrefsFile() {
  return path.join(app.getPath('userData'), 'export-prefs.json');
}

async function readExportPrefs() {
  if (exportPrefsCache) return exportPrefsCache;
  try {
    const raw = await fsp.readFile(exportPrefsFile(), 'utf8');
    const parsed = JSON.parse(raw);
    exportPrefsCache = {
      lastDir:
        parsed && typeof parsed.lastDir === 'string' ? parsed.lastDir : '',
    };
  } catch {
    exportPrefsCache = { lastDir: '' };
  }
  return exportPrefsCache;
}

async function rememberExportDir(dir) {
  exportPrefsCache = { lastDir: dir };
  try {
    await fsp.mkdir(path.dirname(exportPrefsFile()), { recursive: true });
    await fsp.writeFile(
      exportPrefsFile(),
      `${JSON.stringify(exportPrefsCache, null, 2)}\n`,
      'utf8',
    );
  } catch {
    // 记不住目录不影响这次导出，下次退回下载目录。
  }
}

/** 只把扩展名作为保存过滤器，避免出现奇怪的复合后缀。 */
function exportFilter(fileName) {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  if (!ext) return [];
  return [{ name: ext.toUpperCase(), extensions: [ext] }];
}

function safeExportName(fileName) {
  const base = path.basename(typeof fileName === 'string' ? fileName : '');
  const cleaned = base.replace(/[\\/:*?"<>|]+/g, '-').trim();
  return cleaned || 'export.bin';
}

function saveExportHandlers() {
  ipcMain.handle('gamenote:save-export', async (event, payload) => {
    try {
      const fileName = safeExportName(payload?.fileName);
      const data = payload?.data;
      let buffer;
      if (data instanceof ArrayBuffer) {
        buffer = Buffer.from(data);
      } else if (ArrayBuffer.isView(data)) {
        buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      } else {
        return { canceled: false, error: 'invalid-data' };
      }

      const prefs = await readExportPrefs();
      const fallbackDir = app.getPath('downloads') || app.getPath('home');
      const baseDir =
        prefs.lastDir && fs.existsSync(prefs.lastDir)
          ? prefs.lastDir
          : fallbackDir;
      const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      const dialogOptions = {
        title: '保存导出文件',
        defaultPath: path.join(baseDir, fileName),
        filters: exportFilter(fileName),
      };
      const result = owner
        ? await dialog.showSaveDialog(owner, dialogOptions)
        : await dialog.showSaveDialog(dialogOptions);
      if (result.canceled || !result.filePath) {
        return { canceled: true };
      }
      await fsp.writeFile(result.filePath, buffer);
      await rememberExportDir(path.dirname(result.filePath));
      return { canceled: false, path: result.filePath };
    } catch (error) {
      return {
        canceled: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  ipcMain.handle('gamenote:app-info', () => ({
    version: app.getVersion(),
    platform: process.platform,
  }));

  ipcMain.handle('gamenote:open-external', async (_event, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });
}

function buildApplicationMenu() {
  /*
   * 只有 macOS 需要原生菜单：系统的复制 / 粘贴 / 退出等快捷键靠它注册。
   * Windows / Linux 上改成页面内的应用菜单，去掉那条和界面风格不搭的白底菜单栏。
   */
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: menuText('文件', 'File'),
      submenu: [
        {
          label: menuText('新建项目', 'New project'),
          accelerator: 'CmdOrCtrl+N',
          click: () => sendMenuCommand('file:new-project'),
        },
        {
          label: menuText('打开文件夹', 'Open folder'),
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuCommand('file:add-folder'),
        },
        {
          label: menuText('项目管理', 'Project manager'),
          click: () => sendMenuCommand('file:manager'),
        },
        { type: 'separator' },
        {
          label: menuText('保存', 'Save'),
          ...pageShortcut('CmdOrCtrl+S'),
          click: () => sendMenuCommand('file:save'),
        },
        {
          label: menuText('导出', 'Export'),
          ...pageShortcut('CmdOrCtrl+Shift+E'),
          click: () => sendMenuCommand('file:export'),
        },
        { type: 'separator' },
        process.platform === 'darwin'
          ? { role: 'close', label: menuText('关闭窗口', 'Close window') }
          : { role: 'quit', label: menuText('退出', 'Quit') },
      ],
    },
    {
      label: menuText('编辑', 'Edit'),
      submenu: [
        {
          label: menuText('撤销', 'Undo'),
          ...pageShortcut('CmdOrCtrl+Z'),
          click: () => sendMenuCommand('edit:undo'),
        },
        {
          label: menuText('重做', 'Redo'),
          ...pageShortcut('CmdOrCtrl+Shift+Z'),
          click: () => sendMenuCommand('edit:redo'),
        },
        { type: 'separator' },
        {
          label: menuText('剪切', 'Cut'),
          ...pageShortcut('CmdOrCtrl+X'),
          click: () => sendMenuCommand('edit:cut'),
        },
        {
          label: menuText('复制', 'Copy'),
          ...pageShortcut('CmdOrCtrl+C'),
          click: () => sendMenuCommand('edit:copy'),
        },
        {
          label: menuText('粘贴', 'Paste'),
          ...pageShortcut('CmdOrCtrl+V'),
          click: () => sendMenuCommand('edit:paste'),
        },
        {
          label: menuText('全选', 'Select all'),
          ...pageShortcut('CmdOrCtrl+A'),
          click: () => sendMenuCommand('edit:select-all'),
        },
      ],
    },
    {
      label: menuText('视图', 'View'),
      submenu: [
        {
          label: menuText('项目面板', 'Project panel'),
          click: () => sendMenuCommand('view:project-panel'),
        },
        {
          label: menuText('检查器', 'Inspector'),
          click: () => sendMenuCommand('view:inspector'),
        },
        {
          label: menuText('设置', 'Settings'),
          accelerator: 'CmdOrCtrl+,',
          click: () => sendMenuCommand('view:settings'),
        },
        { type: 'separator' },
        {
          label: menuText('放大画布', 'Zoom in'),
          accelerator: 'CmdOrCtrl+Plus',
          click: () => sendMenuCommand('view:zoom-in'),
        },
        {
          label: menuText('缩小画布', 'Zoom out'),
          accelerator: 'CmdOrCtrl+-',
          click: () => sendMenuCommand('view:zoom-out'),
        },
        {
          label: menuText('适应画布', 'Fit canvas'),
          accelerator: 'CmdOrCtrl+0',
          click: () => sendMenuCommand('view:fit'),
        },
        { type: 'separator' },
        { role: 'reload', label: menuText('重新加载', 'Reload') },
        {
          role: 'toggleDevTools',
          label: menuText('开发者工具', 'Developer tools'),
        },
        { role: 'togglefullscreen', label: menuText('全屏', 'Full screen') },
      ],
    },
    {
      label: menuText('帮助', 'Help'),
      submenu: [
        {
          label: menuText('打开项目主页', 'Open project page'),
          click: () => {
            void shell.openExternal(
              'https://github.com/DianranQian/gamenote-studio',
            );
          },
        },
        {
          label: menuText('关于游戏手记', 'About GameNote Studio'),
          click: () => {
            void dialog.showMessageBox({
              type: 'info',
              title: menuText('关于游戏手记', 'About GameNote Studio'),
              message: 'GameNote Studio',
              detail: `v${app.getVersion()}\n${menuText(
                '本地优先的游戏 / 软件设计工作台。',
                'Local-first design workspace for games and software.',
              )}`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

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
        // 只接受本机 Host / Origin，挡住 DNS rebinding。
        if (
          !isTrustedHost(request.headers.host, APP_PORT) ||
          !isTrustedOrigin(request.headers.origin, APP_PORT)
        ) {
          response.writeHead(403, { 'Content-Type': 'text/plain' });
          response.end('Forbidden');
          return;
        }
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
          'Content-Security-Policy': CSP,
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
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
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 首次启动带了画布文件时，等页面加载完成再交给渲染进程。
  mainWindow.webContents.on('did-start-loading', () => {
    // 刷新 / 重新加载后旧监听已经没了，等新页面重新报到。
    rendererReady = false;
  });
  mainWindow.webContents.on('did-finish-load', () => {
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
  app.on('second-instance', (_event, argv) => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    const filePath = projectFileFromArgv(argv);
    if (filePath) openProjectFile(filePath);
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('studio.gamenote.app');
    configureSession(session.defaultSession);
    buildApplicationMenu();
    saveExportHandlers();

    ipcMain.on('gamenote:renderer-ready', (event) => {
      rendererReady = true;
      const target = BrowserWindow.fromWebContents(event.sender);
      if (target) flushPendingProjectFile(target);
    });

    ipcMain.on('gamenote:set-menu-language', (_event, language) => {
      const next = language === 'en' ? 'en' : 'zh';
      if (next === menuLanguage) return;
      menuLanguage = next;
      buildApplicationMenu();
    });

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
