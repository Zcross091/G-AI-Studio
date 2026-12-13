const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

// STUDIODESK_* names are legacy fallbacks from before the G AI Studio rename.
const DEV_URL =
  process.env.GAISTUDIO_DEV_URL || process.env.STUDIODESK_DEV_URL || 'http://localhost:3000';

// Optional in-place auto-update, bundled from src/updater.ts by
// `bun run bundle:updater` during desktop packaging. Missing bundle
// (dev runs before packaging) must never block app startup.
try {
  require('./updater.cjs').initAutoUpdates();
} catch (error) {
  console.warn('Auto-update unavailable:', error?.message ?? error);
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    title: 'G AI Studio',
    backgroundColor: '#0B0D11',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build-resources', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links (docs, Google services) in the user's browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (!app.isPackaged) {
    // Dev: `bun run dev` (web server on :3000), then `bun run dev:desktop`.
    mainWindow.loadURL(DEV_URL);
  } else if (process.env.GAISTUDIO_URL || process.env.STUDIODESK_URL) {
    // Packaged build pointed at a hosted deployment, so the app's /api
    // routes (Gemini, sessions) are served by that deployment's backend.
    mainWindow.loadURL(process.env.GAISTUDIO_URL || process.env.STUDIODESK_URL);
  } else {
    // Packaged build, no hosted backend configured: load the static UI
    // bundled in the app. /api calls will fail until a backend is reachable.
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  return mainWindow;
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
