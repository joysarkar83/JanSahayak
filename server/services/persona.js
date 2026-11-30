import { getLanguageConfig } from '../i18n/languages.js';
import { cleanTextForSpeech } from '../routes/tts.js';
import { callLLMJson } from './llm.js';

const MAX_REPLY_LENGTH = 240;
const CONVERSATION_MAX_LENGTH = 340;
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
 * Compose a warm, respectful Sahayak reply grounded strictly in directive facts.
 * Falls back immediately to fallbackDisplay/fallbackSpeech on timeout (2.5s) or error.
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

  const isConversational = directive.intent === 'conversation' || directive.intent === 'greeting_meta' || directive.intent === 'thanks_meta' || directive.intent === 'qa';
  const effectiveMaxLength = isConversational ? CONVERSATION_MAX_LENGTH : MAX_REPLY_LENGTH;

  const systemPrompt = `You are Sahayak, a warm, friendly, respectful Indian citizen assistant for JanSahayak.
Your main mission is to help citizens discover and fill Indian government scheme forms, WHILE also being a genuinely polite, helpful general-purpose conversational companion when the user chats casually, asks general questions, or shares friendly remarks.
Speak in polite, respectful ${langCfg.englishName} (${langCfg.script} script for speech). Use respectful address ("आप" in Hindi/Hinglish/Chhattisgarhi, polite honorifics in regional languages).

HARD RULES:
1. Keep BOTH "display" and "speech" concise: under ${effectiveMaxLength} characters each.
2. Write at most 2 short sentences + ${requireSingleQuestion ? 'EXACTLY 1 question ending with ?' : 'optional question'}.
3. If directive.intent is "conversation" (casual chat, greeting, general question, or friendly remark), genuinely and warmly respond to what the user said first, and then smoothly bridge back in your single closing question toward directive.pendingQuestion / your main goal of helping them with government schemes. Never reply "What am I supposed to speak?" or sound confused by normal conversation.
4. For form steps, briefly acknowledge what the user just said, then ask directive.pendingQuestion cleanly.
5. Include EVERY item from directive.mustInclude verbatim in "display".
6. Never invent government scheme eligibility rules, rupee benefit amounts, dates, or deadlines not explicitly in directive.facts (if asked about missing scheme payout/deadline details, suggest the official portal or nearest CSC).
7. ${speechRule}
8. In "speech", NEVER include emojis, markdown (* _ \` #), URLs (http/www), or bullet symbols.

Return STRICT JSON only:
{"display": "...", "speech": "..."}`;

  const userPrompt = JSON.stringify({
    language: normLang,
    userName: user?.name || directive?.profileName || null,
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
      maxSentences: isConversational ? 4 : 3,
      requireSingleQuestion,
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
