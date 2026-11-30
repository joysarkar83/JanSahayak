import express from 'express';
import { resolveFallbackStrings } from '../i18n/serverStrings.js';
import { requireAuth } from '../middleware/auth.js';
import Conversation from '../models/Conversation.js';
import Draft from '../models/Draft.js';
import Scheme from '../models/Scheme.js';
import User from '../models/User.js';
import { createInitialDialogueState, normalizeFieldToEnglish, processDialogueTurn } from '../services/dialogue.js';
import { callLLMJson } from '../services/llm.js';
import { composeReply, translateReplyForLanguage } from '../services/persona.js';
import { fuzzyMatchScheme } from '../services/schemeMatcher.js';

const router = express.Router();

const CORE_KEYS = [
  'name',
  'age',
  'gender',
  'state',
  'district',
  'occupation',
  'annual_income',
  'land_acres',
  'category'
];

function emptyFields() {
  return {
    name: null,
    age: null,
    gender: null,
    state: null,
    district: null,
    occupation: null,
    annual_income: null,
    land_acres: null,
    category: null,
    extra: {}
  };
}

function sanitizeParsedResponse(raw) {
  const fields = emptyFields();
  const src = raw?.fields && typeof raw.fields === 'object' ? raw.fields : {};

  for (const key of CORE_KEYS) {
    const val = src[key];
    if (val === undefined || val === null || val === '') {
      fields[key] = null;
    } else if (key === 'age' || key === 'annual_income' || key === 'land_acres') {
      const cleaned = typeof val === 'string' ? Number(val.replace(/,/g, '').trim()) : Number(val);
      fields[key] = Number.isFinite(cleaned) ? cleaned : null;
    } else {
      fields[key] = normalizeFieldToEnglish(key, String(val).trim());
    }
  }

  if (src.extra && typeof src.extra === 'object' && !Array.isArray(src.extra)) {
    for (const [k, v] of Object.entries(src.extra)) {
      if (v !== undefined && v !== null && v !== '') {
        fields.extra[k] = normalizeFieldToEnglish(k, v);
      }
    }
  }

  const confidenceNum = Number(raw?.confidence);
  const confidence = Number.isFinite(confidenceNum)
    ? Math.max(0, Math.min(1, confidenceNum))
    : 0.5;

  return {
    fields,
    intent: typeof raw?.intent === 'string' ? raw.intent : 'unclear',
    scheme_query: typeof raw?.scheme_query === 'string' && raw.scheme_query.trim()
      ? raw.scheme_query.trim()
      : null,
    confidence
  };
}

