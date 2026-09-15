const { app, BrowserWindow, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const WEB_URL = process.env.MESSENGER_WEB_URL;
const WEB_DIST = path.resolve(__dirname, '../web/dist/index.html');

function createWindow() {
  if (!WEB_URL && !fs.existsSync(WEB_DIST)) {
    dialog.showErrorBox('Messenger', 'Web build missing. Run pnpm build:desktop first.');
    app.quit();
    return;
  }
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b1220',
    title: 'Messenger',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!WEB_URL || new URL(url).origin !== new URL(WEB_URL).origin) event.preventDefault();
  });
  win.once('ready-to-show', () => win.show());
  const loaded = WEB_URL ? win.loadURL(WEB_URL) : win.loadFile(WEB_DIST);
  loaded.catch((error) => {
    dialog.showErrorBox('Messenger failed to load', error.message);
    app.quit();
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
