import { callLLMJson } from './llm.js';
import { filterAndScoreSchemes, fuzzyMatchScheme } from './schemeMatcher.js';

export const STAGES = [
  'greeting',
  'ask_known',
  'discovery',
  'choose_scheme',
  'confirm_prefill',
  'slot_filling',
  'confirm_risky',
  'read_back',
  'done'
];

export const RISKY_FIELDS = new Set(['name', 'annual_income', 'land_acres', 'bank_account', 'ifsc']);

export const CORE_PROFILE_KEYS = new Set([
  'name',
  'age',
  'gender',
  'state',
  'district',
  'occupation',
  'annual_income',
  'land_acres',
  'category'
]);

const YES_PHRASES = new Set([
  'haan',
  'ha',
  'han',
  'ji',
  'haan ji',
  'ha ji',
  'haan sahi hai',
  'ha sahi hai',
  'ji sahi hai',
  'haan theek hai',
  'yes',
  'yes correct',
  'yeah',
  'yep',
  'ok',
  'okay',
  'sahi',
  'sahi hai',
  'theek',
  'theek hai',
  'thik',
  'thik hai',
  'bilkul',
  'correct',
  'right',
  'हाँ',
  'हां',
  'जी',
  'जी हाँ',
  'जी हां',
  'हाँ सही है',
  'सही',
  'सही है',
  'ठीक',
  'ठीक है',
  'बिल्कुल'
]);

const NO_PHRASES = new Set([
  'nahi',
  'na',
  'nhi',
  'no',
  'nope',
  'galat',
  'galat hai',
  'wrong',
  'नहीं',
  'ना',
  'गलत',
  'गलत है'
]);

const ORDINAL_TOKENS = new Map([
  ['pehla', 1],
  ['pahla', 1],
  ['pehle', 1],
  ['first', 1],
  ['1', 1],
  ['1st', 1],
  ['१', 1],
  ['एक', 1],
  ['पहला', 1],
  ['पहली', 1],
  ['dusra', 2],
  ['doosra', 2],
  ['dusre', 2],
  ['second', 2],
  ['2', 2],
  ['2nd', 2],
  ['२', 2],
  ['दूसरा', 2],
  ['दूसरी', 2],
  ['teesra', 3],
  ['tisra', 3],
  ['teesre', 3],
  ['third', 3],
  ['3', 3],
  ['3rd', 3],
  ['३', 3],
  ['तीसरा', 3],
  ['तीसरी', 3],
  ['chautha', 4],
  ['chauthe', 4],
  ['fourth', 4],
  ['4', 4],
  ['4th', 4],
  ['४', 4],
  ['चौथा', 4],
  ['चौथी', 4],
  ['paanchva', 5],
  ['panchva', 5],
  ['panchwa', 5],
  ['paanchwa', 5],
  ['fifth', 5],
  ['5', 5],
  ['5th', 5],
  ['५', 5],
  ['पांचवा', 5],
  ['पाँचवा', 5],
  ['पांचवां', 5],
  ['पाँचवां', 5]
]);

const DRAFT_PATTERNS = [
  /\bdraft\s*banao\b/i,
  /\bform\s*banao\b/i,
  /\bsave\s*draft\b/i,
  /\bcreate\s*draft\b/i,
  /ड्राफ्ट\s*बनाओ/,
  /ड्राफ्ट\s*सेव/,
  /फॉर्म\s*बनाओ/,
  /^draft$/i,
  /^ड्राफ्ट$/
];

const SKIP_PATTERNS = [
  /\bpata\s*nahi\b/i,
  /\bnahi\s*pata\b/i,
  /\bmaloom\s*nahi\b/i,
  /\bnahi\s*maloom\b/i,
  /\bskip\b/i,
  /\bbaad\s*mein\b/i,
  /\bchhodo\b/i,
  /\bdon'?t\s*know\b/i,
  /\bnot\s*sure\b/i,
  /पता\s*नहीं/,
  /नहीं\s*पता/,
  /मालूम\s*नहीं/,
  /बाद\s*में/,
  /छोड़ो/
];

const CORRECTION_PATTERNS = [
  /\bbadal\s*do\b/i,
  /\bbadalna\s*hai\b/i,
  /\bkar\s*do\b/i,
  /\bactually\b/i,
  /\bchange\b/i,
  /\bupdate\b/i,
  /\bcorrect\b/i,
  /बदल\s*दो/,
  /बदलना\s*है/,
  /कर\s*दो/,
  /सुधारो/
];

const KNOW_SCHEME_PATTERNS = [
  /\byojana\s*pata\s*hai\b/i,
  /\bscheme\s*pata\s*hai\b/i,
  /\bpata\s*hai\b/i,
  /\bi\s*know\s*(the\s*)?(scheme|yojana)\b/i,
  /योजना\s*पता\s*है/,
  /^पता\s*है$/
];

const REPEAT_PATTERNS = [
  /^(dobara|dubara|phir se|fir se|repeat|say again|once more)(\s+(bolo|boliye|batao|bataiye|kaho))?$/i,
  /^(फिर\s*से|दोबारा|दुबारा)(\s*(बोलो|बोलिए|बताओ|बताइए))?$/
];

const PAUSE_PATTERNS = [
  /^(ruko|rukiye|pause|wait|hold on|stop listening)$/i,
  /^(रुको|रुकिए|ठहरो)$/
];

const GREETING_META_PATTERNS = [
  /^(namaste|namaskar|hello|hi|hey|pranam)$/i,
  /^(नमस्ते|नमस्कार|प्रणाम)$/
];

const THANKS_META_PATTERNS = [
  /^(dhanyawad|dhanyavaad|shukriya|thanks|thank you)$/i,
  /^(धन्यवाद|शुक्रिया)$/
];

