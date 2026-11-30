import { useCallback, useEffect, useRef, useState } from 'react';
import { getFieldLabel, getStrings, loadLanguageBundle, translateMessage } from '../i18n/index.js';
import { apiRequest, saveDraftLocal, setSavedUser } from '../utils/api.js';
import { useSpeech } from './useSpeech.js';
import { useVoice } from './useVoice.js';

function collectNonEmptyProfileKeys(profile = {}) {
  const core = [
    'name', 'age', 'gender', 'state', 'district',
    'occupation', 'annual_income', 'land_acres', 'category'
  ];
  const keys = [];
  for (const k of core) {
    const v = profile?.[k];
    if (v !== undefined && v !== null && v !== '') keys.push(k);
  }
  if (profile?.extra && typeof profile.extra === 'object') {
    for (const [k, v] of Object.entries(profile.extra)) {
      if (v !== undefined && v !== null && v !== '') keys.push(k);
    }
  }
  return keys;
}

function createInitialState(profile = {}) {
  const normProfile = {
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
  };
  return {
    stage: 'greeting',
    profile: normProfile,
    prefilledProfileKeys: collectNonEmptyProfileKeys(normProfile),
    prefillConfirmQueue: [],
    selectedSchemeId: null,
    selectedScheme: null,
    matchedSchemes: [],
    draftId: null,
    draftFields: {},
    pendingFields: [],
    activeField: null,
    riskyQueue: [],
    failCount: 0,
    lastUpdatedField: null,
    lastResponse: { messageKey: 'chat.initialPrompt', params: {} },
    history: []
  };
}

function buildInitialMessages(lang) {
  const s = getStrings(lang);
  return [
    {
      id: 'greeting-1',
      role: 'assistant',
      text: s.chat.initialPrompt,
      speechText: s.chat.initialPromptSpeech || s.chat.initialPrompt,
      messageKey: 'chat.initialPrompt',
      params: {},
      ui: {
        quickReplies: [
          { key: 'know_scheme', label: s.chat.quickKnow, value: s.chat.quickKnow },
          { key: 'dont_know_scheme', label: s.chat.quickDontKnow, value: s.chat.quickDontKnow }
        ]
      }
    }
  ];
}

