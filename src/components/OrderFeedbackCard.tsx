import { CheckCircle2, MessageSquare, Send, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { OrderFeedback, OrderHistoryItem, OrderSentiment } from '../types/kula';

export interface OrderFeedbackPayload {
  rating: number;
  sentiment: OrderSentiment;
  comment: string;
}

interface OrderFeedbackCardProps {
  order: OrderHistoryItem;
  initialFeedback?: OrderFeedback;
  variant?: 'featured' | 'compact';
  isSignedIn?: boolean;
  onRequestSignIn?: () => void;
  onSubmitFeedback: (order: OrderHistoryItem, payload: OrderFeedbackPayload) => Promise<void>;
  onDismiss?: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Below average',
  3: 'Okay',
  4: 'Good',
  5: 'Excellent',
};

const POSITIVE_QUICK_TAGS = [
  'Fast delivery',
  'Fresh & hot',
  'Great packaging',
  'Friendly courier',
];

const ISSUE_QUICK_TAGS = [
  'Arrived late',
  'Missing item',
  'Cold food',
  'Wrong item',
];

export function classifyOrderSentiment(rating: number, comment: string): OrderSentiment {
  const clean = comment.toLowerCase();
  const positiveHits = (
    clean.match(/\b(great|fast|fresh|hot|love|amazing|good|friendly|perfect|awesome|clean|on time)\b/g) ||
    []
  ).length;
  const negativeHits = (
    clean.match(/\b(late|cold|missing|wrong|bad|slow|spilled|rude|terrible|damaged|awful)\b/g) ||
    []
  ).length;

  if (rating >= 4) {
    return negativeHits >= 2 && rating === 4 ? 'neutral' : 'positive';
  }
  if (rating <= 2) {
    return 'negative';
  }
  if (positiveHits > negativeHits) return 'positive';
  if (negativeHits > positiveHits) return 'negative';
  return 'neutral';
}

function sentimentBadgeStyle(sentiment: OrderSentiment): {
  label: string;
  className: string;
} {
  if (sentiment === 'positive') {
    return {
      label: 'Positive sentiment',
      className:
        'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (sentiment === 'negative') {
    return {
      label: 'Needs attention',
      className: 'border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    };
  }
  return {
    label: 'Neutral sentiment',
    className: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  };
}

export function OrderFeedbackCard({
  order,
  initialFeedback,
  variant = 'featured',
  isSignedIn = false,
  onRequestSignIn,
  onSubmitFeedback,
  onDismiss,
}: OrderFeedbackCardProps) {
  const [rating, setRating] = useState<number>(initialFeedback?.rating ?? 5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState<string>(initialFeedback?.comment ?? '');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(Boolean(initialFeedback));
  const [isEditing, setIsEditing] = useState(!initialFeedback);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (initialFeedback) {
      setRating(initialFeedback.rating);
      setComment(initialFeedback.comment);
      setSavedToast(true);
      setIsEditing(false);
    }
  }, [initialFeedback?.rating, initialFeedback?.comment, initialFeedback?.sentiment]);

  const activeRating = hoverRating ?? rating;
  const derivedSentiment = useMemo(
    () => classifyOrderSentiment(rating, comment),
    [rating, comment]
  );
  const sentimentBadge = sentimentBadgeStyle(derivedSentiment);
  const quickTags = rating <= 2 ? ISSUE_QUICK_TAGS : POSITIVE_QUICK_TAGS;

  const toggleQuickTag = (tag: string) => {
    setComment((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) {
        return trimmed
          .replace(new RegExp(`(,?\\s*)?${tag}(\\s*,)?`, 'i'), '')
          .replace(/^,\s*|,\s*$/g, '')
          .trim();
      }
      const next = trimmed ? `${trimmed}, ${tag}` : tag;
      return next.slice(0, 500);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const cleanComment = comment.trim().slice(0, 500);
      await onSubmitFeedback(order, {
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        sentiment: classifyOrderSentiment(rating, cleanComment),
        comment: cleanComment,
      });
      setSavedToast(true);
      setIsEditing(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save feedback right now.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isEditing && initialFeedback) {
    return (
      <div
        className={`rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 ${
          variant === 'featured' ? 'p-5 space-y-3' : 'p-3.5 space-y-2'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="text-xs font-bold text-[var(--text)]">
              {variant === 'featured'
                ? `Feedback recorded for ${order.storeName}`
                : 'Your Delivery Rating'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${sentimentBadge.className}`}
            >
              {sentimentBadge.label}
            </span>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1" aria-label={`Rated ${initialFeedback.rating} of 5 stars`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={`w-4 h-4 ${
                star <= initialFeedback.rating
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-[var(--muted)]/40'
              }`}
            />
          ))}
          <span className="ml-1.5 text-xs font-medium text-[var(--muted)]">
            {RATING_LABELS[initialFeedback.rating]}
          </span>
        </div>

        {initialFeedback.comment && (
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            "{initialFeedback.comment}"
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`rounded-2xl border border-[var(--accent)]/40 bg-[var(--card)] ${
        variant === 'featured' ? 'p-5 sm:p-6 space-y-4 shadow-sm' : 'p-3.5 space-y-3 bg-[var(--bg)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className={variant === 'featured' ? 'text-base font-bold' : 'text-xs font-bold'}>
              {variant === 'featured'
                ? `How was your delivery from ${order.storeName}?`
                : `Rate ${order.storeName}`}
            </h3>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Order <span className="font-mono">{order.orderCode}</span> · Share a quick rating and comment
          </p>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss feedback prompt"
            className="w-7 h-7 rounded-lg text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Star Rating Selector + Live Sentiment */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex items-center gap-1.5"
          role="radiogroup"
          aria-label="Delivery star rating"
          onMouseLeave={() => setHoverRating(null)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const filled = star <= activeRating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star > 1 ? 's' : ''} (${RATING_LABELS[star]})`}
                onMouseEnter={() => setHoverRating(star)}
                onClick={() => setRating(star)}
                className="p-1 rounded-lg hover:bg-[var(--surface)] cursor-pointer transition-transform"
              >
                <Star
                  className={`w-6 h-6 transition-colors ${
                    filled
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-[var(--muted)]/45 hover:text-amber-400/70'
                  }`}
                />
              </button>
            );
          })}
          <span className="ml-1.5 text-xs font-semibold text-[var(--text)]">
            {RATING_LABELS[activeRating]}
          </span>
        </div>

        <span
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${sentimentBadge.className}`}
        >
          {sentimentBadge.label}
        </span>
      </div>

      {/* Quick Tag Highlights */}
      <div className="flex flex-wrap gap-1.5">
        {quickTags.map((tag) => {
          const active = comment.toLowerCase().includes(tag.toLowerCase());
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleQuickTag(tag)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>

      {/* Quick Comment Box */}
      <div className="space-y-1">
        <textarea
          rows={variant === 'featured' ? 3 : 2}
          maxLength={500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Tell us about courier speed, freshness, or packaging (optional)..."
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
        />
        <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span>
            {isSignedIn
              ? 'Saved directly to your account in Firestore'
              : 'Saved locally · Sign in to sync to Firestore'}
          </span>
          <span className="font-mono tabular-nums">{comment.length}/500</span>
        </div>
      </div>

      {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {!isSignedIn && onRequestSignIn ? (
          <button
            type="button"
            onClick={onRequestSignIn}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            Sign in &amp; verify email to save to Firestore
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-2 ml-auto">
          {initialFeedback && (
            <button
              type="button"
              onClick={() => {
                setRating(initialFeedback.rating);
                setComment(initialFeedback.comment);
                setIsEditing(false);
              }}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : savedToast ? 'Update Feedback' : 'Submit Feedback'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
