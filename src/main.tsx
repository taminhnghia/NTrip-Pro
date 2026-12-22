import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Register static-only Service Worker safely (prod or localhost HTTPS/HTTP)
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (import.meta.env.PROD || window.location.hostname === 'localhost')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal in sandboxed previews
    });
  });
}
