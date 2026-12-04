import { BarChart3, LineChart as LineChartIcon, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActiveOrder, OrderHistoryItem } from '../types/kula';

interface OrderSpendingAnalyticsProps {
  orderHistory: OrderHistoryItem[];
  activeOrder?: ActiveOrder | null;
  onBrowseStores?: () => void;
}

type ChartRangeMode = 'monthly_6m' | 'weekly' | 'this_week';

interface ChartBucket {
  label: string;
  fullLabel: string;
  deliveries: number;
  pickups: number;
  ordersCount: number;
  totalSpentKes: number;
}

function getMondayStart(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function formatMonthDay(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatMonthShort(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'short' });
}

function formatMonthYear(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: ChartBucket;
  }>;
  mode: 'frequency' | 'spending' | 'monthly_spending';
}

function AnalyticsTooltip({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) return null;
  const data = payload[0].payload;

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--card)]/96 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs space-y-1">
      <p className="font-semibold text-[var(--text)]">{data.fullLabel}</p>
      {mode === 'frequency' ? (
        <div className="space-y-0.5 font-mono tabular-nums">
          <p className="font-bold text-[var(--accent)]">
            {data.ordersCount} {data.ordersCount === 1 ? 'order' : 'orders'}
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            {data.deliveries} delivery · {data.pickups} pickup
          </p>
        </div>
      ) : (
        <div className="space-y-0.5 font-mono tabular-nums">
          <p className="font-bold text-[var(--accent)]">
            KES {Math.round(data.totalSpentKes).toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            Across {data.ordersCount} {data.ordersCount === 1 ? 'order' : 'orders'}
            {mode === 'monthly_spending' && data.ordersCount > 0
              ? ` · Avg KES ${Math.round(data.totalSpentKes / data.ordersCount).toLocaleString()}`
              : ''}
          </p>
        </div>
      )}
    </div>
  );
}

