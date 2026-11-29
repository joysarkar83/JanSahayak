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

export async function callLLMJson({ systemPrompt, userPrompt }) {
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL || 'gpt-4o-mini';
  const baseUrl = process.env.LLM_BASE_URL;

  if (!apiKey) {
    throw new Error('LLM_API_KEY is not configured on the server');
  }

  let rawText = '';

  if (!baseUrl && (model.toLowerCase().startsWith('gemini') || apiKey.startsWith('AIza'))) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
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
          temperature: 0,
          responseMimeType: 'application/json'
        }
      })
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Gemini LLM error ${res.status}: ${errBody}`);
    }
    const data = await res.json();
    rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else if (!baseUrl && model.toLowerCase().startsWith('claude')) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        temperature: 0,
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
    const endpoint = `${(baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`OpenAI-compatible LLM error ${res.status}: ${errBody}`);
    }
    const data = await res.json();
    rawText = data?.choices?.[0]?.message?.content || '';
  }

  const cleaned = stripCodeFences(rawText);
  return JSON.parse(cleaned);
}
