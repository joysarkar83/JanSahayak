import test from 'node:test';
import assert from 'node:assert/strict';
import { composeReply, translateReplyForLanguage, validateComposedReply } from '../services/persona.js';

test('Persona validator accepts valid Hinglish reply with Devanagari speech and 1 question', () => {
  const res = validateComposedReply(
    {
      display: 'Bahut badhiya Ramesh ji. Kya aapki annual income 60,000 rupaye hai?',
      speech: 'बहुत बढ़िया रमेश जी। क्या आपकी annual income 60000 रुपये है?'
    },
    { mustInclude: ['Ramesh', '60000'], language: 'hinglish' }
  );
  assert.equal(res.valid, true);
});

test('Persona validator rejects reply exceeding 240 chars', () => {
  const longText = 'A'.repeat(245) + '?';
  const res = validateComposedReply(
    { display: longText, speech: 'नमस्ते?' },
    { language: 'hinglish' }
  );
  assert.equal(res.valid, false);
});

test('Persona validator rejects missing mustInclude value', () => {
  const res = validateComposedReply(
    {
      display: 'Ji, main samajh gaya. Aapki umar kya hai?',
      speech: 'जी, मैं समझ गया। आपकी उम्र क्या है?'
    },
    { mustInclude: ['PM-KISAN'], language: 'hinglish' }
  );
  assert.equal(res.valid, false);
});

test('Persona validator requires exactly 1 question mark when requested', () => {
  const twoQs = validateComposedReply(
    {
      display: 'Kya naam Ramesh hai? Aur umar kya hai?',
      speech: 'क्या नाम रमेश है? और उम्र क्या है?'
    },
    { language: 'hinglish', requireSingleQuestion: true }
  );
  assert.equal(twoQs.valid, false);

  const zeroQs = validateComposedReply(
    {
      display: 'Aapka form save ho gaya hai.',
      speech: 'आपका form save हो गया है।'
    },
    { language: 'hinglish', requireSingleQuestion: true }
  );
  assert.equal(zeroQs.valid, false);
});

test('Persona validator rejects URLs, emojis, markdown, and bullets in speech', () => {
  const withUrl = validateComposedReply(
    { display: 'Portal dekhein?', speech: 'पोर्टल https://pmkisan.gov.in देखें?' },
    { language: 'hi' }
  );
  assert.equal(withUrl.valid, false);

  const withMarkdown = validateComposedReply(
    { display: 'Badhiya?', speech: 'आपका **नाम** क्या है?' },
    { language: 'hi' }
  );
  assert.equal(withMarkdown.valid, false);
});

test('Persona composeReply falls back cleanly on timeout or rejection', async () => {
  const slowOrFailingLLM = async () => {
    throw new Error('Aborted due to 2.5s timeout');
  };

  const out = await composeReply({
    directive: { stage: 'slot_filling', mustInclude: [] },
    language: 'hinglish',
    fallbackDisplay: 'Aapki umar kitni saal hai?',
    fallbackSpeech: 'आपकी उम्र कितनी साल है?',
    callLLM: slowOrFailingLLM
  });

  assert.equal(out.usedFallback, true);
  assert.equal(out.display, 'Aapki umar kitni saal hai?');
  assert.equal(out.speech, 'आपकी उम्र कितनी साल है?');
});

test('Persona composeReply passes valid LLM reply without fallback', async () => {
  const stubLLM = async () => ({
    display: 'PM-KISAN kisanon ke liye yojana hai. Aapki umar kya hai?',
    speech: 'PM-KISAN किसानों के लिए योजना है। आपकी उम्र क्या है?'
  });

  const out = await composeReply({
    directive: { stage: 'qa', mustInclude: ['PM-KISAN'], facts: { name: 'PM-KISAN' } },
    language: 'hinglish',
    fallbackDisplay: 'Fallback?',
    fallbackSpeech: 'Fallback?',
    callLLM: stubLLM
  });

  assert.equal(out.usedFallback, false);
  assert.ok(out.display.includes('PM-KISAN'));
});

test('Persona composeReply forwards user Profile Card to LLM and allows general-purpose responses', async () => {
  let receivedPayload = null;
  const stubLLM = async ({ userPrompt }) => {
    receivedPayload = JSON.parse(userPrompt);
    return {
      display: `Aapka naam ${receivedPayload.userProfile.name} hai aur aap ${receivedPayload.userProfile.district}, ${receivedPayload.userProfile.state} se hain. Aage kis yojana mein madad chahiye?`,
      speech: `आपका नाम ${receivedPayload.userProfile.name} है और आप ${receivedPayload.userProfile.district}, ${receivedPayload.userProfile.state} से हैं। आगे किस योजना में मदद चाहिए?`
    };
  };

  const out = await composeReply({
    directive: { stage: 'greeting', intent: 'conversation' },
    user: {
      name: 'Ramesh Kumar',
      profile: {
        name: 'Ramesh Kumar',
        state: 'Chhattisgarh',
        district: 'Raipur',
        occupation: 'farmer',
        extra: {}
      }
    },
    language: 'hinglish',
    fallbackDisplay: 'Fallback?',
    fallbackSpeech: 'Fallback?',
    callLLM: stubLLM
  });

  assert.equal(receivedPayload.userProfile.district, 'Raipur');
  assert.equal(receivedPayload.userProfile.state, 'Chhattisgarh');
  assert.equal(out.usedFallback, false);
  assert.ok(out.display.includes('Raipur'));
});

test('Persona validator enforces target language script for en and bn and supports translateReplyForLanguage', async () => {
  const leakRes = validateComposedReply(
    {
      display: 'Namaste, आप कैसे हैं?',
      speech: 'नमस्ते, आप कैसे हैं?'
    },
    { language: 'en' }
  );
  assert.equal(leakRes.valid, false);

  const okEn = validateComposedReply(
    {
      display: 'Hi, how may I help you today?',
      speech: 'Hi, how may I help you today?'
    },
    { language: 'en' }
  );
  assert.equal(okEn.valid, true);

  const badBn = validateComposedReply(
    { display: 'Hello there?', speech: 'Hello there?' },
    { language: 'bn' }
  );
  assert.equal(badBn.valid, false);

  const translated = await translateReplyForLanguage({
    text: 'Your saved district is Raipur.',
    language: 'bn',
    fallbackDisplay: 'Fallback',
    fallbackSpeech: 'Fallback',
    callLLM: async () => ({
      display: 'আপনার সংরক্ষিত জেলা রায়পুর।',
      speech: 'আপনার সংরক্ষিত জেলা রায়পুর।'
    })
  });
  assert.equal(translated.usedFallback, false);
  assert.ok(translated.display.includes('রায়পুর'));
});
