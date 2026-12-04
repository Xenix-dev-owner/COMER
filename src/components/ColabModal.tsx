import { CheckCircle2, QrCode, Server, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ColabStatus } from '../types/kula';

interface ColabModalProps {
  isOpen: boolean;
  onClose: () => void;
  colab: ColabStatus;
  onTestAndConnect: (url: string) => Promise<{ ok: boolean; error?: string; pingReply?: string }>;
  onDisconnect: () => void;
}

export function ColabModal({
  isOpen,
  onClose,
  colab,
  onTestAndConnect,
  onDisconnect,
}: ColabModalProps) {
  const [urlInput, setUrlInput] = useState(colab.url);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setTesting(true);
    setFeedback(null);
    const res = await onTestAndConnect(urlInput.trim());
    setTesting(false);
    if (res.ok) {
      setFeedback({
        ok: true,
        message: res.pingReply
          ? `Connected to Colab GPU (${res.pingReply})`
          : 'Connected to Colab Ollama tunnel.',
      });
    } else {
      setFeedback({
        ok: false,
        message: res.error || 'Could not reach the Colab tunnel URL.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl p-6 space-y-5 animate-modal-in">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[var(--text)]">Google Colab AI Server</h2>
            <p className="text-sm text-[var(--muted)]">
              Connect your Colab Cloudflare quick tunnel running qwen3:8b and nomic-embed-text.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleTest} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="colab-url" className="block text-xs font-medium text-[var(--muted)]">
              Colab Tunnel URL
            </label>
            <input
              id="colab-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example-tunnel.trycloudflare.com"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm font-mono text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              required
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={testing}
              className="px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Server className="w-4 h-4" />
              <span>{testing ? 'Testing /api/tags & chat...' : 'Connect & Test'}</span>
            </button>

            {colab.connected && (
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  setUrlInput('');
                  setFeedback(null);
                }}
                className="px-4 py-2.5 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </div>
        </form>

        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
              feedback.ok
                ? 'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--text)]'
                : 'border-amber-500/40 bg-amber-500/10 text-[var(--text)]'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 mt-0.5 shrink-0 ${
                feedback.ok ? 'text-[var(--accent)]' : 'text-amber-500'
              }`}
            />
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="pt-4 border-t border-[var(--border)] space-y-2 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2 font-medium text-[var(--text)]">
            <QrCode className="w-4 h-4 text-[var(--accent)]" />
            <span>Automatic QR Connect (?server=...)</span>
          </div>
          <p className="leading-relaxed">
            When you scan the QR code from Section 2b of your Colab notebook, COMER reads{' '}
            <code className="font-mono text-[var(--text)]">?server=https://...</code> automatically,
            saves it per app in localStorage, and falls back to Gemini &amp; local SQL filtering when
            your Colab runtime is paused.
          </p>
        </div>
      </div>
    </div>
  );
}
