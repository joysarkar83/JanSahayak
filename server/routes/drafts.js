import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import Draft from '../models/Draft.js';
import Scheme from '../models/Scheme.js';
import User from '../models/User.js';

const router = express.Router();

function buildPrefilledFields(scheme, profile = {}, existingFields = {}) {
  const result = {};
  const extra = profile.extra || {};

  for (const key of scheme.requiredFields) {
    if (existingFields[key] !== undefined && existingFields[key] !== null && existingFields[key] !== '') {
      result[key] = existingFields[key];
    } else if (profile[key] !== undefined && profile[key] !== null && profile[key] !== '') {
      result[key] = profile[key];
    } else if (extra[key] !== undefined && extra[key] !== null && extra[key] !== '') {
      result[key] = extra[key];
    } else {
      result[key] = null;
    }
  }

  for (const [k, v] of Object.entries(existingFields)) {
    if (!(k in result)) {
      result[k] = v;
    }
  }

  return result;
}

router.get('/latest', requireAuth, async (req, res) => {
  try {
    const draft = await Draft.findOne({ userId: req.userId }).sort({ updatedAt: -1 }).lean();
    if (!draft) {
      return res.json({ draft: null, scheme: null });
    }
    const scheme = await Scheme.findOne({ id: draft.schemeId }).lean();
    return res.json({ draft, scheme });
  } catch (err) {
    console.error('Latest draft error:', err);
    return res.status(500).json({ error: 'Failed to fetch latest draft' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const drafts = await Draft.find({ userId: req.userId }).sort({ updatedAt: -1 }).lean();
    const schemes = await Scheme.find({}).lean();
    const schemeMap = new Map(schemes.map((s) => [s.id, s]));

    const enriched = drafts.map((d) => ({
      ...d,
      scheme: schemeMap.get(d.schemeId) || null
    }));

    return res.json({ drafts: enriched });
  } catch (err) {
    console.error('List drafts error:', err);
    return res.status(500).json({ error: 'Failed to list drafts' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const draft = await Draft.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }
    const scheme = await Scheme.findOne({ id: draft.schemeId }).lean();
    return res.json({ draft, scheme });
  } catch (err) {
    console.error('Get draft error:', err);
    return res.status(500).json({ error: 'Failed to load draft' });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const { schemeId, fields = {}, pendingFields = [], draftId = null } = req.body || {};
    if (!schemeId) {
      return res.status(400).json({ error: 'schemeId is required' });
    }

    const scheme = await Scheme.findOne({ id: schemeId }).lean();
    if (!scheme) {
      return res.status(404).json({ error: 'Scheme not found' });
    }

    const user = await User.findById(req.userId).lean();
    const mergedFields = buildPrefilledFields(scheme, user?.profile || {}, fields);

    let draft;
    if (draftId) {
      draft = await Draft.findOne({ _id: draftId, userId: req.userId });
    }

    if (draft) {
      draft.schemeId = schemeId;
      draft.fields = buildPrefilledFields(scheme, user?.profile || {}, {
        ...(draft.fields || {}),
        ...fields
      });
      draft.pendingFields = Array.isArray(pendingFields) ? pendingFields : draft.pendingFields;
      draft.markModified('fields');
      await draft.save();
    } else {
      draft = await Draft.create({
        userId: req.userId,
        schemeId,
        fields: mergedFields,
        pendingFields: Array.isArray(pendingFields) ? pendingFields : []
      });
    }

    return res.status(201).json({ draft, scheme });
  } catch (err) {
    console.error('Create draft error:', err);
    return res.status(500).json({ error: 'Failed to save draft' });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const draft = await Draft.findOne({ _id: req.params.id, userId: req.userId });
    if (!draft) {
      return res.status(404).json({ error: 'Draft not found' });
    }

    const { fields, pendingFields } = req.body || {};
    if (fields && typeof fields === 'object') {
      draft.fields = { ...(draft.fields || {}), ...fields };
      draft.markModified('fields');
    }
    if (Array.isArray(pendingFields)) {
      draft.pendingFields = [...new Set(pendingFields)];
    }

    await draft.save();
    const scheme = await Scheme.findOne({ id: draft.schemeId }).lean();
    return res.json({ draft, scheme });
  } catch (err) {
    console.error('Update draft error:', err);
    return res.status(500).json({ error: 'Failed to update draft' });
  }
});

export default router;
