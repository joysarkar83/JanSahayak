import React from 'react';
import ReactDOM from 'react-dom/client';
// Always load Latin/Devanagari fonts statically (most common scripts)
import '@fontsource/doto/700.css';
import '@fontsource/dotgothic16/400.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/500.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import App from './App.jsx';
import './index.css';

// Pre-apply language from saved user preference (before first render)
try {
  const saved = localStorage.getItem('js_user');
  if (saved) {
    const userData = JSON.parse(saved);
    const lang = userData?.language;
    if (lang) {
      // Apply language immediately (non-blocking)
      import('./i18n/fontLoader.js').then(({ applyLanguage }) => applyLanguage(lang));
    }
  }
} catch {}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
