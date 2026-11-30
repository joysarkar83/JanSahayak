import { getLanguageConfig } from '../i18n/languages.js';
import { cleanTextForSpeech } from '../routes/tts.js';
import { callLLMJson } from './llm.js';

const MAX_REPLY_LENGTH = 240;
const CONVERSATION_MAX_LENGTH = 480;
const PERSONA_TIMEOUT_MS = 5000;

function countQuestionMarks(str) {
  const matches = String(str || '').match(/[?؟]/g);
  return matches ? matches.length : 0;
}

function countSentences(str) {
  const parts = String(str || '')
    .trim()
    .split(/[।.!?؟]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length;
}

function containsTokenNormalized(haystack, needle) {
  if (needle === undefined || needle === null || needle === '') return true;
  const normHay = String(haystack || '').toLowerCase().replace(/,/g, '');
  const normNeedle = String(needle).toLowerCase().replace(/,/g, '').trim();
  if (!normNeedle) return true;
  return normHay.includes(normNeedle);
}

/**
 * Validate a composed reply from the LLM against strict persona & grounding constraints.
 */
export function validateComposedReply(
  reply,
  {
    mustInclude = [],
    maxLength = MAX_REPLY_LENGTH,
    maxSentences = 3,
    requireSingleQuestion = true,
    language = 'hinglish'
  } = {}
) {
  if (!reply || typeof reply !== 'object') {
    return { valid: false, reason: 'Reply must be an object' };
  }

  const display = typeof reply.display === 'string' ? reply.display.trim() : '';
  const speech = typeof reply.speech === 'string' ? reply.speech.trim() : '';

  if (!display || !speech) {
    return { valid: false, reason: 'Both display and speech must be non-empty strings' };
  }

  if (display.length > maxLength) {
    return { valid: false, reason: `display exceeds ${maxLength} chars (${display.length})` };
  }

  if (speech.length > maxLength) {
    return { valid: false, reason: `speech exceeds ${maxLength} chars (${speech.length})` };
  }

  const qCount = countQuestionMarks(display);
  if (requireSingleQuestion && qCount !== 1) {
    return { valid: false, reason: `Expected exactly 1 question mark in display, got ${qCount}` };
  }

  if (countSentences(display) > maxSentences) {
    return { valid: false, reason: `Reply exceeds maximum ${maxSentences} sentences` };
  }

  for (const val of mustInclude) {
    if (!containsTokenNormalized(display, val)) {
      return { valid: false, reason: `Missing required mustInclude value "${val}" in display` };
    }
  }

  // speech must never contain URLs, emojis, markdown, or bullets
  if (/https?:\/\/|www\./i.test(speech)) {
    return { valid: false, reason: 'speech contains a URL' };
  }
  if (/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u.test(speech)) {
    return { valid: false, reason: 'speech contains emoji' };
  }
  if (/[*_`~#]/.test(speech) || /(^|\s)[•◦▪▫·](\s|$)/.test(speech)) {
    return { valid: false, reason: 'speech contains markdown or bullet symbol' };
  }

  // Hinglish speech must use Devanagari (with optional Latin English nouns) for Sarvam hi-IN
  const normLang = language === 'other' ? 'hne' : language;
  if (normLang === 'hinglish' && !/[\u0900-\u097F]/.test(speech)) {
    return { valid: false, reason: 'hinglish speech must contain Devanagari characters' };
  }

  return { valid: true };
}

/**
 * Compose a warm, respectful Sahayak reply grounded strictly in directive facts
 * and aware of the user's saved Profile Card.
 */
export async function composeReply({
  directive = {},
  history = [],
  user = {},
  language = 'hinglish',
  fallbackDisplay = '',
  fallbackSpeech = '',
  callLLM = callLLMJson
}) {
  const safeFallback = {
    display: String(fallbackDisplay || ''),
    speech: cleanTextForSpeech(fallbackSpeech || fallbackDisplay || ''),
    usedFallback: true
  };

  if (!process.env.LLM_API_KEY && callLLM === callLLMJson) {
    return safeFallback;
  }

  const normLang = language === 'other' ? 'hne' : String(language || 'hinglish');
  const langCfg = getLanguageConfig(normLang);
  const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
  const mustInclude = Array.isArray(directive.mustInclude)
    ? directive.mustInclude.filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    : [];
  const requireSingleQuestion = directive.requireSingleQuestion !== false;

  const speechRule =
    normLang === 'hinglish'
      ? 'Write "speech" in Devanagari script with common English nouns kept in Latin (example: "आपका income certificate तैयार है, क्या आपका bank account सही है?").'
      : `Write "speech" in ${langCfg.englishName}'s native script (${langCfg.script}).`;

  const isGeneralConversation = directive.intent === 'conversation';
  const isConversational =
    isGeneralConversation ||
    directive.intent === 'greeting_meta' ||
    directive.intent === 'thanks_meta' ||
    directive.intent === 'qa';
  const effectiveMaxLength = isConversational ? CONVERSATION_MAX_LENGTH : MAX_REPLY_LENGTH;
  const userProfile = user?.profile || directive?.facts?.userProfile || {};

  const systemPrompt = `You are Sahayak, a warm, friendly, intelligent general-purpose AI assistant for JanSahayak.
You handle ANY general-purpose query, casual chat, everyday question, or user profile lookup warmly and naturally, WHILE also gently steering the conversation toward your main goal of helping citizens discover and apply for Indian government welfare schemes.
Speak in polite, respectful ${langCfg.englishName} (${langCfg.script} script for speech). Use respectful address ("आप" in Hindi/Hinglish/Chhattisgarhi, polite honorifics in regional languages).

YOU HAVE THE USER'S PROFILE CARD (userProfile):
- Whenever the user asks about their own saved information (name, age, gender, state, district, occupation, annual income, land, category, extra fields), read directly from userProfile and answer accurately. If a field is null/empty, kindly tell them it isn't saved yet.

HARD RULES:
1. Keep BOTH "display" and "speech" concise: under ${effectiveMaxLength} characters each.
2. ${isGeneralConversation ? 'Answer genuinely and warmly in 1-4 concise sentences, and end cleanly (optionally with 1 gentle question inviting them back toward directive.pendingQuestion / government schemes).' : `Write at most 2 short sentences + ${requireSingleQuestion ? 'EXACTLY 1 question ending with ?' : 'optional question'}.`}
3. Respect the user's friendly intent: never scold, never say "What am I supposed to speak?", and never force-reject casual conversation or general questions.
4. For active form steps, briefly acknowledge what the user said, then ask directive.pendingQuestion cleanly.
5. Include EVERY item from directive.mustInclude verbatim in "display".
6. Never invent government scheme eligibility rules, rupee benefit amounts, dates, or deadlines not explicitly in directive.facts (if asked about missing scheme payout/deadline details, suggest the official portal or nearest CSC).
7. ${speechRule}
8. In "speech", NEVER include emojis, markdown (* _ \` #), URLs (http/www), or bullet symbols.

Return STRICT JSON only:
{"display": "...", "speech": "..."}`;

  const userPrompt = JSON.stringify({
    language: normLang,
    userName: user?.name || userProfile?.name || directive?.profileName || null,
    userProfile,
    history: recentHistory,
    directive: {
      stage: directive.stage || null,
      userSaid: directive.userSaid || null,
      messageKey: directive.messageKey || null,
      intent: directive.intent || null,
      pendingQuestion: directive.pendingQuestion || fallbackDisplay,
      mustInclude,
      facts: directive.facts || null
    }
  });

  try {
    const raw = await callLLM({
      systemPrompt,
      userPrompt,
      temperature: 0.6,
      timeoutMs: PERSONA_TIMEOUT_MS
    });

    const cleanedSpeech = cleanTextForSpeech(raw?.speech || '');
    const candidate = {
      display: typeof raw?.display === 'string' ? raw.display.trim() : '',
      speech: cleanedSpeech
    };

    const check = validateComposedReply(candidate, {
      mustInclude,
      maxLength: effectiveMaxLength,
      maxSentences: isGeneralConversation ? 6 : isConversational ? 4 : 3,
      requireSingleQuestion: isGeneralConversation ? false : requireSingleQuestion,
      language: normLang
    });

    if (!check.valid) {
      return safeFallback;
    }

    return {
      display: candidate.display,
      speech: candidate.speech,
      usedFallback: false
    };
  } catch {
    return safeFallback;
  }
}
