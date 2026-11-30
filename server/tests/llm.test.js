import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGeminiModelChain, callLLMJson } from '../services/llm.js';

test('buildGeminiModelChain puts primary model first without duplicates', () => {
  const chain = buildGeminiModelChain('gemini-3.5-flash-lite');
  assert.equal(chain[0], 'gemini-3.5-flash-lite');
  assert.equal(new Set(chain).size, chain.length);
  assert.ok(chain.includes('gemini-flash-lite-latest'));
});

test('callLLMJson automatically falls back when primary Gemini model hits 429 or 503', async () => {
  const prevKey = process.env.LLM_API_KEY;
  const prevModel = process.env.LLM_MODEL;
  process.env.LLM_API_KEY = 'AIzaTestKeyForUnitTest';
  process.env.LLM_MODEL = 'gemini-4-hydrogen';

  const tried = [];
  const stubGemini = async ({ model }) => {
    tried.push(model);
    if (model === 'gemini-4-hydrogen') {
      const err = new Error('Rate limit 429');
      err.status = 429;
      throw err;
    }
    return JSON.stringify({ ok: true, modelUsed: model });
  };

  try {
    const out = await callLLMJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      _geminiCaller: stubGemini
    });
    assert.equal(out.ok, true);
    assert.deepEqual(tried, ['gemini-4-hydrogen', 'gemini-flash-lite-latest']);
  } finally {
    process.env.LLM_API_KEY = prevKey;
    process.env.LLM_MODEL = prevModel;
  }
});