const CONVERSATION_PATTERNS = [
  /\b(how are you|who are you|what is my|tell me about|what do you know about me|what can you do|how's it going|good morning|good afternoon|good evening|kaise ho|kya haal|aap kaun|tum kaun|kaun ho|mera naam kya|meri umar kya|madad chahiye|help me|talk to me)\b/i,
  /(कैसे हो|कैसे हैं|क्या हाल|आप कौन|तुम कौन|क्या कर सकते|मेरा नाम क्या|मेरी जानकारी)/
];

const QA_PATTERNS = [
  /\b(kya hai|kya hota|what is|documents?|dastavez|kagaz|kagaj|eligibility|patrata|age limit|max income|portal|website|kitna|kitni|benefit|deadline|last date)\b/i,
  /(क्या है|क्या होता|दस्तावेज़|कागज़|पात्रता|कितना|कितनी|पोर्टल|वेबसाइट|अंतिम तिथि)/
];

const DEVANAGARI_SCHEME_ALIASES = [
  ['पीएम किसान', 'pm-kisan'],
  ['किसान सम्मान', 'pm-kisan'],
  ['महतारी वंदन', 'mahtari-vandan'],
  ['महतारी बंदन', 'mahtari-vandan'],
  ['आयुष्मान', 'pm-jay'],
  ['आवास योजना', 'pmay-g'],
  ['सुकन्या समृद्धि', 'sukanya-samriddhi'],
  ['मुद्रा', 'pm-mudra'],
  ['छात्रवृत्ति', 'post-matric-scholarship'],
  ['स्कॉलरशिप', 'post-matric-scholarship'],
  ['उज्ज्वला', 'pm-ujjwala'],
  ['अटल पेंशन', 'atal-pension'],
  ['विश्वकर्मा', 'pm-vishwakarma']
];

function cleanNormalized(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[।.,!?'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchDeterministicCommand(transcript) {
  const raw = String(transcript || '').trim();
  const clean = cleanNormalized(raw);

  if (!clean) {
    return { type: 'empty' };
  }

  if (DRAFT_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'create_draft' };
  }

  if (KNOW_SCHEME_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'know_scheme' };
  }

  if (REPEAT_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'repeat' };
  }

  if (PAUSE_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'pause' };
  }

  if (GREETING_META_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'greeting_meta' };
  }

  if (THANKS_META_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'thanks_meta' };
  }

  if (CONVERSATION_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'conversation_hint' };
  }

  if (SKIP_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'skip' };
  }

  if (YES_PHRASES.has(clean)) {
    return { type: 'yes' };
  }

  if (NO_PHRASES.has(clean)) {
    return { type: 'no' };
  }

  // Ordinal match ("pehla", "pehla wala", "dusra number", "पहला", "1", etc.)
  const words = clean.split(' ').filter((w) => w !== 'wala' && w !== 'wali' && w !== 'number' && w !== 'option' && w !== 'वाला');
  if (words.length <= 2) {
    for (const w of words) {
      if (ORDINAL_TOKENS.has(w)) {
        return { type: 'ordinal', index: ORDINAL_TOKENS.get(w) };
      }
    }
  }

  if (CORRECTION_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'correction_hint' };
  }

  if (QA_PATTERNS.some((rx) => rx.test(raw) || rx.test(clean))) {
    return { type: 'qa_hint' };
  }

  return { type: 'free_text' };
}

export function parseIndianNumberWords(text) {
  const s = cleanNormalized(text);
  if (!s) return null;

  // Direct digits (e.g. "60,000", "1.5", "80000")
  const digitMatch = String(text).replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  if (digitMatch) {
    const base = Number(digitMatch[1]);
    if (/\b(crore|karod|करोड़)\b/i.test(text)) return base * 10000000;
    if (/\b(lakh|lac|लाख)\b/i.test(text)) return base * 100000;
    if (/\b(hazaar|hazar|thousand|हजार|हज़ार)\b/i.test(text)) return base * 1000;
    return base;
  }

  const wordValues = {
    ek: 1,
    do: 2,
    teen: 3,
    char: 4,
    paanch: 5,
    panch: 5,
    chhah: 6,
    cheh: 6,
    saat: 7,
    aath: 8,
    nau: 9,
    das: 10,
    bees: 20,
    tees: 30,
    chalis: 40,
    pachaas: 50,
    pachas: 50,
    saath: 60,
    sath: 60,
    sattar: 70,
    assi: 80,
    nabbe: 90,
    dedh: 1.5,
    dhai: 2.5,
    'saadhe teen': 3.5,
    'sadhe teen': 3.5,
    'डेढ़': 1.5,
    'ढाई': 2.5,
    'साठ': 60,
    'पचास': 50,
    'अस्सी': 80
  };

  const sortedWords = Object.entries(wordValues).sort((a, b) => b[0].length - a[0].length);
  const tokens = s.split(/\s+/);
  for (const [word, val] of sortedWords) {
    const matched = word.includes(' ') ? s.includes(word) : tokens.includes(word);
    if (matched) {
      if (/\b(crore|karod|करोड़)\b/i.test(s)) return val * 10000000;
      if (/\b(lakh|lac|लाख)\b/i.test(s)) return val * 100000;
      if (/\b(hazaar|hazar|thousand|हजार|हज़ार)\b/i.test(s)) return val * 1000;
      return val;
    }
  }

  return null;
}

