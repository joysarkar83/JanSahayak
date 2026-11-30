import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  AudioLines,
  Check,
  Copy,
  FileText,
  History,
  ListChecks,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Volume2
} from 'lucide-react';
import { motion } from 'framer-motion';
import ChatTopBar from '../components/ChatTopBar.jsx';
import FieldChecklist from '../components/FieldChecklist.jsx';
import ProfileSummaryCard from '../components/ProfileSummaryCard.jsx';
import SchemeCardList from '../components/SchemeCardList.jsx';
import { Button, Card, Chip, ConfettiBurst, Input, Orb, Sheet } from '../components/ui/index.js';
import { use3DCapable } from '../hooks/use3DCapable.js';
import { useChatSession } from '../hooks/useChatSession.js';
import { getFieldLabel, getStrings, translateMessage } from '../i18n/index.js';

const ChatDockCanvas = lazy(() => import('../components/3d/ChatDockCanvas.jsx'));

function RevealText({ text = '', active = false, startGate = true }) {
  const [visibleLen, setVisibleLen] = useState(() => (active ? 0 : text.length));
  const [skipped, setSkipped] = useState(!active);

  useEffect(() => {
    if (!active || skipped) {
      setVisibleLen(text.length);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setVisibleLen(text.length);
      return;
    }
    if (!startGate) return;

    setVisibleLen(0);
    const interval = setInterval(() => {
      setVisibleLen((prev) => {
        if (prev >= text.length) {
          clearInterval(interval);
          return text.length;
        }
        return Math.min(text.length, prev + 3);
      });
    }, 85);

    return () => clearInterval(interval);
  }, [active, skipped, startGate, text]);

  const displayed = skipped || !active ? text : text.slice(0, visibleLen);

  return (
    <p
      onClick={() => setSkipped(true)}
      title={!skipped && visibleLen < text.length ? 'Tap to show full text' : undefined}
      className="text-[17px] leading-relaxed text-ink whitespace-pre-wrap text-start cursor-pointer"
    >
      {displayed}
      {!skipped && active && visibleLen < text.length && (
        <span className="inline-block w-1.5 h-4 ms-1 align-middle bg-accent/70 animate-pulse rounded-full" />
      )}
    </p>
  );
}

