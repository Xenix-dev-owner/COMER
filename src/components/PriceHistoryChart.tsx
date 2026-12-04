import * as d3 from 'd3';
import {
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  RotateCcw,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PriceHistoryPoint, PriceQuote } from '../types/kula';

interface PriceHistoryChartProps {
  priceHistory: PriceHistoryPoint[];
  priceQuotes: PriceQuote[];
  mode: 'supermarket' | 'fast_food';
  activeSkus: string[];
  availableSkus: Array<{ sku: string; name: string }>;
  orderedMerchants: string[];
}

type TimeRangeDays = 30 | 60 | 90;

interface SeriesPoint {
  date: Date;
  dateStr: string;
  priceKes: number;
}

interface MerchantSeries {
  merchant: string;
  color: string;
  points: SeriesPoint[];
  latestPrice: number;
  minPrice: number;
  maxPrice: number;
  deltaKes: number;
  deltaPct: number;
  matchedSkuCount: number;
}

interface HoverState {
  dateStr: string;
  x: number;
  rows: Array<{
    merchant: string;
    color: string;
    priceKes: number;
    y: number;
  }>;
}

const SERIES_PALETTE = [
  'var(--accent)',
  '#3B82F6',
  '#F59E0B',
  '#A855F7',
  '#F43F5E',
  '#06B6D4',
];

function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-KE', { month: 'short', day: 'numeric' });
}

