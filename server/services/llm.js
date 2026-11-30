function stripCodeFences(text) {
  const trimmed = String(text || '').trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

const DEFAULT_GEMINI_FALLBACKS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.7-flash'
];

export function isGeminiProvider(model = '', apiKey = '', baseUrl = '') {
  if (baseUrl) return false;
  return (
    String(model).toLowerCase().startsWith('gemini') ||
    String(apiKey).trim().startsWith('AIza')
  );
}

export function buildGeminiModelChain(primaryModel) {
  const customList = String(process.env.LLM_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const candidates = [primaryModel, ...customList, ...DEFAULT_GEMINI_FALLBACKS].filter(Boolean);
  return [...new Set(candidates)];
}

async function callSingleGemini({ apiKey, model, systemPrompt, userPrompt, temperature, signal }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }]
        }
      ],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json'
      }
    })
  });
  if (!res.ok) {
    const errBody = await res.text();
    const err = new Error(`Gemini LLM error ${res.status}: ${errBody}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

async function callOpenAICompatible({ apiKey, model, baseUrl, systemPrompt, userPrompt, temperature, signal }) {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const res = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });
  if (!res.ok) {
    const errBody = await res.text();
    const err = new Error(`OpenAI-compatible LLM error ${res.status}: ${errBody}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

export async function callLLMJson({
  systemPrompt,
  userPrompt,
  temperature = 0,
  timeoutMs = 0,
  _geminiCaller = callSingleGemini,
  _openaiCaller = callOpenAICompatible
}) {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = (process.env.LLM_MODEL || 'gemini-flash-lite-latest').trim();
  let baseUrl = process.env.LLM_BASE_URL?.trim() || '';
  let groqKey = process.env.GROQ_API_KEY?.trim() || '';

  // Guard against a Groq API key pasted into LLM_BASE_URL by mistake
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    if (baseUrl.startsWith('gsk_') && !groqKey) {
      groqKey = baseUrl;
    }
    console.warn('LLM_BASE_URL does not start with http(s):// — ignoring invalid LLM_BASE_URL.');
    baseUrl = '';
  }

  if (!apiKey && !groqKey) {
    const err = new Error('LLM API key not set (configure LLM_API_KEY or GROQ_API_KEY).');
    err.status = 503;
    err.code = 'LLM_KEY_MISSING';
    throw err;
  }

  const controller = timeoutMs > 0 ? new AbortController() : null;
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const signal = controller?.signal;

  try {
    let rawText = '';

    if (!apiKey && groqKey) {
      rawText = await _openaiCaller({
        apiKey: groqKey,
        model: (process.env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile').trim(),
        baseUrl: 'https://api.groq.com/openai/v1',
        systemPrompt,
        userPrompt,
        temperature,
        signal
      });
    } else if (isGeminiProvider(model, apiKey, baseUrl)) {
      const chain = buildGeminiModelChain(model);
      let lastErr = null;
      for (const candidateModel of chain) {
        try {
          rawText = await _geminiCaller({
            apiKey,
            model: candidateModel,
            systemPrompt,
            userPrompt,
            temperature,
            signal
          });
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          const status = err?.status;
          // Retry next model in chain on rate-limit (429), demand spike (503/502), or retired model (404)
          if (status === 429 || status === 503 || status === 502 || status === 404) {
            continue;
          }
          throw err;
        }
      }

      // Optional Groq free-tier fallback if all Gemini models are rate-limited
      if (lastErr && groqKey) {
        rawText = await _openaiCaller({
          apiKey: groqKey,
          model: (process.env.GROQ_LLM_MODEL || 'llama-3.3-70b-versatile').trim(),
          baseUrl: 'https://api.groq.com/openai/v1',
          systemPrompt,
          userPrompt,
          temperature,
          signal
        });
        lastErr = null;
      }

      if (lastErr) {
        throw lastErr;
      }
    } else if (!baseUrl && model.toLowerCase().startsWith('claude')) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal,
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          temperature,
          system: `${systemPrompt}\nRespond ONLY with valid JSON.`,
          messages: [{ role: 'user', content: userPrompt }]
        })
      });
      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Anthropic LLM error ${res.status}: ${errBody}`);
      }
      const data = await res.json();
      rawText = data?.content?.[0]?.text || '';
    } else {
      rawText = await _openaiCaller({
        apiKey,
        model,
        baseUrl: baseUrl || 'https://api.openai.com/v1',
        systemPrompt,
        userPrompt,
        temperature,
        signal
      });
    }

    const cleaned = stripCodeFences(rawText);
    return JSON.parse(cleaned);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
