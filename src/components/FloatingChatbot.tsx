import {
  Brain,
  ChevronDown,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Send,
  Server,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getSpeechRecognitionConstructor,
  type SpeechRecognitionLike,
} from '../lib/voice-order';
import type { ColabStatus, MenuItem, Store } from '../types/kula';
import { StoreLogoBadge } from './StoreCardFallback';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engine?: string;
  thinkingSummary?: string;
  recommendedItems?: MenuItem[];
}

type ProviderMode = 'auto' | 'colab' | 'gemini';
type WakeStatus = 'listening' | 'needs-permission' | 'paused' | 'denied' | 'unsupported';

interface FloatingChatbotProps {
  colab: ColabStatus;
  stores: Store[];
  pauseWakeListening?: boolean;
  onQuickAddItem: (item: MenuItem, store: Store) => void;
  onTestAndConnectColab: (
    url: string
  ) => Promise<{ ok: boolean; error?: string; pingReply?: string }>;
  onDisconnectColab: () => void;
}

const WAKE_STORAGE_KEY = 'comer_hey_mesero_enabled';

const STARTER_PROMPTS = [
  'Best meal combo under KES 800',
  'Cheapest supermarket rice & milk basket',
  'Spicy dinner + cold drink ideas',
];

const WAKE_PHRASE_REGEX =
  /\b(?:hey|hi|ok|okay|yo|hello|a)\s+(?:m[aei]s+[ae]?r+o+s?|m[aei]c[ae]?r+o+s?|me\s+cero|my\s+zero|may\s+zero|mistero)\b[,.!?\s]*(.*)$/i;
const ALT_WAKE_REGEX =
  /\bopen\s+(?:m[aei]s+[ae]?r+o+s?|m[aei]c[ae]?r+o+s?|me\s+cero)\b[,.!?\s]*(.*)$/i;

function matchHeyMeseroPhrase(transcript: string): { matched: boolean; trailingQuery: string } {
  const clean = transcript.replace(/\s+/g, ' ').trim();
  if (!clean) return { matched: false, trailingQuery: '' };
  const primary = clean.match(WAKE_PHRASE_REGEX);
  if (primary) {
    return { matched: true, trailingQuery: (primary[1] || '').trim() };
  }
  const alt = clean.match(ALT_WAKE_REGEX);
  if (alt) {
    return { matched: true, trailingQuery: (alt[1] || '').trim() };
  }
  return { matched: false, trailingQuery: '' };
}

function readInitialWakeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(WAKE_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function FloatingChatbot({
  colab,
  stores,
  pauseWakeListening = false,
  onQuickAddItem,
  onTestAndConnectColab,
  onDisconnectColab,
}: FloatingChatbotProps) {
  const shouldReduceMotion = useReducedMotion();
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionConstructor()), []);

  const [open, setOpen] = useState(false);
  const [thinkMode, setThinkMode] = useState(true);
  const [provider, setProvider] = useState<ProviderMode>('auto');
  const [showColabConnect, setShowColabConnect] = useState(false);
  const [colabInput, setColabInput] = useState(colab.url || '');
  const [colabConnecting, setColabConnecting] = useState(false);
  const [colabFeedback, setColabFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [expandedThinkIds, setExpandedThinkIds] = useState<Record<string, boolean>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // "Hey MESERO" wake-word state
  const [wakeEnabled, setWakeEnabled] = useState<boolean>(() =>
    speechSupported ? readInitialWakeEnabled() : false
  );
  const [wakeStatus, setWakeStatus] = useState<WakeStatus>(() =>
    speechSupported ? (readInitialWakeEnabled() ? 'needs-permission' : 'paused') : 'unsupported'
  );
  const [wakeOpenedNote, setWakeOpenedNote] = useState(false);

  // In-panel dictation state
  const [dictating, setDictating] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'bot-welcome',
      role: 'assistant',
      text: "Hi, I'm MESERO — your COMER food & grocery assistant. Say \"Hey MESERO\" anytime to open me hands-free, ask about meal combos or prices in KES, toggle Think Mode, or connect your Colab AI.",
      engine: colab.connected ? 'colab-qwen3' : 'gemini-4-hydrogen',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const dictateRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeFinalizeTimerRef = useRef<number | null>(null);
  const wakeRestartTimerRef = useRef<number | null>(null);
  const wakeActiveUtteranceRef = useRef(false);
  const lastWakeTriggerAtRef = useRef(0);
  const unmountedRef = useRef(false);

  const openRef = useRef(open);
  openRef.current = open;
  const wakeEnabledRef = useRef(wakeEnabled);
  wakeEnabledRef.current = wakeEnabled;
  const pauseWakeRef = useRef(pauseWakeListening);
  pauseWakeRef.current = pauseWakeListening;

  const storeById = new Map(stores.map((s) => [s.id, s]));

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (colab.url) {
      setColabInput(colab.url);
    }
  }, [colab.url]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WAKE_STORAGE_KEY, String(wakeEnabled));
    } catch {
      // ignore storage errors
    }
  }, [wakeEnabled]);

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: shouldReduceMotion ? 'auto' : 'smooth',
    });
  }, [messages, sending, open, shouldReduceMotion]);

  useEffect(() => {
    if (!open) {
      setWakeOpenedNote(false);
      return;
    }
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleColabConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colabInput.trim() || colabConnecting) return;
    setColabConnecting(true);
    setColabFeedback(null);
    const res = await onTestAndConnectColab(colabInput.trim());
    setColabConnecting(false);
    if (res.ok) {
      setColabFeedback({
        ok: true,
        text: res.pingReply ? `Colab connected: ${res.pingReply}` : 'Connected to Colab GPU server.',
      });
    } else {
      setColabFeedback({
        ok: false,
        text: res.error || 'Unable to reach Colab tunnel URL.',
      });
    }
  };

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const prompt = textToSend.trim();
      if (!prompt || sending) return;
      const userMsg: ChatMessage = {
        id: `cb-u-${Date.now()}`,
        role: 'user',
        text: prompt,
      };
      const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setSending(true);

      try {
        const res = await fetch('/api/ai/concierge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            thinkMode,
            deepThinking: thinkMode,
            preferredProvider: provider,
            colabUrl: colab.connected ? colab.url : '',
            history: historySnapshot,
          }),
        });
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: `cb-a-${Date.now()}`,
            role: 'assistant',
            text: data.reply || data.error || 'No response received.',
            engine: data.engine,
            thinkingSummary: data.thinkingSummary || '',
            recommendedItems: data.recommendedItems || [],
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `cb-e-${Date.now()}`,
            role: 'assistant',
            text: 'MESERO could not reach the COMER AI service right now.',
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [colab.connected, colab.url, messages, provider, sending, thinkMode]
  );

  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  const stopWakeRecognition = useCallback(() => {
    if (wakeFinalizeTimerRef.current) {
      window.clearTimeout(wakeFinalizeTimerRef.current);
      wakeFinalizeTimerRef.current = null;
    }
    if (wakeRestartTimerRef.current) {
      window.clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
    wakeActiveUtteranceRef.current = false;
    const rec = wakeRecRef.current;
    wakeRecRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore abort errors
      }
    }
  }, []);

  const startWakeRecognition = useCallback(() => {
    if (unmountedRef.current || !speechSupported) return;
    if (!wakeEnabledRef.current || openRef.current || pauseWakeRef.current) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (wakeRecRef.current) return;

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setWakeStatus('unsupported');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang =
        typeof navigator !== 'undefined' && navigator.language?.startsWith('en')
          ? navigator.language
          : 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let latestTrailing = '';

      const finalizeWakeUtterance = () => {
        if (wakeFinalizeTimerRef.current) {
          window.clearTimeout(wakeFinalizeTimerRef.current);
          wakeFinalizeTimerRef.current = null;
        }
        const trailing = latestTrailing.trim();
        latestTrailing = '';
        wakeActiveUtteranceRef.current = false;
        stopWakeRecognition();
        if (trailing.length >= 2) {
          void sendMessageRef.current(trailing);
        }
      };

      rec.onstart = () => {
        if (!unmountedRef.current) {
          setWakeStatus('listening');
        }
      };

      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          const { matched, trailingQuery } = matchHeyMeseroPhrase(transcript);
          if (!matched) continue;

          const now = Date.now();
          if (!wakeActiveUtteranceRef.current && now - lastWakeTriggerAtRef.current < 1500) {
            continue;
          }

          if (!wakeActiveUtteranceRef.current) {
            wakeActiveUtteranceRef.current = true;
            lastWakeTriggerAtRef.current = now;
            setWakeOpenedNote(true);
            setOpen(true);
          }

          latestTrailing = trailingQuery;

          if (result.isFinal) {
            finalizeWakeUtterance();
            return;
          }

          if (wakeFinalizeTimerRef.current) {
            window.clearTimeout(wakeFinalizeTimerRef.current);
          }
          wakeFinalizeTimerRef.current = window.setTimeout(() => {
            finalizeWakeUtterance();
          }, 1250);
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          stopWakeRecognition();
          if (navigator.permissions?.query) {
            navigator.permissions
              .query({ name: 'microphone' as PermissionName })
              .then((perm) => {
                if (unmountedRef.current) return;
                if (perm.state === 'denied') {
                  setWakeStatus('denied');
                  setWakeEnabled(false);
                } else {
                  setWakeStatus('needs-permission');
                }
              })
              .catch(() => {
                if (!unmountedRef.current) setWakeStatus('needs-permission');
              });
          } else {
            setWakeStatus('needs-permission');
          }
        }
      };

      rec.onend = () => {
        wakeRecRef.current = null;
        if (
          unmountedRef.current ||
          !wakeEnabledRef.current ||
          openRef.current ||
          pauseWakeRef.current ||
          (typeof document !== 'undefined' && document.hidden)
        ) {
          return;
        }
        if (wakeRestartTimerRef.current) {
          window.clearTimeout(wakeRestartTimerRef.current);
        }
        wakeRestartTimerRef.current = window.setTimeout(() => {
          wakeRestartTimerRef.current = null;
          startWakeRecognition();
        }, 350);
      };

      wakeRecRef.current = rec;
      rec.start();
    } catch {
      wakeRecRef.current = null;
      setWakeStatus('needs-permission');
    }
  }, [speechSupported, stopWakeRecognition]);

  // Manage background "Hey MESERO" wake-word listener
  useEffect(() => {
    if (!speechSupported) {
      setWakeStatus('unsupported');
      return;
    }

    if (!wakeEnabled) {
      stopWakeRecognition();
      setWakeStatus((prev) => (prev === 'denied' ? 'denied' : 'paused'));
      return;
    }

    if (open || pauseWakeListening) {
      stopWakeRecognition();
      return;
    }

    let cancelled = false;
    let cleanupGestureListeners: (() => void) | null = null;

    const attachGestureArm = () => {
      if (cleanupGestureListeners) return;
      const onGesture = (ev: Event) => {
        if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea')) {
          return;
        }
        cleanupGestureListeners?.();
        cleanupGestureListeners = null;
        if (!cancelled && wakeEnabledRef.current && !openRef.current && !pauseWakeRef.current) {
          startWakeRecognition();
        }
      };
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture, { passive: true });
      cleanupGestureListeners = () => {
        window.removeEventListener('pointerdown', onGesture);
        window.removeEventListener('keydown', onGesture);
      };
    };

    const initWakeListener = async () => {
      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          if (cancelled) return;
          if (perm.state === 'denied') {
            setWakeStatus('denied');
            return;
          }
          if (perm.state === 'granted') {
            startWakeRecognition();
            return;
          }
        }
      } catch {
        // Permissions API unsupported — check userActivation below
      }

      if (cancelled) return;
      const navWithActivation = navigator as Navigator & {
        userActivation?: { isActive?: boolean };
      };
      if (navWithActivation.userActivation?.isActive) {
        startWakeRecognition();
      } else {
        setWakeStatus('needs-permission');
        attachGestureArm();
      }
    };

    void initWakeListener();

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopWakeRecognition();
      } else if (wakeEnabledRef.current && !openRef.current && !pauseWakeRef.current) {
        startWakeRecognition();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      cleanupGestureListeners?.();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopWakeRecognition();
    };
  }, [open, pauseWakeListening, speechSupported, startWakeRecognition, stopWakeRecognition, wakeEnabled]);

  // Stop composer dictation cleanly when panel closes
  useEffect(() => {
    if (open) return;
    if (dictateRecRef.current) {
      try {
        dictateRecRef.current.abort();
      } catch {
        // ignore abort errors
      }
      dictateRecRef.current = null;
    }
    setDictating(false);
  }, [open]);

  const handleToggleWake = () => {
    if (!speechSupported) return;
    if (wakeEnabled) {
      setWakeEnabled(false);
      stopWakeRecognition();
      setWakeStatus('paused');
    } else {
      setWakeEnabled(true);
      if (!open && !pauseWakeListening) {
        startWakeRecognition();
      }
    }
  };

  const handleToggleDictate = () => {
    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) return;
    if (dictating && dictateRecRef.current) {
      try {
        dictateRecRef.current.stop();
      } catch {
        // ignore
      }
      setDictating(false);
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang =
        typeof navigator !== 'undefined' && navigator.language?.startsWith('en')
          ? navigator.language
          : 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => setDictating(true);
      rec.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          combined += `${event.results[i][0]?.transcript || ''} `;
          if (event.results[i].isFinal) hasFinal = true;
        }
        const cleaned = combined.trim();
        if (cleaned) {
          setInput(cleaned);
          if (hasFinal) {
            void sendMessageRef.current(cleaned);
          }
        }
      };
      rec.onerror = () => setDictating(false);
      rec.onend = () => {
        dictateRecRef.current = null;
        setDictating(false);
      };

      dictateRecRef.current = rec;
      rec.start();
    } catch {
      setDictating(false);
    }
  };

  const handleSpeak = async (msg: ChatMessage) => {
    setSpeakingId(msg.id);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text, voiceName: 'Kore' }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        audio.onended = () => setSpeakingId(null);
        await audio.play();
      } else {
        setSpeakingId(null);
      }
    } catch {
      setSpeakingId(null);
    }
  };

  const activeEngineLabel =
    provider === 'colab' || (provider === 'auto' && colab.connected)
      ? `Colab · ${colab.models[0] || 'qwen3:8b'}`
      : 'Gemini 4';

  return (
    <>
      {/* Compact Floating Chatbot Launcher + "Hey MESERO" Voice Wake Control */}
      {!open && (
        <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 inline-flex items-center gap-2">
          {speechSupported && (
            <button
              type="button"
              onClick={handleToggleWake}
              aria-pressed={wakeEnabled && wakeStatus === 'listening'}
              title={
                wakeStatus === 'denied'
                  ? 'Microphone blocked — allow mic access in browser settings for Hey MESERO'
                  : wakeEnabled && wakeStatus === 'listening'
                    ? 'Listening for "Hey MESERO" — click to pause'
                    : wakeEnabled
                      ? 'Tap to activate "Hey MESERO" voice wake'
                      : '"Hey MESERO" voice wake paused — click to enable'
              }
              className={`h-12 px-3 rounded-2xl border shadow-lg inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                wakeEnabled && wakeStatus === 'listening'
                  ? 'border-[var(--accent)]/60 bg-[var(--card)] text-[var(--text)] hover:border-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              {wakeEnabled && wakeStatus !== 'denied' ? (
                <span className="relative inline-flex items-center justify-center">
                  <Mic
                    className={`w-4 h-4 ${
                      wakeStatus === 'listening' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                    }`}
                  />
                  {wakeStatus === 'listening' && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                  )}
                </span>
              ) : (
                <MicOff className="w-4 h-4" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {wakeStatus === 'listening'
                  ? 'Say "Hey MESERO"'
                  : wakeEnabled
                    ? 'Enable "Hey MESERO"'
                    : 'Wake Off'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open MESERO chatbot"
            className="h-12 px-4 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-xl inline-flex items-center gap-2.5 text-sm font-semibold cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">MESERO</span>
            {thinkMode && (
              <span className="text-[11px] font-mono opacity-90 hidden sm:inline">· Think</span>
            )}
          </button>
        </div>
      )}

      {/* Floating Chatbot Drawer / Panel */}
      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog"
            aria-modal="false"
            aria-label="MESERO — COMER AI Chatbot"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: shouldReduceMotion ? 0.01 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] sm:w-[410px] h-[min(78vh,600px)] rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[var(--text)] truncate">MESERO</h2>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  {wakeOpenedNote
                    ? 'Opened via "Hey MESERO"'
                    : `${activeEngineLabel} · ${thinkMode ? 'Think Mode On' : 'Standard Mode'}`}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={handleToggleWake}
                    aria-pressed={wakeEnabled}
                    title={wakeEnabled ? '"Hey MESERO" wake-word enabled' : 'Enable "Hey MESERO" wake-word'}
                    className={`min-h-[34px] px-2 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      wakeEnabled
                        ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {wakeEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">Hey</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setThinkMode((t) => !t)}
                  aria-pressed={thinkMode}
                  title="Toggle Think Mode"
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    thinkMode
                      ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>Think</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowColabConnect((s) => !s)}
                  aria-expanded={showColabConnect}
                  title="Connect Colab-Hosted AI"
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    colab.connected
                      ? 'border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]'
                      : showColabConnect
                      ? 'border-[var(--text)] bg-[var(--card)] text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>Colab</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close chatbot"
                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Collapsible Colab-Hosted AI Connect Place */}
            <AnimatePresence initial={false}>
              {showColabConnect && (
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0.01 : 0.2 }}
                  className="overflow-hidden border-b border-[var(--border)] bg-[var(--surface)]/80"
                >
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--text)]">
                        Colab-Hosted AI Connect
                      </p>
                      <span className="text-[11px] font-mono text-[var(--muted)]">
                        {colab.connected ? `Online (${colab.models[0] || 'qwen3:8b'})` : 'Offline'}
                      </span>
                    </div>

                    <form onSubmit={handleColabConnect} className="flex gap-1.5">
                      <input
                        type="url"
                        value={colabInput}
                        onChange={(e) => setColabInput(e.target.value)}
                        placeholder="https://xxxx.trycloudflare.com"
                        aria-label="Colab tunnel URL"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        required
                      />
                      <button
                        type="submit"
                        disabled={colabConnecting}
                        className="px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {colabConnecting ? 'Testing...' : 'Connect'}
                      </button>
                      {colab.connected && (
                        <button
                          type="button"
                          onClick={() => {
                            onDisconnectColab();
                            setColabFeedback(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                        >
                          Drop
                        </button>
                      )}
                    </form>

                    {/* Provider Selector */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--muted)]">AI Route</span>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                        {(
                          [
                            { id: 'auto', label: 'Auto' },
                            { id: 'colab', label: 'Colab AI' },
                            { id: 'gemini', label: 'Gemini' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setProvider(opt.id)}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                              provider === opt.id
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {colabFeedback && (
                      <p
                        className={`text-[11px] ${
                          colabFeedback.ok ? 'text-[var(--accent)]' : 'text-amber-500'
                        }`}
                      >
                        {colabFeedback.text}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Chat Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto slim-scroll p-4 space-y-3.5">
              {messages.length <= 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendMessage(q)}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs text-[var(--text)] text-left cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((msg) => {
                const isThinkOpen = expandedThinkIds[msg.id] ?? true;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    } gap-2`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]'
                      }`}
                    >
                      {msg.thinkingSummary && (
                        <div className="mb-2.5 rounded-xl border border-[var(--border)]/80 bg-[var(--bg)]/70 p-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThinkIds((prev) => ({
                                ...prev,
                                [msg.id]: !(prev[msg.id] ?? true),
                              }))
                            }
                            className="w-full flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Brain className="w-3 h-3" />
                              <span>AI Thinking</span>
                            </span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${
                                isThinkOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isThinkOpen && (
                            <p className="mt-1.5 text-[11px] text-[var(--muted)] leading-relaxed whitespace-pre-line">
                              {msg.thinkingSummary}
                            </p>
                          )}
                        </div>
                      )}

                      <p>{msg.text}</p>

                      {msg.role === 'assistant' && (
                        <div className="mt-2 pt-1.5 border-t border-[var(--border)]/60 flex items-center justify-between gap-3 text-[11px] text-[var(--muted)]">
                          <span>MESERO · {msg.engine || 'comer-ai'}</span>
                          <button
                            type="button"
                            onClick={() => void handleSpeak(msg)}
                            className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{speakingId === msg.id ? 'Speaking...' : 'Read aloud'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {msg.recommendedItems && msg.recommendedItems.length > 0 && (
                      <div className="w-full space-y-1.5">
                        {msg.recommendedItems.map((item) => {
                          const st = storeById.get(item.storeId);
                          return (
                            <div
                              key={item.id}
                              className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {st && (
                                  <StoreLogoBadge
                                    storeSlug={st.slug}
                                    storeName={st.name}
                                    category={st.category}
                                    size="sm"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold truncate">{item.name}</p>
                                  <p className="text-[11px] font-mono tabular-nums text-[var(--muted)] truncate">
                                    {st?.name} · KES {item.priceKes.toLocaleString()}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => st && onQuickAddItem(item, st)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-2xl px-3.5 py-2.5 bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)] inline-flex items-center gap-2">
                    <Brain className="w-3.5 h-3.5 text-[var(--accent)] animate-pulse" />
                    <span>
                      {thinkMode
                        ? 'Thinking through best prices & options...'
                        : 'Finding recommendations...'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="p-3 border-t border-[var(--border)] bg-[var(--surface)] flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  dictating
                    ? 'Listening...'
                    : thinkMode
                      ? 'Ask MESERO with Think Mode (e.g. Compare 3 meal plans)...'
                      : 'Ask MESERO...'
                }
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleDictate}
                  aria-pressed={dictating}
                  aria-label={dictating ? 'Stop voice input' : 'Speak to MESERO'}
                  title={dictating ? 'Listening — click to stop' : 'Speak your question'}
                  className={`min-h-[38px] min-w-[38px] rounded-lg border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                    dictating
                      ? 'border-red-500/60 bg-red-500 text-white'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]'
                  }`}
                >
                  {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
