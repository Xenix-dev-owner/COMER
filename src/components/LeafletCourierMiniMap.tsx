import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Navigation, Route } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface LeafletCourierMiniMapProps {
  orderCode: string;
  storeName: string;
  neighborhood: string;
  distanceRemainingKm: number;
  etaMinutes: number;
  fulfillmentType: 'delivery' | 'pickup';
  courierName?: string;
}

const NEIGHBORHOOD_COORDS: Record<string, [number, number]> = {
  kilimani: [-1.2921, 36.7834],
  westlands: [-1.2648, 36.8048],
  kileleshwa: [-1.2775, 36.7795],
  lavington: [-1.2804, 36.7667],
  karen: [-1.3192, 36.7061],
  cbd: [-1.2833, 36.8219],
  'nairobi cbd': [-1.2833, 36.8219],
  'upper hill': [-1.2974, 36.8152],
  parklands: [-1.2612, 36.8172],
  riverside: [-1.2722, 36.7938],
  gigiri: [-1.2336, 36.8049],
  runda: [-1.2167, 36.8167],
  langata: [-1.3347, 36.7726],
  'south b': [-1.3095, 36.8358],
  'south c': [-1.3198, 36.8266],
  'ngong road': [-1.2994, 36.7729],
  hurlingham: [-1.2916, 36.7966],
  yaya: [-1.2929, 36.7881],
  kiambu: [-1.2152, 36.8373],
};

const STORE_COORDS_HINTS: Array<{ keywords: string[]; coords: [number, number] }> = [
  { keywords: ['carrefour', 'sarit', 'two rivers'], coords: [-1.2614, 36.8022] },
  { keywords: ['kfc', 'galito', 'pizza inn', 'creamy', 'domino'], coords: [-1.2846, 36.8178] },
  { keywords: ['naivas', 'quickmart', 'chandarana', 'cleanshelf'], coords: [-1.2932, 36.7897] },
  { keywords: ['java', 'artcaffe', "cj's", 'cjs'], coords: [-1.2869, 36.8141] },
  { keywords: ['swahili', 'big square', 'kilimanjaro'], coords: [-1.2752, 36.7995] },
  { keywords: ['goodlife', 'haltons', 'healthy u'], coords: [-1.2798, 36.7849] },
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(c)));
}

function resolveDestinationCoords(neighborhood: string): [number, number] {
  const norm = neighborhood.trim().toLowerCase();
  for (const [key, coords] of Object.entries(NEIGHBORHOOD_COORDS)) {
    if (norm.includes(key)) return coords;
  }
  return NEIGHBORHOOD_COORDS.kilimani;
}

function resolveOriginCoords(
  storeName: string,
  destination: [number, number],
  targetKm: number
): [number, number] {
  const norm = storeName.trim().toLowerCase();
  const matched = STORE_COORDS_HINTS.find((entry) =>
    entry.keywords.some((kw) => norm.includes(kw))
  );

  let origin: [number, number] | null = matched ? [...matched.coords] : null;
  if (!origin || haversineKm(origin, destination) < 1.2) {
    const seed = hashString(norm || 'comer-store');
    const bearing = ((seed % 360) * Math.PI) / 180;
    const distKm = Math.max(1.8, Math.min(5.2, targetKm || 3.4));
    const latOffset = (distKm / 111) * Math.cos(bearing);
    const lngOffset = (distKm / 111) * Math.sin(bearing);
    origin = [destination[0] + latOffset, destination[1] + lngOffset];
  }
  return origin;
}

// Smooth Catmull-Rom spline sampling so Leaflet route curves naturally like Uber Eats / Glovo
function catmullRomPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  t: number
): [number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  const lat =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const lng =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [lat, lng];
}

