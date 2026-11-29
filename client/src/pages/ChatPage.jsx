import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FieldChecklist from '../components/FieldChecklist.jsx';
import { useVoice } from '../hooks/useVoice.js';
import { getFieldLabel, getFieldQuestion, getStrings } from '../i18n/index.js';
import { apiRequest, saveDraftLocal, setSavedUser } from '../utils/api.js';

const RISKY_FIELDS = new Set(['name', 'annual_income', 'land_acres', 'bank_account', 'ifsc']);
const CORE_PROFILE_KEYS = new Set([
  'name',
  'age',
  'gender',
  'state',
  'district',
  'occupation',
  'annual_income',
  'land_acres',
  'category'
]);

const ORDINAL_MAP = {
  pehla: 1,
  pahla: 1,
  first: 1,
  ek: 1,
  '1': 1,
  dusra: 2,
  doosra: 2,
  second: 2,
  do: 2,
  '2': 2,
  teesra: 3,
  tisra: 3,
  third: 3,
  teen: 3,
  '3': 3,
  chautha: 4,
  fourth: 4,
  char: 4,
  '4': 4,
  paanchva: 5,
  panchva: 5,
  fifth: 5,
  paanch: 5,
  '5': 5
};

function detectOrdinalOption(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (const w of words) {
    if (ORDINAL_MAP[w]) return ORDINAL_MAP[w];
  }
  return null;
}

function buildRiskyConfirmPrompt(key, value) {
  if (key === 'name') return `Kya aapka naam ${value} hai?`;
  if (key === 'annual_income') return `Kya aapki aay ${value} rupaye hai?`;
  if (key === 'land_acres') return `Kya aapke paas ${value} acre zameen hai?`;
  if (key === 'bank_account') return `Kya aapka bank khata number ${value} hai?`;
  if (key === 'ifsc') return `Kya aapka IFSC code ${value} hai?`;
  return `Kya ${key} ka maan ${value} sahi hai?`;
}

function mergeProfileFields(currentProfile, updates) {
  const next = {
    name: currentProfile?.name ?? null,
    age: currentProfile?.age ?? null,
    gender: currentProfile?.gender ?? null,
    state: currentProfile?.state ?? null,
    district: currentProfile?.district ?? null,
    occupation: currentProfile?.occupation ?? null,
    annual_income: currentProfile?.annual_income ?? null,
    land_acres: currentProfile?.land_acres ?? null,
    category: currentProfile?.category ?? null,
    extra: { ...(currentProfile?.extra || {}) }
  };

  for (const [k, v] of Object.entries(updates || {})) {
    if (v === undefined || v === null || v === '') continue;
    if (CORE_PROFILE_KEYS.has(k)) {
      next[k] = v;
    } else {
      next.extra[k] = v;
    }
  }
  return next;
}

function buildPrefilledDraftFields(scheme, profile, existingFields = {}) {
  const fields = { ...existingFields };
  for (const key of scheme.requiredFields) {
    if (fields[key] === undefined || fields[key] === null || fields[key] === '') {
      if (profile?.[key] !== undefined && profile?.[key] !== null && profile?.[key] !== '') {
        fields[key] = profile[key];
      } else if (
        profile?.extra?.[key] !== undefined &&
        profile?.extra?.[key] !== null &&
        profile?.extra?.[key] !== ''
      ) {
        fields[key] = profile.extra[key];
      } else {
        fields[key] = null;
      }
    }
  }
  return fields;
}

function getNextMissingField(scheme, draftFields, pendingFields) {
  if (!scheme) return null;
  for (const key of scheme.requiredFields) {
    const val = draftFields?.[key];
    const isFilled = val !== undefined && val !== null && val !== '';
    if (!isFilled && !pendingFields.includes(key)) {
      return key;
    }
  }
  return null;
}

