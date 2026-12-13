import { useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import ContributingPage from './pages/ContributingPage.tsx';
import LicensePage from './pages/LicensePage.tsx';
import PrivacyPage from './pages/PrivacyPage.tsx';
import SecurityPage from './pages/SecurityPage.tsx';
import TermsPage from './pages/TermsPage.tsx';
import './index.css';

// Legal/info pages use hash routes (#/terms, #/privacy, ...) so the same
// build works on the web, as an installed PWA, and inside the Electron
// desktop shell, none of which need server-side rewrite rules for them.
const ROUTES: Record<string, { title: string; Page: ComponentType }> = {
  '#/terms': { title: 'Terms of Service — G AI Studio', Page: TermsPage },
  '#/privacy': { title: 'Privacy Policy — G AI Studio', Page: PrivacyPage },
  '#/security': { title: 'Security — G AI Studio', Page: SecurityPage },
  '#/contributing': { title: 'Contributing — G AI Studio', Page: ContributingPage },
  '#/license': { title: 'License — G AI Studio', Page: LicensePage },
};

const HOME_TITLE = document.title;

function Root() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const route = ROUTES[hash];

  useEffect(() => {
    document.title = route ? route.title : HOME_TITLE;
    if (route) {
      window.scrollTo({ top: 0 });
    }
  }, [route]);

  if (route) {
    const Page = route.Page;
    return <Page />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Root />
  </ErrorBoundary>,
);
