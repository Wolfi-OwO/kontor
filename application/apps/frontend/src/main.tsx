import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App.tsx';
import { DEMO } from './api.ts';
import './styles.css';
import { installTooltips } from './tooltip.ts';

installTooltips();

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter basename={DEMO ? '/demo' : undefined}><App /></BrowserRouter></StrictMode>);