function buildEstimatedStreetPath(
  origin: [number, number],
  destination: [number, number],
  seedKey: string
): [number, number][] {
  const dLat = destination[0] - origin[0];
  const dLng = destination[1] - origin[1];
  const sign = hashString(seedKey) % 2 === 0 ? 1 : -1;

  const perpLat = -dLng * 0.24 * sign;
  const perpLng = dLat * 0.24 * sign;

  const anchors: [number, number][] = [
    origin,
    [origin[0] + dLat * 0.22 + perpLat * 0.68, origin[1] + dLng * 0.22 + perpLng * 0.68],
    [origin[0] + dLat * 0.52 + perpLat, origin[1] + dLng * 0.52 + perpLng],
    [origin[0] + dLat * 0.79 + perpLat * 0.38, origin[1] + dLng * 0.79 + perpLng * 0.38],
    destination,
  ];

  const sampled: [number, number][] = [];
  const subSteps = 12;

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const p0 = anchors[Math.max(0, i - 1)];
    const p1 = anchors[i];
    const p2 = anchors[i + 1];
    const p3 = anchors[Math.min(anchors.length - 1, i + 2)];
    for (let s = 0; s < subSteps; s += 1) {
      sampled.push(catmullRomPoint(p0, p1, p2, p3, s / subSteps));
    }
  }
  sampled.push(destination);
  return sampled;
}

function splitPathAtRatio(
  coords: [number, number][],
  ratio: number
): {
  courierPoint: [number, number];
  completed: [number, number][];
  remaining: [number, number][];
} {
  if (coords.length < 2) {
    const fallback = coords[0] ?? [-1.2921, 36.7834];
    return { courierPoint: fallback, completed: [fallback], remaining: [fallback] };
  }
  const clamped = Math.max(0, Math.min(1, ratio));
  const scaled = clamped * (coords.length - 1);
  const idx = Math.min(coords.length - 2, Math.floor(scaled));
  const localT = scaled - idx;

  const start = coords[idx];
  const end = coords[idx + 1];
  const courierPoint: [number, number] = [
    start[0] + (end[0] - start[0]) * localT,
    start[1] + (end[1] - start[1]) * localT,
  ];

  const completed = [...coords.slice(0, idx + 1), courierPoint];
  const remaining = [courierPoint, ...coords.slice(idx + 1)];
  return { courierPoint, completed, remaining };
}

function getTileUrl(isDark: boolean): string {
  return isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
}

