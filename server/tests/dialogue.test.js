import test from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMES_SEED } from '../seed/schemes.js';
import {
  createInitialDialogueState,
  matchDeterministicCommand,
  normalizeFieldToEnglish,
  parseIndianNumberWords,
  processDialogueTurn
} from '../services/dialogue.js';
import { filterAndScoreSchemes } from '../services/schemeMatcher.js';

function makeStubParser(map) {
  return async ({ transcript }) => {
    for (const [pattern, result] of map) {
      if (typeof pattern === 'string' ? transcript.includes(pattern) : pattern.test(transcript)) {
        return result;
      }
    }
    return {
      fields: {
        name: null,
        age: null,
        gender: null,
        state: null,
        district: null,
        occupation: null,
        annual_income: null,
        land_acres: null,
        category: null,
        extra: {}
      },
      intent: 'unclear',
      scheme_query: null,
      confidence: 0.4
    };
  };
}

function fullRes(overrides = {}, intent = 'provide_info', scheme_query = null, confidence = 0.95) {
  const { extra = {}, ...core } = overrides;
  return {
    fields: {
      name: null,
      age: null,
      gender: null,
      state: null,
      district: null,
      occupation: null,
      annual_income: null,
      land_acres: null,
      category: null,
      ...core,
      extra
    },
    intent,
    scheme_query,
    confidence
  };
}

