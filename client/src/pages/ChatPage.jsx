import { useEffect, useRef, useState } from 'react';
import { FileText, ListChecks, Radio, Send } from 'lucide-react';
import ChatTopBar from '../components/ChatTopBar.jsx';
import FieldChecklist from '../components/FieldChecklist.jsx';
import ProfileSummaryCard from '../components/ProfileSummaryCard.jsx';
import SchemeCardList from '../components/SchemeCardList.jsx';
import { Button, Chip, Input, Orb, Sheet } from '../components/ui/index.js';
import { useChatSession } from '../hooks/useChatSession.js';
import { getStrings } from '../i18n/index.js';

export default function ChatPage({ user, onUserUpdate, onLogout }) {
  const language = user?.language || 'hinglish';
  const s = getStrings(language);
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const { dialogueState, messages, busy, networkNotice, flashedField, voice, sendTurn, selectSchemeCard, changeLanguage } =
    useChatSession({ user, onUserUpdate, inputRef });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!busy) voice.submitManualOrCurrent();
  };

  return (
    <div className="min-h-screen flex flex-col bg-bg text-ink">
      <ChatTopBar user={user} onLanguageChange={changeLanguage} onLogout={onLogout} />

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 flex flex-col lg:flex-row gap-6 pt-4 pb-0 min-h-0">
        {/* Center Conversation Column */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Action bar */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-border">
            <span className="text-sm text-muted truncate">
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
            <div className="mt-3 rounded-[14px] bg-surface border border-danger/30 px-4 py-2.5 text-sm text-danger">
              {networkNotice}
            </div>
          )}

          {/* Messages */}
          <div
            className="flex-1 overflow-y-auto py-6 space-y-6 max-w-2xl w-full mx-auto"
            aria-live="polite"
          >
            {messages.map((m, idx) => {
              const isLatest = idx === messages.length - 1;
              if (m.role === 'user') {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] bg-surface border border-border rounded-[20px] px-5 py-3 shadow-card text-[18px] leading-relaxed text-ink">
                      {m.text}
                    </div>
                  </div>
                );
              }

              return (
                <div key={m.id} className="space-y-2">
                  <p className="text-[18px] leading-relaxed text-ink">{m.text}</p>

                  {isLatest && m.ui?.quickReplies && dialogueState.stage === 'greeting' && (
                    <div className="pt-2 flex flex-wrap gap-2.5">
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

                  {isLatest && m.ui?.confirm && dialogueState.stage === 'confirm_risky' && (
                    <div className="pt-2 flex flex-wrap gap-2.5">
                      <Button variant="primary" onClick={() => sendTurn(s.chat.confirmYes)}>
                        {s.chat.confirmYes}
                      </Button>
                      <Button variant="secondary" onClick={() => sendTurn(s.chat.confirmNo)}>
                        {s.chat.confirmNo}
                      </Button>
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
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Dock */}
          <div className="sticky bottom-0 bg-bg/95 backdrop-blur border-t border-border pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <form onSubmit={handleSubmit} className="max-w-2xl w-full mx-auto space-y-2.5">
              {/* Live gradient waveform + status chips */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-1 h-5" aria-hidden="true">
                  {voice.waveform.slice(0, 14).map((bar, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(4, Math.min(20, Math.round(bar * 0.65)))}px` }}
                      className={`w-1 rounded-full transition-all duration-75 ${
                        voice.isListening || voice.isSpeaking ? 'orb-gradient' : 'bg-border'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-xs text-muted">
                    {voice.voiceState === 'listening'
                      ? voice.manualEditMode
                        ? s.chat.autoSendPaused
                        : s.chat.listening
                      : voice.voiceState === 'processing'
                        ? s.chat.processing
                        : voice.voiceState === 'speaking'
                          ? s.chat.speaking
                          : voice.voiceError || s.chat.micStart}
                  </span>
                </div>

                {voice.usingBackupVoice && <Chip tone="muted">{s.chat.backupVoice}</Chip>}
              </div>

              {/* Orb + Hands-free toggle + Pill Input + Conditional Send */}
              <div className="flex items-center gap-3">
                <Orb
                  variant="dock"
                  state={voice.voiceState}
                  waveform={voice.waveform}
                  onClick={() => (voice.isListening ? voice.stopListening() : voice.startListening())}
                  ariaLabel={voice.isListening ? s.chat.micStop : s.chat.micStart}
                />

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
