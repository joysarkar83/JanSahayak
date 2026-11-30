import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTextForSpeech, wrapPcmAsWav } from '../routes/tts.js';

test('TTS cleanTextForSpeech strips emojis, URLs, markdown, and bullets cleanly', () => {
  const dirty = '• **Namaste** Ramesh ji! Visit https://pmkisan.gov.in for details 😊 #scheme';
  const clean = cleanTextForSpeech(dirty);
  assert.equal(clean.includes('http'), false);
  assert.equal(clean.includes('**'), false);
  assert.equal(clean.includes('😊'), false);
  assert.ok(clean.includes('Namaste'));
});

test('TTS wrapPcmAsWav produces valid 44-byte RIFF/WAVE header around PCM data', () => {
  const pcm = Buffer.alloc(4800, 0x11);
  const wav = wrapPcmAsWav(pcm, 24000);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.length, 44 + 4800);
});
