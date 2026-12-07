import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import 'katex/dist/katex.min.css';
import './index.css';
import { initFirebaseWithConfig } from './lib/firebase';
import { safeApiFetch } from './lib/api';

async function bootstrap() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const res = await safeApiFetch('/api/firebase-config', { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res && res.ok) {
      const config = await res.json();
      if (config && config.apiKey) {
        await initFirebaseWithConfig(config);
      }
    }
  } catch (err) {
    console.warn("[Firebase] Failed to fetch runtime Firebase config, falling back to static defaults:", err);
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  // Register PWA Service Worker for offline support & immediate deployment updates
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
        reg.update().catch(() => {});
      }).catch((err) => {
        console.warn('[PWA] ServiceWorker registration failed:', err);
      });
    });
  }
}

bootstrap();