export function PriceHistoryChart({
  priceHistory,
  priceQuotes,
  mode,
  activeSkus,
  availableSkus,
  orderedMerchants,
}: PriceHistoryChartProps) {
  const [focusTarget, setFocusTarget] = useState<string>('__BASKET__');
  const [rangeDays, setRangeDays] = useState<TimeRangeDays>(90);
  const [hiddenMerchants, setHiddenMerchants] = useState<Set<string>>(new Set());
  const [chartWidth, setChartWidth] = useState(760);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [visibleDateWindow, setVisibleDateWindow] = useState<[string, string] | null>(null);

  const clipId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGRectElement, unknown> | null>(null);
  const overlayRef = useRef<d3.Selection<SVGRectElement, unknown, null, undefined> | null>(null);
  const currentTransformRef = useRef<d3.ZoomTransform>(d3.zoomIdentity);

  // Keep focusTarget valid when activeSkus or mode changes
  const effectiveFocus = useMemo(() => {
    if (focusTarget === '__BASKET__') return '__BASKET__';
    return activeSkus.includes(focusTarget) ? focusTarget : '__BASKET__';
  }, [focusTarget, activeSkus]);

  // Reset hidden merchants when switching between supermarket and fast_food
  useEffect(() => {
    setHiddenMerchants(new Set());
    setHover(null);
  }, [mode]);

  // Reset zoom/pan when changing mode, timeframe, or focused item
  useEffect(() => {
    currentTransformRef.current = d3.zoomIdentity;
    setZoomScale(1);
    setVisibleDateWindow(null);
    setHover(null);
  }, [mode, rangeDays, effectiveFocus]);

  // Responsive ResizeObserver for D3 viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(300, Math.floor(el.clientWidth));
      setChartWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Build normalized time series per merchant for either the selected basket or a focused SKU
  const { seriesList, allDates } = useMemo(() => {
    const modeHistory = priceHistory.filter((h) => h.merchantType === mode);
    const targetSkus =
      effectiveFocus === '__BASKET__' ? activeSkus : [effectiveFocus];

    // Derive sorted unique dates, then filter by rangeDays relative to latest date
    const rawDateSet = new Set<string>(modeHistory.map((h) => h.recordedAt));
    let sortedDates = Array.from(rawDateSet).sort();

    if (sortedDates.length === 0) {
      // Fallback single-point series from live quotes if history hasn't synced yet
      const today = '2026-11-30';
      sortedDates = [today];
    }

    const latestDate = new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00`);
    const cutoffMs = latestDate.getTime() - rangeDays * 24 * 60 * 60 * 1000;
    const filteredDates = sortedDates.filter((d) => {
      const ms = new Date(`${d}T00:00:00`).getTime();
      return ms >= cutoffMs;
    });
    const datesToPlot = filteredDates.length >= 2 ? filteredDates : sortedDates;

    // Index history by merchant -> date -> sku -> price
    const byMerchant = new Map<string, Map<string, Map<string, number>>>();
    for (const h of modeHistory) {
      if (!targetSkus.includes(h.canonicalSku)) continue;
      if (!byMerchant.has(h.merchantName)) byMerchant.set(h.merchantName, new Map());
      const dateMap = byMerchant.get(h.merchantName)!;
      if (!dateMap.has(h.recordedAt)) dateMap.set(h.recordedAt, new Map());
      dateMap.get(h.recordedAt)!.set(h.canonicalSku, h.priceKes);
    }

    // Fallback quote lookup if history is empty
    const quoteLookup = new Map<string, number>();
    for (const q of priceQuotes) {
      if (q.merchantType === mode) {
        quoteLookup.set(`${q.merchantName}::${q.canonicalSku}`, q.priceKes);
      }
    }

    const built: MerchantSeries[] = [];
    orderedMerchants.forEach((merchant, idx) => {
      const dateMap = byMerchant.get(merchant);
      const points: SeriesPoint[] = [];
      let matchedSkuCount = 0;

      for (const dateStr of datesToPlot) {
        const skuMap = dateMap?.get(dateStr);
        let sum = 0;
        let count = 0;
        for (const sku of targetSkus) {
          const histVal = skuMap?.get(sku);
          const fallbackVal = quoteLookup.get(`${merchant}::${sku}`);
          const val = typeof histVal === 'number' ? histVal : fallbackVal;
          if (typeof val === 'number') {
            sum += val;
            count += 1;
          }
        }
        if (count > 0) {
          matchedSkuCount = Math.max(matchedSkuCount, count);
          points.push({
            date: new Date(`${dateStr}T00:00:00`),
            dateStr,
            priceKes: sum,
          });
        }
      }

      // Only include merchants that carry the focused SKU or all selected SKUs (or partial if no complete match exists)
      if (points.length === 0) return;
      if (effectiveFocus !== '__BASKET__' && matchedSkuCount === 0) return;

      const prices = points.map((p) => p.priceKes);
      const first = prices[0];
      const latest = prices[prices.length - 1];
      const deltaKes = latest - first;
      const deltaPct = first > 0 ? (deltaKes / first) * 100 : 0;

      built.push({
        merchant,
        color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
        points,
        latestPrice: latest,
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
        deltaKes,
        deltaPct,
        matchedSkuCount,
      });
    });

    // When in basket mode, prefer complete matches if any exist so totals are apples-to-apples
    const completeOnly =
      effectiveFocus === '__BASKET__'
        ? built.filter((s) => s.matchedSkuCount === targetSkus.length)
        : built;
    const finalSeries = completeOnly.length > 0 ? completeOnly : built;

    return { seriesList: finalSeries, allDates: datesToPlot };
  }, [priceHistory, priceQuotes, mode, effectiveFocus, activeSkus, orderedMerchants, rangeDays]);

  const visibleSeries = useMemo(
    () => seriesList.filter((s) => !hiddenMerchants.has(s.merchant)),
    [seriesList, hiddenMerchants]
  );

  const summaryStats = useMemo(() => {
    const pool = visibleSeries.length > 0 ? visibleSeries : seriesList;
    if (pool.length === 0) return null;
    const sortedByLatest = [...pool].sort((a, b) => a.latestPrice - b.latestPrice);
    const leader = sortedByLatest[0];
    const allPrices = pool.flatMap((s) => s.points.map((p) => p.priceKes));
    const periodMin = Math.min(...allPrices);
    const periodMax = Math.max(...allPrices);
    return {
      leader,
      periodMin,
      periodMax,
    };
  }, [visibleSeries, seriesList]);

  const toggleMerchant = (merchant: string) => {
    setHiddenMerchants((prev) => {
      const next = new Set(prev);
      if (next.has(merchant)) {
        next.delete(merchant);
      } else if (seriesList.length - next.size > 1) {
        next.add(merchant);
      }
      return next;
    });
  };

  const handleZoomBy = useCallback((factor: number) => {
    const overlay = overlayRef.current;
    const zoomBehavior = zoomBehaviorRef.current;
    if (!overlay || !zoomBehavior) return;
    overlay.transition().duration(180).call(zoomBehavior.scaleBy, factor);
  }, []);

  const handleResetZoom = useCallback(() => {
    const overlay = overlayRef.current;
    const zoomBehavior = zoomBehaviorRef.current;
    if (!overlay || !zoomBehavior) return;
    overlay.transition().duration(200).call(zoomBehavior.transform, d3.zoomIdentity);
  }, []);

  // D3 SVG rendering with interactive zoom & pan
  const chartHeight = chartWidth < 520 ? 240 : 285;
  const margin = useMemo(
    () => ({
      top: 16,
      right: 18,
      bottom: 30,
      left: chartWidth < 520 ? 52 : 64,
    }),
    [chartWidth]
  );

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const innerW = Math.max(120, chartWidth - margin.left - margin.right);
    const innerH = Math.max(100, chartHeight - margin.top - margin.bottom);

    if (visibleSeries.length === 0 || allDates.length === 0) return;

    const allPoints = visibleSeries.flatMap((s) => s.points);
    const xExtent = d3.extent(allPoints, (d) => d.date) as [Date, Date];
    const minVal = d3.min(allPoints, (d) => d.priceKes) ?? 0;
    const maxVal = d3.max(allPoints, (d) => d.priceKes) ?? 100;
    const pad = Math.max(10, Math.round((maxVal - minVal) * 0.14));

    const xScaleBase = d3.scaleTime().domain(xExtent).range([0, innerW]);
    const yScale = d3
      .scaleLinear()
      .domain([Math.max(0, minVal - pad), maxVal + pad])
      .nice(5)
      .range([innerH, 0]);

    // Clip path so zoomed/panned curves and dots never bleed past plot margins
    svg
      .append('defs')
      .append('clipPath')
      .attr('id', clipId)
      .append('rect')
      .attr('x', 0)
      .attr('y', -6)
      .attr('width', innerW)
      .attr('height', innerH + 12);

    const root = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Horizontal gridlines
    const yTicks = yScale.ticks(5);
    root
      .append('g')
      .attr('class', 'kula-grid')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'var(--border)')
      .attr('stroke-dasharray', '3 3')
      .attr('stroke-opacity', 0.85);

    // Y axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(5)
      .tickSize(0)
      .tickPadding(10)
      .tickFormat((d) => `KES ${Number(d).toLocaleString()}`);

    const yAxisGroup = root.append('g').call(yAxis);
    yAxisGroup.select('.domain').remove();
    yAxisGroup
      .selectAll('text')
      .attr('fill', 'var(--muted)')
      .style('font-size', '11px')
      .style('font-family', 'var(--font-mono, ui-monospace, monospace)')
      .style('font-variant-numeric', 'tabular-nums');

    const xTickCount = chartWidth < 520 ? 4 : Math.min(6, allDates.length);
    const makeXAxis = (scale: d3.ScaleTime<number, number>) =>
      d3
        .axisBottom(scale)
        .ticks(xTickCount)
        .tickSize(0)
        .tickPadding(10)
        .tickFormat((d) =>
          (d as Date).toLocaleDateString('en-KE', { month: 'short', day: 'numeric' })
        );

    const xAxisGroup = root
      .append('g')
      .attr('transform', `translate(0,${innerH})`);

    // Clipped plot layer for area, lines, data dots, and crosshair
    const plotLayer = root.append('g').attr('clip-path', `url(#${clipId})`);

    const leaderSeries = [...visibleSeries].sort((a, b) => a.latestPrice - b.latestPrice)[0];

    const areaPath =
      leaderSeries && leaderSeries.points.length > 1
        ? plotLayer
            .append('path')
            .datum(leaderSeries.points)
            .attr('fill', leaderSeries.color)
            .attr('fill-opacity', 0.08)
        : null;

    const linePaths: Array<{
      series: MerchantSeries;
      path: d3.Selection<SVGPathElement, SeriesPoint[], null, undefined>;
      dots: d3.Selection<SVGCircleElement | d3.BaseType, SeriesPoint, SVGGElement, unknown>;
    }> = [];

    for (const s of visibleSeries) {
      const isLeader = leaderSeries?.merchant === s.merchant;
      const path = plotLayer
        .append('path')
        .datum(s.points)
        .attr('fill', 'none')
        .attr('stroke', s.color)
        .attr('stroke-width', isLeader ? 2.75 : 2)
        .attr('stroke-linejoin', 'round')
        .attr('stroke-linecap', 'round')
        .attr('opacity', isLeader ? 1 : 0.85);

      const dotsGroup = plotLayer.append('g');
      const dots = dotsGroup
        .selectAll('circle')
        .data(s.points)
        .join('circle')
        .attr('r', isLeader ? 3.5 : 2.75)
        .attr('fill', 'var(--card)')
        .attr('stroke', s.color)
        .attr('stroke-width', 2);

      linePaths.push({ series: s, path, dots });
    }

    // Crosshair & active highlight circles
    const crosshairGroup = plotLayer.append('g').style('display', 'none');
    const crosshairLine = crosshairGroup
      .append('line')
      .attr('y1', 0)
      .attr('y2', innerH)
      .attr('stroke', 'var(--muted)')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 3');
    const highlightDotsGroup = crosshairGroup.append('g');

    // Render helper applied initially and on every zoom/pan event
    const renderAtTransform = (transform: d3.ZoomTransform) => {
      const zx = transform.rescaleX(xScaleBase);

      xAxisGroup.call(makeXAxis(zx));
      xAxisGroup.select('.domain').attr('stroke', 'var(--border)');
      xAxisGroup
        .selectAll('text')
        .attr('fill', 'var(--muted)')
        .style('font-size', '11px')
        .style('font-variant-numeric', 'tabular-nums');

      if (areaPath) {
        const areaGen = d3
          .area<SeriesPoint>()
          .x((d) => zx(d.date))
          .y0(innerH)
          .y1((d) => yScale(d.priceKes))
          .curve(d3.curveMonotoneX);
        areaPath.attr('d', areaGen);
      }

      const lineGen = d3
        .line<SeriesPoint>()
        .x((d) => zx(d.date))
        .y((d) => yScale(d.priceKes))
        .curve(d3.curveMonotoneX);

      for (const entry of linePaths) {
        entry.path.attr('d', lineGen);
        entry.dots
          .attr('cx', (d) => zx(d.date))
          .attr('cy', (d) => yScale(d.priceKes));
      }

      return zx;
    };

    let activeXScale = renderAtTransform(currentTransformRef.current);

    const dateObjs = allDates.map((dateStr) => ({
      dateStr,
      date: new Date(`${dateStr}T00:00:00`),
    }));
    const bisectDate = d3.bisector<{ dateStr: string; date: Date }, Date>((d) => d.date).center;

    const formatIso = d3.timeFormat('%Y-%m-%d');

    const overlay = root
      .append('rect')
      .attr('width', innerW)
      .attr('height', innerH)
      .attr('fill', 'transparent')
      .style('touch-action', 'none')
      .style('cursor', currentTransformRef.current.k > 1.01 ? 'grab' : 'crosshair');

    const zoomBehavior = d3
      .zoom<SVGRectElement, unknown>()
      .scaleExtent([1, 8])
      .translateExtent([
        [0, 0],
        [innerW, innerH],
      ])
      .extent([
        [0, 0],
        [innerW, innerH],
      ])
      .on('start', () => {
        if (currentTransformRef.current.k > 1.01) {
          overlay.style('cursor', 'grabbing');
        }
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGRectElement, unknown>) => {
        currentTransformRef.current = event.transform;
        activeXScale = renderAtTransform(event.transform);
        const nextScale = Number(event.transform.k.toFixed(2));
        setZoomScale(nextScale);
        overlay.style('cursor', nextScale > 1.01 ? 'grab' : 'crosshair');

        if (nextScale > 1.01) {
          const [dStart, dEnd] = activeXScale.domain();
          setVisibleDateWindow([formatIso(dStart), formatIso(dEnd)]);
        } else {
          setVisibleDateWindow(null);
        }
        crosshairGroup.style('display', 'none');
        setHover(null);
      })
      .on('end', () => {
        overlay.style('cursor', currentTransformRef.current.k > 1.01 ? 'grab' : 'crosshair');
      });

    overlay.call(zoomBehavior);
    if (currentTransformRef.current.k !== 1 || currentTransformRef.current.x !== 0) {
      overlay.call(zoomBehavior.transform, currentTransformRef.current);
    }

    zoomBehaviorRef.current = zoomBehavior;
    overlayRef.current = overlay;

    overlay
      .on('mousemove.hover touchmove.hover', (event) => {
        const [mx] = d3.pointer(event);
        const hoveredDate = activeXScale.invert(mx);
        const idx = Math.max(0, Math.min(dateObjs.length - 1, bisectDate(dateObjs, hoveredDate)));
        const target = dateObjs[idx];
        if (!target) return;

        const snapX = activeXScale(target.date);
        if (snapX < -2 || snapX > innerW + 2) {
          crosshairGroup.style('display', 'none');
          setHover(null);
          return;
        }

        crosshairGroup.style('display', null);
        crosshairLine.attr('x1', snapX).attr('x2', snapX);

        const rows = visibleSeries
          .map((s) => {
            const pt = s.points.find((p) => p.dateStr === target.dateStr);
            if (!pt) return null;
            return {
              merchant: s.merchant,
              color: s.color,
              priceKes: pt.priceKes,
              y: yScale(pt.priceKes),
            };
          })
          .filter((r): r is NonNullable<typeof r> => r !== null)
          .sort((a, b) => a.priceKes - b.priceKes);

        highlightDotsGroup
          .selectAll('circle')
          .data(rows)
          .join('circle')
          .attr('cx', snapX)
          .attr('cy', (r) => r.y)
          .attr('r', 5)
          .attr('fill', (r) => r.color)
          .attr('stroke', 'var(--card)')
          .attr('stroke-width', 2);

        setHover({
          dateStr: target.dateStr,
          x: margin.left + snapX,
          rows,
        });
      })
      .on('mouseleave.hover', () => {
        crosshairGroup.style('display', 'none');
        setHover(null);
      });
  }, [visibleSeries, allDates, chartWidth, chartHeight, margin, clipId]);

  const focusedLabel =
    effectiveFocus === '__BASKET__'
      ? `Selected Basket (${activeSkus.length} ${activeSkus.length === 1 ? 'item' : 'items'})`
      : availableSkus.find((a) => a.sku === effectiveFocus)?.name || effectiveFocus;

  const isZoomed = zoomScale > 1.01;

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
      {/* Chart Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--accent)]">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>
              Historical Price Fluctuations · {rangeDays}-Day Trend
              {isZoomed && visibleDateWindow
                ? ` · ${formatShortDate(visibleDateWindow[0])} – ${formatShortDate(visibleDateWindow[1])}`
                : ''}
            </span>
          </div>
          <h2 className="text-base font-bold text-[var(--text)]">
            Price Trajectory: {focusedLabel}
          </h2>
        </div>

        {/* Zoom Controls + Timeframe Segmented Control */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          <div
            className="inline-flex items-center p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]"
            role="group"
            aria-label="Chart zoom controls"
          >
            <button
              type="button"
              onClick={() => handleZoomBy(1 / 1.6)}
              disabled={!isZoomed}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-[11px] font-mono tabular-nums text-[var(--text)] whitespace-nowrap shrink-0">
              {zoomScale.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => handleZoomBy(1.6)}
              disabled={zoomScale >= 7.9}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              disabled={!isZoomed}
              title="Reset zoom and pan"
              className="ml-0.5 px-2 py-1 rounded-lg text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="inline-flex p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            {([30, 60, 90] as TimeRangeDays[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  rangeDays === days
                    ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Item / Basket Focus Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFocusTarget('__BASKET__')}
          className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            effectiveFocus === '__BASKET__'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          Full Basket ({activeSkus.length})
        </button>
        {activeSkus.map((sku) => {
          const itemLabel = availableSkus.find((a) => a.sku === sku)?.name || sku;
          const active = effectiveFocus === sku;
          return (
            <button
              key={sku}
              type="button"
              onClick={() => setFocusTarget(sku)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {itemLabel}
            </button>
          );
        })}
      </div>

      {/* Summary KPI Strip */}
      {summaryStats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-[var(--border)] py-3 text-xs">
          <div>
            <span className="text-[var(--muted)] block">Current Lowest</span>
            <span className="font-mono tabular-nums text-sm font-bold text-[var(--text)]">
              {summaryStats.leader.merchant} · KES{' '}
              {summaryStats.leader.latestPrice.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">{rangeDays}-Day Range</span>
            <span className="font-mono tabular-nums text-sm font-bold text-[var(--text)]">
              KES {summaryStats.periodMin.toLocaleString()} – KES{' '}
              {summaryStats.periodMax.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Leader {rangeDays}D Change</span>
            <span className="font-mono tabular-nums text-sm font-bold inline-flex items-center gap-1 text-[var(--text)]">
              {summaryStats.leader.deltaKes < 0 ? (
                <>
                  <ArrowDownRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span className="text-[var(--accent)]">
                    -KES {Math.abs(summaryStats.leader.deltaKes).toLocaleString()} (
                    {summaryStats.leader.deltaPct.toFixed(1)}%)
                  </span>
                </>
              ) : summaryStats.leader.deltaKes > 0 ? (
                <>
                  <ArrowUpRight className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    +KES {summaryStats.leader.deltaKes.toLocaleString()} (+
                    {summaryStats.leader.deltaPct.toFixed(1)}%)
                  </span>
                </>
              ) : (
                <>
                  <Minus className="w-3.5 h-3.5 text-[var(--muted)]" />
                  <span>Flat (0.0%)</span>
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Interactive D3 Chart Viewport */}
      <div ref={containerRef} className="relative w-full select-none">
        {seriesList.length === 0 ? (
          <div className="h-[240px] flex items-center justify-center text-xs text-[var(--muted)] border border-dashed border-[var(--border)] rounded-xl">
            Select at least one catalog item to inspect historical price curves.
          </div>
        ) : (
          <>
            <svg
              ref={svgRef}
              width={chartWidth}
              height={chartHeight}
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full overflow-visible"
              role="img"
              aria-label={`Historical price chart for ${focusedLabel}`}
            />

            {hover && hover.rows.length > 0 && (
              <div
                className="pointer-events-none absolute top-2 z-10 w-56 rounded-xl border border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-sm p-3 shadow-lg text-xs space-y-1.5"
                style={{
                  left:
                    hover.x > chartWidth * 0.62
                      ? Math.max(8, hover.x - 236)
                      : Math.min(chartWidth - 232, hover.x + 12),
                }}
              >
                <div className="font-semibold text-[var(--text)] border-b border-[var(--border)] pb-1">
                  {formatShortDate(hover.dateStr)}
                </div>
                <div className="space-y-1">
                  {hover.rows.map((r) => (
                    <div
                      key={r.merchant}
                      className="flex items-center justify-between gap-2 tabular-nums"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)] truncate">
                        <span
                          className="w-2.5 h-0.5 shrink-0"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="truncate">{r.merchant}</span>
                      </span>
                      <span className="font-mono font-semibold text-[var(--text)] shrink-0">
                        KES {r.priceKes.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Interactive Merchant Legend & Pan/Zoom Hint */}
      {seriesList.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {seriesList.map((s) => {
              const hidden = hiddenMerchants.has(s.merchant);
              return (
                <button
                  key={s.merchant}
                  type="button"
                  onClick={() => toggleMerchant(s.merchant)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-2 cursor-pointer transition-opacity whitespace-nowrap shrink-0 ${
                    hidden
                      ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] opacity-55'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
                  }`}
                >
                  <span
                    className="w-3 h-0.5 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="font-medium">{s.merchant}</span>
                  <span className="font-mono tabular-nums text-[var(--muted)]">
                    KES {s.latestPrice.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--muted)] whitespace-nowrap shrink-0">
            Scroll or pinch to zoom · Drag to pan
          </p>
        </div>
      )}
    </section>
  );
}