export function normalizeFieldToEnglish(key, rawValue) {
  if (rawValue === undefined || rawValue === null) return null;
  if (typeof rawValue === 'number') return rawValue;
  const s = String(rawValue).trim();
  if (!s) return null;
  const low = s.toLowerCase();

  if (key === 'gender') {
    if (/^(female|mahila|aurat|stree|ladki|f|महिला|स्त्री|औरत|பெண்|মহিলা|عورت|خاتون)$/i.test(low)) return 'female';
    if (/^(male|purush|mard|ladka|m|पुरुष|मर्द|लड़का|ஆண்|পুরুষ|مرد)$/i.test(low)) return 'male';
    if (/^(other|anya|अन्य|ترانسجینڈر)$/i.test(low)) return 'other';
  }
  if (key === 'house_type') {
    if (/(kutcha|kachcha|kaccha|कच्चा)/i.test(low)) return 'kutcha';
    if (/(pucca|pakka|pukka|पक्का)/i.test(low)) return 'pucca';
  }
  if (key === 'marital_status') {
    if (/(widow|vidhwa|विधवा)/i.test(low)) return 'widow';
    if (/(unmarried|single|avivahit|अविवाहित)/i.test(low)) return 'unmarried';
    if (/(married|vivahit|shadi|विवाहित)/i.test(low)) return 'married';
  }
  if (key === 'occupation') {
    if (/^(kisan|kheti|farmer|krishi|किसान|खेती|कृषक)$/i.test(low)) return 'farmer';
    if (/^(majdoor|mazdoor|labour|daily[- ]?wage|मजदूर|श्रमिक)$/i.test(low)) return 'daily-wage worker';
    if (/^(student|vidyarthi|chhatra|छात्र|छात्रा|विद्यार्थी)$/i.test(low)) return 'student';
    if (/^(darzi|tailor|दर्ज़ी|दर्जी)$/i.test(low)) return 'tailor';
    if (/^(badhai|carpenter|बढ़ई)$/i.test(low)) return 'carpenter';
    if (/^(lohar|blacksmith|लोहार)$/i.test(low)) return 'blacksmith';
    if (/^(kumhar|potter|कुम्हार)$/i.test(low)) return 'potter';
  }
  if (key === 'category') {
    if (/^(general|gen|samanya|सामान्य)$/i.test(low)) return 'General';
    if (/^(obc|अन्य पिछड़ा)$/i.test(low)) return 'OBC';
    if (/^(sc|अनुसूचित जाति)$/i.test(low)) return 'SC';
    if (/^(st|अनुसूचित जनजाति)$/i.test(low)) return 'ST';
    if (/^(ews)$/i.test(low)) return 'EWS';
  }
  return s;
}

function getProfileValue(profile = {}, key) {
  if (CORE_PROFILE_KEYS.has(key)) {
    const v = profile?.[key];
    return v !== undefined && v !== null && v !== '' ? v : null;
  }
  const v = profile?.extra?.[key];
  return v !== undefined && v !== null && v !== '' ? v : null;
}

function collectNonEmptyProfileKeys(profile = {}) {
  const keys = [];
  for (const k of CORE_PROFILE_KEYS) {
    if (getProfileValue(profile, k) !== null) keys.push(k);
  }
  if (profile?.extra && typeof profile.extra === 'object') {
    for (const [k, v] of Object.entries(profile.extra)) {
      if (v !== undefined && v !== null && v !== '') keys.push(k);
    }
  }
  return keys;
}

export function createInitialDialogueState(profile = {}) {
  const normalizedProfile = {
    name: profile?.name ?? null,
    age: profile?.age ?? null,
    gender: profile?.gender ?? null,
    state: profile?.state ?? null,
    district: profile?.district ?? null,
    occupation: profile?.occupation ?? null,
    annual_income: profile?.annual_income ?? null,
    land_acres: profile?.land_acres ?? null,
    category: profile?.category ?? null,
    extra: { ...(profile?.extra || {}) }
  };

  return {
    stage: 'greeting',
    profile: normalizedProfile,
    prefilledProfileKeys: collectNonEmptyProfileKeys(normalizedProfile),
    prefillConfirmQueue: [],
    selectedSchemeId: null,
    selectedScheme: null,
    matchedSchemes: [],
    draftId: null,
    draftFields: {},
    pendingFields: [],
    activeField: null,
    riskyQueue: [],
    failCount: 0,
    lastUpdatedField: null,
    lastResponse: null
  };
}

export function mergeProfileFields(currentProfile = {}, updates = {}) {
  const next = {
    name: currentProfile?.name ?? null,
    age: currentProfile?.age ?? null,
    gender: currentProfile?.gender ?? null,
    state: currentProfile?.state ?? null,
    district: currentProfile?.district ?? null,
    occupation: currentProfile?.occupation ?? null,
    annual_income: currentProfile?.annual_income ?? null,
    land_acres: currentProfile?.land_acres ?? null,
    category: currentProfile?.category ?? null,
    extra: { ...(currentProfile?.extra || {}) }
  };

  for (const [k, rawVal] of Object.entries(updates)) {
    const v = normalizeFieldToEnglish(k, rawVal);
    if (v === undefined || v === null || v === '') continue;
    if (CORE_PROFILE_KEYS.has(k)) {
      next[k] = v;
    } else {
      next.extra[k] = v;
    }
  }
  return next;
}

export function buildPrefilledDraftFields(scheme, profile = {}, existingFields = {}) {
  const fields = {};
  for (const key of scheme.requiredFields) {
    if (existingFields[key] !== undefined && existingFields[key] !== null && existingFields[key] !== '') {
      fields[key] = existingFields[key];
    } else if (profile[key] !== undefined && profile[key] !== null && profile[key] !== '') {
      fields[key] = profile[key];
    } else if (profile.extra?.[key] !== undefined && profile.extra[key] !== null && profile.extra[key] !== '') {
      fields[key] = profile.extra[key];
    } else {
      fields[key] = null;
    }
  }
  return fields;
}

export function getNextMissingField(scheme, draftFields = {}, pendingFields = []) {
  if (!scheme) return null;
  for (const key of scheme.requiredFields) {
    const val = draftFields?.[key];
    const isFilled = val !== undefined && val !== null && val !== '';
    if (!isFilled && !pendingFields.includes(key)) {
      return key;
    }
  }
  return null;
}

function buildProfileCard(scheme, draftFields, pendingFields) {
  if (!scheme) return null;
  return {
    schemeId: scheme.id,
    schemeName: scheme.name,
    portalUrl: scheme.portalUrl,
    requiredDocs: scheme.requiredDocs || [],
    fields: scheme.requiredFields.map((key) => ({
      key,
      value: draftFields?.[key] ?? null,
      pending: pendingFields.includes(key)
    }))
  };
}

function extractFlatFields(parsedFields = {}) {
  const out = {};
  for (const [k, rawV] of Object.entries(parsedFields)) {
    if (k === 'extra') continue;
    const v = normalizeFieldToEnglish(k, rawV);
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  }
  if (parsedFields.extra && typeof parsedFields.extra === 'object') {
    for (const [k, rawV] of Object.entries(parsedFields.extra)) {
      if (k === 'option_index') continue;
      const v = normalizeFieldToEnglish(k, rawV);
      if (v !== undefined && v !== null && v !== '') {
        out[k] = v;
      }
    }
  }
  return out;
}

