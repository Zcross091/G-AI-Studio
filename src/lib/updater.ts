import { getVersion } from '@tauri-apps/api/app';
import { check } from '@tauri-apps/plugin-updater';
import { isTauriDesktop } from './tauri';
import { compareVersions } from './version';

let started = false;

/**
 * Checks GitHub Releases for a newer signed build on app startup.
 *
 * Flow: ask the updater plugin for the latest release, run the result
 * through the local version matcher (the plugin already compares
 * versions, this is an explicit second gate), then offer to download
 * and install in place. Declining leaves the app untouched; failures
 * (offline, no release yet, non-Tauri preview) are logged and ignored.
 */
export async function checkForAppUpdate(): Promise<void> {
  if (started || !isTauriDesktop()) {
    return;
  }
  started = true;

  try {
    const currentVersion = await getVersion();
    const update = await check();

    if (!update) {
      console.info(`[updater] G AI Studio ${currentVersion} is up to date.`);
      return;
    }

    if (compareVersions(update.version, currentVersion) <= 0) {
      console.info(
        `[updater] ignoring ${update.version}: not newer than installed ${currentVersion}.`,
      );
      return;
    }

    const notes = update.body?.trim();
    const install = window.confirm(
      `G AI Studio ${update.version} is available (you have ${currentVersion}).` +
        `${notes ? `\n\n${notes}` : ''}\n\nInstall now? The app will restart.`,
    );
    if (!install) {
      return;
    }

    await update.downloadAndInstall();
  } catch (error) {
    console.warn('[updater] update check failed:', error);
  }
}
