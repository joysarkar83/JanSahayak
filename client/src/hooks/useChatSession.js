import { useCallback, useEffect, useRef, useState } from 'react';
import { getFieldLabel, getStrings, translateMessage } from '../i18n/index.js';
import { apiRequest, saveDraftLocal, setSavedUser } from '../utils/api.js';
import { useVoice } from './useVoice.js';

function createInitialState(profile = {}) {
  return {
    stage: 'greeting',
    profile: {
      name: profile?.name ?? null,
      age: profile?.age ?? null,
      gender: profile?.gender ?? null,
      state: profile?.state ?? null,
      district: profile?.district ?? null,
      occupation: profile?.occupation ?? null,
      annual_income: profile?.annual_income ?? null,
      land_acres: profile?.land_acres ?? null,
      category: profile?.category ?? null,
      extra: { ...(profile?.extra || {}) }
    },
    selectedSchemeId: null,
    selectedScheme: null,
    matchedSchemes: [],
    draftId: null,
    draftFields: {},
    pendingFields: [],
    activeField: null,
    riskyQueue: [],
    failCount: 0,
    lastUpdatedField: null
  };
}

export function useChatSession({ user, onUserUpdate, inputRef }) {
  const language = user?.language || 'hinglish';
  const s = getStrings(language);

  const [dialogueState, setDialogueState] = useState(() => createInitialState(user?.profile));
  const [messages, setMessages] = useState(() => [
    {
      id: 'greeting-1',
      role: 'assistant',
      text: s.chat.initialPrompt,
      ui: {
        quickReplies: [
          { key: 'know_scheme', label: s.chat.quickKnow, value: s.chat.quickKnow },
          { key: 'dont_know_scheme', label: s.chat.quickDontKnow, value: s.chat.quickDontKnow }
        ]
      }
    }
  ]);
  const [busy, setBusy] = useState(false);
  const [networkNotice, setNetworkNotice] = useState('');
  const [flashedField, setFlashedField] = useState(null);

  const stateRef = useRef(dialogueState);
  stateRef.current = dialogueState;

  const languageRef = useRef(language);
  languageRef.current = language;

  const spokenGreetingRef = useRef(false);
  const sendTurnRef = useRef(null);
  const voiceRef = useRef(null);

  const handleQuietTranscript = useCallback(() => {
    const lang = languageRef.current;
    const strings = getStrings(lang);
    const nextFails = (stateRef.current.failCount || 0) + 1;

    setDialogueState((prev) => ({ ...prev, failCount: nextFails }));
    setMessages((prev) => [
      ...prev,
      { id: `a-quiet-${Date.now()}`, role: 'assistant', text: strings.chat.quietError }
    ]);

    if (nextFails >= 2) {
      voiceRef.current?.pauseAutoSendForInput();
      inputRef?.current?.focus();
    }
    voiceRef.current?.speak(strings.chat.quietError);
  }, [inputRef]);

  const voice = useVoice({
    language,
    onTranscriptReady: async (text) => {
      await sendTurnRef.current?.(text);
    },
    onQuietTranscript: handleQuietTranscript
  });
  voiceRef.current = voice;

  useEffect(() => {
    if (!spokenGreetingRef.current) {
      spokenGreetingRef.current = true;
      voice.speak(s.chat.initialPrompt);
    }
  }, []);

  const triggerFieldFlash = useCallback((fieldKey) => {
    if (!fieldKey) return;
    setFlashedField(fieldKey);
    setTimeout(() => {
      setFlashedField((cur) => (cur === fieldKey ? null : cur));
    }, 1200);
  }, []);

  const buildSpokenReadBack = useCallback((lang, schemeName, profileCard, closingPrompt) => {
    const strings = getStrings(lang);
    const parts = (profileCard?.fields || []).map((f) => {
      const lbl = getFieldLabel(lang, f.key);
      const val =
        f.value !== null && f.value !== undefined && f.value !== ''
          ? String(f.value)
          : strings.helper.emptyValue;
      return `${lbl}: ${val}`;
    });
    return `${schemeName}. ${parts.join('. ')}. ${closingPrompt}`;
  }, []);

  const sendTurn = useCallback(
    async (rawText) => {
      const text = String(rawText || '').trim();
      if (!text) {
        handleQuietTranscript();
        return;
      }

      const lang = languageRef.current;
      const strings = getStrings(lang);

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, role: 'user', text }
      ]);
      setBusy(true);
      setNetworkNotice('');

      try {
        const res = await apiRequest(
          '/api/chat/turn',
          {
            method: 'POST',
            body: JSON.stringify({
              transcript: text,
              state: stateRef.current
            })
          },
          { retryOnce: true }
        );

        const nextState = res.state;
        setDialogueState(nextState);
        stateRef.current = nextState;

        if (nextState?.lastUpdatedField) {
          triggerFieldFlash(nextState.lastUpdatedField);
        }

        if (nextState?.selectedScheme) {
          saveDraftLocal({
            draft: {
              _id: nextState.draftId || 'local',
              schemeId: nextState.selectedScheme.id,
              fields: nextState.draftFields || {},
              pendingFields: nextState.pendingFields || [],
              updatedAt: new Date().toISOString()
            },
            scheme: nextState.selectedScheme
          });
        }

        if (nextState?.profile && user) {
          const updatedUser = { ...user, profile: nextState.profile };
          setSavedUser(updatedUser);
          onUserUpdate?.(updatedUser);
        }

        const displayText = translateMessage(lang, res.messageKey, res.params || {});
        const spokenText =
          res.ui?.profileCard && nextState.stage === 'read_back'
            ? buildSpokenReadBack(
                lang,
                res.ui.profileCard.schemeName,
                res.ui.profileCard,
                displayText
              )
            : displayText;

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            role: 'assistant',
            text: displayText,
            ui: res.ui || {},
            draftId: nextState.draftId || 'local'
          }
        ]);

        if (nextState.failCount >= 2) {
          voice.pauseAutoSendForInput();
          inputRef?.current?.focus();
        }

        await voice.speak(spokenText);
      } catch {
        setNetworkNotice(strings.chat.networkSavedLocal);
        const cur = stateRef.current;
        if (cur.selectedScheme) {
          saveDraftLocal({
            draft: {
              _id: cur.draftId || 'local',
              schemeId: cur.selectedScheme.id,
              fields: cur.draftFields || {},
              pendingFields: cur.pendingFields || [],
              updatedAt: new Date().toISOString()
            },
            scheme: cur.selectedScheme
          });
        }
        setMessages((prev) => [
          ...prev,
          { id: `a-net-${Date.now()}`, role: 'assistant', text: strings.chat.networkSavedLocal }
        ]);
        await voice.speak(strings.chat.networkSavedLocal);
      } finally {
        setBusy(false);
      }
    },
    [buildSpokenReadBack, handleQuietTranscript, inputRef, onUserUpdate, triggerFieldFlash, user, voice]
  );

  sendTurnRef.current = sendTurn;

  const selectSchemeCard = useCallback(
    async (index) => {
      await sendTurn(String(index + 1));
    },
    [sendTurn]
  );

  const changeLanguage = useCallback(
    async (nextLang) => {
      if (!user || nextLang === user.language) return;
      const updatedUser = { ...user, language: nextLang };
      setSavedUser(updatedUser);
      onUserUpdate?.(updatedUser);
      try {
        await apiRequest('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ language: nextLang })
        });
      } catch {
        // local preference already updated
      }
    },
    [onUserUpdate, user]
  );

  return {
    dialogueState,
    messages,
    busy,
    networkNotice,
    flashedField,
    voice,
    sendTurn,
    selectSchemeCard,
    changeLanguage
  };
}
