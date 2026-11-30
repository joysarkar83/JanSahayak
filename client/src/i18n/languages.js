/**
 * JanSahayak language registry – single source of truth for all 14 UI languages.
 * Server mirror lives at server/i18n/languages.js (kept in sync manually).
 */
const LANGUAGES = [
  {
    code: 'en',
    englishName: 'English',
    nativeName: 'English',
    script: 'Latin',
    fontPackage: null,
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'en-IN'
  },
  {
    code: 'hinglish',
    englishName: 'Hinglish',
    nativeName: 'Hinglish',
    script: 'Latin',
    fontPackage: null,
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'hi-IN'
  },
  {
    code: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    script: 'Devanagari',
    fontPackage: '@fontsource/noto-sans-devanagari',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'hi-IN'
  },
  {
    code: 'mr',
    englishName: 'Marathi',
    nativeName: 'मराठी',
    script: 'Devanagari',
    fontPackage: '@fontsource/noto-sans-devanagari',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'mr-IN'
  },
  {
    code: 'hne',
    englishName: 'Chhattisgarhi',
    nativeName: 'छत्तीसगढ़ी',
    script: 'Devanagari',
    fontPackage: '@fontsource/noto-sans-devanagari',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'hi-IN'
  },
  {
    code: 'bn',
    englishName: 'Bengali',
    nativeName: 'বাংলা',
    script: 'Bengali-Assamese',
    fontPackage: '@fontsource/noto-sans-bengali',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'bn-IN'
  },
  {
    code: 'as',
    englishName: 'Assamese',
    nativeName: 'অসমীয়া',
    script: 'Bengali-Assamese',
    fontPackage: '@fontsource/noto-sans-bengali',
    dir: 'ltr',
    ttsProvider: 'browser',
    ttsCode: 'as-IN'
  },
  {
    code: 'gu',
    englishName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    script: 'Gujarati',
    fontPackage: '@fontsource/noto-sans-gujarati',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'gu-IN'
  },
  {
    code: 'pa',
    englishName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    script: 'Gurmukhi',
    fontPackage: '@fontsource/noto-sans-gurmukhi',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'pa-IN'
  },
  {
    code: 'kn',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    script: 'Kannada',
    fontPackage: '@fontsource/noto-sans-kannada',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'kn-IN'
  },
  {
    code: 'ml',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    script: 'Malayalam',
    fontPackage: '@fontsource/noto-sans-malayalam',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'ml-IN'
  },
  {
    code: 'mni',
    englishName: 'Manipuri',
    nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ',
    script: 'Meitei',
    fontPackage: '@fontsource/noto-sans-meetei-mayek',
    dir: 'ltr',
    ttsProvider: 'browser',
    ttsCode: 'mni-IN'
  },
  {
    code: 'or',
    englishName: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    script: 'Odia',
    fontPackage: '@fontsource/noto-sans-oriya',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'or-IN'
  },
  {
    code: 'sat',
    englishName: 'Santali',
    nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ',
    script: 'Ol Chiki',
    fontPackage: '@fontsource/noto-sans-ol-chiki',
    dir: 'ltr',
    ttsProvider: 'browser',
    ttsCode: 'sat-IN'
  },
  {
    code: 'ur',
    englishName: 'Urdu',
    nativeName: 'اردو',
    script: 'Perso-Arabic',
    fontPackage: '@fontsource/noto-nastaliq-urdu',
    dir: 'rtl',
    ttsProvider: 'browser',
    ttsCode: 'ur-IN'
  },
  {
    code: 'te',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    script: 'Telugu',
    fontPackage: '@fontsource/noto-sans-telugu',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'te-IN'
  },
  {
    code: 'ta',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    script: 'Tamil',
    fontPackage: '@fontsource/noto-sans-tamil',
    dir: 'ltr',
    ttsProvider: 'sarvam',
    ttsCode: 'ta-IN'
  }
];

/** Map for O(1) lookup */
const LANGUAGE_MAP = new Map(LANGUAGES.map((l) => [l.code, l]));

export { LANGUAGES };

export function getLanguageConfig(code) {
  return LANGUAGE_MAP.get(code) || LANGUAGE_MAP.get('hinglish');
}

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

export default LANGUAGES;