function resolveSchemeFromText(text, schemes) {
  for (const [alias, id] of DEVANAGARI_SCHEME_ALIASES) {
    if (String(text).includes(alias)) {
      const found = schemes.find((s) => s.id === id);
      if (found) return { bestMatch: found, candidates: [found] };
    }
  }
  return fuzzyMatchScheme(text, schemes);
}

export async function defaultParseTranscript({ transcript, state, schemes }) {
  const schemeNames = schemes.map((s) => `${s.id}: ${s.name}`).join('\n');
  const systemPrompt = `You are the NLU parser for JanSahayak, a voice-first Indian government scheme assistant.
Users speak Hindi (Devanagari or Roman), Hinglish, English, or Chhattisgarhi (e.g. "mor naav", "raipur tir", "kheti kartho", "majdoori", "darzi").
Normalize Hinglish and Chhattisgarhi into clean standard values.
Parse Indian number words into exact numbers:
- "ek"=1, "do"=2, "dedh"=1.5, "dhai"=2.5, "saadhe teen"=3.5
- "hazaar"=1000 ("saath hazaar"=60000, "pachaas hazaar"=50000, "assi hazaar"=80000)
- "lakh"=100000 ("ek lakh"=100000, "dedh lakh"=150000, "dhai lakh"=250000)
- "crore"=10000000

Handle self-corrections and explicit corrections ("nahi", "actually", "badal do", "kar do"):
- If user corrects inside one sentence ("2 acre... nahi, 1.5 acre zameen hai"), keep only the final corrected value (land_acres: 1.5).
- If user says "Income 80,000 nahi 60,000 kar do", set intent="correction" and put ONLY annual_income: 60000 in fields (all other fields null).

Normalize canonical fields when present:
- gender: "male", "female", or "other"
- occupation: English lowercase ("farmer", "daily-wage worker", "student", "artisan", "tailor", "carpenter", "blacksmith", "potter", "shopkeeper", "business", "homemaker", etc.)
- state: full Indian state name in English (e.g. "Chhattisgarh" if Raipur/Bilaspur/Durg/CG/Chhattisgarhi)
- district: standard English district name (e.g. "Raipur")
- category: "General", "OBC", "SC", "ST", or "EWS"
- Core fields go in top-level fields: name, age, gender, state, district, occupation, annual_income, land_acres, category.
- Scheme-specific fields go inside fields.extra (aadhaar_last4, bank_account, ifsc, ration_card_number, family_members, house_type, guardian_name, birth_certificate_no, marital_status, husband_name, business_type, loan_amount, institution_name, course_name, pension_amount, nominee_name, trade_name).
- If activeField is provided and user answers directly for that field, map it to that field.
- ALWAYS translate/transliterate ALL extracted field values into English (Latin script / standard English terms) regardless of the user's input language or script (e.g. "रमेश" -> "Ramesh", "महिला" -> "female", "पुणे" -> "Pune", "कच्चा" -> "kutcha"), because stored profile & draft cards must be English-only.
- NEVER invent or guess values not stated by the user. Unmentioned fields MUST be null.

Available schemes:
${schemeNames}

Valid intent values:
"know_scheme", "dont_know_scheme", "select_scheme", "provide_info", "correction", "pick_option", "confirm_yes", "confirm_no", "skip_field", "create_draft", "qa", "conversation", "unclear"
- Use intent="qa" ONLY when the user asks an informational question about a government scheme (e.g. "PM-KISAN kya hai?", "documents kya lagte hain?") and put the asked scheme in scheme_query if named.
- Use intent="conversation" with confidence=0.95 for ANY intelligible general query, profile question ("what is my name/state/income?", "show my details"), friendly small talk, general knowledge, math, writing help, advice, or off-topic chat. ONLY use intent="unclear" with low confidence for empty noise or random gibberish syllables.

Return STRICT JSON:
{
  "fields": {
    "name": string|null,
    "age": number|null,
    "gender": string|null,
    "state": string|null,
    "district": string|null,
    "occupation": string|null,
    "annual_income": number|null,
    "land_acres": number|null,
    "category": string|null,
    "extra": {}
  },
  "intent": string,
  "scheme_query": string|null,
  "confidence": number
}`;

  const userPrompt = JSON.stringify({
    transcript,
    stage: state.stage,
    activeField: state.activeField,
    pendingConfirmField: state.riskyQueue?.[0]?.key || null,
    currentProfile: state.profile
  });

  return await callLLMJson({ systemPrompt, userPrompt });
}

function buildFallbackReason(scheme, matchedCriteria) {
  if (!matchedCriteria || matchedCriteria.length === 0) {
    return `${scheme.name} aapke liye ek upyukt sarkari yojana ho sakti hai.`;
  }
  const labels = {
    age: 'umar',
    annual_income: 'aay',
    gender: 'ling',
    state: 'rajya',
    occupation: 'vyavsay'
  };
  const parts = matchedCriteria.map((c) => labels[c] || c).join(', ');
  return `Aapki ${parts} ki jankari ${scheme.name} ki patrta se mel khati hai.`;
}

export async function defaultGenerateReasons({ profile, topMatches }) {
  if (!topMatches.length) return {};
  if (!process.env.LLM_API_KEY) return {};
  try {
    const llmResponse = await callLLMJson({
      systemPrompt:
        'You explain government scheme matches in simple conversational Hindi/Hinglish. Do NOT decide or change eligibility. For each provided scheme id, write ONE short sentence explaining why it fits the user profile based only on matchedCriteria. Return strict JSON: {"reasons": {"<scheme_id>": "<one line Hindi reason>"}}.',
      userPrompt: JSON.stringify({
        profile,
        matchedSchemes: topMatches.map((m) => ({
          id: m.scheme.id,
          name: m.scheme.name,
          matchedCriteria: m.matchedCriteria
        }))
      })
    });
    return llmResponse?.reasons && typeof llmResponse.reasons === 'object' ? llmResponse.reasons : {};
  } catch {
    return {};
  }
}

