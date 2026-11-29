import express from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const WISPR_TOKEN_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/generate_access_token';
const WISPR_WS_URL = 'wss://platform-api.wisprflow.ai/api/v1/dash/client_ws';

router.post('/token', requireAuth, async (req, res) => {
  const apiKey = process.env.WISPR_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'WISPR_API_KEY is not configured on the server'
    });
  }

  try {
    const response = await fetch(WISPR_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: apiKey.startsWith('Bearer ') ? apiKey : `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: `jansahayak_${req.userId}`,
        duration_secs: 600,
        metadata: {
          app: 'jansahayak',
          user_id: String(req.userId)
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Wispr token error:', response.status, errText);
      return res.status(502).json({ error: 'Failed to generate Wispr Flow client token' });
    }

    const data = await response.json();
    return res.json({
      access_token: data.access_token,
      expires_in: data.expires_in || 600,
      ws_url: WISPR_WS_URL
    });
  } catch (err) {
    console.error('Wispr token request error:', err);
    return res.status(500).json({ error: 'Voice token service error' });
  }
});

export default router;
