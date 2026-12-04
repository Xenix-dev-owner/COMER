import { Mic, Minus, Plus, Trash2, Users, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { CartItem } from '../types/kula';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (cartKey: string, delta: number) => void;
  onClearCart: () => void;
  onOpenVoiceOrder: () => void;
  onPlaceOrder: (checkout: {
    fulfillmentType: 'delivery' | 'pickup';
    paymentMethod: 'mpesa' | 'card';
    promoCode: string;
    tipKes: number;
    subtotalKes: number;
    deliveryFeeKes: number;
    discountKes: number;
    totalKes: number;
  }) => Promise<void>;
}

const TIP_OPTIONS = [0, 50, 100, 200];

export function CartDrawer({
  isOpen,
  onClose,
  items,
  onUpdateQty,
  onClearCart,
  onOpenVoiceOrder,
  onPlaceOrder,
}: CartDrawerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [payment, setPayment] = useState<'mpesa' | 'card'>('mpesa');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState('');
  const [tipKes, setTipKes] = useState(50);
  const [groupLinkCopied, setGroupLinkCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Keep item list mounted while the final item's exit collapse finishes
  const [hasVisibleItems, setHasVisibleItems] = useState(items.length > 0);

  useEffect(() => {
    if (items.length > 0) {
      setHasVisibleItems(true);
    } else if (!isOpen || shouldReduceMotion) {
      setHasVisibleItems(false);
    }
  }, [items.length, isOpen, shouldReduceMotion]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const subtotalKes = items.reduce((sum, item) => {
    const addonsTotal = item.selectedAddons.reduce((aSum, a) => aSum + a.priceKes, 0);
    return sum + (item.unitPriceKes + addonsTotal) * item.quantity;
  }, 0);

  const baseDeliveryFee = fulfillment === 'pickup' || items.length === 0 ? 0 : 120;
  const discountKes =
    appliedPromo === 'COMER20' || appliedPromo === 'KULA20'
      ? Math.round(subtotalKes * 0.2)
      : appliedPromo === 'FREEDEL'
      ? baseDeliveryFee
      : 0;
  const deliveryFeeKes = appliedPromo === 'FREEDEL' ? 0 : baseDeliveryFee;
  const totalKes = Math.max(0, subtotalKes - discountKes + deliveryFeeKes + (items.length ? tipKes : 0));

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (code === 'COMER20' || code === 'KULA20') {
      setAppliedPromo(code);
      setPromoMsg('Applied 20% off subtotal.');
    } else if (code === 'FREEDEL') {
      setAppliedPromo('FREEDEL');
      setPromoMsg('Applied free delivery.');
    } else {
      setAppliedPromo('');
      setPromoMsg('Try COMER20 or FREEDEL.');
    }
  };

  const handleCheckout = async () => {
    if (items.length === 0) return;
    setSubmitting(true);
    try {
      await onPlaceOrder({
        fulfillmentType: fulfillment,
        paymentMethod: payment,
        promoCode: appliedPromo,
        tipKes,
        subtotalKes,
        deliveryFeeKes,
        discountKes,
        totalKes,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const showEmptyBasket = items.length === 0 && !hasVisibleItems;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-[var(--card)] border-l border-[var(--border)] shadow-2xl flex flex-col animate-drawer-in">
        <div className="p-5 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--text)]">Your Basket</h2>
            <p className="text-xs text-[var(--muted)]">
              Earn {Math.floor(totalKes / 50)} COMER Rewards points on checkout
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenVoiceOrder}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Voice Order</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(window.location.href);
                setGroupLinkCopied(true);
                setTimeout(() => setGroupLinkCopied(false), 2000);
              }}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{groupLinkCopied ? 'Copied!' : 'Group Order'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cart"
              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto slim-scroll p-5 space-y-5">
          {showEmptyBasket ? (
            <div className="py-16 text-center space-y-3">
              <p className="font-semibold text-[var(--text)]">Your basket is empty</p>
              <p className="text-sm text-[var(--muted)]">
                Add meals from Discover, Compare, MESERO, or speak your order.
              </p>
              <button
                type="button"
                onClick={onOpenVoiceOrder}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>Start Voice Order</span>
              </button>
            </div>
          ) : (
            <>
              {/* Fulfillment Toggle */}
              {items.length > 0 && (
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--surface)]">
                  {(['delivery', 'pickup'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFulfillment(mode)}
                      className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        fulfillment === mode
                          ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              )}

              {/* Cart Items with Smooth Collapse Exit Animation */}
              <div>
                <AnimatePresence
                  initial={false}
                  onExitComplete={() => {
                    if (items.length === 0) {
                      setHasVisibleItems(false);
                    }
                  }}
                >
                  {items.map((item) => {
                    const lineUnit =
                      item.unitPriceKes +
                      item.selectedAddons.reduce((s, a) => s + a.priceKes, 0);
                    return (
                      <motion.div
                        key={item.cartKey}
                        layout={!shouldReduceMotion}
                        initial={
                          shouldReduceMotion
                            ? false
                            : { opacity: 0, height: 0, scale: 0.97 }
                        }
                        animate={{ opacity: 1, height: 'auto', scale: 1 }}
                        exit={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                height: 0,
                                scale: 0.95,
                              }
                        }
                        transition={{
                          duration: shouldReduceMotion ? 0.01 : 0.25,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="overflow-hidden"
                      >
                        <div className="pb-3">
                          <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-xs text-[var(--muted)]">{item.storeName}</p>
                                <p className="text-sm font-semibold text-[var(--text)]">
                                  {item.name}
                                </p>
                                {(item.spiceLevel || item.selectedAddons.length > 0) && (
                                  <p className="text-xs text-[var(--muted)] mt-0.5">
                                    {[item.spiceLevel, ...item.selectedAddons.map((a) => a.name)]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-sm font-semibold">
                                KES {(lineUnit * item.quantity).toLocaleString()}
                              </span>
                            </div>

                            <div className="flex items-center justify-between">
                              <div className="inline-flex items-center border border-[var(--border)] rounded-lg bg-[var(--card)]">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.cartKey, -1)}
                                  aria-label="Decrease quantity"
                                  className="w-8 h-8 flex items-center justify-center text-[var(--text)] cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-8 text-center font-mono tabular-nums text-xs font-semibold">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.cartKey, 1)}
                                  aria-label="Increase quantity"
                                  className="w-8 h-8 flex items-center justify-center text-[var(--text)] cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartKey, -item.quantity)}
                                aria-label="Remove item"
                                className="text-xs text-[var(--muted)] hover:text-red-500 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Promo Code, Courier Tip & Payment Method */}
              {items.length > 0 && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--muted)]">
                      Promo Code (COMER20 or FREEDEL)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="COMER20"
                        className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm font-mono uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {promoMsg && <p className="text-xs text-[var(--accent)]">{promoMsg}</p>}
                  </div>

                  {fulfillment === 'delivery' && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[var(--muted)]">
                        Courier Tip
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {TIP_OPTIONS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setTipKes(amt)}
                            className={`py-2 rounded-lg border text-xs font-mono tabular-nums font-semibold cursor-pointer ${
                              tipKes === amt
                                ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                            }`}
                          >
                            {amt === 0 ? 'None' : `KES ${amt}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--muted)]">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayment('mpesa')}
                        className={`py-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          payment === 'mpesa'
                            ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                        }`}
                      >
                        M-Pesa Express
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayment('card')}
                        className={`py-2.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          payment === 'card'
                            ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                        }`}
                      >
                        Card Checkout
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-[var(--border)] bg-[var(--surface)] space-y-3">
            <div className="space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-[var(--muted)]">
                <span>Subtotal</span>
                <span className="font-mono">KES {subtotalKes.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[var(--muted)]">
                <span>Delivery Fee</span>
                <span className="font-mono">KES {deliveryFeeKes.toLocaleString()}</span>
              </div>
              {discountKes > 0 && (
                <div className="flex justify-between text-[var(--accent)]">
                  <span>Discount ({appliedPromo})</span>
                  <span className="font-mono">-KES {discountKes.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[var(--text)] pt-2 border-t border-[var(--border)]">
                <span>Total</span>
                <span className="font-mono">KES {totalKes.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClearCart}
                className="px-3.5 py-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={handleCheckout}
                disabled={submitting}
                className="flex-1 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? 'Confirming Order...'
                  : `Checkout (${payment === 'mpesa' ? 'M-Pesa' : 'Card'})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
