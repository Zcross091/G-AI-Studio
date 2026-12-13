import { getVersion } from '@tauri-apps/api/app';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { isTauriDesktop } from './tauri';
import { isNewerVersion } from './version';

/** Public releases page, used as a manual fallback when in-place update fails. */
export const RELEASES_URL = 'https://github.com/Zcross091/G-AI-Studio/releases';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'error';

export interface UpdaterState {
  status: UpdaterStatus;
  /** Version of the running app, resolved from the Tauri bundle. */
  currentVersion: string;
  /** Version announced by the latest release, when there is one. */
  latestVersion: string | null;
  /** Release notes from `latest.json`. */
  notes: string | null;
  downloadedBytes: number;
  /** Total installer size from `Content-Length`, when the server sent it. */
  totalBytes: number | null;
  error: string | null;
  /** True when the pending check/install was started by the user, not by startup. */
  manual: boolean;
  lastCheckedAt: number | null;
}

const initialState: UpdaterState = {
  status: 'idle',
  currentVersion: '',
  latestVersion: null,
  notes: null,
  downloadedBytes: 0,
  totalBytes: null,
  error: null,
  manual: false,
  lastCheckedAt: null,
};

let state: UpdaterState = initialState;
let pendingUpdate: Update | null = null;
let inFlight: Promise<void> | null = null;
const listeners = new Set<(next: UpdaterState) => void>();

function setState(patch: Partial<UpdaterState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener(state));
}

export function getUpdaterState(): UpdaterState {
  return state;
}

export function subscribeToUpdater(listener: (next: UpdaterState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function describeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const message = raw.replace(/\s+/g, ' ').trim();
  if (/network|connect|dns|timed? ?out|offline/i.test(message)) {
    return 'Could not reach GitHub Releases. Check your connection and try again.';
  }
  if (/signature/i.test(message)) {
    return 'The downloaded update failed signature verification and was rejected.';
  }
  return message || 'The update could not be installed.';
}

async function discardPendingUpdate(): Promise<void> {
  const stale = pendingUpdate;
  pendingUpdate = null;
  if (stale) {
    await stale.close().catch(() => {});
  }
}

/**
 * Asks GitHub Releases for the newest signed build.
 *
 * The updater plugin already filters by target/version, but the result is run
 * through the local semver matcher as an explicit second gate so a malformed
 * or mis-tagged release can never downgrade an install. Failures are recorded
 * in the state instead of thrown, so the UI can show them.
 */
export async function checkForAppUpdate(options: { manual?: boolean } = {}): Promise<void> {
  const manual = options.manual ?? false;

  if (!isTauriDesktop()) {
    return;
  }
  if (state.status === 'downloading' || state.status === 'installing') {
    return;
  }
  if (inFlight) {
    return inFlight;
  }
  if (!manual && (state.status === 'available' || state.status === 'current')) {
    return;
  }

  inFlight = (async () => {
    setState({ status: 'checking', error: null, manual });
    try {
      const currentVersion = await getVersion();
      await discardPendingUpdate();

      const update = await check({ timeout: 20_000 });

      if (!update) {
        setState({
          status: 'current',
          currentVersion,
          latestVersion: null,
          notes: null,
          error: null,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      if (!isNewerVersion(update.version, currentVersion)) {
        await update.close().catch(() => {});
        setState({
          status: 'current',
          currentVersion,
          latestVersion: update.version,
          notes: update.body?.trim() || null,
          error: null,
          lastCheckedAt: Date.now(),
        });
        return;
      }

      pendingUpdate = update;
      setState({
        status: 'available',
        currentVersion,
        latestVersion: update.version,
        notes: update.body?.trim() || null,
        downloadedBytes: 0,
        totalBytes: null,
        error: null,
        lastCheckedAt: Date.now(),
      });
    } catch (error) {
      console.warn('[updater] update check failed:', error);
      const currentVersion = state.currentVersion || (await getVersion().catch(() => ''));
      setState({
        status: 'error',
        currentVersion,
        error: describeError(error),
        lastCheckedAt: Date.now(),
      });
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/**
 * Downloads the pending update with live progress, then hands it to the NSIS
 * installer. On Windows the installer replaces the app in place and relaunches
 * it, which ends this process — so anything after `install()` is unreachable.
 */
export async function installAppUpdate(): Promise<void> {
  if (state.status === 'downloading' || state.status === 'installing') {
    return;
  }

  // A previous attempt may have failed and dropped its handle: re-check first.
  if (!pendingUpdate) {
    await checkForAppUpdate({ manual: true });
  }

  const update = pendingUpdate;
  if (!update) {
    return;
  }

  let downloaded = 0;
  setState({
    status: 'downloading',
    downloadedBytes: 0,
    totalBytes: null,
    error: null,
    manual: true,
  });

  try {
    await update.download((event) => {
      if (event.event === 'Started') {
        downloaded = 0;
        setState({
          downloadedBytes: 0,
          totalBytes: event.data.contentLength ?? null,
        });
      } else if (event.event === 'Progress') {
        downloaded += event.data.chunkLength;
        setState({ downloadedBytes: downloaded });
      } else if (event.event === 'Finished') {
        setState({ downloadedBytes: downloaded });
      }
    });

    setState({ status: 'installing' });
    await update.install();
  } catch (error) {
    console.warn('[updater] update install failed:', error);
    await discardPendingUpdate();
    setState({ status: 'error', error: describeError(error), manual: true });
  }
}

/**
 * Opens the releases page in the user's default browser.
 *
 * Used as the manual fallback when an in-place install cannot complete (for
 * example when an antivirus blocks the downloaded installer). Falls back to
 * `window.open` in a plain browser preview, where the opener IPC is absent.
 */
export async function openReleasesPage(): Promise<void> {
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(RELEASES_URL);
  } catch (error) {
    console.warn('[updater] could not open the releases page:', error);
    if (typeof window !== 'undefined') {
      window.open(RELEASES_URL, '_blank', 'noopener');
    }
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export function downloadProgressPercent(next: UpdaterState): number | null {
  if (!next.totalBytes || next.totalBytes <= 0) return null;
  return Math.min(100, Math.round((next.downloadedBytes / next.totalBytes) * 100));
}
