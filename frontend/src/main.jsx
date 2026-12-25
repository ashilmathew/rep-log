import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './styles.css';
import App from './App.jsx';

// Your PythonAnywhere API address (set VITE_API_URL in Netlify). Users can also type it in Plan → Sync.
// On the app's own websites the server is reached through the site itself (Netlify forwards /api and /models),
// so internet providers that block pythonanywhere.com can't cut the app off.
const DIRECT_API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const PROXIED = /(^|\.)heyyyyy\.in$|^mytrackere\.netlify\.app$/.test(location.hostname);
window.REPLOG_API = PROXIED && DIRECT_API ? location.origin : DIRECT_API;
// Two routes to the same server: through this site, or straight to PythonAnywhere. Some networks can't use
// one or the other (a provider blocking pythonanywhere.com, or Netlify's nearby servers failing to reach it),
// so check both at startup and use whichever answers first. apiFetch also switches route if a call fails.
window.REPLOG_ROUTES = PROXIED && DIRECT_API ? [location.origin, DIRECT_API] : [];
window.replogBase = () => window.REPLOG_BEST || window.REPLOG_API;
window.replogSetBest = (b) => { window.REPLOG_BEST = b; try { sessionStorage.setItem('replog.route', b); } catch { /* ignore */ } };
try { const b = sessionStorage.getItem('replog.route'); if (b && window.REPLOG_ROUTES.includes(b)) window.REPLOG_BEST = b; } catch { /* ignore */ }
if (window.REPLOG_ROUTES.length && typeof Promise.any === 'function') {
  const probe = (b) => {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 15000);
    return fetch(b + '/api/health', { cache: 'no-store', signal: ac.signal }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return b; });
  };
  Promise.any(window.REPLOG_ROUTES.map(probe)).then((b) => window.replogSetBest(b)).catch(() => {});
}
// Saved sign-ins still point at the old address: move them over.
if (PROXIED && DIRECT_API) {
  try {
    const a = JSON.parse(localStorage.getItem('gymlog.account') || 'null');
    if (a && (a.url || '').replace(/\/$/, '') === DIRECT_API) { a.url = location.origin; localStorage.setItem('gymlog.account', JSON.stringify(a)); }
  } catch { /* ignore */ }
}

// Apply the saved theme before the first paint.
try { const d = JSON.parse(localStorage.getItem('gymlog.device') || '{}'); if (d.theme === 'light') document.documentElement.dataset.theme = 'light'; if (d.big) document.documentElement.classList.add('big'); } catch { /* ignore */ }

createRoot(document.getElementById('root')).render(<App />);

// Offline support, "Add to Home Screen" and update prompts (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const announce = (w) => { window.__replogWaiting = w; window.dispatchEvent(new Event('replog:update')); };
      if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) announce(w); });
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (window.__replogUpdating) { window.__replogUpdating = false; location.reload(); } });
    } catch { /* offline support unavailable */ }
  });
}
