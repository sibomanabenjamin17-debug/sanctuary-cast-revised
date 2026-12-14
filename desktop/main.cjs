const { app, BrowserWindow, Menu, clipboard, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

let mainWindow = null;
let dockWindow = null;
let overlayWindow = null;
let serverHandle = null;

function getAppUrl(query = '') {
  const base = serverHandle ? serverHandle.baseUrl : 'http://127.0.0.1:41935';
  return query ? `${base}/${query}` : `${base}/`;
}

function openAuxWindow(existing, title, query, width, height) {
  if (existing && !existing.isDestroyed()) {
    existing.focus();
    return existing;
  }
  const win = new BrowserWindow({
    width,
    height,
    title,
    backgroundColor: '#0B0D11',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadURL(getAppUrl(query));
  return win;
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Reload Studio',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow && mainWindow.reload(),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit SanctuaryCast' },
      ],
    },
    {
      label: 'OBS Studio',
      submenu: [
        {
          label: 'Copy Local OBS Browser Source URL (1920x1080)',
          click: () => {
            clipboard.writeText(getAppUrl('?mode=overlay&room=MAIN01'));
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'OBS Browser Source URL Copied',
              message: 'Paste into OBS Studio → Browser Source (1920 × 1080). Works 100% offline with zero firewall popups.',
              detail: getAppUrl('?mode=overlay&room=MAIN01'),
            });
          },
        },
        {
          label: 'Copy Local OBS Control Dock URL',
          click: () => {
            clipboard.writeText(getAppUrl('?mode=dock&room=MAIN01&pin=2468'));
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'OBS Control Dock URL Copied',
              message: 'Paste into OBS Studio → Docks → Custom Browser Docks…',
              detail: getAppUrl('?mode=dock&room=MAIN01&pin=2468'),
            });
          },
        },
        { type: 'separator' },
        {
          label: 'Open OBS Control Dock Window',
          click: () => {
            dockWindow = openAuxWindow(
              dockWindow,
              'SanctuaryCast — OBS Control Dock',
              '?mode=dock&room=MAIN01&pin=2468',
              460,
              860,
            );
            dockWindow.on('closed', () => {
              dockWindow = null;
            });
          },
        },
        {
          label: 'Open 1920×1080 Clean Feed Window',
          click: () => {
            overlayWindow = openAuxWindow(
              overlayWindow,
              'SanctuaryCast — Clean Broadcast Output',
              '?mode=overlay&room=MAIN01',
              1280,
              720,
            );
            overlayWindow.on('closed', () => {
              overlayWindow = null;
            });
          },
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'toggleDevTools' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const { startOfflineServer } = require(path.join(__dirname, 'app', 'server.cjs'));
  const distDir = path.join(__dirname, 'app', 'dist');
  serverHandle = await startOfflineServer({
    port: 41935,
    host: '127.0.0.1',
    distDir,
  });

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
    title: 'SanctuaryCast Studio (Offline Desktop)',
    backgroundColor: '#0B0D11',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildAppMenu();

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(serverHandle.baseUrl)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(getAppUrl());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const singleLock = app.requestSingleInstanceLock();
if (!singleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    if (!fs.existsSync(path.join(__dirname, 'app', 'dist', 'index.html'))) {
      dialog.showErrorBox(
        'Missing Offline Build',
        'Please run "npm run build && npm run build:desktop" before launching SanctuaryCast Desktop.',
      );
      app.quit();
      return;
    }
    createMainWindow().catch((err) => {
      dialog.showErrorBox('SanctuaryCast Startup Error', String(err && err.message ? err.message : err));
      app.quit();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  if (serverHandle) {
    await serverHandle.close().catch(() => {});
    serverHandle = null;
  }
});