export function OrderSpendingAnalytics({
  orderHistory,
  activeOrder,
  onBrowseStores,
}: OrderSpendingAnalyticsProps) {
  const [rangeMode, setRangeMode] = useState<ChartRangeMode>('monthly_6m');

  // Strict 6-month series derived from orderHistory
  const sixMonthSeries = useMemo<ChartBucket[]>(() => {
    const now = new Date();
    const monthsCount = 6;
    const buckets: ChartBucket[] = [];
    const keyToIndex = new Map<string, number>();

    for (let offset = monthsCount - 1; offset >= 0; offset -= 1) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const monthKey = `${mDate.getFullYear()}-${String(mDate.getMonth() + 1).padStart(2, '0')}`;
      keyToIndex.set(monthKey, buckets.length);
      buckets.push({
        label: formatMonthShort(mDate),
        fullLabel: formatMonthYear(mDate),
        deliveries: 0,
        pickups: 0,
        ordersCount: 0,
        totalSpentKes: 0,
      });
    }

    const seenCodes = new Set<string>();
    for (const item of orderHistory) {
      if (item.orderCode && seenCodes.has(item.orderCode)) continue;
      if (item.orderCode) seenCodes.add(item.orderCode);

      const parsed = new Date(item.createdAt);
      const safeDate = Number.isFinite(parsed.getTime()) ? parsed : now;
      const monthKey = `${safeDate.getFullYear()}-${String(safeDate.getMonth() + 1).padStart(2, '0')}`;
      const idx = keyToIndex.get(monthKey);
      if (idx === undefined) continue;

      const target = buckets[idx];
      target.ordersCount += 1;
      if (item.fulfillmentType === 'pickup') {
        target.pickups += 1;
      } else {
        target.deliveries += 1;
      }
      target.totalSpentKes += Math.max(0, Number(item.totalKes) || 0);
    }

    return buckets;
  }, [orderHistory]);

  const combinedOrders = useMemo(() => {
    const map = new Map<
      string,
      {
        orderCode: string;
        totalKes: number;
        fulfillmentType: 'delivery' | 'pickup';
        createdAtMs: number;
      }
    >();

    for (const item of orderHistory) {
      const parsedMs = new Date(item.createdAt).getTime();
      map.set(item.orderCode, {
        orderCode: item.orderCode,
        totalKes: Math.max(0, Number(item.totalKes) || 0),
        fulfillmentType: item.fulfillmentType === 'pickup' ? 'pickup' : 'delivery',
        createdAtMs: Number.isFinite(parsedMs) ? parsedMs : Date.now(),
      });
    }

    if (activeOrder && !map.has(activeOrder.orderCode)) {
      const parsedMs = new Date(activeOrder.createdAt).getTime();
      map.set(activeOrder.orderCode, {
        orderCode: activeOrder.orderCode,
        totalKes: Math.max(0, Number(activeOrder.totalKes) || 0),
        fulfillmentType: activeOrder.fulfillmentType === 'pickup' ? 'pickup' : 'delivery',
        createdAtMs: Number.isFinite(parsedMs) ? parsedMs : Date.now(),
      });
    }

    return Array.from(map.values());
  }, [orderHistory, activeOrder]);

  const weeklySeries = useMemo<ChartBucket[]>(() => {
    const now = new Date();
    const currentWeekStart = getMondayStart(now);
    const weeksCount = 6;
    const buckets: ChartBucket[] = [];

    for (let offset = weeksCount - 1; offset >= 0; offset -= 1) {
      const start = new Date(currentWeekStart);
      start.setDate(start.getDate() - offset * 7);
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      const isCurrent = offset === 0;
      buckets.push({
        label: isCurrent ? 'This Wk' : formatMonthDay(start),
        fullLabel: isCurrent
          ? `This Week (${formatMonthDay(start)} – ${formatMonthDay(end)})`
          : `Week of ${formatMonthDay(start)} – ${formatMonthDay(end)}`,
        deliveries: 0,
        pickups: 0,
        ordersCount: 0,
        totalSpentKes: 0,
      });
    }

    const firstWeekStartMs = currentWeekStart.getTime() - (weeksCount - 1) * 7 * 86400000;

    for (const ord of combinedOrders) {
      const diffDays = Math.floor((ord.createdAtMs - firstWeekStartMs) / 86400000);
      const weekIdx = Math.floor(diffDays / 7);
      if (weekIdx >= 0 && weekIdx < weeksCount) {
        const target = buckets[weekIdx];
        target.ordersCount += 1;
        if (ord.fulfillmentType === 'pickup') {
          target.pickups += 1;
        } else {
          target.deliveries += 1;
        }
        target.totalSpentKes += ord.totalKes;
      }
    }

    return buckets;
  }, [combinedOrders]);

  const dailySeries = useMemo<ChartBucket[]>(() => {
    const currentWeekStart = getMondayStart(new Date());
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const buckets: ChartBucket[] = dayNames.map((name, idx) => {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() + idx);
      return {
        label: name,
        fullLabel: d.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
        deliveries: 0,
        pickups: 0,
        ordersCount: 0,
        totalSpentKes: 0,
      };
    });

    const weekStartMs = currentWeekStart.getTime();
    for (const ord of combinedOrders) {
      const dayIdx = Math.floor((ord.createdAtMs - weekStartMs) / 86400000);
      if (dayIdx >= 0 && dayIdx < 7) {
        const target = buckets[dayIdx];
        target.ordersCount += 1;
        if (ord.fulfillmentType === 'pickup') {
          target.pickups += 1;
        } else {
          target.deliveries += 1;
        }
        target.totalSpentKes += ord.totalKes;
      }
    }

    return buckets;
  }, [combinedOrders]);

  const activeData =
    rangeMode === 'monthly_6m'
      ? sixMonthSeries
      : rangeMode === 'weekly'
      ? weeklySeries
      : dailySeries;

  const summary = useMemo(() => {
    const totalOrders = combinedOrders.length;
    const totalSpent = combinedOrders.reduce((sum, o) => sum + o.totalKes, 0);
    const avgOrder = totalOrders > 0 ? Math.round(totalSpent / totalOrders) : 0;
    const activeMonths = Math.max(
      1,
      sixMonthSeries.filter((m) => m.ordersCount > 0).length
    );
    const sixMonthTotal = sixMonthSeries.reduce((sum, m) => sum + m.totalSpentKes, 0);
    const avgPerMonth = Math.round(sixMonthTotal / activeMonths);
    const peakMonthSpend = sixMonthSeries.reduce(
      (max, m) => Math.max(max, m.totalSpentKes),
      0
    );
    return { totalOrders, totalSpent, avgOrder, avgPerMonth, peakMonthSpend };
  }, [combinedOrders, sixMonthSeries]);

  return (
    <section
      aria-label="Spending trends and delivery analytics"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="text-lg font-bold tracking-tight text-[var(--text)]">
            Spending Trends &amp; Delivery Cadence
          </h2>
          <p className="text-xs text-[var(--muted)]">
            6-month spending line chart from your order history alongside weekly delivery activity.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chart timeframe"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={rangeMode === 'monthly_6m'}
            onClick={() => setRangeMode('monthly_6m')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              rangeMode === 'monthly_6m'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            6-Month Spend
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rangeMode === 'weekly'}
            onClick={() => setRangeMode('weekly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              rangeMode === 'weekly'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            6-Week Trend
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rangeMode === 'this_week'}
            onClick={() => setRangeMode('this_week')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              rangeMode === 'this_week'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            This Week (Mon–Sun)
          </button>
        </div>
      </div>

      {/* Unboxed Summary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[var(--border)] font-mono tabular-nums">
        <div>
          <p className="text-[11px] font-sans text-[var(--muted)]">Total Orders</p>
          <p className="text-lg font-bold text-[var(--text)]">{summary.totalOrders}</p>
        </div>
        <div>
          <p className="text-[11px] font-sans text-[var(--muted)]">Total Spent</p>
          <p className="text-lg font-bold text-[var(--accent)]">
            KES {summary.totalSpent.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-sans text-[var(--muted)]">Avg Basket</p>
          <p className="text-lg font-bold text-[var(--text)]">
            KES {summary.avgOrder.toLocaleString()}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-sans text-[var(--muted)]">Monthly Avg</p>
          <p className="text-lg font-bold text-[var(--text)]">
            KES {summary.avgPerMonth.toLocaleString()}
          </p>
        </div>
      </div>

      {rangeMode === 'monthly_6m' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LineChartIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h3 className="text-sm font-bold text-[var(--text)]">
                6-Month Spending Trend (Order History)
              </h3>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--muted)]">
              Peak month: KES {Math.round(summary.peakMonthSpend).toLocaleString()}
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={sixMonthSeries}
                margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(val: number) =>
                    val >= 1000
                      ? `KES ${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`
                      : `KES ${val}`
                  }
                />
                <Tooltip content={<AnalyticsTooltip mode="monthly_spending" />} />
                <Line
                  type="monotone"
                  dataKey="totalSpentKes"
                  name="Monthly Spend (KES)"
                  stroke="var(--accent)"
                  strokeWidth={3}
                  dot={{
                    r: 4.5,
                    fill: 'var(--card)',
                    stroke: 'var(--accent)',
                    strokeWidth: 2.5,
                  }}
                  activeDot={{
                    r: 6.5,
                    fill: 'var(--accent)',
                    stroke: 'var(--card)',
                    strokeWidth: 2.5,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {orderHistory.length === 0 && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)]">
              <p className="text-xs text-[var(--muted)]">
                No past orders recorded in the last 6 months yet. Place an order to watch your monthly curve grow.
              </p>
              {onBrowseStores && (
                <button
                  type="button"
                  onClick={onBrowseStores}
                  className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer transition-colors"
                >
                  Browse Stores
                </button>
              )}
            </div>
          )}
        </div>
      ) : combinedOrders.length === 0 ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text)]">
            No order history recorded yet
          </p>
          <p className="text-xs text-[var(--muted)] max-w-md mx-auto">
            Once you place your first order, your weekly delivery frequency and KES spending trends will chart automatically here.
          </p>
          {onBrowseStores && (
            <button
              type="button"
              onClick={onBrowseStores}
              className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer transition-colors"
            >
              Browse Stores
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart 1: Weekly Delivery Frequency */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {rangeMode === 'weekly'
                    ? 'Weekly Delivery Frequency'
                    : 'This Week Order Frequency'}
                </h3>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[var(--muted)]">
                Orders per {rangeMode === 'weekly' ? 'week' : 'day'}
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'color-mix(in srgb, var(--accent) 8%, transparent)' }}
                    content={<AnalyticsTooltip mode="frequency" />}
                  />
                  <Bar dataKey="ordersCount" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {activeData.map((entry, idx) => (
                      <Cell
                        key={`freq-${entry.label}-${idx}`}
                        fill={
                          entry.ordersCount > 0
                            ? idx === activeData.length - 1
                              ? 'var(--accent)'
                              : 'color-mix(in srgb, var(--accent) 72%, var(--surface))'
                            : 'color-mix(in srgb, var(--border) 65%, transparent)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Total Spent Trends */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {rangeMode === 'weekly' ? 'Total Spent Trend' : 'Daily Spending Trend'}
                </h3>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[var(--muted)]">
                Peak {rangeMode === 'weekly' ? 'wk' : 'day'}: KES{' '}
                {Math.round(
                  activeData.reduce((m, d) => Math.max(m, d.totalSpentKes), 0)
                ).toLocaleString()}
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeData}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="comerSpendGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ea580c" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#ea580c" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(val: number) =>
                      val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : String(val)
                    }
                  />
                  <Tooltip content={<AnalyticsTooltip mode="spending" />} />
                  <Area
                    type="monotone"
                    dataKey="totalSpentKes"
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#comerSpendGradient)"
                    activeDot={{
                      r: 5,
                      fill: 'var(--accent)',
                      stroke: 'var(--card)',
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