function MasterProfileCardPanel({ profile = {}, language = 'hinglish' }) {
  const s = getStrings(language);
  const coreKeys = [
    'name', 'age', 'gender', 'state', 'district',
    'occupation', 'annual_income', 'land_acres', 'category'
  ];
  const extraEntries = Object.entries(profile?.extra || {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  );

  const filledRows = [
    ...coreKeys
      .map((k) => [k, profile?.[k]])
      .filter(([, v]) => v !== undefined && v !== null && v !== ''),
    ...extraEntries
  ];

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-border">
        <div className="text-start">
          <h2 className="font-display text-lg uppercase tracking-wide text-ink">
            {s.landing.nodes.profile}
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Synced across all chats · Saved in English only
          </p>
        </div>
        <Link to="/settings" className="text-xs font-medium text-accent hover:underline shrink-0">
          {s.nav.settings}
        </Link>
      </div>

      {filledRows.length === 0 ? (
        <p className="text-sm text-muted text-start">
          Speak or fill any scheme to build your reusable English profile card.
        </p>
      ) : (
        <div className="space-y-2.5">
          {filledRows.map(([k, val]) => (
            <div
              key={k}
              className="rounded-[12px] border border-border bg-bg/50 px-3.5 py-2 flex items-center justify-between gap-3 text-start"
            >
              <span className="text-xs text-muted">{getFieldLabel(language, k)}</span>
              <span className="text-sm font-medium text-ink break-all text-end">{String(val)}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ConversationListPanel({
  conversations = [],
  activeId,
  onSelect,
  onNew,
  onDelete
}) {
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink flex items-center gap-1.5">
          <History className="w-4 h-4 text-muted" />
          Past Chats & Drafts
        </span>
        <button
          type="button"
          onClick={onNew}
          className="px-2.5 py-1.5 rounded-full bg-ink text-bg text-xs font-medium inline-flex items-center gap-1 hover:bg-ink/90 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      {conversations.length === 0 ? (
        <p className="text-xs text-muted text-start py-2">
          Your past conversations and formed drafts will appear here.
        </p>
      ) : (
        <ul className="space-y-2 max-h-[60vh] overflow-y-auto pe-1">
          {conversations.map((conv) => {
            const isActive = activeId === conv._id;
            return (
              <li
                key={conv._id}
                className={`rounded-[14px] border p-3 transition-colors ${
                  isActive ? 'border-ink bg-bg/70' : 'border-border bg-surface hover:border-ink/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(conv._id)}
                    className="flex-1 min-w-0 text-start"
                  >
                    <p className="text-sm font-semibold text-ink truncate">
                      {conv.schemeName || conv.title || 'Conversation'}
                    </p>
                    <p className="text-[11px] text-muted mt-0.5 truncate">
                      {conv.messageCount || 0} msgs · {conv.stage}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(conv._id)}
                    aria-label="Delete conversation"
                    className="text-muted hover:text-danger p-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {conv.draftId && (
                  <div className="mt-2 pt-2 border-t border-border/60 flex items-center justify-between">
                    <span className="text-[11px] text-success font-medium">Draft saved</span>
                    <Link
                      to={`/helper/${conv.draftId}`}
                      className="text-[11px] font-medium text-ink hover:text-accent inline-flex items-center gap-0.5"
                    >
                      Helper <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default function ChatPage({
  user,
  language: propLanguage,
  isDark = false,
  onToggleTheme,
  onLanguageChange,
  onUserUpdate,
  onLogout
}) {
  const language = propLanguage || (user?.language === 'other' ? 'hne' : user?.language) || 'hinglish';
  const s = getStrings(language);
  const inputRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const prevStageRef = useRef('greeting');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [rightTab, setRightTab] = useState('form'); // 'form' | 'profile'
  const [copiedId, setCopiedId] = useState(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const { is3DCapable } = use3DCapable();

  const {
    dialogueState,
    messages,
    conversations,
    activeConversationId,
    startNewConversation,
    loadConversation,
    deleteConversation,
    busy,
    networkNotice,
    flashedField,
    voice,
    speech,
    sendTurn,
    selectSchemeCard,
    changeLanguage
  } = useChatSession({
    user,
    language,
    onLanguageChange,
    onUserUpdate,
    inputRef
  });

  useEffect(() => {
    if (prevStageRef.current !== 'done' && dialogueState.stage === 'done') {
      setShowConfetti(true);
      navigator.vibrate?.(30);
      const t = setTimeout(() => setShowConfetti(false), 1600);
      return () => clearTimeout(t);
    }
    prevStageRef.current = dialogueState.stage;
  }, [dialogueState.stage]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 80;
  };

  useEffect(() => {
    if (stickToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, busy, voice.liveTranscript]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!busy) voice.submitManualOrCurrent();
  };

  const handleCopyMessage = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const handleOrbClick = () => {
    if (speech.isSpeaking) {
      speech.stop();
    } else if (voice.isListening) {
      voice.stopListening();
    } else {
      voice.startListening();
    }
  };

  const buildContextualChips = () => {
    const chips = [];
    const stage = dialogueState.stage;
    if (stage === 'slot_filling') {
      chips.push({ label: s.chat.dontKnowChip || 'Pata nahi', value: s.chat.dontKnowChip || 'Pata nahi' });
    }
    if (stage === 'confirm_risky' || stage === 'read_back' || stage === 'confirm_prefill') {
      chips.push({ label: s.chat.yesChip || 'Haan', value: s.chat.confirmYes });
      chips.push({ label: s.chat.noChip || 'Nahi', value: s.chat.confirmNo });
    }
    chips.push({ label: s.chat.repeatLabel || 'Dobara bolo', value: 'Dobara bolo' });
    if (dialogueState.selectedScheme && stage !== 'done' && stage !== 'read_back') {
      chips.push({ label: s.chat.draftBanao, value: s.chat.draftBanao });
    }
    return chips;
  };

  const contextualChips = buildContextualChips();
  const hasUserSpoken = messages.some((m) => m.role === 'user');
  const welcomeTitle = translateMessage(language, 'chat.welcomeTitle', {
    name: user?.name?.split(' ')?.[0] || ''
  }).replace(/\s+!/, '!');
  const examples = Array.isArray(s.chat.examples)
    ? s.chat.examples
    : [
        'Mujhe PM-KISAN ka form bharna hai',
        'Main Raipur se kisan hoon, 1.5 acre zameen hai',
        'PM-KISAN ke liye kya documents lagte hain?'
      ];

  const effectiveOrbState = speech.isSpeaking ? 'speaking' : voice.voiceState;
  const effectiveOrbLevel = speech.isSpeaking ? speech.outputLevel : voice.rmsLevel;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <ConfettiBurst active={showConfetti} />
      <ChatTopBar
        user={{ ...user, language }}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        onLanguageChange={changeLanguage}
        onLogout={onLogout}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 flex flex-col lg:flex-row gap-5 pt-4 pb-0 min-h-0">
        {/* Desktop Left Panel: Past Conversations & Drafts */}
        <aside className="hidden xl:block w-64 shrink-0 pb-6 overflow-y-auto">
          <ConversationListPanel
            conversations={conversations}
            activeId={activeConversationId}
            onSelect={loadConversation}
            onNew={startNewConversation}
            onDelete={deleteConversation}
          />
        </aside>

        {/* Center Conversation Column */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Action bar */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <div className="flex items-center gap-2 min-w-0">
              <Button
                variant="secondary"
                className="xl:hidden px-3 text-xs sm:text-sm"
                onClick={() => setHistorySheetOpen(true)}
              >
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">Chats</span>
              </Button>
              <span className="text-sm text-muted truncate text-start">
                {dialogueState.selectedScheme ? dialogueState.selectedScheme.name : s.tagline}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                className="lg:hidden px-3 text-xs sm:text-sm"
                onClick={() => setSheetOpen(true)}
              >
                <ListChecks className="w-4 h-4" />
                {s.chat.showFieldsDrawer}
              </Button>
              <Button
                variant="secondary"
                className="px-3.5 text-xs sm:text-sm"
                onClick={() => sendTurn(s.chat.draftBanao)}
              >
                <FileText className="w-4 h-4" />
                {s.chat.draftBanao}
              </Button>
            </div>
          </div>

          {networkNotice && (
            <div className="mt-3 rounded-[14px] bg-surface border border-danger/30 px-4 py-2.5 text-sm text-danger text-start">
              {networkNotice}
            </div>
          )}

          {speech.autoplayBlocked && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-[14px] bg-surface border border-border px-4 py-2.5 text-sm text-ink">
              <span>Tap to enable voice playback for replies</span>
              <Button
                variant="secondary"
                className="min-h-[36px] px-3 text-xs shrink-0"
                onClick={() => speech.unlockAndPlayPending()}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Enable Voice
              </Button>
            </div>
          )}

          {/* Messages */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto py-6 space-y-5 max-w-2xl w-full mx-auto pe-1"
            aria-live="polite"
          >
            {!hasUserSpoken && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28 }}
                className="rounded-card bg-surface border border-border p-5 shadow-card space-y-3 text-start"
              >
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
                  <Sparkles className="w-4 h-4" />
                  <span>Sahayak</span>
                </div>
                <h2 className="text-xl font-bold text-ink">{welcomeTitle}</h2>
                <p className="text-sm text-muted">{s.chat.welcomeSubtitle}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      disabled={busy}
                      onClick={() => sendTurn(ex)}
                      className="text-start text-sm px-3.5 py-2 rounded-[14px] border border-border bg-bg/60 hover:border-ink/50 hover:bg-bg text-ink transition-colors"
                    >
                      “{ex}”
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {messages.map((m, idx) => {
              const isLatest = idx === messages.length - 1;
              if (m.role === 'user') {
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] bg-ink text-bg rounded-[20px] rounded-ee-[6px] px-4 py-3 shadow-card text-[17px] leading-relaxed flex items-center gap-2.5 text-start">
                      {m.fromVoice && (
                        <AudioLines className="w-4 h-4 text-bg/75 shrink-0" aria-label="Voice message" />
                      )}
                      <span>{m.text}</span>
                    </div>
                  </motion.div>
                );
              }

              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                  className="flex items-start gap-3"
                >
                  <div
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full orb-gradient shrink-0 mt-1 flex items-center justify-center text-bg text-xs font-bold shadow-sm"
                  >
                    S
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="bg-surface border border-border rounded-[20px] rounded-ss-[6px] px-4 py-3.5 shadow-card inline-block max-w-full">
                      <RevealText
                        text={m.text}
                        active={isLatest && idx > 0}
                        startGate={speech.isSpeaking || speech.voiceUnavailable || !busy}
                      />

                      <div className="mt-2 pt-1.5 border-t border-border/60 flex items-center gap-3 text-xs text-muted">
                        <button
                          type="button"
                          onClick={() => speech.speak(m.speechText || m.text, language)}
                          className="inline-flex items-center gap-1 hover:text-ink transition-colors"
                          aria-label={s.chat.replay || 'Replay audio'}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{s.chat.replay || 'Replay'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m.id, m.text)}
                          className="inline-flex items-center gap-1 hover:text-ink transition-colors"
                          aria-label={s.chat.copy || 'Copy message'}
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-success" />
                              <span className="text-success">{s.chat.copied || 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{s.chat.copy || 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Prefill Profile Confirmation Card (ONLY required fields for selected scheme) */}
                    {isLatest && m.ui?.prefillConfirm && dialogueState.stage === 'confirm_prefill' && (
                      <Card className="p-4 space-y-3 border-ink/30">
                        <div className="flex items-center justify-between gap-2 text-start">
                          <span className="text-xs font-semibold uppercase tracking-wider text-accent">
                            {m.ui.prefillConfirm.schemeName}
                          </span>
                          <Chip tone="muted">English profile values</Chip>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {m.ui.prefillConfirm.fields.map((f) => (
                            <div
                              key={f.key}
                              className="rounded-[12px] border border-border bg-bg/50 px-3 py-2 text-start"
                            >
                              <div className="text-[11px] text-muted">{getFieldLabel(language, f.key)}</div>
                              <div className="text-sm font-medium text-ink break-all">{String(f.value)}</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="primary" onClick={() => sendTurn(s.chat.confirmYes)}>
                            <Check className="w-4 h-4" />
                            {s.chat.confirmYes}
                          </Button>
                          <Button variant="secondary" onClick={() => sendTurn(s.chat.confirmNo)}>
                            {s.chat.confirmNo}
                          </Button>
                        </div>
                      </Card>
                    )}

                    {isLatest && m.ui?.quickReplies && dialogueState.stage === 'greeting' && (
                      <div className="flex flex-wrap gap-2">
                        {m.ui.quickReplies.map((qr, qIdx) => (
                          <Button
                            key={qr.key}
                            variant={qIdx === 0 ? 'primary' : 'secondary'}
                            onClick={() => sendTurn(qr.value)}
                          >
                            {qr.label}
                          </Button>
                        ))}
                      </div>
                    )}

                    {m.ui?.cards && (
                      <SchemeCardList
                        cards={m.ui.cards}
                        selectedSchemeId={dialogueState.selectedSchemeId}
                        onSelect={selectSchemeCard}
                      />
                    )}

                    {m.ui?.profileCard && (
                      <ProfileSummaryCard
                        profileCard={m.ui.profileCard}
                        flashedField={flashedField}
                        language={language}
                        showConfirm={dialogueState.stage === 'read_back'}
                        draftId={m.draftId || dialogueState.draftId || 'local'}
                        onConfirmYes={() => sendTurn(s.chat.confirmYes)}
                      />
                    )}

                    {isLatest && !busy && dialogueState.stage !== 'greeting' && (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {contextualChips.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => sendTurn(chip.value)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-surface border border-border text-xs sm:text-sm font-medium text-ink hover:border-ink transition-colors inline-flex items-center gap-1.5"
                          >
                            {chip.value === 'Dobara bolo' && <RotateCcw className="w-3 h-3 text-muted" />}
                            <span>{chip.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {voice.isListening && voice.liveTranscript.trim() && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-[20px] rounded-ee-[6px] border border-dashed border-ink/30 bg-surface/70 px-4 py-3 text-[16px] text-ink/70 flex items-center gap-2 text-start">
                  <AudioLines className="w-4 h-4 text-accent animate-pulse shrink-0" />
                  <span>{voice.liveTranscript}</span>
                </div>
              </div>
            )}

            {busy && (
              <div className="flex items-start gap-3">
                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full orb-gradient shrink-0 flex items-center justify-center text-bg text-xs font-bold"
                >
                  S
                </div>
                <div className="bg-surface border border-border rounded-[20px] rounded-ss-[6px] px-4 py-3.5 shadow-card inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-muted animate-bounce [animation-delay:0ms]" />
                  <span className="w-2 h-2 rounded-full bg-muted animate-bounce [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-muted animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Dock */}
          <div className="sticky bottom-0 bg-bg/95 backdrop-blur border-t border-border pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <form onSubmit={handleSubmit} className="max-w-2xl w-full mx-auto space-y-2">
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-1 h-5" aria-hidden="true">
                  {voice.waveform.slice(0, 14).map((bar, i) => {
                    const effectiveBar =
                      speech.isSpeaking && speech.outputLevel > 0
                        ? 6 + Math.round(speech.outputLevel * 22 * (0.5 + 0.5 * Math.sin(i * 0.9 + Date.now() / 120)))
                        : bar;
                    return (
                      <span
                        key={i}
                        style={{ height: `${Math.max(4, Math.min(20, Math.round(effectiveBar * 0.65)))}px` }}
                        className={`w-1 rounded-full transition-all duration-75 ${
                          voice.isListening || voice.isSpeaking || speech.isSpeaking ? 'orb-gradient' : 'bg-border'
                        }`}
                      />
                    );
                  })}
                  <span className="ms-2 text-xs text-muted">
                    {voice.voiceState === 'listening'
                      ? voice.manualEditMode
                        ? s.chat.autoSendPaused
                        : s.chat.listening
                      : voice.voiceState === 'processing'
                        ? s.chat.processing
                        : voice.voiceState === 'speaking' || speech.isSpeaking
                          ? s.chat.speaking
                          : voice.voiceError || s.chat.micStart}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {speech.voiceUnavailable && (
                    <Chip tone="muted">{s.chat.voiceUnavailable || s.languagePicker?.voiceUnavailable}</Chip>
                  )}
                  {voice.usingBackupVoice && <Chip tone="muted">{s.chat.backupVoice}</Chip>}
                </div>
              </div>

              <div className="flex items-center gap-3">
                {is3DCapable ? (
                  <Suspense
                    fallback={
                      <Orb
                        variant="dock"
                        state={effectiveOrbState}
                        waveform={voice.waveform}
                        onClick={handleOrbClick}
                        ariaLabel={voice.isListening ? s.chat.micStop : s.chat.micStart}
                      />
                    }
                  >
                    <ChatDockCanvas
                      state={effectiveOrbState}
                      level={effectiveOrbLevel}
                      isDark={isDark}
                      onClick={handleOrbClick}
                      ariaLabel={voice.isListening ? s.chat.micStop : s.chat.micStart}
                    />
                  </Suspense>
                ) : (
                  <Orb
                    variant="dock"
                    state={effectiveOrbState}
                    waveform={voice.waveform}
                    onClick={handleOrbClick}
                    ariaLabel={voice.isListening ? s.chat.micStop : s.chat.micStart}
                  />
                )}

                <button
                  type="button"
                  onClick={voice.toggleHandsFree}
                  aria-pressed={voice.handsFree}
                  title={s.chat.handsFree}
                  className={`min-h-[48px] px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                    voice.handsFree
                      ? 'bg-ink text-bg border-ink'
                      : 'bg-surface text-muted border-border hover:text-ink'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{s.chat.handsFree}</span>
                </button>

                <Input
                  ref={inputRef}
                  pill
                  value={voice.liveTranscript}
                  onFocus={voice.pauseAutoSendForInput}
                  onClick={voice.pauseAutoSendForInput}
                  onChange={(e) => {
                    voice.pauseAutoSendForInput();
                    voice.setLiveTranscript(e.target.value);
                  }}
                  placeholder={s.chat.inputPlaceholder}
                  className="flex-1"
                />

                {voice.manualEditMode && (
                  <Button type="submit" variant="cta" disabled={busy} className="shrink-0">
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">{s.chat.send}</span>
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Desktop Right Panel: Switch between "Your Form" and Master "Profile Card" */}
        <aside className="hidden lg:block w-80 xl:w-96 shrink-0 pb-6 overflow-y-auto space-y-3">
          <div className="grid grid-cols-2 gap-1.5 bg-surface border border-border rounded-full p-1">
            <button
              type="button"
              onClick={() => setRightTab('form')}
              className={`min-h-[36px] rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                rightTab === 'form' ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              {s.chat.yourForm}
            </button>
            <button
              type="button"
              onClick={() => setRightTab('profile')}
              className={`min-h-[36px] rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                rightTab === 'profile' ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              {s.landing.nodes.profile}
            </button>
          </div>

          {rightTab === 'form' ? (
            <FieldChecklist
              scheme={dialogueState.selectedScheme}
              draftFields={dialogueState.draftFields}
              pendingFields={dialogueState.pendingFields}
              language={language}
            />
          ) : (
            <MasterProfileCardPanel profile={dialogueState.profile} language={language} />
          )}
        </aside>
      </div>

      {/* Mobile Form & Master Profile Sheet */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={s.chat.yourForm}>
        <div className="space-y-4">
          <FieldChecklist
            scheme={dialogueState.selectedScheme}
            draftFields={dialogueState.draftFields}
            pendingFields={dialogueState.pendingFields}
            language={language}
          />
          <MasterProfileCardPanel profile={dialogueState.profile} language={language} />
        </div>
      </Sheet>

      {/* Mobile / Tablet Past Conversations Sheet */}
      <Sheet open={historySheetOpen} onClose={() => setHistorySheetOpen(false)} title="Past Chats & Drafts">
        <ConversationListPanel
          conversations={conversations}
          activeId={activeConversationId}
          onSelect={(id) => {
            loadConversation(id);
            setHistorySheetOpen(false);
          }}
          onNew={() => {
            startNewConversation();
            setHistorySheetOpen(false);
          }}
          onDelete={deleteConversation}
        />
      </Sheet>
    </div>
  );
}