export async function processDialogueTurn({
  transcript,
  state: rawState,
  schemes = [],
  parseTranscript = defaultParseTranscript,
  generateReasons = defaultGenerateReasons
}) {
  const state = rawState
    ? {
        ...createInitialDialogueState(rawState.profile),
        ...rawState,
        profile: mergeProfileFields(rawState.profile || {}, {}),
        prefilledProfileKeys: Array.isArray(rawState.prefilledProfileKeys)
          ? [...rawState.prefilledProfileKeys]
          : [],
        prefillConfirmQueue: Array.isArray(rawState.prefillConfirmQueue)
          ? [...rawState.prefillConfirmQueue]
          : [],
        matchedSchemes: Array.isArray(rawState.matchedSchemes) ? [...rawState.matchedSchemes] : [],
        draftFields: { ...(rawState.draftFields || {}) },
        pendingFields: Array.isArray(rawState.pendingFields) ? [...rawState.pendingFields] : [],
        riskyQueue: Array.isArray(rawState.riskyQueue) ? [...rawState.riskyQueue] : [],
        lastUpdatedField: null
      }
    : createInitialDialogueState();

  const emptyUI = { cards: null, profileCard: null, quickReplies: null, confirm: null, prefillConfirm: null };

  const formatPrefillSummary = (items = []) =>
    items.map((it) => `${it.key.replace(/_/g, ' ')}: ${it.value}`).join(', ');

  const getPendingPromptSpec = () => {
    if (state.stage === 'confirm_prefill' && state.prefillConfirmQueue?.length > 0) {
      return {
        key: 'chat.confirmPrefill',
        params: {
          schemeName: state.selectedScheme?.name || '',
          summary: formatPrefillSummary(state.prefillConfirmQueue)
        }
      };
    }
    if (state.stage === 'confirm_risky' && state.riskyQueue?.[0]) {
      const item = state.riskyQueue[0];
      return {
        key: `chat.confirmRisky.${item.key}`,
        params: { key: item.key, value: item.value }
      };
    }
    if (state.selectedScheme && state.activeField) {
      return { key: `questions.${state.activeField}`, params: { field: state.activeField } };
    }
    if (state.stage === 'ask_known') return { key: 'chat.askSchemeName', params: {} };
    if (state.stage === 'discovery') return { key: 'chat.askUserDetails', params: {} };
    if (state.stage === 'choose_scheme') return { key: 'chat.selectCardPrompt', params: {} };
    if (state.stage === 'read_back') return { key: 'chat.readBackAsk', params: { schemeName: state.selectedScheme?.name || '' } };
    return { key: 'chat.initialPrompt', params: {} };
  };

  const makeResponse = (messageKey, params = {}, uiOverrides = {}, meta = {}) => {
    const ui = { ...emptyUI, ...uiOverrides };
    if (!meta.skipLastResponseSave) {
      state.lastResponse = {
        messageKey,
        params,
        ui: {
          quickReplies: ui.quickReplies || null,
          confirm: ui.confirm || null
        }
      };
    }
    return {
      messageKey,
      params,
      ui,
      meta,
      state
    };
  };

  const handleQaTurn = (schemeQuery) => {
    const queryStr = schemeQuery || transcript;
    const matchRes = resolveSchemeFromText(queryStr, schemes);
    const schemeObj = matchRes.bestMatch || state.selectedScheme || null;
    const pending = getPendingPromptSpec();

    if (!schemeObj) {
      return makeResponse(
        'chat.qaNoScheme',
        { nextPromptKey: pending.key, nextPromptParams: pending.params },
        {},
        {
          intent: 'qa',
          skipLastResponseSave: true,
          mustInclude: ['CSC'],
          facts: {
            note: 'No specific scheme identified. Suggest asking about a specific scheme or visiting nearest CSC.'
          },
          pendingQuestionKey: pending.key
        }
      );
    }

    const factParts = [];
    if (schemeObj.occupations?.length) factParts.push(`For ${schemeObj.occupations.slice(0, 3).join('/')}`);
    if (schemeObj.minAge || schemeObj.maxAge) {
      factParts.push(`Age ${schemeObj.minAge ?? 'any'}-${schemeObj.maxAge ?? 'any'}`);
    }
    if (schemeObj.maxIncome) factParts.push(`Max income Rs ${schemeObj.maxIncome}`);
    if (schemeObj.gender) factParts.push(`Gender: ${schemeObj.gender}`);
    if (schemeObj.states?.length) factParts.push(`States: ${schemeObj.states.join(', ')}`);
    if (schemeObj.requiredDocs?.length) factParts.push(`Docs: ${schemeObj.requiredDocs.slice(0, 3).join(', ')}`);
    const summary = factParts.length ? `${factParts.join('. ')}.` : `Portal: ${schemeObj.portalUrl}.`;

    const facts = {
      schemeId: schemeObj.id,
      name: schemeObj.name,
      minAge: schemeObj.minAge,
      maxAge: schemeObj.maxAge,
      maxIncome: schemeObj.maxIncome,
      gender: schemeObj.gender,
      occupations: schemeObj.occupations,
      states: schemeObj.states,
      requiredDocs: schemeObj.requiredDocs,
      portalUrl: schemeObj.portalUrl,
      benefitAmountsOrDeadlinesStored: false,
      fallbackIfMissing: 'If asked about payout amounts, dates, or deadlines not listed here, state they are not in this record and suggest official portal or nearest CSC.'
    };

    return makeResponse(
      'chat.qaSchemeInfo',
      {
        schemeName: schemeObj.name,
        summary,
        nextPromptKey: pending.key,
        nextPromptParams: pending.params
      },
      {},
      {
        intent: 'qa',
        skipLastResponseSave: true,
        mustInclude: [schemeObj.name.split(' ')[0]],
        facts,
        pendingQuestionKey: pending.key
      }
    );
  };

  const handleConversationTurn = () => {
    const pending = getPendingPromptSpec();
    return makeResponse(
      'chat.generalConversation',
      {
        nextPromptKey: pending.key,
        nextPromptParams: pending.params
      },
      {},
      {
        intent: 'conversation',
        skipLastResponseSave: true,
        pendingQuestionKey: pending.key,
        facts: {
          assistantName: 'Sahayak',
          mainGoal: 'Help Indian citizens discover eligibility and fill Indian government scheme forms',
          currentStage: state.stage,
          selectedScheme: state.selectedScheme?.name || null,
          pendingField: state.activeField || null,
          userProfile: state.profile || {},
          draftFields: state.draftFields || {},
          availableSchemes: schemes.map((s) => s.name)
        }
      }
    );
  };

  const advanceAfterUpdates = async () => {
    // 1. Check risky confirmation queue first
    if (state.riskyQueue.length > 0) {
      const nextRisky = state.riskyQueue[0];
      state.stage = 'confirm_risky';
      return makeResponse(
        `chat.confirmRisky.${nextRisky.key}`,
        { key: nextRisky.key, value: nextRisky.value },
        {
          confirm: {
            field: nextRisky.key,
            value: nextRisky.value
          }
        }
      );
    }

    // 2. If a scheme is selected -> continue slot-filling or read-back
    if (state.selectedScheme) {
      const nextField = getNextMissingField(state.selectedScheme, state.draftFields, state.pendingFields);
      if (!nextField) {
        state.stage = 'read_back';
        state.activeField = null;
        return makeResponse(
          'chat.readBackAsk',
          { schemeName: state.selectedScheme.name },
          {
            profileCard: buildProfileCard(state.selectedScheme, state.draftFields, state.pendingFields)
          }
        );
      }
      state.stage = 'slot_filling';
      state.activeField = nextField;
      state.failCount = 0;
      return makeResponse(`questions.${nextField}`, { field: nextField });
    }

    // 3. Discovery -> deterministic filtering & scoring
    const topMatches = filterAndScoreSchemes(state.profile, schemes);
    if (topMatches.length === 0) {
      state.stage = 'discovery';
      return makeResponse('chat.noMatchError');
    }

    const reasons = await generateReasons({ profile: state.profile, topMatches });
    const cards = topMatches.map((m) => ({
      scheme: m.scheme,
      score: m.score,
      matchedCriteria: m.matchedCriteria,
      reason: reasons[m.scheme.id] || buildFallbackReason(m.scheme, m.matchedCriteria)
    }));

    state.matchedSchemes = cards;
    state.stage = 'choose_scheme';
    return makeResponse('chat.selectCardPrompt', {}, { cards });
  };

  const applySchemeSelection = async (schemeObj) => {
    state.selectedScheme = schemeObj;
    state.selectedSchemeId = schemeObj.id;
    state.matchedSchemes = [];
    state.pendingFields = [];

    // Check pre-existing User.profile values ONLY for fields required by this scheme
    const prefillSet = new Set(state.prefilledProfileKeys || []);
    const prefilledItems = [];
    const baseDraft = {};
    for (const key of schemeObj.requiredFields) {
      const val = getProfileValue(state.profile, key);
      if (prefillSet.has(key) && val !== null) {
        prefilledItems.push({ key, value: val });
        baseDraft[key] = null; // hold until confirmed or updated
      } else {
        baseDraft[key] = val;
      }
    }
    state.draftFields = baseDraft;

    if (prefilledItems.length > 0) {
      state.prefillConfirmQueue = prefilledItems;
      state.stage = 'confirm_prefill';
      return makeResponse(
        'chat.confirmPrefill',
        {
          schemeName: schemeObj.name,
          summary: formatPrefillSummary(prefilledItems)
        },
        {
          confirm: { field: 'prefill_batch', fields: prefilledItems },
          prefillConfirm: { schemeName: schemeObj.name, fields: prefilledItems }
        },
        {
          intent: 'confirm_prefill',
          mustInclude: [schemeObj.name.split(' ')[0]],
          facts: { schemeName: schemeObj.name, prefilledFields: prefilledItems }
        }
      );
    }

    return advanceAfterUpdates();
  };

  const cmd = matchDeterministicCommand(transcript);

  // Empty/quiet input
  if (cmd.type === 'empty') {
    state.failCount += 1;
    return makeResponse('chat.quietError', { failCount: state.failCount }, {}, { skipLastResponseSave: true });
  }

  // Meta-intents: repeat, pause, greeting, thanks
  if (cmd.type === 'repeat') {
    const prev = state.lastResponse;
    if (prev?.messageKey) {
      return makeResponse(prev.messageKey, prev.params || {}, prev.ui || {}, {
        intent: 'repeat',
        skipLastResponseSave: true
      });
    }
    const pending = getPendingPromptSpec();
    return makeResponse(pending.key, pending.params, {}, { intent: 'repeat', skipLastResponseSave: true });
  }

  if (cmd.type === 'pause') {
    return makeResponse('chat.metaPaused', {}, {}, {
      intent: 'pause',
      pauseVoice: true,
      requireSingleQuestion: false,
      skipLastResponseSave: true
    });
  }

  if (cmd.type === 'greeting_meta') {
    const pending = getPendingPromptSpec();
    return makeResponse(
      'chat.metaGreeting',
      { nextPromptKey: pending.key, nextPromptParams: pending.params },
      {},
      { intent: 'greeting_meta', pendingQuestionKey: pending.key, skipLastResponseSave: true }
    );
  }

  if (cmd.type === 'thanks_meta') {
    const pending = getPendingPromptSpec();
    return makeResponse(
      'chat.metaThanks',
      { nextPromptKey: pending.key, nextPromptParams: pending.params },
      {},
      { intent: 'thanks_meta', pendingQuestionKey: pending.key, skipLastResponseSave: true }
    );
  }

  if (cmd.type === 'conversation_hint') {
    state.failCount = 0;
    return handleConversationTurn();
  }

  // Grounded Q&A mid-form shortcut (keeps stage & activeField intact)
  if (cmd.type === 'qa_hint') {
    return handleQaTurn(null);
  }

  // "Draft banao" works at any stage
  if (cmd.type === 'create_draft') {
    if (!state.selectedScheme) {
      state.stage = 'ask_known';
      return makeResponse('chat.askSchemeName');
    }
    state.draftFields = buildPrefilledDraftFields(state.selectedScheme, state.profile, state.draftFields);
    state.stage = 'read_back';
    state.activeField = null;
    state.failCount = 0;
    return makeResponse(
      'chat.readBackAsk',
      { schemeName: state.selectedScheme.name },
      {
        profileCard: buildProfileCard(state.selectedScheme, state.draftFields, state.pendingFields)
      }
    );
  }

  // Greeting stage deterministic shortcuts
  if (state.stage === 'greeting') {
    if (cmd.type === 'know_scheme') {
      state.stage = 'ask_known';
      state.failCount = 0;
      return makeResponse('chat.askSchemeName');
    }
    if (cmd.type === 'skip') {
      // "Pata nahi" on greeting means user doesn't know which scheme
      state.stage = 'discovery';
      state.failCount = 0;
      return makeResponse('chat.askUserDetails');
    }
  }

  // Choose scheme by ordinal ("pehla", "dusra", "पहला", "1-5")
  if (state.stage === 'choose_scheme' && state.matchedSchemes.length > 0 && cmd.type === 'ordinal') {
    if (cmd.index >= 1 && cmd.index <= state.matchedSchemes.length) {
      const chosen = state.matchedSchemes[cmd.index - 1].scheme;
      return applySchemeSelection(chosen);
    }
  }

  // Pre-fill profile confirmation deterministic Yes / No
  if (state.stage === 'confirm_prefill' && state.prefillConfirmQueue.length > 0) {
    if (cmd.type === 'yes') {
      for (const item of state.prefillConfirmQueue) {
        state.draftFields[item.key] = item.value;
        state.pendingFields = state.pendingFields.filter((f) => f !== item.key);
      }
      const confirmedKeys = new Set(state.prefillConfirmQueue.map((i) => i.key));
      state.prefilledProfileKeys = state.prefilledProfileKeys.filter((k) => !confirmedKeys.has(k));
      state.prefillConfirmQueue = [];
      state.failCount = 0;
      return advanceAfterUpdates();
    }
    if (cmd.type === 'no') {
      const items = [...state.prefillConfirmQueue];
      const movedKeys = new Set(items.map((i) => i.key));
      state.prefilledProfileKeys = state.prefilledProfileKeys.filter((k) => !movedKeys.has(k));
      state.prefillConfirmQueue = [];
      state.riskyQueue = [...items, ...state.riskyQueue];
      state.failCount = 0;
      return advanceAfterUpdates();
    }
  }

  // Risky confirmation deterministic Yes / No
  if (state.stage === 'confirm_risky' && state.riskyQueue.length > 0) {
    const [head, ...rest] = state.riskyQueue;
    if (cmd.type === 'yes') {
      state.riskyQueue = rest;
      state.profile = mergeProfileFields(state.profile, { [head.key]: head.value });
      state.lastUpdatedField = head.key;
      if (state.selectedScheme) {
        state.draftFields[head.key] = head.value;
        state.pendingFields = state.pendingFields.filter((f) => f !== head.key);
      }
      state.failCount = 0;
      return advanceAfterUpdates();
    }
    if (cmd.type === 'no') {
      state.riskyQueue = rest;
      state.activeField = head.key;
      state.stage = state.selectedScheme ? 'slot_filling' : 'discovery';
      state.failCount = 0;
      return makeResponse(`questions.${head.key}`, { field: head.key });
    }
  }

  // Read-back deterministic Yes
  if (state.stage === 'read_back' && cmd.type === 'yes') {
    state.stage = 'done';
    state.failCount = 0;
    return makeResponse(
      'chat.draftSavedMsg',
      { schemeName: state.selectedScheme?.name || '' },
      {
        profileCard: buildProfileCard(state.selectedScheme, state.draftFields, state.pendingFields)
      }
    );
  }

  // Slot-filling deterministic "pata nahi" / skip
  if (state.stage === 'slot_filling' && state.selectedScheme && state.activeField && cmd.type === 'skip') {
    if (!state.pendingFields.includes(state.activeField)) {
      state.pendingFields.push(state.activeField);
    }
    state.failCount = 0;
    return advanceAfterUpdates();
  }

  // Fast deterministic scheme lookup when asking for scheme name
  if (state.stage === 'ask_known') {
    const quickMatch = resolveSchemeFromText(transcript, schemes);
    if (quickMatch.bestMatch) {
      state.failCount = 0;
      return applySchemeSelection(quickMatch.bestMatch);
    }
  }

  // Call LLM for extraction / scheme query / corrections
  const parsed = await parseTranscript({ transcript, state, schemes });
  const confidence = Number.isFinite(Number(parsed?.confidence)) ? Number(parsed.confidence) : 0.5;

  if (confidence < 0.7 || parsed?.intent === 'unclear') {
    state.failCount += 1;
    return makeResponse('chat.lowConfidenceError', { failCount: state.failCount });
  }

  state.failCount = 0;

  if (parsed.intent === 'qa') {
    return handleQaTurn(parsed.scheme_query);
  }

  if (parsed.intent === 'conversation') {
    return handleConversationTurn();
  }

  if (parsed.intent === 'create_draft') {
    if (!state.selectedScheme) {
      state.stage = 'ask_known';
      return makeResponse('chat.askSchemeName');
    }
    state.draftFields = buildPrefilledDraftFields(state.selectedScheme, state.profile, state.draftFields);
    state.stage = 'read_back';
    state.activeField = null;
    return makeResponse(
      'chat.readBackAsk',
      { schemeName: state.selectedScheme.name },
      {
        profileCard: buildProfileCard(state.selectedScheme, state.draftFields, state.pendingFields)
      }
    );
  }

  if (state.stage === 'greeting') {
    if (parsed.intent === 'know_scheme') {
      state.stage = 'ask_known';
      return makeResponse('chat.askSchemeName');
    }
    if (parsed.intent === 'dont_know_scheme') {
      state.stage = 'discovery';
      return makeResponse('chat.askUserDetails');
    }
  }

  if (state.stage === 'choose_scheme' && state.matchedSchemes.length > 0) {
    const idx = Number(parsed.fields?.extra?.option_index);
    if (idx >= 1 && idx <= state.matchedSchemes.length) {
      return applySchemeSelection(state.matchedSchemes[idx - 1].scheme);
    }
  }

  // Extract fields first so even if a scheme is also mentioned, fields aren't lost
  const extracted = extractFlatFields(parsed.fields);
  const safeUpdates = {};
  const newRisky = [];

  for (const [k, v] of Object.entries(extracted)) {
    state.prefilledProfileKeys = state.prefilledProfileKeys.filter((pk) => pk !== k);
    if (RISKY_FIELDS.has(k)) {
      if (state.stage === 'confirm_prefill') {
        // Direct user correction during prefill confirmation updates profile + draft cleanly
        safeUpdates[k] = v;
      } else {
        newRisky.push({ key: k, value: v });
      }
    } else {
      safeUpdates[k] = v;
    }
  }

  if (Object.keys(safeUpdates).length > 0) {
    state.profile = mergeProfileFields(state.profile, safeUpdates);
    state.lastUpdatedField = Object.keys(safeUpdates)[0];
    if (state.selectedScheme) {
      for (const [k, v] of Object.entries(safeUpdates)) {
        state.draftFields[k] = v;
        state.pendingFields = state.pendingFields.filter((f) => f !== k);
      }
    }
    if (state.stage === 'confirm_prefill' && state.prefillConfirmQueue.length > 0) {
      const updatedKeys = new Set(Object.keys(safeUpdates));
      state.prefillConfirmQueue = state.prefillConfirmQueue.filter((item) => !updatedKeys.has(item.key));
      if (state.prefillConfirmQueue.length > 0) {
        return makeResponse(
          'chat.confirmPrefill',
          {
            schemeName: state.selectedScheme?.name || '',
            summary: formatPrefillSummary(state.prefillConfirmQueue)
          },
          {
            confirm: { field: 'prefill_batch', fields: state.prefillConfirmQueue },
            prefillConfirm: { schemeName: state.selectedScheme?.name || '', fields: state.prefillConfirmQueue }
          },
          {
            intent: 'confirm_prefill',
            mustInclude: state.selectedScheme ? [state.selectedScheme.name.split(' ')[0]] : [],
            facts: { schemeName: state.selectedScheme?.name, prefilledFields: state.prefillConfirmQueue }
          }
        );
      }
    }
  }

  // Handle LLM confirm_yes / confirm_no in confirm_prefill stage
  if (state.stage === 'confirm_prefill' && state.prefillConfirmQueue.length > 0 && Object.keys(extracted).length === 0) {
    if (parsed.intent === 'confirm_yes') {
      for (const item of state.prefillConfirmQueue) {
        state.draftFields[item.key] = item.value;
        state.pendingFields = state.pendingFields.filter((f) => f !== item.key);
      }
      const confirmedKeys = new Set(state.prefillConfirmQueue.map((i) => i.key));
      state.prefilledProfileKeys = state.prefilledProfileKeys.filter((k) => !confirmedKeys.has(k));
      state.prefillConfirmQueue = [];
      return advanceAfterUpdates();
    }
    if (parsed.intent === 'confirm_no') {
      const items = [...state.prefillConfirmQueue];
      const movedKeys = new Set(items.map((i) => i.key));
      state.prefilledProfileKeys = state.prefilledProfileKeys.filter((k) => !movedKeys.has(k));
      state.prefillConfirmQueue = [];
      state.riskyQueue = [...items, ...state.riskyQueue];
      return advanceAfterUpdates();
    }
  }

  if (newRisky.length > 0) {
    if (state.stage === 'confirm_risky' && state.riskyQueue.length > 0) {
      // User corrected the risky value instead of saying plain yes/no
      state.riskyQueue = [...newRisky, ...state.riskyQueue.slice(1)];
    } else {
      state.riskyQueue = [...state.riskyQueue, ...newRisky];
    }
  }

  // Scheme selection via LLM scheme_query
  if (parsed.scheme_query && (!state.selectedScheme || parsed.intent === 'select_scheme')) {
    const matchRes = resolveSchemeFromText(parsed.scheme_query, schemes);
    if (matchRes.bestMatch) {
      return applySchemeSelection(matchRes.bestMatch);
    }
    if (matchRes.candidates.length > 0) {
      state.matchedSchemes = matchRes.candidates.map((s) => ({
        scheme: s,
        score: 1,
        matchedCriteria: [],
        reason: buildFallbackReason(s, [])
      }));
      state.stage = 'choose_scheme';
      return makeResponse('chat.selectCardPrompt', {}, { cards: state.matchedSchemes });
    }
  }

  // Read-back confirmation via LLM intent
  if (state.stage === 'read_back' && parsed.intent === 'confirm_yes') {
    state.stage = 'done';
    return makeResponse(
      'chat.draftSavedMsg',
      { schemeName: state.selectedScheme?.name || '' },
      {
        profileCard: buildProfileCard(state.selectedScheme, state.draftFields, state.pendingFields)
      }
    );
  }

  // Slot-filling skip via LLM intent
  if (state.stage === 'slot_filling' && parsed.intent === 'skip_field' && state.activeField) {
    if (!state.pendingFields.includes(state.activeField)) {
      state.pendingFields.push(state.activeField);
    }
    return advanceAfterUpdates();
  }

  // Risky confirmation via LLM intent
  if (state.stage === 'confirm_risky' && state.riskyQueue.length > 0 && newRisky.length === 0) {
    const [head, ...rest] = state.riskyQueue;
    if (parsed.intent === 'confirm_yes') {
      state.riskyQueue = rest;
      state.profile = mergeProfileFields(state.profile, { [head.key]: head.value });
      state.lastUpdatedField = head.key;
      if (state.selectedScheme) {
        state.draftFields[head.key] = head.value;
        state.pendingFields = state.pendingFields.filter((f) => f !== head.key);
      }
      return advanceAfterUpdates();
    }
    if (parsed.intent === 'confirm_no') {
      state.riskyQueue = rest;
      state.activeField = head.key;
      state.stage = state.selectedScheme ? 'slot_filling' : 'discovery';
      return makeResponse(`questions.${head.key}`, { field: head.key });
    }
  }

  if (state.stage === 'ask_known' && !parsed.scheme_query && Object.keys(extracted).length === 0) {
    state.failCount += 1;
    return makeResponse('chat.askSchemeName', { failCount: state.failCount });
  }

  return advanceAfterUpdates();
}