export function useChatSession({ user, language: propLanguage, onLanguageChange, onUserUpdate, inputRef }) {
  const rawLang = propLanguage || user?.language || 'hinglish';
  const language = rawLang === 'other' ? 'hne' : rawLang;
  const s = getStrings(language);

  const [dialogueState, setDialogueState] = useState(() => createInitialState(user?.profile));
  const [messages, setMessages] = useState(() => buildInitialMessages(language));
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(false);

  const [busy, setBusy] = useState(false);
  const [networkNotice, setNetworkNotice] = useState('');
  const [missingKeysNotice, setMissingKeysNotice] = useState('');
  const [flashedField, setFlashedField] = useState(null);

  const stateRef = useRef(dialogueState);
  stateRef.current = dialogueState;

  const languageRef = useRef(language);
  const prevLangRef = useRef(language);
  languageRef.current = language;

  const activeConvIdRef = useRef(activeConversationId);
  activeConvIdRef.current = activeConversationId;

  const spokenGreetingRef = useRef(false);
  const sendTurnRef = useRef(null);
  const voiceRef = useRef(null);
  const speechRef = useRef(null);

  const speech = useSpeech({
    language,
    onSpeechStart: () => {
      voiceRef.current?.pauseForSpeech();
    },
    onSpeechEnd: () => {
      voiceRef.current?.resumeAfterSpeech();
    }
  });
  speechRef.current = speech;

  const handleQuietTranscript = useCallback(() => {
    const lang = languageRef.current;
    const strings = getStrings(lang);
    const nextFails = (stateRef.current.failCount || 0) + 1;
    const displayMsg = strings.chat.quietError;
    const speechMsg = strings.chat.quietErrorSpeech || displayMsg;

    setDialogueState((prev) => ({ ...prev, failCount: nextFails }));
    setMessages((prev) => [
      ...prev,
      {
        id: `a-quiet-${Date.now()}`,
        role: 'assistant',
        text: displayMsg,
        speechText: speechMsg,
        messageKey: 'chat.quietError',
        params: {}
      }
    ]);

    if (nextFails >= 2) {
      voiceRef.current?.pauseAutoSendForInput();
      inputRef?.current?.focus();
    }
    speechRef.current?.speak(speechMsg, lang);
  }, [inputRef]);

  const voice = useVoice({
    language,
    onTranscriptReady: async (text) => {
      await sendTurnRef.current?.(text, { fromVoice: true });
    },
    onQuietTranscript: handleQuietTranscript,
    onInterruptSpeech: () => {
      speechRef.current?.stop({ notifyEnd: false });
    }
  });
  voiceRef.current = voice;

  const refreshConversations = useCallback(async () => {
    setLoadingConversations(true);
    try {
      const data = await apiRequest('/api/conversations');
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
    } catch {
      // ignore offline
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    refreshConversations();
    apiRequest('/api/health')
      .then((h) => {
        if (h?.features && !h.features.llmConfigured) {
          setMissingKeysNotice(
            'API key not set (LLM_API_KEY / GROQ_API_KEY). Quick-reply flows and scheme browsing work; add a key for AI chat.'
          );
        }
      })
      .catch(() => {});
  }, [refreshConversations]);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    let active = true;
    loadLanguageBundle(languageRef.current).then((bundle) => {
      if (!active) return;
      const curLang = languageRef.current;
      // Refresh initial greeting once dynamic regional bundle loads
      setMessages((prev) => {
        if (prev.length === 1 && prev[0].id === 'greeting-1') {
          return buildInitialMessages(curLang);
        }
        return prev;
      });
      if (!spokenGreetingRef.current) {
        spokenGreetingRef.current = true;
        const greetSpeech = bundle?.chat?.initialPromptSpeech || bundle?.chat?.initialPrompt;
        if (greetSpeech) {
          speechRef.current?.speak(greetSpeech, curLang);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Re-translate text AND audio prompts when the website language changes
  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    let cancelled = false;

    (async () => {
      speechRef.current?.stop({ notifyEnd: false });
      const bundle = await loadLanguageBundle(language);
      if (cancelled) return;

      const strings = bundle || getStrings(language);
      const currentMessages = messagesRef.current || [];
      const lastAssistant = [...currentMessages].reverse().find((m) => m.role === 'assistant');

      setMessages((prev) =>
        prev.map((m) => {
          if (m.role !== 'assistant' || !m.messageKey) return m;
          const nextText = translateMessage(language, m.messageKey, m.params || {});
          const speechKey = m.messageKey.split('.').pop() + 'Speech';
          const explicitSpeech = strings?.chat?.[speechKey];
          const nextSpeech =
            language === 'hinglish' && explicitSpeech
              ? explicitSpeech
              : nextText && nextText !== m.messageKey
                ? nextText
                : m.speechText || m.text;
          const nextUi = m.ui?.quickReplies
            ? {
                ...m.ui,
                quickReplies: [
                  { key: 'know_scheme', label: strings.chat.quickKnow, value: strings.chat.quickKnow },
                  { key: 'dont_know_scheme', label: strings.chat.quickDontKnow, value: strings.chat.quickDontKnow }
                ]
              }
            : m.ui;
          return {
            ...m,
            text: nextText && nextText !== m.messageKey ? nextText : m.text,
            speechText: nextSpeech,
            ui: nextUi
          };
        })
      );

      // Re-localize active assistant message (including freeform LLM replies) and speak in new language
      try {
        const res = await apiRequest('/api/chat/reprompt', {
          method: 'POST',
          body: JSON.stringify({
            state: stateRef.current,
            conversationId: activeConvIdRef.current,
            language,
            lastAssistantText: lastAssistant?.text || ''
          })
        });
        if (cancelled) return;
        if (res?.display) {
          const nextSpeech = res.speech || res.display;
          setMessages((prev) => {
            if (!prev.length) return prev;
            const last = prev[prev.length - 1];
            if (last.role !== 'assistant') return prev;
            return [
              ...prev.slice(0, -1),
              { ...last, text: res.display, speechText: nextSpeech }
            ];
          });
          await speechRef.current?.speak(nextSpeech, language);
          return;
        }
      } catch {
        // fallback to client bundle speech below
      }

      if (!cancelled && lastAssistant?.messageKey) {
        const fallbackText = translateMessage(language, lastAssistant.messageKey, lastAssistant.params || {});
        if (fallbackText && fallbackText !== lastAssistant.messageKey) {
          await speechRef.current?.speak(fallbackText, language);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [language]);

  const startNewConversation = useCallback(async () => {
    speechRef.current?.stop({ notifyEnd: false });
    const latestProfile = stateRef.current?.profile || user?.profile || {};
    const freshState = createInitialState(latestProfile);
    setDialogueState(freshState);
    stateRef.current = freshState;
    setMessages(buildInitialMessages(languageRef.current));
    setActiveConversationId(null);
    activeConvIdRef.current = null;
    try {
      const data = await apiRequest('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ language: languageRef.current })
      });
      if (data.conversation?._id) {
        setActiveConversationId(data.conversation._id);
        activeConvIdRef.current = data.conversation._id;
        if (data.conversation.dialogueState) {
          setDialogueState(data.conversation.dialogueState);
          stateRef.current = data.conversation.dialogueState;
        }
        if (Array.isArray(data.conversation.messages) && data.conversation.messages.length) {
          setMessages(data.conversation.messages);
        }
        refreshConversations();
      }
    } catch {
      // still works locally
    }
  }, [refreshConversations, user?.profile]);

  const loadConversation = useCallback(async (convId) => {
    if (!convId) return;
    speechRef.current?.stop({ notifyEnd: false });
    setBusy(true);
    try {
      const data = await apiRequest(`/api/conversations/${convId}`);
      const conv = data.conversation;
      if (conv) {
        setActiveConversationId(String(conv._id));
        activeConvIdRef.current = String(conv._id);
        if (conv.dialogueState) {
          setDialogueState(conv.dialogueState);
          stateRef.current = conv.dialogueState;
        }
        setMessages(Array.isArray(conv.messages) && conv.messages.length ? conv.messages : buildInitialMessages(languageRef.current));
        if (data.draft && data.scheme) {
          saveDraftLocal({ draft: data.draft, scheme: data.scheme });
        }
      }
    } catch (err) {
      setNetworkNotice(err.message || 'Failed to load conversation');
    } finally {
      setBusy(false);
    }
  }, []);

  const deleteConversation = useCallback(
    async (convId) => {
      try {
        await apiRequest(`/api/conversations/${convId}`, { method: 'DELETE' });
        if (activeConvIdRef.current === convId) {
          await startNewConversation();
        } else {
          refreshConversations();
        }
      } catch {
        // ignore
      }
    },
    [refreshConversations, startNewConversation]
  );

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
    async (rawText, { fromVoice = false } = {}) => {
      const text = String(rawText || '').trim();
      if (!text) {
        handleQuietTranscript();
        return;
      }

      speechRef.current?.stop({ notifyEnd: false });

      const lang = languageRef.current;
      const strings = getStrings(lang);

      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          role: 'user',
          text,
          fromVoice
        }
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
              state: stateRef.current,
              conversationId: activeConvIdRef.current,
              language: lang,
              fromVoice
            })
          },
          { retryOnce: true }
        );

        if (res.conversationId) {
          setActiveConversationId(res.conversationId);
          activeConvIdRef.current = res.conversationId;
        }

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

        const fallbackDisplay = translateMessage(lang, res.messageKey, res.params || {});
        const displayText = res.display || fallbackDisplay;
        let spokenText = res.speech || displayText;

        if (res.ui?.profileCard && nextState.stage === 'read_back') {
          spokenText = buildSpokenReadBack(
            lang,
            res.ui.profileCard.schemeName,
            res.ui.profileCard,
            res.speech || strings.chat.readBackAskSpeech || displayText
          );
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            role: 'assistant',
            text: displayText,
            speechText: spokenText,
            messageKey: res.messageKey,
            params: res.params || {},
            ui: res.ui || {},
            draftId: nextState.draftId || 'local'
          }
        ]);

        refreshConversations();

        if (nextState.failCount >= 2) {
          voice.pauseAutoSendForInput();
          inputRef?.current?.focus();
        }

        await speech.speak(spokenText, lang);
        if (res.pauseVoice) {
          voice.stopListening();
        }
      } catch (err) {
        if (err?.status === 503 || /key not set/i.test(err?.message || '')) {
          const keyMsg =
            err?.message ||
            'API key not set. Deterministic quick replies still work — add LLM_API_KEY in .env for AI chat.';
          setMissingKeysNotice(keyMsg);
          setMessages((prev) => [
            ...prev,
            {
              id: `a-key-${Date.now()}`,
              role: 'assistant',
              text: keyMsg,
              speechText: keyMsg,
              params: {}
            }
          ]);
          await speech.speak(keyMsg, lang);
          return;
        }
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
        const netSpeech = strings.chat.networkSavedLocalSpeech || strings.chat.networkSavedLocal;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-net-${Date.now()}`,
            role: 'assistant',
            text: strings.chat.networkSavedLocal,
            speechText: netSpeech,
            messageKey: 'chat.networkSavedLocal',
            params: {}
          }
        ]);
        await speech.speak(netSpeech, lang);
      } finally {
        setBusy(false);
      }
    },
    [
      buildSpokenReadBack,
      handleQuietTranscript,
      inputRef,
      onUserUpdate,
      refreshConversations,
      speech,
      triggerFieldFlash,
      user,
      voice
    ]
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
      speech.stop({ notifyEnd: false });
      await onLanguageChange?.(nextLang);
    },
    [onLanguageChange, speech]
  );

  return {
    dialogueState,
    messages,
    conversations,
    activeConversationId,
    loadingConversations,
    startNewConversation,
    loadConversation,
    deleteConversation,
    busy,
    networkNotice,
    missingKeysNotice,
    flashedField,
    voice,
    speech,
    sendTurn,
    selectSchemeCard,
    changeLanguage
  };
}
