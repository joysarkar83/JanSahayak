import express from 'express';
import { resolveFallbackStrings } from '../i18n/serverStrings.js';
import { requireAuth } from '../middleware/auth.js';
import Conversation from '../models/Conversation.js';
import Draft from '../models/Draft.js';
import Scheme from '../models/Scheme.js';
import User from '../models/User.js';
import { createInitialDialogueState } from '../services/dialogue.js';

const router = express.Router();

/**
 * GET /api/conversations
 * List user's past conversations and associated draft info, newest first.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const convs = await Conversation.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .select('title language schemeId schemeName draftId stage messages updatedAt createdAt')
      .lean();

    const draftIds = convs.map((c) => c.draftId).filter(Boolean);
    const drafts = draftIds.length
      ? await Draft.find({ _id: { $in: draftIds }, userId: req.userId }).lean()
      : [];
    const draftMap = new Map(drafts.map((d) => [String(d._id), d]));

    const result = convs.map((c) => {
      const d = c.draftId ? draftMap.get(String(c.draftId)) : null;
      const lastMsg = c.messages?.[c.messages.length - 1] || null;
      return {
        _id: String(c._id),
        title: c.title,
        language: c.language,
        schemeId: c.schemeId,
        schemeName: c.schemeName,
        draftId: c.draftId ? String(c.draftId) : null,
        draft: d,
        stage: c.stage,
        messageCount: c.messages?.length || 0,
        lastMessagePreview: lastMsg?.text?.slice(0, 90) || '',
        updatedAt: c.updatedAt,
        createdAt: c.createdAt
      };
    });

    return res.json({ conversations: result });
  } catch (err) {
    console.error('List conversations error:', err);
    return res.status(500).json({ error: 'Failed to load conversations' });
  }
});

/**
 * POST /api/conversations
 * Start a new conversation pre-seeded with the user's Master Profile Card.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const lang = req.body?.language || user.language || 'hinglish';
    const initialState = createInitialDialogueState(user.profile);
    const { display, speech } = resolveFallbackStrings(lang, 'chat.initialPrompt', {});
    const { display: quickKnow } = resolveFallbackStrings(lang, 'chat.quickKnow', {});
    const { display: quickDontKnow } = resolveFallbackStrings(lang, 'chat.quickDontKnow', {});

    const initialMessage = {
      id: `greeting-${Date.now()}`,
      role: 'assistant',
      text: display,
      speechText: speech,
      messageKey: 'chat.initialPrompt',
      params: {},
      ui: {
        quickReplies: [
          { key: 'know_scheme', label: quickKnow, value: quickKnow },
          { key: 'dont_know_scheme', label: quickDontKnow, value: quickDontKnow }
        ]
      }
    };

    const conv = await Conversation.create({
      userId: req.userId,
      title: 'New Conversation',
      language: lang,
      stage: 'greeting',
      messages: [initialMessage],
      dialogueState: initialState
    });

    return res.status(201).json({ conversation: conv });
  } catch (err) {
    console.error('Create conversation error:', err);
    return res.status(500).json({ error: 'Failed to create conversation' });
  }
});

/**
 * GET /api/conversations/:id
 * Fetch full message history, dialogue state, and draft for a conversation.
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const conv = await Conversation.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!conv) return res.status(404).json({ error: 'Conversation not found' });

    let draft = null;
    let scheme = null;
    if (conv.draftId) {
      draft = await Draft.findOne({ _id: conv.draftId, userId: req.userId }).lean();
    }
    if (conv.schemeId) {
      scheme = await Scheme.findOne({ id: conv.schemeId }).lean();
    }

    return res.json({ conversation: conv, draft, scheme });
  } catch (err) {
    console.error('Get conversation error:', err);
    return res.status(500).json({ error: 'Failed to load conversation' });
  }
});

/**
 * DELETE /api/conversations/:id
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await Conversation.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!deleted) return res.status(404).json({ error: 'Conversation not found' });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete conversation error:', err);
    return res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

export default router;
