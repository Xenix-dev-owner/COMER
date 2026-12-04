import { Bike, Check, ChefHat, Clock, MapPin, Receipt } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface OrderStatusTimelineProps {
  orderCode?: string;
  status?: string;
  liveStep: number;
  progress: number;
  etaMinutes: number;
  distanceRemainingKm: number;
  storeName: string;
  neighborhood: string;
  fulfillmentType: 'delivery' | 'pickup';
  courierName?: string;
  stageLabel?: string;
  createdAt?: string;
}

interface TimelineMilestone {
  key: 'placed' | 'preparing' | 'out_for_delivery' | 'arrived';
  label: string;
  icon: typeof Receipt;
}

const MILESTONES: TimelineMilestone[] = [
  { key: 'placed', label: 'Order Placed', icon: Receipt },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Bike },
  { key: 'arrived', label: 'Arrived', icon: MapPin },
];

const ETA_TICK_INTERVAL_MS = 30_000;

function formatShortTime(iso?: string): string {
  if (!iso) return 'Just now';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatTickerCountdown(totalSeconds: number, isDelivered: boolean): string {
  if (isDelivered) return 'Delivered';
  if (totalSeconds <= 0) return 'Arriving now';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (secs === 0) {
    return `${mins} min`;
  }
  if (mins === 0) {
    return `${secs}s`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function OrderStatusTimeline({
  orderCode,
  status,
  liveStep,
  progress,
  etaMinutes,
  distanceRemainingKm,
  storeName,
  neighborhood,
  fulfillmentType,
  courierName = 'Samuel K.',
  stageLabel,
  createdAt,
}: OrderStatusTimelineProps) {
  const isDelivered = status?.toLowerCase() === 'delivered';
  const clampedStep = isDelivered
    ? MILESTONES.length - 1
    : Math.max(0, Math.min(MILESTONES.length - 1, liveStep));
  const [focusedStep, setFocusedStep] = useState<number | null>(null);
  const activeInspectStep = focusedStep ?? clampedStep;

  const initialSeconds = useMemo(
    () => (isDelivered ? 0 : Math.max(0, Math.round(Number(etaMinutes || 0) * 60))),
    [etaMinutes, isDelivered]
  );

  const [countdownSeconds, setCountdownSeconds] = useState<number>(initialSeconds);
  const [tickPulseKey, setTickPulseKey] = useState<number>(0);

  // Reset countdown whenever the active order or its etaMinutes updates
  useEffect(() => {
    setCountdownSeconds(initialSeconds);
  }, [orderCode, initialSeconds]);

  // Dynamic ETA Ticker: updates delivery countdown every 30 seconds
  useEffect(() => {
    if (isDelivered) return;
    const intervalId = window.setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? Math.max(0, prev - 30) : 0));
      setTickPulseKey((k) => k + 1);
    }, ETA_TICK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [orderCode, etaMinutes, isDelivered]);

  const tickerEtaMinutes = Math.max(0, Math.ceil(countdownSeconds / 60));

  const projectedArrivalTime = useMemo(() => {
    if (isDelivered || countdownSeconds <= 0) return null;
    return new Date(Date.now() + countdownSeconds * 1000).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  }, [countdownSeconds, isDelivered]);

  const placedTime = useMemo(() => formatShortTime(createdAt), [createdAt]);

  const getStepMeta = (idx: number) => {
    if (idx === 0) {
      return {
        summary: `Confirmed with ${storeName}`,
        detail: `Order verified by ${storeName} at ${placedTime}. Express dispatch reserved.`,
        timing: placedTime,
      };
    }
    if (idx === 1) {
      return {
        summary:
          idx < clampedStep || isDelivered
            ? 'Packed and sealed for dispatch'
            : idx === clampedStep
            ? 'Kitchen is packing your items'
            : 'Queued for kitchen prep',
        detail:
          idx < clampedStep || isDelivered
            ? `Items sealed and handed to ${courierName} at the merchant pickup counter.`
            : 'Fresh items are being prepared, checked against your receipt, and temperature-sealed.',
        timing: idx <= clampedStep || isDelivered ? 'In kitchen' : `~${Math.max(12, tickerEtaMinutes)} min`,
      };
    }
    if (idx === 2) {
      return {
        summary:
          fulfillmentType === 'pickup'
            ? 'Ready for counter collection'
            : idx < clampedStep || isDelivered
            ? `Approached ${neighborhood}`
            : idx === clampedStep
            ? `${courierName} · ${Math.max(0, distanceRemainingKm).toFixed(1)} km away`
            : `En route to ${neighborhood}`,
        detail:
          fulfillmentType === 'pickup'
            ? `Your packed order is ready at the ${storeName} collection counter.`
            : `${courierName} is navigating toward ${neighborhood} (${Math.max(
                0,
                distanceRemainingKm
              ).toFixed(1)} km remaining).`,
        timing:
          fulfillmentType === 'pickup'
            ? 'Counter'
            : idx === clampedStep && !isDelivered
            ? countdownSeconds > 0
              ? `${formatTickerCountdown(countdownSeconds, false)} ETA`
              : 'Arriving now'
            : idx < clampedStep || isDelivered
            ? 'Completed'
            : 'Next up',
      };
    }
    return {
      summary: isDelivered
        ? fulfillmentType === 'pickup'
          ? `Picked up from ${storeName}`
          : `Delivered to ${neighborhood}`
        : idx === clampedStep
        ? fulfillmentType === 'pickup'
          ? 'Ready at pickup counter'
          : `At your ${neighborhood} drop-off`
        : `Arrival at ${neighborhood}`,
      detail: isDelivered
        ? 'Order completed. Thank you for ordering with COMER Express.'
        : fulfillmentType === 'pickup'
        ? `Confirm pickup completion once you collect your bag at ${storeName}.`
        : `Rider has reached ${neighborhood}. Confirm delivery once you receive your order.`,
      timing: isDelivered
        ? 'Delivered'
        : idx === clampedStep
        ? 'Now'
        : countdownSeconds > 0
        ? `${tickerEtaMinutes} min ETA`
        : 'Soon',
    };
  };

  return (
    <section
      aria-label="Order status timeline"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
        <div>
          <h3 className="text-base font-bold text-[var(--text)]">Order Status Timeline</h3>
          <p className="text-xs text-[var(--muted)]">
            {isDelivered ? 'Delivered' : stageLabel || MILESTONES[clampedStep].label}
          </p>
        </div>
        <div className="text-right font-mono tabular-nums">
          <p className="text-xs font-bold text-[var(--accent)]">
            Step {clampedStep + 1} of {MILESTONES.length}
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            {isDelivered ? '100' : Math.round(Math.max(0, Math.min(100, progress)))}% complete
          </p>
        </div>
      </div>

      {/* Dynamic 30-second ETA Ticker */}
      <div
        aria-live="polite"
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 px-3.5 py-2.5 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-[var(--accent)]/12 text-[var(--accent)] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text)]">ETA Ticker</p>
            <p className="text-[11px] text-[var(--muted)] truncate">
              {isDelivered
                ? 'Order handoff completed'
                : projectedArrivalTime
                ? `Est. arrival ${projectedArrivalTime} · Updates every 30s`
                : 'Arriving shortly · Updates every 30s'}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p
            key={tickPulseKey}
            className="animate-stage-detail font-mono tabular-nums text-base font-extrabold text-[var(--accent)]"
          >
            {formatTickerCountdown(countdownSeconds, isDelivered)}
          </p>
        </div>
      </div>

      <ol className="relative" role="list">
        {MILESTONES.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted = isDelivered ? true : idx < clampedStep;
          const isActive = !isDelivered && idx === clampedStep;
          const isUpcoming = idx > clampedStep;
          const isLast = idx === MILESTONES.length - 1;
          const isInspected = activeInspectStep === idx;
          const meta = getStepMeta(idx);

          const connectorFillPercent = isCompleted ? 100 : isActive ? 50 : 0;

          return (
            <li key={step.key} className="relative flex items-stretch gap-3.5">
              {/* Left Vertical Indicator Node + Connecting Rail */}
              <div className="flex flex-col items-center shrink-0 w-9">
                <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="order-beacon-ring absolute inset-0 rounded-full bg-[var(--accent)]"
                    />
                  )}
                  <span
                    className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 ${
                      isCompleted
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                        : isActive
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] ring-4 ring-[var(--accent)]/20 shadow-sm'
                        : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-4 h-4" strokeWidth={2.5} />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </span>
                </div>

                {!isLast && (
                  <div
                    aria-hidden="true"
                    className="relative w-0.5 flex-1 min-h-[26px] my-1.5 rounded-full bg-[var(--border)] overflow-hidden"
                  >
                    <div
                      className="w-full rounded-full bg-[var(--accent)] transition-all duration-700 ease-out"
                      style={{ height: `${connectorFillPercent}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Right Interactive Step Row */}
              <div className={`flex-1 min-w-0 ${isLast ? 'pb-0' : 'pb-3.5'}`}>
                <button
                  type="button"
                  onClick={() =>
                    setFocusedStep((prev) => (prev === idx ? null : idx))
                  }
                  aria-expanded={isInspected}
                  className={`w-full text-left rounded-xl border px-3.5 py-2.5 cursor-pointer transition-all duration-200 glovo-spring ${
                    isActive
                      ? 'border-[var(--accent)]/70 bg-[var(--accent)]/10 text-[var(--text)]'
                      : isInspected
                      ? 'border-[var(--accent)]/45 bg-[var(--surface)] text-[var(--text)]'
                      : isCompleted
                      ? 'border-[var(--border)] bg-[var(--surface)]/55 text-[var(--text)] hover:border-[var(--accent)]/40'
                      : 'border-transparent bg-transparent text-[var(--muted)] hover:border-[var(--border)] hover:bg-[var(--surface)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm font-bold tracking-tight ${
                        isUpcoming ? 'text-[var(--muted)]' : 'text-[var(--text)]'
                      }`}
                    >
                      {step.label}
                    </span>
                    <span
                      className={`text-[11px] font-semibold font-mono tabular-nums shrink-0 ${
                        isCompleted || isActive
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {isCompleted ? 'Completed' : isActive ? 'Active now' : meta.timing}
                    </span>
                  </div>

                  <p className="mt-0.5 text-xs text-[var(--muted)] truncate">
                    {meta.summary}
                  </p>

                  {isInspected && (
                    <div className="animate-stage-detail mt-2 pt-2 border-t border-[var(--border)]/80 text-xs text-[var(--text)]/90 leading-relaxed">
                      {meta.detail}
                    </div>
                  )}
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
