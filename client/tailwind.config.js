/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--c-bg) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        panel: 'rgb(var(--c-panel) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        border: 'rgb(var(--c-border) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        success: 'rgb(var(--c-success) / <alpha-value>)',
        danger: 'rgb(var(--c-danger) / <alpha-value>)'
      },
      fontFamily: {
        // Doto stays for Latin display only
        display: ['"Doto"', '"DotGothic16"', '"Noto Sans Devanagari"', 'sans-serif'],
        // Inter for body; script font injected via --font-script CSS var
        sans: [
          '"Inter"',
          '"Noto Sans Devanagari"',
          '"Noto Sans Bengali"',
          '"Noto Sans Gujarati"',
          '"Noto Sans Gurmukhi"',
          '"Noto Sans Kannada"',
          '"Noto Sans Malayalam"',
          '"Noto Sans Telugu"',
          '"Noto Sans Tamil"',
          'system-ui',
          'sans-serif'
        ],
        // Dynamic script font (set via CSS var by fontLoader.js)
        script: ['var(--font-script)', '"Inter"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif']
      },
      borderRadius: {
        card: '24px',
        pill: '999px'
      },
      boxShadow: {
        card: 'var(--shadow-card)'
      }
    }
  },
  plugins: []
};
