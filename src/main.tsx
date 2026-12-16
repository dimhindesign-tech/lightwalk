import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './styles.css';

// Service worker: prompt-style updates so a reload never interrupts a recording.
const update = registerSW({
  onNeedRefresh() { if (confirm('A new version of Lightwalk is ready. Reload now?')) update(true); },
});

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
