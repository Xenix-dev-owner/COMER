import {
  Check,
  Mic,
  MicOff,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ensureMicrophonePermission,
  getSpeechRecognitionConstructor,
  parseVoiceOrderTranscript,
  type ParsedVoiceOrderItem,
  type SpeechRecognitionLike,
} from '../lib/voice-order';
import type { MenuItem, Store } from '../types/kula';
import { StoreLogoBadge } from './StoreCardFallback';

interface VoiceOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  menuItems: MenuItem[];
  stores: Store[];
  onAddItemsToCart: (
    items: Array<{ menuItem: MenuItem; store: Store; quantity: number }>,
    openCartAfter: boolean
  ) => void;
  onOpenCart: () => void;
}

const SAMPLE_VOICE_COMMANDS = [
  'Add 2 KFC crunch burger meals and Brookside milk from Quickmart',
  'Order Mombasa chicken biryani from Swahili Plate',
  'Get 2 double whopper meals from Burger King',
  'Add Jogoo maize meal and Hass avocados from Carrefour',
];

export function VoiceOrderModal({
  isOpen,
  onClose,
  menuItems,
  stores,
  onAddItemsToCart,
  onOpenCart,
}: VoiceOrderModalProps) {
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<'en-KE' | 'en-US'>('en-KE');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedVoiceOrderItem[]>([]);
  const [unmatchedClauses, setUnmatchedClauses] = useState<string[]>([]);
  const [autoAdd, setAutoAdd] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [addedBanner, setAddedBanner] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef('');
  const autoAddRef = useRef(autoAdd);
  autoAddRef.current = autoAdd;

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionConstructor()), []);

  const runParse = useCallback(
    (text: string, triggerAutoAdd = false) => {
      const result = parseVoiceOrderTranscript(text, menuItems, stores);
      setParsedItems(result.items);
      setUnmatchedClauses(result.unmatchedClauses);

      if (triggerAutoAdd && result.items.length > 0) {
        onAddItemsToCart(
          result.items.map((p) => ({
            menuItem: p.menuItem,
            store: p.store,
            quantity: p.quantity,
          })),
          false
        );
        const totalUnits = result.items.reduce((s, i) => s + i.quantity, 0);
        setAddedBanner(
          `Added ${totalUnits} ${totalUnits === 1 ? 'item' : 'items'} to your cart.`
        );
      }
    },
    [menuItems, stores, onAddItemsToCart]
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore stop errors when already stopped
    }
    setListening(false);
  }, []);

  // Abort recognition cleanly if modal closes or unmounts & support Escape key
  useEffect(() => {
    if (!isOpen) {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore abort errors
      }
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    setErrorMsg('');
    setAddedBanner('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore abort errors
      }
    };
  }, [isOpen, onClose]);

  const startListening = async () => {
    setErrorMsg('');
    setAddedBanner('');

    if (listening) {
      stopListening();
      return;
    }

    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      setErrorMsg(
        'Web Speech API is not supported in this browser. You can still type or tap a sample phrase below.'
      );
      return;
    }

    const perm = await ensureMicrophonePermission();
    if (!perm.granted) {
      setErrorMsg(perm.error || 'Microphone permission is required for Voice Order.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      finalTranscriptRef.current = '';
      setFinalTranscript('');
      setInterimTranscript('');
      setParsedItems([]);
      setUnmatchedClauses([]);

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        let finalized = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalized += `${text} `;
          } else {
            interim += `${text} `;
          }
        }
        const cleanFinal = finalized.trim();
        const cleanInterim = interim.trim();
        finalTranscriptRef.current = cleanFinal;
        setFinalTranscript(cleanFinal);
        setInterimTranscript(cleanInterim);

        const combined = [cleanFinal, cleanInterim].filter(Boolean).join(' ').trim();
        if (combined) {
          runParse(combined, false);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg('Microphone permission was denied. Enable mic access and try again.');
        } else if (event.error === 'no-speech') {
          setErrorMsg('No speech detected. Try speaking closer to your microphone.');
        } else if (event.error !== 'aborted') {
          setErrorMsg(`Voice recognition error: ${event.error}`);
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        setInterimTranscript('');
        const committed = finalTranscriptRef.current.trim();
        if (committed) {
          runParse(committed, autoAddRef.current);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setErrorMsg('Could not start Web Speech recognition in this browser.');
    }
  };

  const handleManualTranscriptChange = (val: string) => {
    finalTranscriptRef.current = val;
    setFinalTranscript(val);
    setInterimTranscript('');
    setAddedBanner('');
    runParse(val, false);
  };

  const handleUpdateParsedQty = (id: string, delta: number) => {
    setParsedItems((prev) =>
      prev
        .map((item) =>
          item.id === id
            ? { ...item, quantity: Math.max(0, Math.min(20, item.quantity + delta)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleConfirmAdd = (openCartAfter: boolean) => {
    if (parsedItems.length === 0) return;
    onAddItemsToCart(
      parsedItems.map((p) => ({
        menuItem: p.menuItem,
        store: p.store,
        quantity: p.quantity,
      })),
      openCartAfter
    );
    const totalUnits = parsedItems.reduce((s, i) => s + i.quantity, 0);
    setAddedBanner(`Added ${totalUnits} ${totalUnits === 1 ? 'item' : 'items'} to your cart.`);
    if (openCartAfter) {
      onClose();
    }
  };

  if (!isOpen) return null;

  const displayedTranscript = [finalTranscript, interimTranscript].filter(Boolean).join(' ');
  const totalParsedKes = parsedItems.reduce(
    (sum, p) => sum + p.menuItem.priceKes * p.quantity,
    0
  );
  const totalParsedCount = parsedItems.reduce((sum, p) => sum + p.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-order-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-modal-in">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Web Speech Voice Ordering</span>
            </div>
            <h2 id="voice-order-title" className="text-lg font-bold tracking-tight">
              Voice Order
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs">
              {(['en-KE', 'en-US'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    lang === code
                      ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {code === 'en-KE' ? 'EN (KE)' : 'EN (US)'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice order"
              className="min-h-[38px] min-w-[38px] rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto slim-scroll p-6 space-y-5">
          {/* Mic Trigger Card */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => void startListening()}
                aria-label={listening ? 'Stop voice order' : 'Start voice order'}
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  listening
                    ? 'bg-red-500 text-white'
                    : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <div>
                <p className="text-sm font-bold text-[var(--text)]">
                  {listening ? 'Listening — speak your order...' : 'Tap to speak your order'}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {speechSupported
                    ? 'Say item names, quantities, and optional store names naturally.'
                    : 'Browser SpeechRecognition unavailable — type or pick a phrase below.'}
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={autoAdd}
                onChange={(e) => setAutoAdd(e.target.checked)}
                className="rounded border-[var(--border)] accent-[var(--accent)] cursor-pointer"
              />
              <span>Auto-add when done</span>
            </label>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-500 font-medium">{errorMsg}</p>
          )}

          {addedBanner && (
            <div className="p-3.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-[var(--accent)]">
                <Check className="w-4 h-4" />
                {addedBanner}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCart();
                }}
                className="font-semibold text-[var(--text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Cart
              </button>
            </div>
          )}

          {/* Live / Editable Transcript */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="voice-order-transcript" className="font-semibold text-[var(--text)]">
                Spoken Order Transcript
              </label>
              {displayedTranscript && (
                <button
                  type="button"
                  onClick={() => handleManualTranscriptChange('')}
                  className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="voice-order-transcript"
              rows={2}
              value={displayedTranscript}
              onChange={(e) => handleManualTranscriptChange(e.target.value)}
              placeholder='Try saying: "Add 2 KFC crunch burger meals and 1 Brookside milk from Quickmart"'
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          {/* Sample Phrases */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--muted)]">Sample voice commands</span>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_VOICE_COMMANDS.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleManualTranscriptChange(phrase)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs text-left text-[var(--text)] transition-colors cursor-pointer"
                >
                  &ldquo;{phrase}&rdquo;
                </button>
              ))}
            </div>
          </div>

          {/* Matched Cart Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text)]">
                Matched Items ({totalParsedCount})
              </h3>
              {parsedItems.length > 0 && (
                <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent)]">
                  Subtotal: KES {totalParsedKes.toLocaleString()}
                </span>
              )}
            </div>

            {parsedItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted)]">
                {displayedTranscript
                  ? 'No menu items matched that phrase yet. Try naming a dish, grocery staple, or store.'
                  : 'Speak naturally or pick a sample command above to match items from the catalog.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {parsedItems.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StoreLogoBadge
                        storeSlug={entry.store.slug}
                        storeName={entry.store.name}
                        category={entry.store.category}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--muted)] truncate">
                          {entry.store.name} · {entry.menuItem.unitLabel}
                        </p>
                        <p className="text-sm font-semibold text-[var(--text)] truncate">
                          {entry.menuItem.name}
                        </p>
                        <p className="font-mono tabular-nums text-xs text-[var(--accent)] font-semibold">
                          KES {(entry.menuItem.priceKes * entry.quantity).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center border border-[var(--border)] rounded-lg bg-[var(--card)]">
                        <button
                          type="button"
                          onClick={() => handleUpdateParsedQty(entry.id, -1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center text-[var(--text)] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateParsedQty(entry.id, 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center text-[var(--text)] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUpdateParsedQty(entry.id, -entry.quantity)}
                        aria-label="Remove matched item"
                        className="p-2 text-[var(--muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {unmatchedClauses.length > 0 && (
              <p className="text-xs text-[var(--muted)]">
                Could not match: {unmatchedClauses.map((c) => `"${c}"`).join(', ')}
              </p>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--card)] text-xs font-semibold text-[var(--text)] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleConfirmAdd(false)}
              disabled={parsedItems.length === 0}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              Add to Cart
            </button>
            <button
              type="button"
              onClick={() => handleConfirmAdd(true)}
              disabled={parsedItems.length === 0}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Add {totalParsedCount > 0 ? `${totalParsedCount} ` : ''}to Cart &amp; View
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