test('1. Full known-scheme path in Hinglish: PM-KISAN -> slot filling -> correction -> read-back -> done', async () => {
  const parseTranscript = makeStubParser([
    ['PM-KISAN', fullRes({}, 'select_scheme', 'PM-KISAN')],
    ['Ramesh', fullRes({ name: 'Ramesh' })],
    ['35', fullRes({ age: 35 })],
    ['male', fullRes({ gender: 'male' })],
    ['Chhattisgarh', fullRes({ state: 'Chhattisgarh' })],
    ['Raipur', fullRes({ district: 'Raipur' })],
    ['kisan', fullRes({ occupation: 'farmer' })],
    ['1.5', fullRes({ land_acres: 1.5 })],
    ['OBC', fullRes({ category: 'OBC' })],
    ['SBIN0001234', fullRes({ extra: { ifsc: 'SBIN0001234' } })],
    ['1234', fullRes({ extra: { aadhaar_last4: '1234' } })],
    ['9988776655', fullRes({ extra: { bank_account: '9988776655' } })],
    ['Suresh', fullRes({ name: 'Suresh' }, 'correction')]
  ]);

  let state = createInitialDialogueState();
  let res = await processDialogueTurn({
    transcript: 'Mujhe PM-KISAN ka form bharna hai',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.selectedSchemeId, 'pm-kisan');
  assert.equal(res.state.stage, 'slot_filling');
  assert.equal(res.state.activeField, 'name');

  // Name (risky -> confirm)
  res = await processDialogueTurn({ transcript: 'Ramesh', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'confirm_risky');
  assert.equal(res.ui.confirm.field, 'name');
  res = await processDialogueTurn({ transcript: 'haan', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.profile.name, 'Ramesh');

  for (const ans of ['35', 'male', 'Chhattisgarh', 'Raipur', 'kisan']) {
    res = await processDialogueTurn({ transcript: ans, state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  }
  assert.equal(res.state.activeField, 'land_acres');

  // Land (risky -> confirm)
  res = await processDialogueTurn({ transcript: '1.5', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'confirm_risky');
  res = await processDialogueTurn({ transcript: 'sahi hai', state: res.state, schemes: SCHEMES_SEED, parseTranscript });

  // Category
  res = await processDialogueTurn({ transcript: 'OBC', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  // Aadhaar last 4
  res = await processDialogueTurn({ transcript: '1234', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  // Bank account (risky)
  res = await processDialogueTurn({ transcript: '9988776655', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'confirm_risky');
  res = await processDialogueTurn({ transcript: 'haan', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  // IFSC (risky)
  res = await processDialogueTurn({ transcript: 'SBIN0001234', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'confirm_risky');
  res = await processDialogueTurn({ transcript: 'haan', state: res.state, schemes: SCHEMES_SEED, parseTranscript });

  assert.equal(res.state.stage, 'read_back');
  assert.ok(res.ui.profileCard);

  // Correction on read-back: name Ramesh -> Suresh
  res = await processDialogueTurn({ transcript: 'naam Suresh badal do', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'confirm_risky');
  res = await processDialogueTurn({ transcript: 'haan', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'read_back');
  assert.equal(res.state.draftFields.name, 'Suresh');

  // Confirm read-back -> done
  res = await processDialogueTurn({ transcript: 'haan sahi hai', state: res.state, schemes: SCHEMES_SEED, parseTranscript });
  assert.equal(res.state.stage, 'done');
});

test('2. Discovery path in Hinglish: "kisan hoon, Raipur, 1.5 acre" -> 5 cards -> "pehla wala"', async () => {
  const parseTranscript = makeStubParser([
    [
      'kisan hoon',
      fullRes({ occupation: 'farmer', district: 'Raipur', state: 'Chhattisgarh', land_acres: 1.5 })
    ]
  ]);

  let res = await processDialogueTurn({
    transcript: 'Pata nahi',
    state: createInitialDialogueState(),
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'discovery');

  res = await processDialogueTurn({
    transcript: 'kisan hoon, Raipur, 1.5 acre',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');
  assert.equal(res.ui.confirm.field, 'land_acres');

  res = await processDialogueTurn({
    transcript: 'haan',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'choose_scheme');
  assert.equal(res.ui.cards.length, 5);
  assert.equal(res.ui.cards[0].scheme.id, 'pm-kisan');

  res = await processDialogueTurn({
    transcript: 'pehla wala',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.selectedSchemeId, 'pm-kisan');
  assert.equal(res.state.stage, 'slot_filling');
});

test('3. Devanagari Hindi conversation: "योजना पता है" -> "महतारी वंदन" -> risky confirmation "हाँ"', async () => {
  const parseTranscript = makeStubParser([
    ['सीता', fullRes({ name: 'Sita' })]
  ]);

  let res = await processDialogueTurn({
    transcript: 'योजना पता है',
    state: createInitialDialogueState(),
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'ask_known');

  res = await processDialogueTurn({
    transcript: 'महतारी वंदन योजना',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.selectedSchemeId, 'mahtari-vandan');
  assert.equal(res.state.stage, 'slot_filling');

  res = await processDialogueTurn({
    transcript: 'मेरा नाम सीता है',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');

  res = await processDialogueTurn({
    transcript: 'हाँ',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.profile.name, 'Sita');
  assert.equal(res.state.stage, 'slot_filling');
});

test('4. Devanagari Hindi ordinal selection "दूसरा" picks second card', async () => {
  const parseTranscript = makeStubParser([
    ['छत्तीसगढ़', fullRes({ state: 'Chhattisgarh', gender: 'female', age: 25 })]
  ]);

  let res = await processDialogueTurn({
    transcript: 'पता नहीं',
    state: createInitialDialogueState(),
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  res = await processDialogueTurn({
    transcript: 'मैं छत्तीसगढ़ की महिला हूं उम्र 25',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'choose_scheme');
  const secondId = res.ui.cards[1].scheme.id;

  res = await processDialogueTurn({
    transcript: 'दूसरा',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.selectedSchemeId, secondId);
});

test('5. English conversation path: "I know the scheme" -> "Atal Pension" -> "skip" -> "yes"', async () => {
  const parseTranscript = makeStubParser([
    ['Atal Pension', fullRes({}, 'select_scheme', 'Atal Pension')],
    ['Anita', fullRes({ name: 'Anita' })]
  ]);

  let res = await processDialogueTurn({
    transcript: 'I know the scheme',
    state: createInitialDialogueState(),
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'ask_known');

  res = await processDialogueTurn({
    transcript: 'Atal Pension',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.selectedSchemeId, 'atal-pension');
  assert.equal(res.state.activeField, 'name');

  res = await processDialogueTurn({
    transcript: 'Anita',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');
  res = await processDialogueTurn({
    transcript: 'yes',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.activeField, 'age');

  res = await processDialogueTurn({
    transcript: 'skip',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.deepEqual(res.state.pendingFields, ['age']);
  assert.equal(res.state.activeField, 'gender');
});

test('6. Self-correction in one sentence: "2 acre... nahi, 1.5 acre zameen hai"', async () => {
  const parseTranscript = makeStubParser([
    ['1.5 acre', fullRes({ land_acres: 1.5 })]
  ]);

  const initial = createInitialDialogueState({ occupation: 'farmer', state: 'Chhattisgarh' });
  let res = await processDialogueTurn({
    transcript: '2 acre... nahi, 1.5 acre zameen hai',
    state: { ...initial, stage: 'discovery' },
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');
  assert.equal(res.ui.confirm.value, 1.5);
});

test('7. Explicit field correction updates ONLY the named field: "income 80,000 nahi 60,000 kar do"', async () => {
  const parseTranscript = makeStubParser([
    ['60,000', fullRes({ annual_income: 60000 }, 'correction')]
  ]);

  const pmay = SCHEMES_SEED.find((s) => s.id === 'pmay-g');
  const state = {
    ...createInitialDialogueState({ name: 'Mohan', age: 30, annual_income: 80000, state: 'Chhattisgarh' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pmay-g',
    selectedScheme: pmay,
    draftFields: { name: 'Mohan', age: 30, annual_income: 80000, state: 'Chhattisgarh' },
    activeField: 'district'
  };

  let res = await processDialogueTurn({
    transcript: 'income 80,000 nahi 60,000 kar do',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');
  assert.equal(res.ui.confirm.field, 'annual_income');
  assert.equal(res.ui.confirm.value, 60000);

  res = await processDialogueTurn({
    transcript: 'haan',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.profile.annual_income, 60000);
  assert.equal(res.state.profile.name, 'Mohan');
  assert.equal(res.state.draftFields.age, 30);
});

test('8. Indian number words parsed accurately: dedh, dhai, saath hazaar, ek lakh', () => {
  assert.equal(parseIndianNumberWords('dedh acre'), 1.5);
  assert.equal(parseIndianNumberWords('dhai lakh'), 250000);
  assert.equal(parseIndianNumberWords('saath hazaar'), 60000);
  assert.equal(parseIndianNumberWords('ek lakh'), 100000);
  assert.equal(parseIndianNumberWords('डेढ़ एकड़'), 1.5);
});

test('9. Low LLM confidence (< 0.7) triggers re-asking and never guesses', async () => {
  const parseTranscript = makeStubParser([
    ['blabla', fullRes({ name: 'GuessName' }, 'provide_info', null, 0.55)]
  ]);
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState(),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    activeField: 'name'
  };

  const res = await processDialogueTurn({
    transcript: 'blabla',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.messageKey, 'chat.lowConfidenceError');
  assert.equal(res.state.profile.name, null);
  assert.equal(res.state.failCount, 1);
});

test('10. Two consecutive failures increment failCount to 2 for text-box focus', async () => {
  const parseTranscript = makeStubParser([]);
  let res = await processDialogueTurn({
    transcript: '',
    state: createInitialDialogueState(),
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.messageKey, 'chat.quietError');
  assert.equal(res.state.failCount, 1);

  res = await processDialogueTurn({
    transcript: '   ',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.failCount, 2);
});

test('11. "Draft banao" during slot_filling creates read_back keeping missing fields null', async () => {
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState({ name: 'Ramesh', occupation: 'farmer' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    draftFields: { name: 'Ramesh', occupation: 'farmer' },
    activeField: 'age'
  };

  const res = await processDialogueTurn({
    transcript: 'Draft banao',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(res.state.stage, 'read_back');
  assert.equal(res.state.draftFields.age, null);
  assert.equal(res.state.draftFields.name, 'Ramesh');
  assert.ok(res.ui.profileCard);
});

test('12. Devanagari "ड्राफ्ट बनाओ" during slot_filling works deterministically', async () => {
  const pmJay = SCHEMES_SEED.find((s) => s.id === 'pm-jay');
  const state = {
    ...createInitialDialogueState({ name: 'Kavita' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-jay',
    selectedScheme: pmJay,
    draftFields: { name: 'Kavita' },
    activeField: 'age'
  };

  const res = await processDialogueTurn({
    transcript: 'ड्राफ्ट बनाओ',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(res.state.stage, 'read_back');
  assert.equal(res.state.draftFields.name, 'Kavita');
});

test('13. Rejecting risky field ("nahi") discards value and re-asks same field', async () => {
  const parseTranscript = makeStubParser([
    ['999999', fullRes({ annual_income: 999999 })]
  ]);
  const pmay = SCHEMES_SEED.find((s) => s.id === 'pmay-g');
  const state = {
    ...createInitialDialogueState(),
    stage: 'slot_filling',
    selectedSchemeId: 'pmay-g',
    selectedScheme: pmay,
    activeField: 'annual_income'
  };

  let res = await processDialogueTurn({
    transcript: '999999',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'confirm_risky');

  res = await processDialogueTurn({
    transcript: 'नहीं',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res.state.stage, 'slot_filling');
  assert.equal(res.state.activeField, 'annual_income');
  assert.equal(res.state.profile.annual_income, null);
});

test('14. "pata nahi" during slot_filling marks field in pendingFields and advances', async () => {
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState({ name: 'Ramesh', age: 40 }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    draftFields: { name: 'Ramesh', age: 40 },
    activeField: 'gender'
  };

  const res = await processDialogueTurn({
    transcript: 'पता नहीं',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.deepEqual(res.state.pendingFields, ['gender']);
  assert.equal(res.state.activeField, 'state');
});

test('15. Deterministic eligibility rules exclude mismatches and never exclude unknowns', () => {
  const womanCG = filterAndScoreSchemes(
    { gender: 'female', age: 25, state: 'Chhattisgarh', annual_income: 120000 },
    SCHEMES_SEED
  );
  assert.ok(womanCG.some((m) => m.scheme.id === 'mahtari-vandan'));
  assert.ok(!womanCG.some((m) => m.scheme.id === 'sukanya-samriddhi'));

  const unknownOnly = filterAndScoreSchemes({}, SCHEMES_SEED);
  assert.equal(unknownOnly.length, 5);
});

test('16. Deterministic matchers recognize Hinglish, Devanagari, and English commands before LLM', () => {
  assert.deepEqual(matchDeterministicCommand('हाँ'), { type: 'yes' });
  assert.deepEqual(matchDeterministicCommand('Theek hai'), { type: 'yes' });
  assert.deepEqual(matchDeterministicCommand('नहीं'), { type: 'no' });
  assert.deepEqual(matchDeterministicCommand('paanchva'), { type: 'ordinal', index: 5 });
  assert.deepEqual(matchDeterministicCommand('तीसरा'), { type: 'ordinal', index: 3 });
  assert.deepEqual(matchDeterministicCommand('3'), { type: 'ordinal', index: 3 });
  assert.deepEqual(matchDeterministicCommand('बदल दो'), { type: 'correction_hint' });
  assert.deepEqual(matchDeterministicCommand('pata nahi'), { type: 'skip' });
});

test('17. Grounded Q&A mid-form answers from Scheme facts and keeps pending question', async () => {
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState({ name: 'Ramesh' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    draftFields: { name: 'Ramesh' },
    activeField: 'age'
  };

  const res = await processDialogueTurn({
    transcript: 'PM-KISAN kya hai?',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });

  assert.equal(res.messageKey, 'chat.qaSchemeInfo');
  assert.equal(res.state.stage, 'slot_filling');
  assert.equal(res.state.activeField, 'age');
  assert.equal(res.params.nextPromptKey, 'questions.age');
  assert.equal(res.meta.facts.portalUrl, 'https://pmkisan.gov.in');
  assert.equal(res.meta.facts.benefitAmountsOrDeadlinesStored, false);
});

test('18. Meta-intents ("dobara bolo", "ruko") preserve state cleanly', async () => {
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState({ name: 'Ramesh' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    draftFields: { name: 'Ramesh' },
    activeField: 'age',
    lastResponse: { messageKey: 'questions.age', params: { field: 'age' }, ui: {} }
  };

  const repeatRes = await processDialogueTurn({
    transcript: 'dobara bolo',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(repeatRes.messageKey, 'questions.age');
  assert.equal(repeatRes.state.activeField, 'age');

  const pauseRes = await processDialogueTurn({
    transcript: 'ruko',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(pauseRes.messageKey, 'chat.metaPaused');
  assert.equal(pauseRes.meta.pauseVoice, true);
  assert.equal(pauseRes.state.activeField, 'age');
});

test('19. Pre-filled profile asks confirmation ONLY for scheme-required fields and accepts "haan"', async () => {
  const savedProfile = {
    name: 'Ramesh',
    state: 'Chhattisgarh',
    occupation: 'farmer',
    annual_income: 60000 // NOT required by PM-KISAN!
  };
  const initialState = createInitialDialogueState(savedProfile);

  const res = await processDialogueTurn({
    transcript: 'PM-KISAN',
    state: { ...initialState, stage: 'ask_known' },
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });

  assert.equal(res.state.stage, 'confirm_prefill');
  const keysAsked = res.ui.prefillConfirm.fields.map((f) => f.key);
  assert.deepEqual(keysAsked, ['name', 'state', 'occupation']);
  assert.ok(!keysAsked.includes('annual_income'));

  const confirmed = await processDialogueTurn({
    transcript: 'haan',
    state: res.state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(confirmed.state.draftFields.name, 'Ramesh');
  assert.equal(confirmed.state.draftFields.state, 'Chhattisgarh');
  assert.equal(confirmed.state.draftFields.occupation, 'farmer');
  assert.equal(confirmed.state.stage, 'slot_filling');
  assert.equal(confirmed.state.activeField, 'age');
});

test('20. Rejecting/correcting pre-filled info updates both draftFields and User profile card in English', async () => {
  const initialState = createInitialDialogueState({
    name: 'Ramesh',
    state: 'Chhattisgarh',
    occupation: 'farmer'
  });

  const step1 = await processDialogueTurn({
    transcript: 'PM-KISAN',
    state: { ...initialState, stage: 'ask_known' },
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(step1.state.stage, 'confirm_prefill');

  // Direct update during confirm_prefill updates profile + draft cleanly
  const parseTranscript = makeStubParser([
    ['Kiran', fullRes({ name: 'Kiran' }, 'correction')]
  ]);
  const step2 = await processDialogueTurn({
    transcript: 'naam Kiran kar do',
    state: step1.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });

  assert.equal(step2.state.profile.name, 'Kiran');
  assert.equal(step2.state.draftFields.name, 'Kiran');
  assert.equal(step2.state.stage, 'confirm_prefill');
  assert.deepEqual(
    step2.state.prefillConfirmQueue.map((f) => f.key),
    ['state', 'occupation']
  );

  // Confirm remaining fields
  const step3 = await processDialogueTurn({
    transcript: 'yes',
    state: step2.state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(step3.state.stage, 'slot_filling');
  assert.equal(step3.state.activeField, 'age');

  // English-only field normalization test
  assert.equal(normalizeFieldToEnglish('gender', 'महिला'), 'female');
  assert.equal(normalizeFieldToEnglish('house_type', 'कच्चा'), 'kutcha');
  assert.equal(normalizeFieldToEnglish('occupation', 'किसान'), 'farmer');
});

test('21. Friendly casual conversation keeps form state and steers back to active goal', async () => {
  const pmKisan = SCHEMES_SEED.find((s) => s.id === 'pm-kisan');
  const state = {
    ...createInitialDialogueState({ name: 'Ramesh' }),
    stage: 'slot_filling',
    selectedSchemeId: 'pm-kisan',
    selectedScheme: pmKisan,
    draftFields: { name: 'Ramesh' },
    activeField: 'age'
  };

  // Deterministic friendly phrase mid-form
  const res1 = await processDialogueTurn({
    transcript: 'Hi Sahayak, how are you today?',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript: makeStubParser([])
  });
  assert.equal(res1.messageKey, 'chat.generalConversation');
  assert.equal(res1.state.stage, 'slot_filling');
  assert.equal(res1.state.activeField, 'age');
  assert.equal(res1.state.failCount, 0);
  assert.equal(res1.params.nextPromptKey, 'questions.age');

  // LLM-detected general conversation intent
  const parseTranscript = makeStubParser([
    ['weather', fullRes({}, 'conversation', null, 0.9)]
  ]);
  const res2 = await processDialogueTurn({
    transcript: 'Nice weather outside',
    state,
    schemes: SCHEMES_SEED,
    parseTranscript
  });
  assert.equal(res2.messageKey, 'chat.generalConversation');
  assert.equal(res2.meta.intent, 'conversation');
  assert.equal(res2.state.activeField, 'age');
});
