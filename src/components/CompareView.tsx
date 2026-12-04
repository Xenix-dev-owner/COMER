import {
  BookmarkPlus,
  Brain,
  Check,
  Globe,
  Play,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  ColabStatus,
  MenuItem,
  PriceHistoryPoint,
  PriceQuote,
  SavedBasket,
  Store,
} from '../types/kula';
import { PriceHistoryChart } from './PriceHistoryChart';
import { StoreLogoBadge } from './StoreCardFallback';

interface CompareViewProps {
  priceQuotes: PriceQuote[];
  priceHistory: PriceHistoryPoint[];
  stores: Store[];
  menuItems: MenuItem[];
  colab: ColabStatus;
  onAddStoreItemsToCart: (merchantName: string, skus: string[]) => void;
  savedBaskets: SavedBasket[];
  onSaveBasket: (title: string, skus: string[], preferredMerchant: string) => Promise<void>;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
}

type BasketMode = 'supermarket' | 'fast_food';

const AUTOMATION_STEPS = [
  'Launching headless Chromium viewport (1440×900)',
  'Inspecting Greenspoon, Quickmart, Cleanshelf, Naivas, Carrefour & Zucchini selectors',
  'Normalizing unit sizes (2L milk, 400ml body wash, 1kg detergent, 4-roll tissue, snacks & drinks)',
  "Cross-checking KFC, Big Square, Chicken Inn, Galito's, Burger King & Nairobi Street Kitchen combos",
  'Updating real-time KES unit-price comparison matrix',
];

const SUPERMARKET_ESSENTIALS = [
  'SKU-MILK-2L',
  'SKU-RICE-2KG',
  'SKU-COOKING-OIL-1L',
  'SKU-AVOCADO-4PK',
];

