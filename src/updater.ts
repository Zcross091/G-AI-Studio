import { app, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';

let initialized = false;

/**
 * In-place auto-update for packaged builds.
 *
 * The release workflow publishes signed installers plus electron-builder
 * update metadata (latest*.yml and .blockmap files) to GitHub Releases.
 * electron-updater downloads the new version and installs it over the
 * current app on quit, so users never uninstall manually. The feed is
 * read from resources/app-update.yml, which electron-builder embeds at
 * packaging time from the "publish" config in package.json.
 *
 * This module is bundled to electron/updater.cjs by esbuild (see the
 * bundle:updater script) because desktop packaging intentionally ships
 * no node_modules.
 */
export function initAutoUpdates(): void {
  if (initialized || !app.isPackaged) {
    return;
  }
  initialized = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('error', (error) => {
    console.warn('[updater] update error:', error?.message ?? error);
  });

  autoUpdater.on('update-downloaded', (info) => {
    void dialog
      .showMessageBox({
        type: 'info',
        title: 'Update ready',
        message: `G AI Studio ${info.version} has been downloaded.`,
        detail: 'Restart the app to install the update. Your sessions and settings are kept.',
        buttons: ['Restart and install', 'Later'],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
  });

  const check = () => {
    autoUpdater.checkForUpdates().catch((error) => {
      console.warn('[updater] check failed:', error?.message ?? error);
    });
  };

  check();
  setInterval(check, 4 * 60 * 60 * 1000);
}
