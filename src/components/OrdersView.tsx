import {
  Bike,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Pause,
  Play,
  RotateCcw,
  Star,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import courierPortraitImg from '../assets/images/courier_driver_portrait_1796242642621.jpg';
import ordersCourierShowcaseImg from '../assets/images/orders_courier_showcase_1796242640667.jpg';
import type { ActiveOrder, OrderHistoryItem, OrderStatus } from '../types/kula';
import { DeliveryConfettiCanvas } from './DeliveryConfettiCanvas';
import { LeafletCourierMiniMap } from './LeafletCourierMiniMap';
import { LiveDeliveryMap } from './LiveDeliveryMap';
import { OrderFeedbackCard, type OrderFeedbackPayload } from './OrderFeedbackCard';
import { OrderSpendingAnalytics } from './OrderSpendingAnalytics';
import { OrderStatusTimeline } from './OrderStatusTimeline';

export interface TransitStageUpdate {
  status: OrderStatus;
  stageLabel: string;
  liveStep: number;
  progress: number;
  etaMinutes: number;
  distanceRemainingKm: number;
}

interface OrdersViewProps {
  activeOrder: ActiveOrder | null;
  orderHistory: OrderHistoryItem[];
  neighborhood?: string;
  isSignedIn?: boolean;
  onRequestSignIn?: () => void;
  onBrowseStores: () => void;
  onTransitUpdate?: (orderCode: string, update: TransitStageUpdate) => void;
  onCompleteOrder?: (orderCode: string) => Promise<void> | void;
  onQuickReorder?: (order: OrderHistoryItem) => number;
  onSubmitFeedback?: (order: OrderHistoryItem, payload: OrderFeedbackPayload) => Promise<void>;
}

const STAGES: Array<{
  key: OrderStatus;
  label: string;
  detail: string;
  progress: number;
  eta: number;
  distanceKm: number;
}> = [
  {
    key: 'confirmed',
    label: 'Order Placed',
    detail: 'Merchant verified your items and reserved express courier dispatch.',
    progress: 16,
    eta: 24,
    distanceKm: 3.4,
  },
  {
    key: 'preparing',
    label: 'Preparing',
    detail: 'Fresh items are being packed and sealed for temperature-safe transit.',
    progress: 42,
    eta: 17,
    distanceKm: 2.6,
  },
  {
    key: 'picked_up',
    label: 'Out for Delivery',
    detail: 'Rider departed along Argwings Kodhek Rd approaching Kilimani Roundabout.',
    progress: 74,
    eta: 9,
    distanceKm: 1.2,
  },
  {
    key: 'arriving',
    label: 'Arrived',
    detail: 'Rider is turning onto your street — keep your phone nearby for handoff.',
    progress: 96,
    eta: 2,
    distanceKm: 0.2,
  },
];

export function OrdersView({
  activeOrder,
  orderHistory,
  neighborhood = 'Kilimani',
  isSignedIn = false,
  onRequestSignIn,
  onBrowseStores,
  onTransitUpdate,
  onCompleteOrder,
  onQuickReorder,
  onSubmitFeedback,
}: OrdersViewProps) {
  const [liveStep, setLiveStep] = useState(activeOrder?.liveStep ?? 0);
  const [liveEta, setLiveEta] = useState(activeOrder?.etaMinutes ?? 22);
  const [liveProgress, setLiveProgress] = useState(activeOrder?.progress ?? 15);
  const [distanceRemainingKm, setDistanceRemainingKm] = useState<number>(() => {
    if (
      typeof activeOrder?.distanceRemainingKm === 'number' &&
      !Number.isNaN(activeOrder.distanceRemainingKm)
    ) {
      return activeOrder.distanceRemainingKm;
    }
    if (activeOrder?.fulfillmentType === 'pickup') return 0;
    const progress = activeOrder?.progress ?? 15;
    return Number(Math.max(0.1, ((100 - progress) / 100) * 3.8).toFixed(1));
  });
  const [completing, setCompleting] = useState(false);
  const [justDeliveredSnapshot, setJustDeliveredSnapshot] = useState<OrderHistoryItem | null>(null);
  const [expandedFeedbackCode, setExpandedFeedbackCode] = useState<string | null>(null);
  const [reorderedCode, setReorderedCode] = useState<string | null>(null);
  const [confettiTriggerKey, setConfettiTriggerKey] = useState(0);

  // Interactive Preview Animation State (when there is no live order)
  const [previewStep, setPreviewStep] = useState(2);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [showcaseImgFailed, setShowcaseImgFailed] = useState(false);
  const [portraitImgFailed, setPortraitImgFailed] = useState(false);
  const [imageTilt, setImageTilt] = useState<{ rx: number; ry: number; gx: number; gy: number }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 50,
  });
  const [imageBoosted, setImageBoosted] = useState(false);

  const persistedStepRef = useRef(activeOrder?.liveStep ?? 0);
  const onTransitUpdateRef = useRef(onTransitUpdate);
  onTransitUpdateRef.current = onTransitUpdate;
  const celebratedOrderCodesRef = useRef<Set<string>>(new Set());
  const prevHistoryStatusesRef = useRef<Map<string, string> | null>(null);

  const triggerDeliveryCelebration = useCallback((orderCode: string) => {
    if (!orderCode || celebratedOrderCodesRef.current.has(orderCode)) return;
    celebratedOrderCodesRef.current.add(orderCode);
    setConfettiTriggerKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (activeOrder) {
      setJustDeliveredSnapshot(null);
      if (activeOrder.status?.toLowerCase() === 'delivered') {
        triggerDeliveryCelebration(activeOrder.orderCode);
      }
    }
  }, [activeOrder?.orderCode, activeOrder?.status, triggerDeliveryCelebration]);

  useEffect(() => {
    const prevMap = prevHistoryStatusesRef.current;
    const nextMap = new Map<string, string>();
    for (const item of orderHistory) {
      nextMap.set(item.orderCode, item.status);
    }

    if (prevMap !== null) {
      for (const item of orderHistory) {
        const previousStatus = prevMap.get(item.orderCode);
        if (
          item.status?.toLowerCase() === 'delivered' &&
          previousStatus &&
          previousStatus.toLowerCase() !== 'delivered'
        ) {
          triggerDeliveryCelebration(item.orderCode);
        }
      }
    }

    prevHistoryStatusesRef.current = nextMap;
  }, [orderHistory, triggerDeliveryCelebration]);

  // Auto-cycle interactive route preview when no active order is in transit
  useEffect(() => {
    if (activeOrder || !previewPlaying) return;
    const id = window.setInterval(() => {
      setPreviewStep((prev) => (prev + 1) % STAGES.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [activeOrder, previewPlaying]);

  const featuredDeliveredOrder = useMemo(() => {
    if (!justDeliveredSnapshot) return null;
    return (
      orderHistory.find((o) => o.orderCode === justDeliveredSnapshot.orderCode) ||
      justDeliveredSnapshot
    );
  }, [justDeliveredSnapshot, orderHistory]);

  // Keep UI state hydrated from persisted Firestore / local state
  useEffect(() => {
    if (!activeOrder) {
      persistedStepRef.current = 0;
      setLiveStep(0);
      setLiveEta(22);
      setLiveProgress(15);
      setDistanceRemainingKm(3.2);
      return;
    }
    const nextStep = activeOrder.liveStep ?? 0;
    const nextProgress = activeOrder.progress ?? 15;
    const nextEta = activeOrder.etaMinutes ?? 22;
    const nextDistance =
      typeof activeOrder.distanceRemainingKm === 'number' &&
      !Number.isNaN(activeOrder.distanceRemainingKm)
        ? activeOrder.distanceRemainingKm
        : activeOrder.fulfillmentType === 'pickup'
        ? 0
        : Number(Math.max(0.1, ((100 - nextProgress) / 100) * 3.8).toFixed(1));
    persistedStepRef.current = nextStep;
    setLiveStep(nextStep);
    setLiveProgress(nextProgress);
    setLiveEta(nextEta);
    setDistanceRemainingKm(nextDistance);
  }, [
    activeOrder?.orderCode,
    activeOrder?.liveStep,
    activeOrder?.progress,
    activeOrder?.etaMinutes,
    activeOrder?.distanceRemainingKm,
    activeOrder?.fulfillmentType,
  ]);

  // Connect SSE stream keyed by orderCode (never restarting on Firestore snapshot updates)
  const activeOrderCode = activeOrder?.orderCode;
  const activeFulfillment = activeOrder?.fulfillmentType ?? 'delivery';

  useEffect(() => {
    if (!activeOrderCode) return;
    if (persistedStepRef.current >= 3) return;

    const es = new EventSource(`/api/orders/${encodeURIComponent(activeOrderCode)}/stream`);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          step: number;
          status: OrderStatus;
          label: string;
          etaMinutes: number;
          progress: number;
        };

        if (data.step <= persistedStepRef.current) {
          return;
        }

        persistedStepRef.current = data.step;
        setLiveStep(data.step);
        setLiveEta(data.etaMinutes);
        setLiveProgress(data.progress);

        const nextDistanceKm =
          activeFulfillment === 'pickup'
            ? 0
            : data.progress >= 99
            ? 0.1
            : Number(Math.max(0.1, ((100 - data.progress) / 100) * 3.8).toFixed(1));

        setDistanceRemainingKm(nextDistanceKm);

        onTransitUpdateRef.current?.(activeOrderCode, {
          status: data.status,
          stageLabel: data.label,
          liveStep: data.step,
          progress: data.progress,
          etaMinutes: data.etaMinutes,
          distanceRemainingKm: nextDistanceKm,
        });

        if (data.step >= 3 || data.progress >= 100) {
          es.close();
        }
      } catch {
        // ignore parse errors
      }
    };
    es.onerror = () => {
      es.close();
    };
    return () => {
      es.close();
    };
  }, [activeOrderCode, activeFulfillment]);

  const currentStage = STAGES[Math.min(STAGES.length - 1, Math.max(0, liveStep))] || STAGES[0];
  const previewStage = STAGES[previewStep] || STAGES[2];
  const displayNeighborhood = activeOrder?.neighborhood || neighborhood;

  const handleConfirmDelivered = async () => {
    if (!activeOrder || !onCompleteOrder || completing) return;
    setCompleting(true);
    const snapshot: OrderHistoryItem = {
      orderCode: activeOrder.orderCode,
      storeId: activeOrder.storeId,
      storeName: activeOrder.storeName,
      neighborhood: displayNeighborhood,
      courierName: activeOrder.courierName,
      itemCount: activeOrder.items.reduce((sum, it) => sum + it.quantity, 0),
      itemsSummary: activeOrder.items
        .map((it) => `${it.quantity}x ${it.name}`)
        .join(', ')
        .slice(0, 240),
      items: activeOrder.items,
      totalKes: activeOrder.totalKes,
      fulfillmentType: activeOrder.fulfillmentType,
      paymentMethod: activeOrder.paymentMethod,
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: activeOrder.createdAt,
      updatedAt: new Date().toISOString(),
    };
    try {
      await onCompleteOrder(activeOrder.orderCode);
      setJustDeliveredSnapshot(snapshot);
      triggerDeliveryCelebration(activeOrder.orderCode);
    } finally {
      setCompleting(false);
    }
  };

  const handleQuickReorderClick = (ord: OrderHistoryItem) => {
    if (!onQuickReorder) return;
    const added = onQuickReorder(ord);
    if (added > 0) {
      setReorderedCode(ord.orderCode);
      window.setTimeout(() => {
        setReorderedCode((curr) => (curr === ord.orderCode ? null : curr));
      }, 2200);
    }
  };

  const handleShowcasePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setImageTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 8,
      gx: px * 100,
      gy: py * 100,
    });
  };

  const handleShowcasePointerLeave = () => {
    setImageTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const handleInteractiveShowcaseClick = () => {
    setImageBoosted(true);
    setPreviewStep((prev) => (prev + 1) % STAGES.length);
    window.setTimeout(() => setImageBoosted(false), 380);
  };

  return (
    <div className="space-y-8 pb-12">
      <DeliveryConfettiCanvas triggerKey={confettiTriggerKey} />
      <section className="border-b border-[var(--border)] pb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-[var(--accent)]">Live Courier Route</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)] [text-wrap:balance]">
            Live Order Tracker
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Follow kitchen preparation and Nairobi street-level courier motion smoothly in real time.
          </p>
        </div>

        {!activeOrder && (
          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <span>{neighborhood}</span>
            <span aria-hidden="true">·</span>
            <span>Interactive Route Preview</span>
          </div>
        )}
      </section>

      {activeOrder ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[var(--muted)]">
                  {activeOrder.orderCode} · {activeOrder.fulfillmentType === 'pickup' ? 'Store Pickup' : 'Express Delivery'}
                </p>
                <h2 className="text-xl font-bold tracking-tight">{activeOrder.storeName}</h2>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--muted)]">Estimated Arrival</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[var(--accent)]">
                  {liveEta} min
                </p>
              </div>
            </div>

            <LiveDeliveryMap
              storeName={activeOrder.storeName}
              neighborhood={displayNeighborhood}
              progress={liveProgress}
              etaMinutes={liveEta}
              liveStep={liveStep}
              stageLabel={activeOrder.stageLabel || currentStage.label}
              fulfillmentType={activeOrder.fulfillmentType}
              courierName={activeOrder.courierName}
              distanceRemainingKm={distanceRemainingKm}
            />

            {/* Active Processing Progress Bar */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                    <span className="order-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[var(--accent)]" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
                  </span>
                  <span className="text-xs font-semibold text-[var(--text)] truncate">
                    {activeOrder.stageLabel || currentStage.label}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-xs font-bold text-[var(--accent)] shrink-0">
                  {Math.round(Math.max(0, Math.min(100, liveProgress)))}%
                </span>
              </div>

              <div
                className="relative h-2.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden"
                role="progressbar"
                aria-label="Order delivery progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(Math.max(0, Math.min(100, liveProgress)))}
              >
                <div
                  className="order-progress-fill relative h-full rounded-full overflow-hidden"
                  style={{ width: `${Math.max(8, Math.min(100, liveProgress))}%` }}
                >
                  <span className="order-progress-tip absolute right-0.5 top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-white/95" />
                </div>
              </div>
            </div>

            {/* Leaflet Street Mini Map */}
            <LeafletCourierMiniMap
              orderCode={activeOrder.orderCode}
              storeName={activeOrder.storeName}
              neighborhood={displayNeighborhood}
              distanceRemainingKm={distanceRemainingKm}
              etaMinutes={liveEta}
              fulfillmentType={activeOrder.fulfillmentType}
              courierName={activeOrder.courierName}
            />

            {liveStep >= 3 && activeOrder.status?.toLowerCase() !== 'delivered' && onCompleteOrder && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)]">
                <p className="text-xs text-[var(--muted)]">
                  {activeOrder.fulfillmentType === 'delivery'
                    ? 'Courier has arrived at your drop-off point.'
                    : 'Your order is ready at the store pickup counter.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelivered()}
                  disabled={completing}
                  className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 shrink-0"
                >
                  {completing
                    ? 'Saving...'
                    : activeOrder.fulfillmentType === 'delivery'
                    ? 'Confirm Delivery Received'
                    : 'Confirm Pickup Completed'}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Interactive Courier Portrait & Dispatch Visual Card */}
            <div
              onPointerMove={handleShowcasePointerMove}
              onPointerLeave={handleShowcasePointerLeave}
              className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden transition-transform duration-200 ease-out"
              style={{
                transform: `perspective(900px) rotateX(${(imageTilt.rx * 0.6).toFixed(2)}deg) rotateY(${(
                  imageTilt.ry * 0.6
                ).toFixed(2)}deg)`,
              }}
            >
              <div className="relative h-40 overflow-hidden bg-[var(--surface)]">
                {!showcaseImgFailed ? (
                  <img
                    src={ordersCourierShowcaseImg}
                    alt="COMER express delivery scooter on a Nairobi street"
                    referrerPolicy="no-referrer"
                    onError={() => setShowcaseImgFailed(true)}
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[var(--accent)]/20 via-[var(--surface)] to-[var(--card)] flex items-center justify-center">
                    <Bike className="w-10 h-10 text-[var(--accent)]" />
                  </div>
                )}
                <div
                  className="pointer-events-none absolute inset-0 opacity-40"
                  style={{
                    background: `radial-gradient(circle at ${imageTilt.gx}% ${imageTilt.gy}%, rgba(255,255,255,0.28), transparent 55%)`,
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center gap-3 text-white">
                  {!portraitImgFailed ? (
                    <img
                      src={courierPortraitImg}
                      alt={activeOrder.courierName || 'Courier'}
                      referrerPolicy="no-referrer"
                      onError={() => setPortraitImgFailed(true)}
                      className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-full bg-[var(--accent)] text-white flex items-center justify-center border-2 border-white shrink-0">
                      <Bike className="w-5 h-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {activeOrder.courierName || 'Samuel K. · Express Courier'}
                    </p>
                    <p className="text-xs text-white/80 tabular-nums truncate">
                      {activeOrder.fulfillmentType === 'delivery'
                        ? `${distanceRemainingKm.toFixed(1)} km away · ${displayNeighborhood}`
                        : 'Counter Pickup Verification'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Vertical Step-by-Step Status Timeline */}
            <OrderStatusTimeline
              orderCode={activeOrder.orderCode}
              status={activeOrder.status}
              liveStep={liveStep}
              progress={liveProgress}
              etaMinutes={liveEta}
              distanceRemainingKm={distanceRemainingKm}
              storeName={activeOrder.storeName}
              neighborhood={displayNeighborhood}
              fulfillmentType={activeOrder.fulfillmentType}
              courierName={activeOrder.courierName}
              stageLabel={activeOrder.stageLabel || currentStage.label}
              createdAt={activeOrder.createdAt}
            />

            {/* Order Receipt Card */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold">Order Receipt</h3>
                <span className="font-mono text-xs text-[var(--muted)]">{activeOrder.orderCode}</span>
              </div>
              <div className="space-y-2.5 text-sm">
                {activeOrder.items.map((item) => (
                  <div key={item.cartKey} className="flex justify-between gap-2">
                    <span className="text-[var(--muted)]">
                      {item.quantity}× {item.name}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      KES {(item.unitPriceKes * item.quantity).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[var(--border)] flex justify-between font-bold text-base tabular-nums">
                <span>Total Paid ({activeOrder.paymentMethod.toUpperCase()})</span>
                <span className="font-mono text-[var(--accent)]">
                  KES {activeOrder.totalKes.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--muted)] pt-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>
                  {activeOrder.fulfillmentType === 'delivery'
                    ? `Delivering to ${displayNeighborhood}, Nairobi`
                    : 'Counter pickup'}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {featuredDeliveredOrder && onSubmitFeedback && (
            <OrderFeedbackCard
              order={featuredDeliveredOrder}
              initialFeedback={featuredDeliveredOrder.feedback}
              variant="featured"
              isSignedIn={isSignedIn}
              onRequestSignIn={onRequestSignIn}
              onSubmitFeedback={onSubmitFeedback}
              onDismiss={() => setJustDeliveredSnapshot(null)}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            {/* Left Column: Interactive Delivery Showcase Image & Interactive Stage Tour */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                {/* Interactive 3D-Tilt / Click-to-Advance Courier Image */}
                <div
                  role="button"
                  tabIndex={0}
                  onPointerMove={handleShowcasePointerMove}
                  onPointerLeave={handleShowcasePointerLeave}
                  onClick={handleInteractiveShowcaseClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleInteractiveShowcaseClick();
                    }
                  }}
                  aria-label="Interactive courier preview image — click to advance delivery stage"
                  data-no-pop="true"
                  className="group relative aspect-[16/10] w-full rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  style={{
                    transform: `perspective(900px) rotateX(${imageTilt.rx.toFixed(2)}deg) rotateY(${imageTilt.ry.toFixed(
                      2
                    )}deg) scale(${imageBoosted ? 1.025 : 1})`,
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {!showcaseImgFailed ? (
                    <img
                      src={ordersCourierShowcaseImg}
                      alt="Express courier riding along a tree-lined Nairobi street"
                      referrerPolicy="no-referrer"
                      onError={() => setShowcaseImgFailed(true)}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[var(--accent)]/20 via-[var(--surface)] to-[var(--card)] flex flex-col items-center justify-center gap-2 text-[var(--accent)]">
                      <Package className="w-10 h-10" />
                      <span className="text-xs font-semibold">Express Courier Preview</span>
                    </div>
                  )}

                  {/* Cursor-tracking golden hour spotlight */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    style={{
                      background: `radial-gradient(circle at ${imageTilt.gx}% ${imageTilt.gy}%, rgba(255,255,255,0.28), transparent 55%)`,
                    }}
                  />

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-3 text-white">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-white/80">
                        Tap photo to step route · {previewStage.distanceKm.toFixed(1)} km
                      </p>
                      <p className="text-sm font-bold truncate">{previewStage.label}</p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-lg border border-white/15 shrink-0">
                      {previewStage.progress}%
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold tracking-tight text-[var(--text)]">
                    No active delivery right now
                  </h2>
                  <p className="text-sm text-[var(--muted)] leading-relaxed">
                    Place an order from any restaurant or supermarket to track your rider live along Nairobi streets to {neighborhood}.
                  </p>
                </div>

                {/* Interactive Route Stage Scrubber */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text)]">
                      Interactive Route Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewPlaying((p) => !p)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      {previewPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause motion</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Play motion</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {STAGES.map((st, idx) => {
                      const active = previewStep === idx;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => {
                            setPreviewPlaying(false);
                            setPreviewStep(idx);
                          }}
                          className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold cursor-pointer transition-all duration-200 glovo-spring ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text)]'
                              : 'border-[var(--border)] bg-[var(--surface)]/70 text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">{st.label}</span>
                            <span className="font-mono tabular-nums text-[10px] text-[var(--accent)] shrink-0">
                              {st.progress}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onBrowseStores}
                  className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer transition-colors"
                >
                  Explore Stores
                </button>
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  {previewStage.eta} min simulated ETA
                </span>
              </div>
            </div>

            {/* Right Column: Interactive Glovo / Uber Eats Road Preview Map */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <LiveDeliveryMap
                storeName="Kilimani Kitchen & Market"
                neighborhood={neighborhood}
                progress={previewStage.progress}
                etaMinutes={previewStage.eta}
                liveStep={previewStep}
                stageLabel={`Preview · ${previewStage.label}`}
                fulfillmentType="delivery"
                distanceRemainingKm={previewStage.distanceKm}
                isPreview
              />
            </div>
          </div>
        </div>
      )}

      <OrderSpendingAnalytics
        orderHistory={orderHistory}
        activeOrder={activeOrder}
        onBrowseStores={onBrowseStores}
      />

      {orderHistory.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Recent Orders</h2>
            <span className="text-xs text-[var(--muted)] tabular-nums">
              {orderHistory.length} {orderHistory.length === 1 ? 'order' : 'orders'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {orderHistory.map((ord) => {
              const isDelivered = ord.status === 'delivered';
              const isFeedbackOpen = expandedFeedbackCode === ord.orderCode;
              const justReordered = reorderedCode === ord.orderCode;
              return (
                <div
                  key={ord.orderCode}
                  className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] space-y-3 flex flex-col justify-between transition-colors hover:border-[var(--accent)]/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span className="font-mono">{ord.orderCode}</span>
                      <span className="inline-flex items-center gap-1 capitalize">
                        {isDelivered ? (
                          <CheckCircle2 className="w-3 h-3 text-[var(--accent)]" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {ord.stageLabel || ord.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="font-bold text-sm">{ord.storeName}</p>
                    {ord.itemsSummary && (
                      <p className="text-xs text-[var(--muted)] line-clamp-2">{ord.itemsSummary}</p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono tabular-nums text-sm font-semibold text-[var(--accent)]">
                        KES {Number(ord.totalKes).toLocaleString()}
                      </p>
                      {ord.neighborhood && (
                        <span className="text-[11px] text-[var(--muted)] truncate">
                          {ord.neighborhood}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Saved Feedback Summary or Inline Form */}
                  {isDelivered && onSubmitFeedback && (
                    <div className="pt-2 border-t border-[var(--border)] space-y-2">
                      {isFeedbackOpen ? (
                        <OrderFeedbackCard
                          order={ord}
                          initialFeedback={ord.feedback}
                          variant="compact"
                          isSignedIn={isSignedIn}
                          onRequestSignIn={onRequestSignIn}
                          onSubmitFeedback={async (targetOrder, payload) => {
                            await onSubmitFeedback(targetOrder, payload);
                            setExpandedFeedbackCode(null);
                          }}
                          onDismiss={() => setExpandedFeedbackCode(null)}
                        />
                      ) : ord.feedback ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-3.5 h-3.5 ${
                                    star <= ord.feedback!.rating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-[var(--muted)]/35'
                                  }`}
                                />
                              ))}
                              <span className="ml-1 text-[11px] font-semibold capitalize text-[var(--muted)]">
                                · {ord.feedback.sentiment}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedFeedbackCode(ord.orderCode)}
                              className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                          {ord.feedback.comment && (
                            <p className="text-[11px] text-[var(--muted)] line-clamp-2">
                              "{ord.feedback.comment}"
                            </p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Quick Reorder & Rate Delivery Actions */}
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
                    {onQuickReorder && (
                      <button
                        type="button"
                        onClick={() => handleQuickReorderClick(ord)}
                        className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          justReordered
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
                        }`}
                      >
                        {justReordered ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Added to Cart</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Quick Reorder</span>
                          </>
                        )}
                      </button>
                    )}

                    {isDelivered && onSubmitFeedback && !ord.feedback && !isFeedbackOpen && (
                      <button
                        type="button"
                        onClick={() => setExpandedFeedbackCode(ord.orderCode)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] cursor-pointer transition-colors shrink-0"
                      >
                        Rate Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
