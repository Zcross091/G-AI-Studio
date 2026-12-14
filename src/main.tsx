import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { isTauriDesktop } from './lib/tauri.ts';
import { PublicWebsite } from './website/PublicWebsite.tsx';
import './index.css';

// Vite inlines VITE_GAI_WEB_ONLY at build time (set to "true" in the GitHub
// Pages workflow). When building the static public site, this branch folds to
// a constant and Rollup drops the whole else-path — including the dynamic
// import of the desktop workbench — so the public artifact ships only
// PublicWebsite + the Three.js canvas, with none of the Tauri/Rust IPC code.
// The desktop build (Tauri's beforeBuildCommand) leaves the flag unset, so it
// still bundles the full workbench exactly as before.
const webOnly = import.meta.env.VITE_GAI_WEB_ONLY === 'true';

// Evict any legacy StudioDesk PWA service workers & caches on public web visits.
if (
  typeof window !== 'undefined' &&
  !('__TAURI_INTERNALS__' in window) &&
  'serviceWorker' in navigator
) {
  void navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      if (regs.length === 0) return;
      await Promise.all(regs.map((r) => r.unregister()));
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    })
    .catch(() => {});
}

const DesktopApp = webOnly ? null : lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {DesktopApp ? (
        <Suspense fallback={<div className="h-screen w-screen bg-[#0B0D11]" />}>
          {isTauriDesktop() ? <DesktopApp /> : <PublicWebsite />}
        </Suspense>
      ) : (
        <PublicWebsite />
      )}
    </ErrorBoundary>
  </StrictMode>
);
