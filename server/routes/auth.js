import express from 'express';
import bcrypt from 'bcryptjs';
import { LANGUAGE_CODES } from '../i18n/languages.js';
import User from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();

const ALLOWED_LANGUAGES = LANGUAGE_CODES;

function normalizeLanguage(code) {
  if (code === 'other') return 'hne';
  return ALLOWED_LANGUAGES.includes(code) ? code : 'hinglish';
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    phone: user.phone,
    language: normalizeLanguage(user.language),
    profile: {
      name: user.profile?.name ?? null,
      age: user.profile?.age ?? null,
      gender: user.profile?.gender ?? null,
      state: user.profile?.state ?? null,
      district: user.profile?.district ?? null,
      occupation: user.profile?.occupation ?? null,
      annual_income: user.profile?.annual_income ?? null,
      land_acres: user.profile?.land_acres ?? null,
      category: user.profile?.category ?? null,
      extra: user.profile?.extra || {}
    }
  };
}

router.post('/signup', async (req, res) => {
  try {
    const { name, phone, password, language = 'hinglish' } = req.body || {};
    if (!name || !phone || !password) {
      return res.status(400).json({ error: 'Name, phone, and password are required' });
    }
    const cleanPhone = String(phone).trim();
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit phone number' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const existing = await User.findOne({ phone: cleanPhone });
    if (existing) {
      return res.status(409).json({ error: 'Phone number already registered' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const validLang = normalizeLanguage(language);

    const user = await User.create({
      name: String(name).trim(),
      phone: cleanPhone,
      passwordHash,
      language: validLang,
      profile: {
        name: String(name).trim(),
        extra: {}
      }
    });

    const token = signToken(user._id);
    return res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Signup failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body || {};
    if (!phone || !password) {
      return res.status(400).json({ error: 'Phone and password are required' });
    }
    const user = await User.findOne({ phone: String(phone).trim() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid phone or password' });
    }
    const token = signToken(user._id);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Me error:', err);
    return res.status(500).json({ error: 'Failed to load user' });
  }
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { language, profile } = req.body || {};
    if (language) {
      const nextLang = normalizeLanguage(language);
      if (language === 'other' || ALLOWED_LANGUAGES.includes(language)) {
        user.language = nextLang;
      }
    } else if (user.language === 'other') {
      user.language = 'hne';
    }

    if (profile && typeof profile === 'object') {
      const coreKeys = [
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
      if (!user.profile) {
        user.profile = { extra: {} };
      }
      for (const key of coreKeys) {
        if (key in profile) {
          const val = profile[key];
          if (val === '' || val === undefined) {
            user.profile[key] = null;
          } else if (key === 'age' || key === 'annual_income' || key === 'land_acres') {
            const num = Number(val);
            user.profile[key] = Number.isFinite(num) ? num : null;
          } else {
            user.profile[key] = val;
          }
        }
      }
      if (profile.extra && typeof profile.extra === 'object') {
        const mergedExtra = { ...(user.profile.extra || {}) };
        for (const [k, v] of Object.entries(profile.extra)) {
          if (v === '' || v === undefined) {
            delete mergedExtra[k];
          } else {
            mergedExtra[k] = v;
          }
        }
        user.profile.extra = mergedExtra;
        user.markModified('profile.extra');
      }
      user.markModified('profile');
    }

    await user.save();
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
