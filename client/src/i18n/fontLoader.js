/**
 * Dynamic font loader for JanSahayak.
 * Imports only the CSS for the selected script's @fontsource package,
 * sets <html lang dir>, and updates the --font-script CSS variable.
 */

import { getLanguageConfig } from './languages.js';

// Map script → font CSS import function (lazy, Vite dynamic import)
const FONT_IMPORTERS = {
  Devanagari: () => import('@fontsource/noto-sans-devanagari/400.css').then(() =>
    import('@fontsource/noto-sans-devanagari/700.css')),
  'Bengali-Assamese': () => import('@fontsource/noto-sans-bengali/400.css').then(() =>
    import('@fontsource/noto-sans-bengali/700.css')),
  Gujarati: () => import('@fontsource/noto-sans-gujarati/400.css').then(() =>
    import('@fontsource/noto-sans-gujarati/700.css')),
  Gurmukhi: () => import('@fontsource/noto-sans-gurmukhi/400.css').then(() =>
    import('@fontsource/noto-sans-gurmukhi/700.css')),
  Kannada: () => import('@fontsource/noto-sans-kannada/400.css').then(() =>
    import('@fontsource/noto-sans-kannada/700.css')),
  Malayalam: () => import('@fontsource/noto-sans-malayalam/400.css').then(() =>
    import('@fontsource/noto-sans-malayalam/700.css')),
  Meitei: () => import('@fontsource/noto-sans-meetei-mayek/400.css'),
  Odia: () => import('@fontsource/noto-sans-oriya/400.css').then(() =>
    import('@fontsource/noto-sans-oriya/700.css')),
  'Ol Chiki': () => import('@fontsource/noto-sans-ol-chiki/400.css'),
  'Perso-Arabic': () => import('@fontsource/noto-nastaliq-urdu/400.css').then(() =>
    import('@fontsource/noto-nastaliq-urdu/700.css')),
  Telugu: () => import('@fontsource/noto-sans-telugu/400.css').then(() =>
    import('@fontsource/noto-sans-telugu/700.css')),
  Tamil: () => import('@fontsource/noto-sans-tamil/400.css').then(() =>
    import('@fontsource/noto-sans-tamil/700.css')),
};

// Script → CSS font-family name
const SCRIPT_FONT_FAMILY = {
  Devanagari: '"Noto Sans Devanagari"',
  'Bengali-Assamese': '"Noto Sans Bengali"',
  Gujarati: '"Noto Sans Gujarati"',
  Gurmukhi: '"Noto Sans Gurmukhi"',
  Kannada: '"Noto Sans Kannada"',
  Malayalam: '"Noto Sans Malayalam"',
  Meitei: '"Noto Sans Meetei Mayek"',
  Odia: '"Noto Sans Oriya"',
  'Ol Chiki': '"Noto Sans Ol Chiki"',
  'Perso-Arabic': '"Noto Nastaliq Urdu"',
  Telugu: '"Noto Sans Telugu"',
  Tamil: '"Noto Sans Tamil"',
  Latin: '"Inter"',
};

const loadedScripts = new Set();

/**
 * Call this whenever the user's language changes.
 * Returns a promise that resolves once the font CSS is loaded.
 */
export async function applyLanguage(langCode) {
  const config = getLanguageConfig(langCode);
  if (!config) return;

  // Update <html lang dir>
  const html = document.documentElement;
  html.setAttribute('lang', langCode);
  html.setAttribute('dir', config.dir);

  // Update --font-script CSS variable
  const fontFamily = SCRIPT_FONT_FAMILY[config.script] || '"Inter"';
  html.style.setProperty('--font-script', fontFamily);

  // Dynamically import the font CSS (once per script)
  const { script } = config;
  if (script !== 'Latin' && !loadedScripts.has(script)) {
    const importer = FONT_IMPORTERS[script];
    if (importer) {
      try {
        await importer();
        loadedScripts.add(script);
      } catch (e) {
        console.warn(`[fontLoader] Could not load font for script "${script}":`, e);
      }
    }
  }
}
