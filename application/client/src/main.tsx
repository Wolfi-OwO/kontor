import { Fragment, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.tsx';
import { DEMO } from './api.ts';
import './styles.css';
import { installTooltips } from './tooltip.ts';
import { useLocale } from './i18n.ts';

installTooltips();

// Keyed by language, so switching it remounts the tree and every t() call renders again in the new language.
function Root() { const locale = useLocale(); return <Fragment key={locale}><App /></Fragment>; }

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter basename={DEMO ? '/demo' : undefined}><Root /></BrowserRouter></StrictMode>);

// The installable, offline-capable shell. Only in a build: in development a cache would hide edits.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});
