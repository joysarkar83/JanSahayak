import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Copy,
  FileText,
  ListChecks,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Volume2
} from 'lucide-react';
import { motion } from 'framer-motion';
import ChatTopBar from '../components/ChatTopBar.jsx';
import FieldChecklist from '../components/FieldChecklist.jsx';
import ProfileSummaryCard from '../components/ProfileSummaryCard.jsx';
import SchemeCardList from '../components/SchemeCardList.jsx';
import { Button, Chip, ConfettiBurst, Input, Orb, Sheet } from '../components/ui/index.js';
import { use3DCapable } from '../hooks/use3DCapable.js';
import { useChatSession } from '../hooks/useChatSession.js';
import { getStrings, translateMessage } from '../i18n/index.js';

const ChatDockCanvas = lazy(() => import('../components/3d/ChatDockCanvas.jsx'));

/**
 * Word-by-word reveal (~35 chars/s) starting when triggered and skipping cleanly on tap.
 */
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

export default function ChatPage({ user, onUserUpdate, onLogout }) {
  const language = user?.language === 'other' ? 'hne' : user?.language || 'hinglish';
  const s = getStrings(language);
  const inputRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const prevStageRef = useRef('greeting');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [showConfetti, setShowConfetti] = useState(false);

  const { is3DCapable } = use3DCapable();

  const {
    dialogueState,
    messages,
    busy,
    networkNotice,
    flashedField,
    voice,
    speech,
    sendTurn,
    selectSchemeCard,
    changeLanguage
  } = useChatSession({ user, onUserUpdate, inputRef });

  // Confetti + gentle haptic when draft is finalized
  useEffect(() => {
    if (prevStageRef.current !== 'done' && dialogueState.stage === 'done') {
      setShowConfetti(true);
      navigator.vibrate?.(30);
      const t = setTimeout(() => setShowConfetti(false), 1600);
      return () => clearTimeout(t);
    }
    prevStageRef.current = dialogueState.stage;
  }, [dialogueState.stage]);

  // Track user manual scrolling so auto-scroll pauses when scrolled up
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
    if (stage === 'confirm_risky' || stage === 'read_back') {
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
      <ChatTopBar user={user} onLanguageChange={changeLanguage} onLogout={onLogout} />

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 flex flex-col lg:flex-row gap-6 pt-4 pb-0 min-h-0">
        {/* Center Conversation Column */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Action bar */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-border">
            <span className="text-sm text-muted truncate text-start">
              {dialogueState.selectedScheme ? dialogueState.selectedScheme.name : s.tagline}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                className="lg:hidden px-4 text-sm"
                onClick={() => setSheetOpen(true)}
              >
                <ListChecks className="w-4 h-4" />
                {s.chat.showFieldsDrawer}
              </Button>
              <Button
                variant="secondary"
                className="px-4 text-sm"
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

          {/* Messages */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto py-6 space-y-5 max-w-2xl w-full mx-auto pe-1"
            aria-live="polite"
          >
            {/* Welcome Card before user's first message */}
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
                    <div className="max-w-[85%] bg-ink text-surface rounded-[20px] rounded-ee-[6px] px-4 py-3 shadow-card text-[17px] leading-relaxed flex items-center gap-2.5 text-start">
                      {m.fromVoice && (
                        <AudioLines className="w-4 h-4 text-surface/75 shrink-0" aria-label="Voice message" />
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
                  {/* Small gradient avatar */}
                  <div
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full orb-gradient shrink-0 mt-1 flex items-center justify-center text-surface text-xs font-bold shadow-sm"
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

                      {/* Subtle replay / copy row */}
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

                    {/* Contextual quick chips under latest assistant bubble */}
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

            {/* Live Ghost Bubble while user speaks */}
            {voice.isListening && voice.liveTranscript.trim() && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-[20px] rounded-ee-[6px] border border-dashed border-ink/30 bg-surface/70 px-4 py-3 text-[16px] text-ink/70 flex items-center gap-2 text-start">
                  <AudioLines className="w-4 h-4 text-accent animate-pulse shrink-0" />
                  <span>{voice.liveTranscript}</span>
                </div>
              </div>
            )}

            {/* Animated 3-dot typing indicator while waiting for response */}
            {busy && (
              <div className="flex items-start gap-3">
                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full orb-gradient shrink-0 flex items-center justify-center text-surface text-xs font-bold"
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
              {/* Live gradient waveform + status chips */}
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

              {/* 96px 3D Orb (or 2D fallback) + Hands-free toggle + Pill Input + Conditional Send */}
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
                      ? 'bg-ink text-surface border-ink'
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

        {/* Desktop Right Panel: "Your form" */}
        <aside className="hidden lg:block w-80 xl:w-96 shrink-0 pb-6 overflow-y-auto">
          <FieldChecklist
            scheme={dialogueState.selectedScheme}
            draftFields={dialogueState.draftFields}
            pendingFields={dialogueState.pendingFields}
            language={language}
          />
        </aside>
      </div>

      {/* Mobile Bottom Sheet */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={s.chat.yourForm}>
        <FieldChecklist
          scheme={dialogueState.selectedScheme}
          draftFields={dialogueState.draftFields}
          pendingFields={dialogueState.pendingFields}
          language={language}
        />
      </Sheet>
    </div>
  );
}