export default function ChatPage({ user, onUserUpdate }) {
  const navigate = useNavigate();
  const language = user?.language || 'hinglish';
  const s = getStrings(language);

  const [messages, setMessages] = useState([
    {
      id: 'init-1',
      role: 'assistant',
      text: s.chat.initialPrompt,
      type: 'initial_quick'
    }
  ]);
  const [stage, setStage] = useState('initial'); // initial | ask_scheme | discovery | choose_scheme | slot_filling | confirm_risky | read_back | done
  const [profile, setProfile] = useState(() => user?.profile || { extra: {} });
  const [selectedScheme, setSelectedScheme] = useState(null);
  const [matchedSchemes, setMatchedSchemes] = useState([]);
  const [draft, setDraft] = useState(null);
  const [draftFields, setDraftFields] = useState({});
  const [pendingFields, setPendingFields] = useState([]);
  const [activeField, setActiveField] = useState(null);
  const [riskyQueue, setRiskyQueue] = useState([]); // [{ key, value }]
  const [failCountOnField, setFailCountOnField] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [networkNotice, setNetworkNotice] = useState('');

  const textInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const spokenInitRef = useRef(false);

  // Latest state ref so voice callback never sees stale state
  const stateRef = useRef({});
  stateRef.current = {
    stage,
    profile,
    selectedScheme,
    matchedSchemes,
    draft,
    draftFields,
    pendingFields,
    activeField,
    riskyQueue,
    failCountOnField
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleUserTextRef = useRef(null);

  const handleQuietFailure = useCallback(() => {
    const cur = stateRef.current;
    const nextFails = cur.failCountOnField + 1;
    setFailCountOnField(nextFails);
    const msg = s.chat.quietError;
    setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: msg }]);
    speakRef.current?.(msg);
    if (nextFails >= 2) {
      textInputRef.current?.focus();
      setManualEditModeRef.current?.(true);
    }
  }, [s.chat.quietError]);

  const voice = useVoice({
    language,
    onAutoSend: (text) => {
      handleUserTextRef.current?.(text);
    },
    onQuietTranscript: handleQuietFailure
  });

  const speakRef = useRef(voice.speak);
  speakRef.current = voice.speak;
  const setManualEditModeRef = useRef(voice.setManualEditMode);
  setManualEditModeRef.current = voice.setManualEditMode;

  useEffect(() => {
    if (!spokenInitRef.current) {
      spokenInitRef.current = true;
      voice.speak(s.chat.initialPrompt);
    }
  }, []);

  const addAssistantMessage = useCallback(
    (text, extra = {}) => {
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, role: 'assistant', text, ...extra }
      ]);
      voice.speak(text);
    },
    [voice]
  );

  const persistProfileAndDraft = useCallback(
    async (nextProfile, schemeObj, nextDraftFields, nextPendingFields, existingDraft) => {
      setNetworkNotice('');
      let updatedDraft = existingDraft;

      // 1. Save profile
      try {
        const res = await apiRequest(
          '/api/auth/profile',
          {
            method: 'PUT',
            body: JSON.stringify({ profile: nextProfile })
          },
          { retryOnce: true }
        );
        if (res.user) {
          setSavedUser(res.user);
          onUserUpdate?.(res.user);
        }
      } catch {
        setNetworkNotice(s.chat.networkSavedLocal);
      }

      // 2. Save draft if a scheme is selected
      if (schemeObj) {
        const localPayload = {
          draft: {
            _id: existingDraft?._id || 'local',
            schemeId: schemeObj.id,
            fields: nextDraftFields,
            pendingFields: nextPendingFields,
            updatedAt: new Date().toISOString()
          },
          scheme: schemeObj
        };
        try {
          if (existingDraft?._id && existingDraft._id !== 'local') {
            const dRes = await apiRequest(
              `/api/drafts/${existingDraft._id}`,
              {
                method: 'PUT',
                body: JSON.stringify({
                  fields: nextDraftFields,
                  pendingFields: nextPendingFields
                })
              },
              { retryOnce: true }
            );
            updatedDraft = dRes.draft;
          } else {
            const dRes = await apiRequest(
              '/api/drafts',
              {
                method: 'POST',
                body: JSON.stringify({
                  schemeId: schemeObj.id,
                  fields: nextDraftFields,
                  pendingFields: nextPendingFields
                })
              },
              { retryOnce: true }
            );
            updatedDraft = dRes.draft;
          }
          setDraft(updatedDraft);
          saveDraftLocal({ draft: updatedDraft, scheme: schemeObj });
        } catch {
          setNetworkNotice(s.chat.networkSavedLocal);
          saveDraftLocal(localPayload);
          if (!updatedDraft) {
            updatedDraft = localPayload.draft;
            setDraft(updatedDraft);
          }
        }
      }

      return updatedDraft;
    },
    [onUserUpdate, s.chat.networkSavedLocal]
  );

  const triggerReadBack = useCallback(
    (schemeObj, fieldsObj, savedDraftObj) => {
      setStage('read_back');
      setActiveField(null);

      const summaryParts = schemeObj.requiredFields.map((k) => {
        const val = fieldsObj?.[k];
        const label = getFieldLabel(language, k);
        return `${label}: ${val !== null && val !== undefined && val !== '' ? val : s.helper.emptyValue}`;
      });

      const spokenText = `${schemeObj.name}. ${summaryParts.join('. ')}. ${s.chat.readBackAsk}`;
      addAssistantMessage(s.chat.readBackAsk, {
        type: 'read_back',
        scheme: schemeObj,
        fields: fieldsObj,
        draftId: savedDraftObj?._id || 'local',
        speakOverride: spokenText
      });
      // Speak full draft aloud
      voice.speak(spokenText);
    },
    [addAssistantMessage, language, s.chat.readBackAsk, s.helper.emptyValue, voice]
  );

  const advanceSlotFilling = useCallback(
    async (schemeObj, nextProfile, nextFields, nextPending, existingDraft) => {
      const nextMissing = getNextMissingField(schemeObj, nextFields, nextPending);
      if (!nextMissing) {
        triggerReadBack(schemeObj, nextFields, existingDraft);
        return;
      }
      setStage('slot_filling');
      setActiveField(nextMissing);
      setFailCountOnField(0);
      const q = getFieldQuestion(language, nextMissing);
      addAssistantMessage(q);
    },
    [addAssistantMessage, language, triggerReadBack]
  );

  const selectScheme = useCallback(
    async (schemeObj, currentProfile) => {
      const prefilled = buildPrefilledDraftFields(schemeObj, currentProfile, {});
      setSelectedScheme(schemeObj);
      setDraftFields(prefilled);
      setPendingFields([]);
      setMatchedSchemes([]);

      const savedDraft = await persistProfileAndDraft(
        currentProfile,
        schemeObj,
        prefilled,
        [],
        null
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a-sel-${Date.now()}`,
          role: 'assistant',
          text: `${s.chat.schemeSelectedPrefix} ${schemeObj.name}`
        }
      ]);

      await advanceSlotFilling(schemeObj, currentProfile, prefilled, [], savedDraft);
    },
    [advanceSlotFilling, persistProfileAndDraft, s.chat.schemeSelectedPrefix]
  );

  const runSchemeMatching = useCallback(
    async (currentProfile) => {
      try {
        const data = await apiRequest(
          '/api/schemes/match',
          {
            method: 'POST',
            body: JSON.stringify({ profile: currentProfile })
          },
          { retryOnce: true }
        );
        const matches = data.matches || [];
        if (matches.length === 0) {
          setStage('discovery');
          addAssistantMessage(s.chat.noMatchError);
          return;
        }
        setMatchedSchemes(matches);
        setStage('choose_scheme');
        addAssistantMessage(s.chat.selectCardPrompt, {
          type: 'scheme_cards',
          matches
        });
      } catch {
        setStage('discovery');
        addAssistantMessage(s.chat.noMatchError);
      }
    },
    [addAssistantMessage, s.chat.noMatchError, s.chat.selectCardPrompt]
  );

  const processRiskyQueueOrContinue = useCallback(
    async (queue, curProfile, curScheme, curDraftFields, curPending, curDraft) => {
      if (queue.length > 0) {
        setRiskyQueue(queue);
        setStage('confirm_risky');
        const nextItem = queue[0];
        const confirmText = buildRiskyConfirmPrompt(nextItem.key, nextItem.value);
        addAssistantMessage(confirmText, {
          type: 'confirm_risky',
          fieldKey: nextItem.key,
          fieldValue: nextItem.value
        });
        return;
      }

      setRiskyQueue([]);
      if (curScheme) {
        await advanceSlotFilling(curScheme, curProfile, curDraftFields, curPending, curDraft);
      } else {
        await runSchemeMatching(curProfile);
      }
    },
    [addAssistantMessage, advanceSlotFilling, runSchemeMatching]
  );

  const handleQuickAction = useCallback(
    async (action) => {
      if (action === 'know_scheme') {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: s.chat.quickKnow }]);
        setStage('ask_scheme');
        addAssistantMessage(s.chat.askSchemeName);
      } else if (action === 'dont_know_scheme') {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: s.chat.quickDontKnow }]);
        setStage('discovery');
        addAssistantMessage(s.chat.askUserDetails);
      }
    },
    [addAssistantMessage, s.chat.askSchemeName, s.chat.askUserDetails, s.chat.quickDontKnow, s.chat.quickKnow]
  );

  const handleDraftBanao = useCallback(async () => {
    const cur = stateRef.current;
    if (!cur.selectedScheme) {
      addAssistantMessage(s.chat.askSchemeName);
      setStage('ask_scheme');
      return;
    }
    const filledWithNulls = buildPrefilledDraftFields(cur.selectedScheme, cur.profile, cur.draftFields);
    setDraftFields(filledWithNulls);
    const saved = await persistProfileAndDraft(
      cur.profile,
      cur.selectedScheme,
      filledWithNulls,
      cur.pendingFields,
      cur.draft
    );
    triggerReadBack(cur.selectedScheme, filledWithNulls, saved);
  }, [addAssistantMessage, persistProfileAndDraft, s.chat.askSchemeName, triggerReadBack]);

  const handleConfirmRiskyClick = useCallback(
    async (accepted) => {
      const cur = stateRef.current;
      if (cur.riskyQueue.length === 0) return;
      const [head, ...rest] = cur.riskyQueue;

      if (accepted) {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: s.chat.confirmYes }]);
        const nextProfile = mergeProfileFields(cur.profile, { [head.key]: head.value });
        setProfile(nextProfile);

        let nextDraftFields = { ...cur.draftFields };
        let nextPending = cur.pendingFields.filter((k) => k !== head.key);
        if (cur.selectedScheme) {
          nextDraftFields[head.key] = head.value;
          setDraftFields(nextDraftFields);
          setPendingFields(nextPending);
        }

        const saved = await persistProfileAndDraft(
          nextProfile,
          cur.selectedScheme,
          nextDraftFields,
          nextPending,
          cur.draft
        );
        await processRiskyQueueOrContinue(
          rest,
          nextProfile,
          cur.selectedScheme,
          nextDraftFields,
          nextPending,
          saved
        );
      } else {
        setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: s.chat.confirmNo }]);
        setRiskyQueue(rest);
        setActiveField(head.key);
        setStage(cur.selectedScheme ? 'slot_filling' : 'discovery');
        addAssistantMessage(getFieldQuestion(language, head.key));
      }
    },
    [
      addAssistantMessage,
      language,
      persistProfileAndDraft,
      processRiskyQueueOrContinue,
      s.chat.confirmNo,
      s.chat.confirmYes
    ]
  );

  const handleUserText = useCallback(
    async (rawText) => {
      const text = String(rawText || '').trim();
      if (!text) {
        handleQuietFailure();
        return;
      }

      setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }]);
      setBusy(true);

      const cur = stateRef.current;
      const lower = text.toLowerCase();

      try {
        // Shortcut check for "Draft banao"
        if (lower.includes('draft banao') || lower === 'draft') {
          await handleDraftBanao();
          return;
        }

        // Initial quick choices by voice
        if (cur.stage === 'initial') {
          if (lower.includes('yojana pata hai') || lower === 'pata hai') {
            setStage('ask_scheme');
            addAssistantMessage(s.chat.askSchemeName);
            return;
          }
          if (lower === 'pata nahi' || lower === 'nahi pata') {
            setStage('discovery');
            addAssistantMessage(s.chat.askUserDetails);
            return;
          }
        }

        // Option selection by voice ("pehla", "dusra", etc.)
        if (cur.stage === 'choose_scheme' && cur.matchedSchemes.length > 0) {
          const optIdx = detectOrdinalOption(text);
          if (optIdx && optIdx >= 1 && optIdx <= cur.matchedSchemes.length) {
            const chosen = cur.matchedSchemes[optIdx - 1].scheme;
            await selectScheme(chosen, cur.profile);
            return;
          }
        }

        const parsed = await apiRequest(
          '/api/chat/parse',
          {
            method: 'POST',
            body: JSON.stringify({
              transcript: text,
              currentProfile: cur.profile,
              activeField: cur.activeField,
              pendingConfirmField: cur.riskyQueue[0]?.key || null,
              stage: cur.stage
            })
          },
          { retryOnce: true }
        );

        // Low confidence (< 0.7): ask again, never guess
        if (parsed.confidence < 0.7 || parsed.intent === 'unclear') {
          const nextFails = cur.failCountOnField + 1;
          setFailCountOnField(nextFails);
          addAssistantMessage(s.chat.lowConfidenceError);
          if (nextFails >= 2) {
            textInputRef.current?.focus();
            voice.setManualEditMode(true);
          }
          return;
        }

        setFailCountOnField(0);

        // Handle "create_draft"
        if (parsed.intent === 'create_draft') {
          await handleDraftBanao();
          return;
        }

        // Handle initial intents from LLM
        if (cur.stage === 'initial') {
          if (parsed.intent === 'know_scheme') {
            setStage('ask_scheme');
            addAssistantMessage(s.chat.askSchemeName);
            return;
          }
          if (parsed.intent === 'dont_know_scheme') {
            setStage('discovery');
            addAssistantMessage(s.chat.askUserDetails);
            return;
          }
        }

        // Handle choosing scheme from cards via LLM option_index
        if (cur.stage === 'choose_scheme' && cur.matchedSchemes.length > 0) {
          const idx = Number(parsed.fields?.extra?.option_index || detectOrdinalOption(text));
          if (idx >= 1 && idx <= cur.matchedSchemes.length) {
            await selectScheme(cur.matchedSchemes[idx - 1].scheme, cur.profile);
            return;
          }
        }

        // Handle explicit scheme selection (Step 2)
        if (parsed.matchedScheme && (!cur.selectedScheme || parsed.intent === 'select_scheme')) {
          await selectScheme(parsed.matchedScheme, cur.profile);
          return;
        }

        // Handle risky field confirmation state
        if (cur.stage === 'confirm_risky' && cur.riskyQueue.length > 0) {
          const [head, ...rest] = cur.riskyQueue;
          if (parsed.intent === 'confirm_yes') {
            const nextProfile = mergeProfileFields(cur.profile, { [head.key]: head.value });
            setProfile(nextProfile);
            const nextDraftFields = { ...cur.draftFields };
            let nextPending = cur.pendingFields;
            if (cur.selectedScheme) {
              nextDraftFields[head.key] = head.value;
              nextPending = nextPending.filter((k) => k !== head.key);
              setDraftFields(nextDraftFields);
              setPendingFields(nextPending);
            }
            const saved = await persistProfileAndDraft(
              nextProfile,
              cur.selectedScheme,
              nextDraftFields,
              nextPending,
              cur.draft
            );
            await processRiskyQueueOrContinue(
              rest,
              nextProfile,
              cur.selectedScheme,
              nextDraftFields,
              nextPending,
              saved
            );
            return;
          }
          if (parsed.intent === 'confirm_no') {
            setRiskyQueue(rest);
            setActiveField(head.key);
            setStage(cur.selectedScheme ? 'slot_filling' : 'discovery');
            addAssistantMessage(getFieldQuestion(language, head.key));
            return;
          }
        }

        // Handle read-back confirmation (Step 9)
        if (cur.stage === 'read_back') {
          if (parsed.intent === 'confirm_yes') {
            setStage('done');
            addAssistantMessage(s.chat.draftSavedMsg, {
              type: 'helper_link',
              draftId: cur.draft?._id || 'local'
            });
            return;
          }
        }

        // Handle "Pata nahi" during slot filling -> mark pending and move on
        if (parsed.intent === 'skip_field' && cur.selectedScheme && cur.activeField) {
          const nextPending = [...new Set([...cur.pendingFields, cur.activeField])];
          setPendingFields(nextPending);
          const saved = await persistProfileAndDraft(
            cur.profile,
            cur.selectedScheme,
            cur.draftFields,
            nextPending,
            cur.draft
          );
          await advanceSlotFilling(
            cur.selectedScheme,
            cur.profile,
            cur.draftFields,
            nextPending,
            saved
          );
          return;
        }

        // Extract provided fields (core + extra)
        const extracted = {};
        for (const [k, v] of Object.entries(parsed.fields || {})) {
          if (k === 'extra') continue;
          if (v !== null && v !== undefined && v !== '') {
            extracted[k] = v;
          }
        }
        if (parsed.fields?.extra) {
          for (const [k, v] of Object.entries(parsed.fields.extra)) {
            if (k === 'option_index') continue;
            if (v !== null && v !== undefined && v !== '') {
              extracted[k] = v;
            }
          }
        }

        const safeUpdates = {};
        const newRisky = [];

        for (const [k, v] of Object.entries(extracted)) {
          if (RISKY_FIELDS.has(k)) {
            newRisky.push({ key: k, value: v });
          } else {
            safeUpdates[k] = v;
          }
        }

        const nextProfile = mergeProfileFields(cur.profile, safeUpdates);
        setProfile(nextProfile);

        let nextDraftFields = { ...cur.draftFields };
        let nextPending = [...cur.pendingFields];
        if (cur.selectedScheme) {
          for (const [k, v] of Object.entries(safeUpdates)) {
            nextDraftFields[k] = v;
            nextPending = nextPending.filter((p) => p !== k);
          }
          setDraftFields(nextDraftFields);
          setPendingFields(nextPending);
        }

        const saved = await persistProfileAndDraft(
          nextProfile,
          cur.selectedScheme,
          nextDraftFields,
          nextPending,
          cur.draft
        );

        const combinedRisky =
          cur.stage === 'confirm_risky' ? [...newRisky, ...cur.riskyQueue.slice(1)] : newRisky;

        await processRiskyQueueOrContinue(
          combinedRisky,
          nextProfile,
          cur.selectedScheme,
          nextDraftFields,
          nextPending,
          saved
        );
      } catch (err) {
        console.error('Chat processing error:', err);
        setNetworkNotice(s.chat.networkSavedLocal);
        if (cur.selectedScheme) {
          saveDraftLocal({
            draft: {
              _id: cur.draft?._id || 'local',
              schemeId: cur.selectedScheme.id,
              fields: cur.draftFields,
              pendingFields: cur.pendingFields,
              updatedAt: new Date().toISOString()
            },
            scheme: cur.selectedScheme
          });
        }
        addAssistantMessage(s.chat.networkSavedLocal);
      } finally {
        setBusy(false);
      }
    },
    [
      addAssistantMessage,
      advanceSlotFilling,
      handleDraftBanao,
      handleQuietFailure,
      language,
      persistProfileAndDraft,
      processRiskyQueueOrContinue,
      s.chat.askSchemeName,
      s.chat.askUserDetails,
      s.chat.draftSavedMsg,
      s.chat.lowConfidenceError,
      s.chat.networkSavedLocal,
      selectScheme,
      voice
    ]
  );

  handleUserTextRef.current = handleUserText;

  async function handleManualSend(e) {
    e?.preventDefault();
    if (busy) return;
    let textToSend = voice.liveTranscript.trim();
    if (voice.isListening) {
      const committed = await voice.commitAndGetTranscript();
      if (committed) {
        textToSend = committed;
      }
    }
    voice.setLiveTranscript('');
    voice.setManualEditMode(false);
    await handleUserText(textToSend);
  }

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-66px)] bg-slate-100">
      {/* Left: Chat Area (~70% on PC) */}
      <div className="flex-1 lg:w-[70%] flex flex-col min-h-0">
        {/* Top sub-bar for Draft banao & Mobile Drawer toggle */}
        <div className="bg-white border-b-2 border-slate-300 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold text-slate-700 truncate">
              {selectedScheme ? selectedScheme.name : s.tagline}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="lg:hidden px-3 py-2 rounded-lg bg-slate-200 text-slate-950 font-bold text-sm"
            >
              {drawerOpen ? s.chat.hideFieldsDrawer : s.chat.showFieldsDrawer}
            </button>
            <button
              type="button"
              onClick={handleDraftBanao}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-slate-950 text-slate-950 font-extrabold text-sm"
            >
              {s.chat.draftBanao}
            </button>
          </div>
        </div>

        {networkNotice && (
          <div className="bg-amber-100 border-b-2 border-amber-500 px-4 py-2 text-sm font-bold text-amber-950">
            {networkNotice}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-lg font-medium shadow-sm border-2 ${
                  m.role === 'user'
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-white text-slate-950 border-slate-300'
                }`}
              >
                <p>{m.text}</p>

                {m.type === 'initial_quick' && stage === 'initial' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickAction('know_scheme')}
                      className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-slate-950 text-slate-950 font-bold text-base"
                    >
                      {s.chat.quickKnow}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAction('dont_know_scheme')}
                      className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 border-2 border-slate-700 text-slate-950 font-bold text-base"
                    >
                      {s.chat.quickDontKnow}
                    </button>
                  </div>
                )}

                {m.type === 'confirm_risky' && stage === 'confirm_risky' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmRiskyClick(true)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-base"
                    >
                      {s.chat.confirmYes}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmRiskyClick(false)}
                      className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold text-base"
                    >
                      {s.chat.confirmNo}
                    </button>
                  </div>
                )}

                {m.type === 'scheme_cards' && m.matches && (
                  <div className="mt-3 space-y-2.5">
                    {m.matches.map((item, idx) => (
                      <button
                        key={item.scheme.id}
                        type="button"
                        onClick={() => selectScheme(item.scheme, stateRef.current.profile)}
                        className="w-full text-left p-3.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border-2 border-indigo-400 transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-indigo-950 text-base">
                            {idx + 1}. {item.scheme.name}
                          </span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-200 text-indigo-950">
                            Score {item.score}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-800 mt-1">{item.reason}</p>
                      </button>
                    ))}
                  </div>
                )}

                {m.type === 'read_back' && m.scheme && (
                  <div className="mt-3 bg-slate-50 border-2 border-slate-400 rounded-xl p-3 space-y-2">
                    <div className="font-extrabold text-base text-indigo-900">{m.scheme.name}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm">
                      {m.scheme.requiredFields.map((k) => {
                        const val = m.fields?.[k];
                        return (
                          <div key={k} className="bg-white p-2 rounded border border-slate-300">
                            <span className="font-bold text-slate-700">{getFieldLabel(language, k)}: </span>
                            <span className="font-extrabold text-slate-950">
                              {val !== null && val !== undefined && val !== '' ? String(val) : 'null'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {stage === 'read_back' && (
                        <button
                          type="button"
                          onClick={() => handleUserText('Haan, sahi hai')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-sm"
                        >
                          {s.chat.confirmYes}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => navigate(`/helper/${m.draftId || 'local'}`)}
                        className="px-4 py-2 rounded-xl bg-amber-400 border-2 border-slate-950 text-slate-950 font-extrabold text-sm"
                      >
                        {s.chat.openHelper}
                      </button>
                    </div>
                  </div>
                )}

                {m.type === 'helper_link' && (
                  <div className="mt-3">
                    <Link
                      to={`/helper/${m.draftId || 'local'}`}
                      className="inline-block px-4 py-2.5 rounded-xl bg-amber-400 border-2 border-slate-950 text-slate-950 font-extrabold text-base"
                    >
                      {s.chat.openHelper} ↗
                    </Link>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Fixed Bottom Voice + Transcript Bar */}
        <form
          onSubmit={handleManualSend}
          className="bg-white border-t-2 border-slate-900 px-3 py-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-3">
            {/* Live Waveform */}
            <div className="flex items-center gap-1 h-9 px-2 bg-slate-100 rounded-lg border border-slate-300 flex-1 overflow-hidden">
              {voice.waveform.map((h, i) => (
                <div
                  key={i}
                  style={{ height: `${h}px` }}
                  className={`w-1.5 rounded-full transition-all duration-75 ${
                    voice.isListening ? 'bg-indigo-600' : 'bg-slate-400'
                  }`}
                />
              ))}
              <span className="ml-2 text-xs font-bold text-slate-700 truncate">
                {voice.isListening
                  ? voice.manualEditMode
                    ? s.chat.autoSendPaused
                    : s.chat.autoSendOn
                  : voice.voiceError || (voice.manualEditMode ? s.chat.autoSendPaused : s.chat.micStart)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => (voice.isListening ? voice.stopListening() : voice.startListening())}
              className={`px-4 py-2.5 rounded-xl font-extrabold text-sm border-2 transition shrink-0 ${
                voice.isListening
                  ? 'bg-rose-600 border-rose-800 text-white animate-pulse'
                  : 'bg-indigo-600 border-indigo-900 text-white hover:bg-indigo-700'
              }`}
            >
              {voice.isListening ? `⏹ ${s.chat.micStop}` : `🎤 ${s.chat.micStart}`}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={textInputRef}
              type="text"
              value={voice.liveTranscript}
              onFocus={() => voice.setManualEditMode(true)}
              onClick={() => voice.setManualEditMode(true)}
              onChange={(e) => {
                voice.setManualEditMode(true);
                voice.setLiveTranscript(e.target.value);
              }}
              placeholder={s.chat.inputPlaceholder}
              className="flex-1 border-2 border-slate-500 focus:border-slate-950 rounded-xl px-4 py-3 text-lg font-medium bg-white text-slate-950 outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-extrabold text-base disabled:opacity-50 shrink-0"
            >
              {busy ? '...' : s.chat.send}
            </button>
          </div>
        </form>
      </div>

      {/* Right Panel on PC (~30%) */}
      <aside className="hidden lg:block lg:w-[30%] bg-slate-50 border-l-2 border-slate-300 overflow-y-auto">
        <FieldChecklist
          scheme={selectedScheme}
          draftFields={draftFields}
          pendingFields={pendingFields}
          language={language}
        />
      </aside>

      {/* Collapsible Drawer on Mobile */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50 flex justify-end">
          <div className="w-80 max-w-full bg-slate-50 h-full overflow-y-auto border-l-2 border-slate-900 shadow-2xl">
            <div className="p-3 bg-slate-900 text-white flex justify-between items-center">
              <span className="font-bold">{s.chat.requiredFieldsTitle}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-3 py-1 rounded bg-slate-700 text-sm font-bold"
              >
                {s.chat.hideFieldsDrawer}
              </button>
            </div>
            <FieldChecklist
              scheme={selectedScheme}
              draftFields={draftFields}
              pendingFields={pendingFields}
              language={language}
            />
          </div>
        </div>
      )}
    </div>
  );
}