router.post('/parse', requireAuth, async (req, res) => {
  try {
    const {
      transcript = '',
      currentProfile = {},
      activeField = null,
      pendingConfirmField = null,
      stage = 'discovery'
    } = req.body || {};

    const cleanTranscript = String(transcript).trim();
    if (!cleanTranscript) {
      return res.json({
        fields: emptyFields(),
        intent: 'unclear',
        scheme_query: null,
        confidence: 0,
        matchedScheme: null,
        schemeCandidates: []
      });
    }

    const schemes = await Scheme.find({}).lean();
    const schemeNames = schemes.map((s) => `${s.id}: ${s.name}`).join('\n');

    const systemPrompt = `You are the NLU parser for JanSahayak, a voice-first Indian government scheme assistant.
Users speak Hindi, Hinglish, English, or Chhattisgarhi (e.g. "mor naav", "raipur tir", "kheti kartho", "majdoori", "darzi").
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
- state: full Indian state name in English (e.g. "Chhattisgarh" if user mentions Raipur, Bilaspur, Durg, Bastar, Korba, CG, or Chhattisgarhi; "Madhya Pradesh", "Uttar Pradesh", etc.)
- district: standard English district name (e.g. "Raipur")
- category: "General", "OBC", "SC", "ST", or "EWS"
- Core fields go in top-level fields: name, age, gender, state, district, occupation, annual_income, land_acres, category.
- Scheme-specific fields (like aadhaar_last4, bank_account, ifsc, ration_card_number, family_members, house_type, guardian_name, birth_certificate_no, marital_status, husband_name, business_type, loan_amount, institution_name, course_name, pension_amount, nominee_name, trade_name) go inside fields.extra.
- If activeField is provided and the user gives a direct answer for that field, map it to that field (top-level if core, else fields.extra[activeField]).
- ALWAYS translate/transliterate ALL extracted field values into English (Latin script) so stored cards contain English-only values.
- NEVER invent or guess values that the user did not say. Unmentioned fields MUST be null.

Available schemes:
${schemeNames}

Valid intent values:
- "know_scheme": user says "Yojana pata hai" without naming it yet
- "dont_know_scheme": at initial prompt user says "Pata nahi" (doesn't know which scheme)
- "select_scheme": user names or asks for a specific scheme (set scheme_query)
- "provide_info": user gives personal/form info
- "correction": user uses "nahi", "actually", "badal do" to update a named field
- "pick_option": user selects from a numbered list ("pehla", "dusra", "teesra", "chautha", "paanchva", "1", "2", etc.; set fields.extra.option_index = 1..5)
- "confirm_yes": user agrees ("haan", "ji", "sahi hai", "theek hai", "yes")
- "confirm_no": user rejects ("nahi", "galat hai", "no") without giving a new value
- "skip_field": during slot-filling user says "pata nahi", "nahi pata", "skip", "baad mein"
- "create_draft": user says "draft banao" or "form banao"
- "unclear": speech is garbled, noise, or meaningless

Return STRICT JSON with exact structure:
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
      transcript: cleanTranscript,
      stage,
      activeField,
      pendingConfirmField,
      currentProfile
    });

    const llmRaw = await callLLMJson({ systemPrompt, userPrompt });
    const result = sanitizeParsedResponse(llmRaw);

    let matchedScheme = null;
    let schemeCandidates = [];
    if (result.scheme_query) {
      const matchRes = fuzzyMatchScheme(result.scheme_query, schemes);
      matchedScheme = matchRes.bestMatch;
      schemeCandidates = matchRes.candidates;
    }

    return res.json({
      ...result,
      matchedScheme,
      schemeCandidates
    });
  } catch (err) {
    if (err?.code === 'LLM_KEY_MISSING') {
      return res.status(503).json({
        error: 'LLM API key not set. Configure LLM_API_KEY or GROQ_API_KEY to enable AI parsing.',
        code: 'LLM_KEY_MISSING'
      });
    }
    console.error('Parse route error:', err);
    return res.status(500).json({ error: err.message || 'Failed to parse transcript' });
  }
});

router.post('/turn', requireAuth, async (req, res) => {
  try {
    const {
      transcript = '',
      state = null,
      conversationId = null,
      language: reqLang = null,
      history: clientHistory = null,
      fromVoice = false
    } = req.body || {};

    const [schemes, currentUser, existingConv] = await Promise.all([
      Scheme.find({}).lean(),
      User.findById(req.userId).lean(),
      conversationId ? Conversation.findOne({ _id: conversationId, userId: req.userId }) : Promise.resolve(null)
    ]);

    const userLang = reqLang || existingConv?.language || currentUser?.language || 'hinglish';
    const baseState = state || existingConv?.dialogueState || createInitialDialogueState(currentUser?.profile);

    const turnResult = await processDialogueTurn({
      transcript,
      state: baseState,
      schemes
    });

    // Sync latest profile values across all conversations to Master User.profile
    const nextState = turnResult.state;
    if (nextState?.profile) {
      await User.findByIdAndUpdate(req.userId, {
        $set: { profile: nextState.profile }
      });
    }

    if (nextState?.selectedSchemeId) {
      let draft = null;
      const targetDraftId = nextState.draftId && nextState.draftId !== 'local'
        ? nextState.draftId
        : existingConv?.draftId;

      if (targetDraftId) {
        draft = await Draft.findOne({ _id: targetDraftId, userId: req.userId });
      }
      if (draft) {
        draft.schemeId = nextState.selectedSchemeId;
        draft.fields = nextState.draftFields || {};
        draft.pendingFields = nextState.pendingFields || [];
        draft.markModified('fields');
        await draft.save();
      } else {
        draft = await Draft.create({
          userId: req.userId,
          schemeId: nextState.selectedSchemeId,
          fields: nextState.draftFields || {},
          pendingFields: nextState.pendingFields || []
        });
      }
      nextState.draftId = String(draft._id);
    }

    const { display: fallbackDisplay, speech: fallbackSpeech } = resolveFallbackStrings(
      userLang,
      turnResult.messageKey,
      turnResult.params || {}
    );

    const priorHistory = Array.isArray(clientHistory)
      ? clientHistory
      : Array.isArray(baseState?.history)
        ? baseState.history
        : [];
    const recentHistory = priorHistory.slice(-8);

    const mustInclude = [...(turnResult.meta?.mustInclude || [])];
    if (turnResult.params?.value !== undefined && turnResult.params?.value !== null) {
      mustInclude.push(turnResult.params.value);
    }
    if (turnResult.params?.schemeName) {
      mustInclude.push(turnResult.params.schemeName);
    }

    const composed = await composeReply({
      directive: {
        stage: nextState?.stage,
        userSaid: transcript,
        messageKey: turnResult.messageKey,
        intent: turnResult.meta?.intent || null,
        pendingQuestion: fallbackDisplay,
        mustInclude,
        facts:
          turnResult.meta?.facts ||
          (nextState?.selectedScheme
            ? {
                name: nextState.selectedScheme.name,
                requiredDocs: nextState.selectedScheme.requiredDocs,
                portalUrl: nextState.selectedScheme.portalUrl
              }
            : null),
        requireSingleQuestion:
          turnResult.meta?.requireSingleQuestion ??
          (nextState?.stage !== 'done' && !turnResult.meta?.pauseVoice)
      },
      history: recentHistory,
      user: {
        ...(currentUser || {}),
        name: currentUser?.name || nextState?.profile?.name || null,
        profile: nextState?.profile || currentUser?.profile || {}
      },
      language: userLang,
      fallbackDisplay,
      fallbackSpeech
    });

    const cleanUserText = String(transcript || '').trim();
    nextState.lastResponse = {
      ...(nextState.lastResponse || {}),
      intent: turnResult.meta?.intent || null
    };
    nextState.history = [
      ...recentHistory,
      ...(cleanUserText ? [{ role: 'user', text: cleanUserText }] : []),
      { role: 'assistant', text: composed.display }
    ].slice(-8);

    // Persist Conversation document + linked Draft
    let convDoc = existingConv;
    const nowId = Date.now();
    const userMsgEntry = cleanUserText
      ? {
          id: `u-${nowId}-${Math.random().toString(36).slice(2, 5)}`,
          role: 'user',
          text: cleanUserText,
          fromVoice: Boolean(fromVoice)
        }
      : null;

    const assistantMsgEntry = {
      id: `a-${nowId}-${Math.random().toString(36).slice(2, 5)}`,
      role: 'assistant',
      text: composed.display,
      speechText: composed.speech,
      messageKey: turnResult.messageKey,
      params: turnResult.params || {},
      ui: turnResult.ui || {},
      draftId: nextState.draftId || null
    };

    const nextTitle =
      nextState.selectedScheme?.name ||
      (convDoc?.title && convDoc.title !== 'New Conversation'
        ? convDoc.title
        : cleanUserText.slice(0, 44) || 'New Conversation');

    if (!convDoc) {
      const { display: greetDisplay, speech: greetSpeech } = resolveFallbackStrings(
        userLang,
        'chat.initialPrompt',
        {}
      );
      convDoc = await Conversation.create({
        userId: req.userId,
        title: nextTitle,
        language: userLang,
        schemeId: nextState.selectedSchemeId || null,
        schemeName: nextState.selectedScheme?.name || null,
        draftId: nextState.draftId && nextState.draftId !== 'local' ? nextState.draftId : null,
        stage: nextState.stage,
        messages: [
          {
            id: `greeting-${nowId - 1}`,
            role: 'assistant',
            text: greetDisplay,
            speechText: greetSpeech,
            messageKey: 'chat.initialPrompt',
            params: {}
          },
          ...(userMsgEntry ? [userMsgEntry] : []),
          assistantMsgEntry
        ],
        dialogueState: nextState
      });
    } else {
      if (userMsgEntry) convDoc.messages.push(userMsgEntry);
      convDoc.messages.push(assistantMsgEntry);
      convDoc.title = nextTitle;
      convDoc.language = userLang;
      convDoc.schemeId = nextState.selectedSchemeId || convDoc.schemeId;
      convDoc.schemeName = nextState.selectedScheme?.name || convDoc.schemeName;
      if (nextState.draftId && nextState.draftId !== 'local') {
        convDoc.draftId = nextState.draftId;
      }
      convDoc.stage = nextState.stage;
      convDoc.dialogueState = nextState;
      convDoc.markModified('dialogueState');
      await convDoc.save();
    }

    return res.json({
      ...turnResult,
      conversationId: String(convDoc._id),
      display: composed.display,
      speech: composed.speech,
      pauseVoice: Boolean(turnResult.meta?.pauseVoice)
    });
  } catch (err) {
    if (err?.code === 'LLM_KEY_MISSING') {
      return res.status(503).json({
        error: 'API key not set (LLM_API_KEY / GROQ_API_KEY). Deterministic quick replies work without a key.',
        code: 'LLM_KEY_MISSING'
      });
    }
    console.error('Turn route error:', err);
    return res.status(500).json({ error: err.message || 'Failed to process chat turn' });
  }
});

/**
 * POST /api/chat/reprompt
 * Re-localize / re-compose the current assistant prompt when user switches website language.
 */
router.post('/reprompt', requireAuth, async (req, res) => {
  try {
    const {
      state = null,
      conversationId = null,
      language = 'hinglish',
      lastAssistantText = ''
    } = req.body || {};
    const msgKey = state?.lastResponse?.messageKey || 'chat.initialPrompt';
    const params = state?.lastResponse?.params || {};

    const fallback = resolveFallbackStrings(language, msgKey, params);
    let display = fallback.display;
    let speech = fallback.speech;

    // For open-ended/LLM replies, translate the actual message into the selected language & script
    const isDynamicTurn =
      lastAssistantText &&
      state?.stage !== 'greeting' &&
      (state?.lastResponse?.intent === 'conversation' ||
        state?.lastResponse?.intent === 'qa' ||
        msgKey === 'chat.generalConversation');

    if (isDynamicTurn) {
      const translated = await translateReplyForLanguage({
        text: lastAssistantText,
        language,
        fallbackDisplay: fallback.display,
        fallbackSpeech: fallback.speech
      });
      display = translated.display;
      speech = translated.speech;
    }

    if (conversationId) {
      await Conversation.findOneAndUpdate(
        { _id: conversationId, userId: req.userId },
        { $set: { language } }
      );
    }

    return res.json({ display, speech, messageKey: msgKey, params });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reprompt' });
  }
});

export default router;