export function CompareView({
  priceQuotes,
  priceHistory,
  colab,
  onAddStoreItemsToCart,
  savedBaskets,
  onSaveBasket,
  isSignedIn,
  onRequestSignIn,
}: CompareViewProps) {
  const [mode, setMode] = useState<BasketMode>('supermarket');

  const skuCounts = useMemo(() => {
    const sup = new Set<string>();
    const ff = new Set<string>();
    for (const q of priceQuotes) {
      if (q.merchantType === 'supermarket') sup.add(q.canonicalSku);
      else ff.add(q.canonicalSku);
    }
    return { supermarket: sup.size, fast_food: ff.size };
  }, [priceQuotes]);

  const availableSkus = useMemo(() => {
    const filtered = priceQuotes.filter((q) => q.merchantType === mode);
    const map = new Map<string, string>();
    for (const q of filtered) {
      if (!map.has(q.canonicalSku)) map.set(q.canonicalSku, q.itemName);
    }
    return Array.from(map.entries()).map(([sku, name]) => ({ sku, name }));
  }, [priceQuotes, mode]);

  const [selectedSkus, setSelectedSkus] = useState<Record<BasketMode, string[]>>({
    supermarket: SUPERMARKET_ESSENTIALS,
    fast_food: ['SKU-CHICKEN-BURGER-COMBO', 'SKU-SPICY-WINGS-8PC'],
  });

  const activeSkus = selectedSkus[mode];

  const merchants = useMemo(() => {
    const set = new Set<string>();
    for (const q of priceQuotes) {
      if (q.merchantType === mode) set.add(q.merchantName);
    }
    return Array.from(set);
  }, [priceQuotes, mode]);

  const matrix = useMemo(() => {
    const raw = merchants
      .map((merchant) => {
        let total = 0;
        let missing = 0;
        let matched = 0;
        const itemPrices: Record<string, PriceQuote | undefined> = {};
        for (const sku of activeSkus) {
          const quote = priceQuotes.find(
            (q) => q.merchantName === merchant && q.canonicalSku === sku
          );
          itemPrices[sku] = quote;
          if (quote) {
            total += quote.priceKes;
            matched += 1;
          } else {
            missing += 1;
          }
        }
        return { merchant, total, missing, matched, itemPrices };
      })
      .filter((m) => m.matched > 0)
      .sort((a, b) => {
        if ((a.missing === 0) !== (b.missing === 0)) {
          return a.missing === 0 ? -1 : 1;
        }
        if (b.matched !== a.matched) return b.matched - a.matched;
        return a.total - b.total;
      });

    const completeTotals = raw.filter((m) => m.missing === 0 && m.total > 0);
    const lowest = completeTotals.length
      ? Math.min(...completeTotals.map((m) => m.total))
      : raw.length
      ? Math.min(...raw.map((m) => m.total))
      : 0;
    const highest = completeTotals.length
      ? Math.max(...completeTotals.map((m) => m.total))
      : raw.length
      ? Math.max(...raw.map((m) => m.total))
      : 0;

    return { merchantTotals: raw, lowest, highest };
  }, [merchants, activeSkus, priceQuotes]);

  const winningMerchant = useMemo(() => {
    const complete = matrix.merchantTotals.filter((m) => m.missing === 0 && m.total > 0);
    return complete[0] || matrix.merchantTotals[0] || null;
  }, [matrix]);

  const [automationRunning, setAutomationRunning] = useState(false);
  const [automationLog, setAutomationLog] = useState<string[]>([]);
  const [aiInsight, setAiInsight] = useState('');
  const [aiInsightLoading, setAiInsightLoading] = useState(false);
  const [searchGrounding, setSearchGrounding] = useState<{
    summary: string;
    sources: Array<{ title?: string; uri?: string }>;
  } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [savingBasket, setSavingBasket] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const toggleSku = (sku: string) => {
    setSelectedSkus((prev) => {
      const current = prev[mode];
      const next = current.includes(sku)
        ? current.filter((s) => s !== sku)
        : [...current, sku];
      return { ...prev, [mode]: next.length ? next : current };
    });
  };

  const selectAllSkus = () => {
    setSelectedSkus((prev) => ({
      ...prev,
      [mode]: availableSkus.map((a) => a.sku),
    }));
  };

  const resetPresetSkus = () => {
    setSelectedSkus((prev) => ({
      ...prev,
      [mode]:
        mode === 'supermarket'
          ? SUPERMARKET_ESSENTIALS
          : ['SKU-CHICKEN-BURGER-COMBO', 'SKU-SPICY-WINGS-8PC'],
    }));
  };

  const runVisualAutomation = () => {
    if (automationRunning) return;
    setAutomationRunning(true);
    setAutomationLog([]);
    AUTOMATION_STEPS.forEach((step, idx) => {
      setTimeout(() => {
        setAutomationLog((prev) => [...prev, step]);
        if (idx === AUTOMATION_STEPS.length - 1) {
          setAutomationRunning(false);
        }
      }, (idx + 1) * 450);
    });
  };

  const handleQuickFlashInsight = async () => {
    setAiInsightLoading(true);
    setAiInsight('');
    try {
      const res = await fetch('/api/ai/quick-compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          basket: activeSkus,
          totals: matrix.merchantTotals.map((m) => ({
            merchant: m.merchant,
            totalKes: m.total,
          })),
        }),
      });
      const data = await res.json();
      setAiInsight(data.insight || data.error || 'Comparison complete.');
    } catch {
      setAiInsight('Unable to reach fast comparison engine right now.');
    } finally {
      setAiInsightLoading(false);
    }
  };

  const handleDeepOptimize = async () => {
    setAiInsightLoading(true);
    setAiInsight('');
    try {
      const res = await fetch('/api/ai/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deepThinking: true,
          colabUrl: colab.connected ? colab.url : '',
          prompt: `Analyze this ${mode} comparison matrix: ${JSON.stringify(
            matrix.merchantTotals.map((m) => ({
              merchant: m.merchant,
              totalKes: m.total,
              matchedItems: `${m.matched}/${activeSkus.length}`,
            }))
          )} for items ${activeSkus.join(', ')}. Recommend whether to buy from a single store or split across merchants factoring delivery fees.`,
        }),
      });
      const data = await res.json();
      setAiInsight(data.reply || data.error || 'Optimization finished.');
    } catch {
      setAiInsight('Deep optimization failed.');
    } finally {
      setAiInsightLoading(false);
    }
  };

  const handleGoogleSearchVerify = async () => {
    setSearchLoading(true);
    setSearchGrounding(null);
    try {
      const query =
        mode === 'supermarket'
          ? 'Greenspoon Carrefour Naivas Quickmart Cleanshelf Kenya milk 2L crisps toothpaste detergent current prices KES'
          : 'KFC Kenya Big Square Chicken Inn Galitos Burger King Pizza Inn Kenya combo menu prices KES';
      const res = await fetch('/api/ai/search-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const data = await res.json();
      setSearchGrounding({
        summary: data.summary || data.error || '',
        sources: data.sources || [],
      });
    } catch {
      setSearchGrounding({ summary: 'Live Google Search check unavailable.', sources: [] });
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSaveCurrentBasket = async () => {
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setSavingBasket(true);
    setSaveMessage('');
    try {
      const title = `${mode === 'supermarket' ? 'Grocery' : 'Fast Food'} Basket (${activeSkus.length} items)`;
      await onSaveBasket(title, activeSkus, winningMerchant?.merchant || merchants[0] || '');
      setSaveMessage('Basket saved to Firestore.');
    } catch {
      setSaveMessage('Could not save basket.');
    } finally {
      setSavingBasket(false);
    }
  };

  const maxBarTotal = Math.max(1, ...matrix.merchantTotals.map((m) => m.total));

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Mode Switch */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--accent)] tracking-wide">
            Real-Time Price Intelligence · {priceQuotes.length} Tracked Quotes
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text)]">
            Side-by-Side Basket Comparison
          </h1>
          <p className="text-sm text-[var(--muted)] max-w-2xl">
            Compare identical supermarket staples and fast-food combos across merchants with
            normalized unit pricing and live search verification.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] self-start">
          <button
            type="button"
            onClick={() => setMode('supermarket')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              mode === 'supermarket'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                : 'text-[var(--muted)]'
            }`}
          >
            Groceries, Care &amp; Pharmacy ({skuCounts.supermarket})
          </button>
          <button
            type="button"
            onClick={() => setMode('fast_food')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              mode === 'fast_food'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                : 'text-[var(--muted)]'
            }`}
          >
            Restaurants &amp; Combos ({skuCounts.fast_food})
          </button>
        </div>
      </section>

      {/* Item Selector + Winning Store Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[var(--text)]">
              Select Items to Compare ({activeSkus.length} of {availableSkus.length})
            </h2>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={selectAllSkus}
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={resetPresetSkus}
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={handleSaveCurrentBasket}
                disabled={savingBasket}
                className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{savingBasket ? 'Saving...' : 'Save Basket'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {availableSkus.map((item) => {
              const selected = activeSkus.includes(item.sku);
              return (
                <button
                  key={item.sku}
                  type="button"
                  onClick={() => toggleSku(item.sku)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
          {saveMessage && <p className="text-xs text-[var(--accent)]">{saveMessage}</p>}
          {savedBaskets.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[var(--muted)]">Saved:</span>
              {savedBaskets.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    const isFastFood = b.skus.some(
                      (s) =>
                        s.includes('BURGER') ||
                        s.includes('WINGS') ||
                        s.includes('PIZZA') ||
                        s.includes('BEEF')
                    );
                    const targetMode: BasketMode = isFastFood ? 'fast_food' : 'supermarket';
                    setMode(targetMode);
                    setSelectedSkus((prev) => ({ ...prev, [targetMode]: b.skus }));
                  }}
                  className="px-2.5 py-1 rounded-md bg-[var(--surface)] hover:bg-[var(--border)] text-[var(--text)] cursor-pointer"
                >
                  {b.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Winning Store Summary Card */}
        <div className="lg:col-span-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs text-[var(--muted)]">Lowest Complete Basket</span>
            <div className="flex items-center gap-2.5">
              {winningMerchant && (
                <StoreLogoBadge
                  storeName={winningMerchant.merchant}
                  category={mode === 'supermarket' ? 'supermarket' : 'restaurant'}
                  size="md"
                />
              )}
              <h3 className="text-xl font-bold text-[var(--text)]">
                {winningMerchant ? winningMerchant.merchant : 'Select items'}
              </h3>
            </div>
            {winningMerchant && (
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--accent)]">
                KES {winningMerchant.total.toLocaleString()}
              </p>
            )}
            {matrix.highest > matrix.lowest && (
              <p className="text-xs text-[var(--muted)] tabular-nums">
                Saves KES {(matrix.highest - matrix.lowest).toLocaleString()} vs highest merchant
              </p>
            )}
          </div>
          {winningMerchant && (
            <button
              type="button"
              onClick={() => onAddStoreItemsToCart(winningMerchant.merchant, activeSkus)}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Add Winning Basket to Cart</span>
            </button>
          )}
        </div>
      </div>

      {/* Merchant Basket Ranking Bars */}
      {matrix.merchantTotals.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-bold text-[var(--text)]">
              Merchant Basket Ranking ({matrix.merchantTotals.length} stores)
            </h2>
            <span className="text-xs text-[var(--muted)] tabular-nums">
              Sorted by best complete match
            </span>
          </div>
          <div className="space-y-2.5">
            {matrix.merchantTotals.map((m, idx) => {
              const pct = Math.max(12, Math.round((m.total / maxBarTotal) * 100));
              const isWinner = winningMerchant?.merchant === m.merchant;
              const delta = m.missing === 0 && matrix.lowest > 0 ? m.total - matrix.lowest : 0;
              return (
                <div key={m.merchant} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[var(--muted)] w-4">{idx + 1}.</span>
                      <StoreLogoBadge
                        storeName={m.merchant}
                        category={mode === 'supermarket' ? 'supermarket' : 'restaurant'}
                        size="sm"
                      />
                      <span className="font-semibold text-[var(--text)] truncate">
                        {m.merchant}
                      </span>
                      {m.missing > 0 && (
                        <span className="text-[11px] text-[var(--muted)] shrink-0">
                          ({m.matched}/{activeSkus.length} items)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0">
                      {delta > 0 && (
                        <span className="text-[11px] text-[var(--muted)]">+KES {delta}</span>
                      )}
                      <span
                        className={`font-bold ${
                          isWinner ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                        }`}
                      >
                        KES {m.total.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: isWinner ? 'var(--accent)' : 'var(--muted)',
                        opacity: isWinner ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* D3 Historical Price Fluctuation Line Chart */}
      <PriceHistoryChart
        priceHistory={priceHistory}
        priceQuotes={priceQuotes}
        mode={mode}
        activeSkus={activeSkus}
        availableSkus={availableSkus}
        orderedMerchants={matrix.merchantTotals.map((m) => m.merchant)}
      />

      {/* Side-by-Side Comparison Matrix Table */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-xs overflow-hidden">
        <div className="overflow-x-auto slim-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)]">
                <th className="py-3.5 px-4 font-semibold">Item / SKU</th>
                {matrix.merchantTotals.map((m) => (
                  <th key={m.merchant} className="py-3.5 px-4 font-semibold">
                    <div className="flex items-center gap-2">
                      <StoreLogoBadge
                        storeName={m.merchant}
                        category={mode === 'supermarket' ? 'supermarket' : 'restaurant'}
                        size="sm"
                      />
                      <div>
                        <div className="text-[var(--text)] whitespace-nowrap">{m.merchant}</div>
                        {winningMerchant?.merchant === m.merchant ? (
                          <span className="text-[11px] font-medium text-[var(--accent)]">
                            Best total
                          </span>
                        ) : m.missing > 0 ? (
                          <span className="text-[11px] font-normal text-[var(--muted)]">
                            {m.matched}/{activeSkus.length} items
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-sm">
              {activeSkus.map((sku) => {
                const label = availableSkus.find((a) => a.sku === sku)?.name || sku;
                const rowPrices = matrix.merchantTotals
                  .map((m) => m.itemPrices[sku]?.priceKes)
                  .filter((p): p is number => typeof p === 'number');
                const minRowPrice = rowPrices.length ? Math.min(...rowPrices) : null;

                return (
                  <tr key={sku} className="hover:bg-[var(--surface)]/50 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-[var(--text)]">{label}</td>
                    {matrix.merchantTotals.map((m) => {
                      const q = m.itemPrices[sku];
                      const isCheapest = q && minRowPrice !== null && q.priceKes === minRowPrice;
                      return (
                        <td key={m.merchant} className="py-3.5 px-4 font-mono tabular-nums">
                          {q ? (
                            <div>
                              <span
                                className={`font-semibold ${
                                  isCheapest ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                                }`}
                              >
                                KES {q.priceKes.toLocaleString()}
                              </span>
                              <div className="text-[11px] text-[var(--muted)]">
                                {q.unitSize} · {q.sourceMethod === 'visual_automation' ? 'Auto' : 'Live'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--muted)]">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[var(--border)] bg-[var(--surface)]">
                <td className="py-4 px-4 text-sm font-bold text-[var(--text)]">Basket Total</td>
                {matrix.merchantTotals.map((m) => (
                  <td key={m.merchant} className="py-4 px-4">
                    <div className="font-mono tabular-nums text-base font-bold text-[var(--text)]">
                      KES {m.total.toLocaleString()}
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddStoreItemsToCart(m.merchant, activeSkus)}
                      className="mt-1.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Order from {m.merchant}
                    </button>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* AI & Visual Automation Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Visual Automation Runner */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">Visual Price Automation</h3>
              <p className="text-xs text-[var(--muted)]">
                Simulate browser selector capture synced with the VS Code extension.
              </p>
            </div>
            <button
              type="button"
              onClick={runVisualAutomation}
              disabled={automationRunning}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{automationRunning ? 'Scanning...' : 'Run Visual Scan'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs space-y-1.5 min-h-[120px]">
            {automationLog.length === 0 ? (
              <p className="text-[var(--muted)]">
                Click "Run Visual Scan" to inspect live merchant selectors and normalize KES unit
                prices.
              </p>
            ) : (
              automationLog.map((line, i) => (
                <div key={i} className="flex items-center gap-2 text-[var(--text)]">
                  <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>{line}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Gemini Flash Lite / High Thinking / Google Search Grounding */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold">Gemini Price &amp; Market Verification</h3>
            <p className="text-xs text-[var(--muted)]">
              Instant unit-price insights, deep split-basket reasoning, or live web search.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleQuickFlashInsight}
              disabled={aiInsightLoading}
              className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Fast Summary</span>
            </button>
            <button
              type="button"
              onClick={handleDeepOptimize}
              disabled={aiInsightLoading}
              className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Brain className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Deep Basket Thinking</span>
            </button>
            <button
              type="button"
              onClick={handleGoogleSearchVerify}
              disabled={searchLoading}
              className="min-h-[38px] px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>{searchLoading ? 'Searching Web...' : 'Verify with Google Search'}</span>
            </button>
          </div>

          {(aiInsightLoading || aiInsight) && (
            <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs leading-relaxed text-[var(--text)]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)] mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Basket Analysis</span>
              </div>
              {aiInsightLoading ? 'Analyzing unit prices across merchants...' : aiInsight}
            </div>
          )}

          {searchGrounding && (
            <div className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs space-y-2">
              <p className="font-semibold text-[var(--text)]">Live Web Grounding Results</p>
              <p className="text-[var(--muted)] leading-relaxed whitespace-pre-line">
                {searchGrounding.summary}
              </p>
              {searchGrounding.sources.length > 0 && (
                <div className="pt-2 border-t border-[var(--border)] flex flex-wrap gap-2">
                  {searchGrounding.sources.slice(0, 4).map((src, idx) => (
                    <a
                      key={idx}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] hover:underline truncate max-w-[220px]"
                    >
                      {src.title || src.uri}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
