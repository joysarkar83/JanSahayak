/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#F3F2EE',
        surface: '#FFFFFF',
        ink: '#0E0E0E',
        muted: '#8B8B86',
        border: '#E4E2DB',
        accent: '#FF5B2E',
        success: '#16A34A',
        danger: '#DC2626'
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
        card: '20px',
        pill: '999px'
      },
      boxShadow: {
        card: '0 1px 2px rgba(14, 14, 14, 0.04), 0 12px 32px rgba(14, 14, 14, 0.06)'
      }
    }
  },
  plugins: []
};
