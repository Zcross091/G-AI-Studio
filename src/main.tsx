import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { isTauriDesktop } from './lib/tauri.ts';
import { PublicWebsite } from './website/PublicWebsite.tsx';
import './index.css';

const DesktopApp = lazy(() => import('./App.tsx'));
const isDesktop = isTauriDesktop();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isDesktop ? (
        <Suspense fallback={<div className="h-screen w-screen bg-[#0B0D11]" />}>
          <DesktopApp />
        </Suspense>
      ) : (
        <PublicWebsite />
      )}
    </ErrorBoundary>
  </StrictMode>,
);
