import {
  Brain,
  ChevronDown,
  Download,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Plus,
  Send,
  Server,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../lib/theme';
import type { ColabStatus, MenuItem, Store } from '../types/kula';
import { StoreLogoBadge } from './StoreCardFallback';

interface ConciergeViewProps {
  colab: ColabStatus;
  stores: Store[];
  onQuickAddItem: (item: MenuItem, store: Store) => void;
  onTestAndConnectColab?: (
    url: string
  ) => Promise<{ ok: boolean; error?: string; pingReply?: string }>;
  onDisconnectColab?: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engine?: string;
  thinkingSummary?: string;
  recommendedItems?: MenuItem[];
}

type ProviderMode = 'auto' | 'colab' | 'gemini';

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function ConciergeView({
  colab,
  stores,
  onQuickAddItem,
  onTestAndConnectColab,
  onDisconnectColab,
}: ConciergeViewProps) {
  const { mode, customTheme } = useTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hi, I'm MESERO — your COMER craving and budget assistant. Tell me what you are craving or your weekly grocery budget in KES, toggle Think Mode for deeper price analysis, or connect your Colab-hosted AI below.",
      engine: colab.connected ? 'colab-qwen3' : 'gemini-4-hydrogen',
    },
  ]);
  const [input, setInput] = useState('');
  const [deepThinking, setDeepThinking] = useState(true);
  const [provider, setProvider] = useState<ProviderMode>('auto');
  const [expandedThinkIds, setExpandedThinkIds] = useState<Record<string, boolean>>({});
  const [colabInput, setColabInput] = useState(colab.url || '');
  const [colabConnecting, setColabConnecting] = useState(false);
  const [colabFeedback, setColabFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const [dictationError, setDictationError] = useState('');

  // Live API WebSocket state
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveStatus, setLiveStatus] = useState('Ready for two-way voice conversation');
  const [liveTranscript, setLiveTranscript] = useState<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);

  // Custom Bundle Card Studio state
  const [cardTitle, setCardTitle] = useState('Weekend Nyama & Biryani Feast');
  const [cardSubtitle, setCardSubtitle] = useState("Save KES 340 across Galito's + Quickmart");
  const [cardPrice, setCardPrice] = useState('KES 1,890');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const storeById = new Map(stores.map((s) => [s.id, s]));

  useEffect(() => {
    if (colab.url) {
      setColabInput(colab.url);
    }
  }, [colab.url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#EA580C';
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#09090B');
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.globalAlpha = 1;

    ctx.fillStyle = accent;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('COMER CURATED COMBO', 42, 64);

    ctx.fillStyle = '#FAFAFA';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(cardTitle.slice(0, 34), 42, 120);

    ctx.fillStyle = '#D4D4D8';
    ctx.font = '16px sans-serif';
    ctx.fillText(cardSubtitle.slice(0, 52), 42, 160);

    ctx.fillStyle = accent;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(cardPrice, 42, 232);
  }, [cardTitle, cardSubtitle, cardPrice, mode, customTheme]);

  useEffect(() => {
    return () => {
      stopLiveVoice();
    };
  }, []);

  const handleColabConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colabInput.trim() || !onTestAndConnectColab || colabConnecting) return;
    setColabConnecting(true);
    setColabFeedback(null);
    const res = await onTestAndConnectColab(colabInput.trim());
    setColabConnecting(false);
    if (res.ok) {
      setColabFeedback({
        ok: true,
        text: res.pingReply ? `Connected: ${res.pingReply}` : 'Colab AI server connected.',
      });
    } else {
      setColabFeedback({
        ok: false,
        text: res.error || 'Could not reach Colab tunnel URL.',
      });
    }
  };

  const sendMessage = async (textToSend: string) => {
    const prompt = textToSend.trim();
    if (!prompt || sending) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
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
          thinkMode: deepThinking,
          deepThinking,
          preferredProvider: provider,
          colabUrl: colab.connected ? colab.url : '',
          history: historySnapshot,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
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
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'MESERO could not reach the COMER AI service right now.',
        },
      ]);
    } finally {
      setSending(false);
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

  const handleDictate = async () => {
    if (dictating) return;
    setDictationError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setDictating(false);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const base64 = String(reader.result || '').split(',')[1] || '';
            if (!base64) return;
            const res = await fetch('/api/ai/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = await res.json();
            if (res.ok && data.text) {
              setInput(data.text);
            } else {
              setDictationError(data.error || 'Voice transcription failed.');
            }
          } catch {
            setDictationError('Could not reach voice transcription service.');
          }
        };
        reader.readAsDataURL(blob);
      };
      setDictating(true);
      rec.start();
      setTimeout(() => {
        if (rec.state === 'recording') rec.stop();
      }, 4500);
    } catch {
      setDictating(false);
      setDictationError('Microphone permission is required for voice dictation.');
    }
  };

  const playPcm24k = (outputCtx: AudioContext, base64: string) => {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

    const buffer = outputCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const src = outputCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outputCtx.destination);

    const now = outputCtx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
  };

  const startLiveVoice = async () => {
    try {
      setLiveStatus('Connecting Gemini Live voice...');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interrupted?: boolean;
          error?: string;
        };
        if (msg.ready) {
          setLiveConnected(true);
          setLiveStatus('Live voice connected — speak naturally');
        }
        if (msg.audio && outputCtxRef.current) {
          playPcm24k(outputCtxRef.current, msg.audio);
        }
        if (msg.inputTranscript) {
          setLiveTranscript((prev) => [...prev.slice(-6), `You: ${msg.inputTranscript}`]);
        }
        if (msg.outputTranscript) {
          setLiveTranscript((prev) => [...prev.slice(-6), `MESERO: ${msg.outputTranscript}`]);
        }
        if (msg.interrupted) {
          nextStartTimeRef.current = 0;
        }
        if (msg.error) {
          setLiveStatus(msg.error);
        }
      };

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);
        processor.onaudioprocess = (e) => {
          if (ws.readyState === WebSocket.OPEN) {
            const b64 = pcmToBase64(e.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: b64 }));
          }
        };
      };

      ws.onclose = () => {
        stopLiveVoice();
      };
    } catch {
      setLiveStatus('Microphone or Live API unavailable.');
      stopLiveVoice();
    }
  };

  function stopLiveVoice() {
    wsRef.current?.close();
    wsRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void inputCtxRef.current?.close();
    inputCtxRef.current = null;
    void outputCtxRef.current?.close();
    outputCtxRef.current = null;
    setLiveConnected(false);
    setLiveStatus('Ready for two-way voice conversation');
  }

  const downloadBundleCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'comer-bundle-card.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="space-y-8 pb-12">
      <section className="border-b border-[var(--border)] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--accent)]">
            MESERO · Colab-Hosted AI · Think Mode · Gemini Live Voice
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)]">
            MESERO — AI Craving &amp; Budget Concierge
          </h1>
          <p className="text-sm text-[var(--muted)] max-w-2xl">
            Ask MESERO for spicy combos, drinks, snacks, or toiletries under a KES budget, connect your own Colab-hosted Ollama model, or toggle Think Mode for step-by-step reasoning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div
            role="group"
            aria-label="AI Engine"
            className="inline-flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
          >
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  provider === opt.id
                    ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={deepThinking}
            onClick={() => setDeepThinking((d) => !d)}
            className={`min-h-[40px] px-4 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
              deepThinking
                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Brain className="w-4 h-4" />
            <span>Think Mode: {deepThinking ? 'On' : 'Off'}</span>
          </button>
        </div>
      </section>

      {/* Inline Colab-Hosted AI Connect Place */}
      {onTestAndConnectColab && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center shrink-0">
              <Server
                className={`w-4 h-4 ${colab.connected ? 'text-[var(--accent)]' : 'text-amber-500'}`}
              />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">
                Colab-Hosted AI Connection
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {colab.connected
                  ? `Connected to ${colab.models[0] || 'qwen3:8b'} · Responses route through your Colab GPU when Auto or Colab AI is selected.`
                  : 'Paste your Google Colab Cloudflare Quick Tunnel URL (https://xxxx.trycloudflare.com) to run COMER AI on your own Colab notebook.'}
              </p>
              {colabFeedback && (
                <p
                  className={`text-xs mt-1 ${
                    colabFeedback.ok ? 'text-[var(--accent)]' : 'text-amber-500'
                  }`}
                >
                  {colabFeedback.text}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleColabConnect} className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:min-w-[420px]">
            <input
              type="url"
              value={colabInput}
              onChange={(e) => setColabInput(e.target.value)}
              placeholder="https://example-tunnel.trycloudflare.com"
              aria-label="Google Colab tunnel URL"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              required
            />
            <button
              type="submit"
              disabled={colabConnecting}
              className="min-h-[38px] px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {colabConnecting ? 'Connecting...' : colab.connected ? 'Reconnect' : 'Connect Colab AI'}
            </button>
            {colab.connected && onDisconnectColab && (
              <button
                type="button"
                onClick={() => {
                  onDisconnectColab();
                  setColabFeedback(null);
                }}
                className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Thread */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-xs flex flex-col h-[560px]">
          <div className="flex-1 overflow-y-auto slim-scroll p-5 space-y-4">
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
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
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
                          className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Brain className="w-3.5 h-3.5" />
                            <span>AI Thinking</span>
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              isThinkOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isThinkOpen && (
                          <p className="mt-1.5 text-xs text-[var(--muted)] leading-relaxed whitespace-pre-line">
                            {msg.thinkingSummary}
                          </p>
                        )}
                      </div>
                    )}

                    <p>{msg.text}</p>
                    {msg.role === 'assistant' && (
                      <div className="mt-2 pt-2 border-t border-[var(--border)]/60 flex items-center justify-between gap-4 text-[11px] text-[var(--muted)]">
                        <span>MESERO · {msg.engine || 'comer-ai'}</span>
                        <button
                          type="button"
                          onClick={() => void handleSpeak(msg)}
                          className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{speakingId === msg.id ? 'Speaking...' : 'Read aloud'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {msg.recommendedItems && msg.recommendedItems.length > 0 && (
                    <div className="w-full max-w-[90%] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {msg.recommendedItems.map((item) => {
                        const st = storeById.get(item.storeId);
                        return (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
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
                                <p className="text-[11px] font-mono tabular-nums text-[var(--muted)]">
                                  {st?.name} · KES {item.priceKes}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => st && onQuickAddItem(item, st)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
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
                <div className="rounded-2xl px-4 py-3 bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)] inline-flex items-center gap-2">
                  <Brain className="w-4 h-4 text-[var(--accent)] animate-pulse" />
                  <span>
                    {deepThinking
                      ? 'Think Mode is analyzing prices and combos...'
                      : 'Generating recommendations...'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {dictationError && (
            <p className="px-4 pt-2 text-xs text-red-500 font-medium">{dictationError}</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3.5 border-t border-[var(--border)] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleDictate}
              title="Dictate 4s clip"
              className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center cursor-pointer ${
                dictating
                  ? 'bg-red-500 text-white'
                  : 'border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                deepThinking
                  ? 'Ask MESERO with Think Mode active (e.g. Compare weekly protein & rice deals)...'
                  : 'Ask MESERO for a meal combo or grocery savings plan...'
              }
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={sending}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? '...' : 'Send'}</span>
            </button>
          </form>
        </div>

        {/* Right Column: Live Voice Session + Promo Card Studio */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">Live Voice Session</h3>
                <p className="text-xs text-[var(--muted)]">{liveStatus}</p>
              </div>
              <button
                type="button"
                onClick={liveConnected ? stopLiveVoice : startLiveVoice}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer ${
                  liveConnected
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]'
                }`}
              >
                {liveConnected ? <PhoneOff className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                <span>{liveConnected ? 'End Voice' : 'Start Live Voice'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 min-h-[100px] text-xs space-y-1.5">
              {liveTranscript.length === 0 ? (
                <p className="text-[var(--muted)]">
                  Start a live conversation to ask about prices, spice levels, or meal ideas hands-free.
                </p>
              ) : (
                liveTranscript.map((line, idx) => (
                  <p key={idx} className="text-[var(--text)]">
                    {line}
                  </p>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Shareable Combo Card Studio</h3>
              <button
                type="button"
                onClick={downloadBundleCard}
                className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PNG</span>
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={640}
              height={280}
              className="w-full rounded-xl border border-[var(--border)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={cardTitle}
                onChange={(e) => setCardTitle(e.target.value)}
                aria-label="Combo card title"
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs"
              />
              <input
                type="text"
                value={cardPrice}
                onChange={(e) => setCardPrice(e.target.value)}
                aria-label="Combo card price"
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-mono"
              />
            </div>
            <input
              type="text"
              value={cardSubtitle}
              onChange={(e) => setCardSubtitle(e.target.value)}
              aria-label="Combo card subtitle"
              className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
