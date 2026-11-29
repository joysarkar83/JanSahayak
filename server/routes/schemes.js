import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import Scheme from '../models/Scheme.js';
import User from '../models/User.js';
import { filterAndScoreSchemes } from '../services/schemeMatcher.js';
import { callLLMJson } from '../services/llm.js';

const router = express.Router();

function buildFallbackReason(scheme, matchedCriteria) {
  if (matchedCriteria.length === 0) {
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

router.get('/', async (req, res) => {
  try {
    const schemes = await Scheme.find({}).lean();
    return res.json({ schemes });
  } catch (err) {
    console.error('List schemes error:', err);
    return res.status(500).json({ error: 'Failed to load schemes' });
  }
});

router.post('/match', requireAuth, async (req, res) => {
  try {
    let profile = req.body?.profile;
    if (!profile) {
      const user = await User.findById(req.userId).lean();
      profile = user?.profile || {};
    }

    const schemes = await Scheme.find({}).lean();
    const topMatches = filterAndScoreSchemes(profile, schemes);

    if (topMatches.length === 0) {
      return res.json({ matches: [] });
    }

    let reasons = {};
    if (process.env.LLM_API_KEY) {
      try {
        const llmResponse = await callLLMJson({
          systemPrompt:
            'You explain government scheme matches in simple conversational Hindi (Hinglish/Devanagari-friendly Roman Hindi). Do NOT decide or change eligibility. For each provided scheme id, write ONE short clear Hindi sentence explaining why it fits the user profile based only on the matched criteria. Return strict JSON: {"reasons": {"<scheme_id>": "<one line Hindi reason>"}}.',
          userPrompt: JSON.stringify({
            profile,
            matchedSchemes: topMatches.map((m) => ({
              id: m.scheme.id,
              name: m.scheme.name,
              matchedCriteria: m.matchedCriteria
            }))
          })
        });
        if (llmResponse?.reasons && typeof llmResponse.reasons === 'object') {
          reasons = llmResponse.reasons;
        }
      } catch (llmErr) {
        console.warn('LLM reason fallback used:', llmErr.message);
      }
    }

    const matches = topMatches.map((item) => ({
      scheme: item.scheme,
      score: item.score,
      matchedCriteria: item.matchedCriteria,
      reason: reasons[item.scheme.id] || buildFallbackReason(item.scheme, item.matchedCriteria)
    }));

    return res.json({ matches });
  } catch (err) {
    console.error('Match schemes error:', err);
    return res.status(500).json({ error: 'Failed to match schemes' });
  }
});

export default router;