export function LeafletCourierMiniMap({
  orderCode,
  storeName,
  neighborhood,
  distanceRemainingKm,
  etaMinutes,
  fulfillmentType,
  courierName = 'Samuel K.',
}: LeafletCourierMiniMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const completedCasingRef = useRef<L.Polyline | null>(null);
  const completedLineRef = useRef<L.Polyline | null>(null);
  const remainingCasingRef = useRef<L.Polyline | null>(null);
  const remainingLineRef = useRef<L.Polyline | null>(null);
  const storeMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const courierMarkerRef = useRef<L.Marker | null>(null);

  const baselineDistanceRef = useRef<{ orderCode: string; totalKm: number }>({
    orderCode,
    totalKm: Math.max(3.8, distanceRemainingKm || 3.8),
  });

  if (baselineDistanceRef.current.orderCode !== orderCode) {
    baselineDistanceRef.current = {
      orderCode,
      totalKm: Math.max(3.8, distanceRemainingKm || 3.8),
    };
  } else if (distanceRemainingKm > baselineDistanceRef.current.totalKm) {
    baselineDistanceRef.current.totalKm = distanceRemainingKm;
  }

  const targetRatio = useMemo(() => {
    if (fulfillmentType === 'pickup') return 1;
    const total = Math.max(0.5, baselineDistanceRef.current.totalKm);
    const ratio = 1 - Math.max(0, distanceRemainingKm) / total;
    return Math.max(0.06, Math.min(1, ratio));
  }, [distanceRemainingKm, fulfillmentType]);

  const [animatedRatio, setAnimatedRatio] = useState(targetRatio);
  const animatedRatioRef = useRef(targetRatio);

  useEffect(() => {
    const startVal = animatedRatioRef.current;
    if (Math.abs(targetRatio - startVal) < 0.004) {
      animatedRatioRef.current = targetRatio;
      setAnimatedRatio(targetRatio);
      return;
    }

    const duration = 900;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const nextVal = startVal + (targetRatio - startVal) * eased;
      animatedRatioRef.current = nextVal;
      setAnimatedRatio(nextVal);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetRatio]);

  const routeData = useMemo(() => {
    const destination = resolveDestinationCoords(neighborhood);
    const origin = resolveOriginCoords(
      storeName,
      destination,
      baselineDistanceRef.current.totalKm
    );
    const coords = buildEstimatedStreetPath(
      origin,
      destination,
      `${orderCode}-${storeName}-${neighborhood}`
    );
    return { origin, destination, coords };
  }, [orderCode, storeName, neighborhood]);

  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
      dragging: true,
      doubleClickZoom: true,
    });

    const tileLayer = L.tileLayer(getTileUrl(isDark), {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    const storeIcon = L.divIcon({
      className: 'comer-leaflet-pin',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:var(--card);border:3.5px solid var(--accent);box-shadow:0 2px 10px rgba(0,0,0,0.28);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    const destIcon = L.divIcon({
      className: 'comer-leaflet-pin',
      html: `<div style="width:19px;height:19px;border-radius:9999px;background:var(--text);border:3px solid #ffffff;box-shadow:0 2px 10px rgba(0,0,0,0.34);"></div>`,
      iconSize: [19, 19],
      iconAnchor: [9.5, 9.5],
    });

    const courierIcon = L.divIcon({
      className: 'comer-leaflet-courier',
      html: `<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
        <span class="comer-leaflet-courier-halo" style="position:absolute;inset:2px;border-radius:9999px;background:var(--accent);"></span>
        <span style="position:relative;width:22px;height:22px;border-radius:9999px;background:var(--accent);border:2.5px solid #ffffff;box-shadow:0 3px 12px rgba(234,88,12,0.48);display:flex;align-items:center;justify-content:center;">
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
            <path d="M3.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm7 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5.5 9.5h3l1.5-4h-3M9 3.5h2l1 2" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </span>
      </div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const initialSplit = splitPathAtRatio(routeData.coords, animatedRatioRef.current);

    const remainingCasing = L.polyline(initialSplit.remaining, {
      color: isDark ? '#1e1713' : '#ffffff',
      weight: 6.5,
      opacity: 0.85,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    const remainingLine = L.polyline(initialSplit.remaining, {
      color: isDark ? '#b8a99e' : '#665b53',
      weight: 3.5,
      opacity: 0.78,
      dashArray: '6 10',
      lineCap: 'round',
      lineJoin: 'round',
      className: 'comer-leaflet-route-remaining',
    }).addTo(map);

    const completedCasing = L.polyline(initialSplit.completed, {
      color: isDark ? '#1e1713' : '#ffffff',
      weight: 8,
      opacity: 0.94,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    const completedLine = L.polyline(initialSplit.completed, {
      color: isDark ? '#ff731d' : '#ea580c',
      weight: 4.5,
      opacity: 1,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(map);

    const storeMarker = L.marker(routeData.origin, { icon: storeIcon })
      .bindTooltip(storeName, { direction: 'top', offset: [0, -10] })
      .on('click', () => map.panTo(routeData.origin, { animate: true, duration: 0.5 }))
      .addTo(map);

    const destMarker = L.marker(routeData.destination, { icon: destIcon })
      .bindTooltip(`Drop-off · ${neighborhood}`, { direction: 'top', offset: [0, -10] })
      .on('click', () => map.panTo(routeData.destination, { animate: true, duration: 0.5 }))
      .addTo(map);

    const courierMarker = L.marker(initialSplit.courierPoint, {
      icon: courierIcon,
      zIndexOffset: 500,
    })
      .bindTooltip(`${courierName} · ${distanceRemainingKm.toFixed(1)} km`, {
        direction: 'top',
        offset: [0, -12],
      })
      .on('click', () => {
        const pt = courierMarker.getLatLng();
        map.panTo(pt, { animate: true, duration: 0.5 });
      })
      .addTo(map);

    const bounds = L.latLngBounds(routeData.coords);
    map.fitBounds(bounds, { padding: [30, 30] });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    completedCasingRef.current = completedCasing;
    completedLineRef.current = completedLine;
    remainingCasingRef.current = remainingCasing;
    remainingLineRef.current = remainingLine;
    storeMarkerRef.current = storeMarker;
    destMarkerRef.current = destMarker;
    courierMarkerRef.current = courierMarker;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      completedCasingRef.current = null;
      completedLineRef.current = null;
      remainingCasingRef.current = null;
      remainingLineRef.current = null;
      storeMarkerRef.current = null;
      destMarkerRef.current = null;
      courierMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl(getTileUrl(isDark));
    }
    if (remainingCasingRef.current) {
      remainingCasingRef.current.setStyle({
        color: isDark ? '#1e1713' : '#ffffff',
      });
    }
    if (remainingLineRef.current) {
      remainingLineRef.current.setStyle({
        color: isDark ? '#b8a99e' : '#665b53',
      });
    }
    if (completedCasingRef.current) {
      completedCasingRef.current.setStyle({
        color: isDark ? '#1e1713' : '#ffffff',
      });
    }
    if (completedLineRef.current) {
      completedLineRef.current.setStyle({
        color: isDark ? '#ff731d' : '#ea580c',
      });
    }
  }, [isDark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    storeMarkerRef.current?.setLatLng(routeData.origin).setTooltipContent(storeName);
    destMarkerRef.current
      ?.setLatLng(routeData.destination)
      .setTooltipContent(`Drop-off · ${neighborhood}`);
    map.fitBounds(L.latLngBounds(routeData.coords), { padding: [30, 30], animate: true });
  }, [routeData, storeName, neighborhood]);

  useEffect(() => {
    const split = splitPathAtRatio(routeData.coords, animatedRatio);
    completedCasingRef.current?.setLatLngs(split.completed);
    completedLineRef.current?.setLatLngs(split.completed);
    remainingCasingRef.current?.setLatLngs(split.remaining);
    remainingLineRef.current?.setLatLngs(split.remaining);
    courierMarkerRef.current?.setLatLng(split.courierPoint);
  }, [routeData, animatedRatio]);

  useEffect(() => {
    courierMarkerRef.current?.setTooltipContent(
      fulfillmentType === 'pickup'
        ? `${storeName} · Ready for pickup`
        : `${courierName} · ${distanceRemainingKm.toFixed(1)} km remaining`
    );
  }, [distanceRemainingKm, fulfillmentType, storeName, courierName]);

  const handleFitCourierAndUser = () => {
    const map = mapRef.current;
    if (!map) return;
    const courierLatLng = courierMarkerRef.current?.getLatLng();
    const bounds = courierLatLng
      ? L.latLngBounds([courierLatLng, routeData.destination])
      : L.latLngBounds(routeData.coords);
    map.fitBounds(bounds, {
      padding: [44, 44],
      maxZoom: 16,
      animate: true,
    });
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/75 overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-[var(--border)] bg-[var(--card)]/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[var(--accent)]/12 text-[var(--accent)] inline-flex items-center justify-center shrink-0">
            <Route className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text)] truncate">
              Street-Level Courier Path
            </p>
            <p className="text-[11px] text-[var(--muted)] truncate">
              {storeName} → {neighborhood}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <Navigation className="w-3 h-3 text-[var(--accent)]" />
            <span className="text-[var(--text)]">
              {fulfillmentType === 'pickup'
                ? 'At store counter'
                : `${Math.max(0, distanceRemainingKm).toFixed(1)} km remaining`}
            </span>
            <span className="text-[var(--muted)]">· {etaMinutes} min</span>
          </div>

          <button
            type="button"
            onClick={handleFitCourierAndUser}
            aria-label="Fit courier and your location on map"
            title="Fit courier & you"
            className="h-7 px-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] text-[11px] font-semibold text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span className="hidden sm:inline">Fit Both</span>
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="comer-leaflet-container w-full h-48 sm:h-52 relative z-0"
        aria-label={`Leaflet mini map showing estimated courier path and ${distanceRemainingKm.toFixed(
          1
        )} km remaining`}
      />
    </div>
  );
}
