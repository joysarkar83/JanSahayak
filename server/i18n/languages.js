/**
 * Server-side language registry mirror for JanSahayak.
 * Keep in sync with client/src/i18n/languages.js.
 */
const LANGUAGES = [
  { code: 'en', englishName: 'English', nativeName: 'English', script: 'Latin', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'en-IN' },
  { code: 'hinglish', englishName: 'Hinglish', nativeName: 'Hinglish', script: 'Latin', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'hi-IN' },
  { code: 'hi', englishName: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'hi-IN' },
  { code: 'mr', englishName: 'Marathi', nativeName: 'मराठी', script: 'Devanagari', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'mr-IN' },
  { code: 'hne', englishName: 'Chhattisgarhi', nativeName: 'छत्तीसगढ़ी', script: 'Devanagari', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'hi-IN' },
  { code: 'bn', englishName: 'Bengali', nativeName: 'বাংলা', script: 'Bengali-Assamese', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'bn-IN' },
  { code: 'as', englishName: 'Assamese', nativeName: 'অসমীয়া', script: 'Bengali-Assamese', dir: 'ltr', ttsProvider: 'browser', ttsCode: 'as-IN' },
  { code: 'gu', englishName: 'Gujarati', nativeName: 'ગુજરાતી', script: 'Gujarati', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'gu-IN' },
  { code: 'pa', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'pa-IN' },
  { code: 'kn', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'kn-IN' },
  { code: 'ml', englishName: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'ml-IN' },
  { code: 'mni', englishName: 'Manipuri', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ', script: 'Meitei', dir: 'ltr', ttsProvider: 'browser', ttsCode: 'mni-IN' },
  { code: 'or', englishName: 'Odia', nativeName: 'ଓଡ଼ିଆ', script: 'Odia', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'or-IN' },
  { code: 'sat', englishName: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', dir: 'ltr', ttsProvider: 'browser', ttsCode: 'sat-IN' },
  { code: 'ur', englishName: 'Urdu', nativeName: 'اردو', script: 'Perso-Arabic', dir: 'rtl', ttsProvider: 'browser', ttsCode: 'ur-IN' },
  { code: 'te', englishName: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'te-IN' },
  { code: 'ta', englishName: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil', dir: 'ltr', ttsProvider: 'sarvam', ttsCode: 'ta-IN' }
];

const LANGUAGE_MAP = new Map(LANGUAGES.map((l) => [l.code, l]));
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

export function getLanguageConfig(code) {
  return LANGUAGE_MAP.get(code) || LANGUAGE_MAP.get('hinglish');
}

export { LANGUAGES };
export default LANGUAGES;
