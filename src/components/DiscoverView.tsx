import {
  ArrowLeft,
  ArrowUpRight,
  Code,
  Coffee,
  Compass,
  Cookie,
  Drumstick,
  Fish,
  Flame,
  Heart,
  Leaf,
  MapPin,
  Mic,
  MicOff,
  Pill,
  Pizza,
  Plus,
  Sandwich,
  Search,
  ShoppingBasket,
  Sparkles,
  Star,
  TrendingDown,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ColabStatus, MenuItem, PriceQuote, Store, StoreCategory } from '../types/kula';
import { StoreLogoBadge, StoreVisual } from './StoreCardFallback';

interface DiscoverViewProps {
  stores: Store[];
  menuItems: MenuItem[];
  priceQuotes: PriceQuote[];
  colab: ColabStatus;
  onSelectStore: (store: Store) => void;
  onQuickAddItem: (item: MenuItem, store: Store) => void;
  onNavigateCompare: () => void;
  onOpenVoiceOrder: () => void;
  searchActive: boolean;
  onPushSearchHistory: () => void;
  onClearSearch: () => void;
  neighborhood: string;
  onChangeNeighborhood: (zone: string) => void;
  favoriteStoreIds: number[];
  onToggleFavoriteStore: (storeId: number) => void;
  loading?: boolean;
}

type UberCategoryId =
  | StoreCategory
  | 'fast_food'
  | 'pizza'
  | 'chicken'
  | 'burgers'
  | 'african'
  | 'healthy'
  | 'coffee'
  | 'seafood'
  | 'drinks'
  | 'snacks'
  | 'toiletries';

const UBER_CATEGORIES: Array<{
  id: UberCategoryId;
  label: string;
  icon: typeof Compass;
  tone: string;
}> = [
  { id: 'all', label: 'All', icon: Compass, tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' },
  { id: 'supermarket', label: 'Grocery', icon: ShoppingBasket, tone: 'bg-lime-500/15 text-lime-700 dark:text-lime-400' },
  { id: 'fast_food', label: 'Fast Food', icon: Flame, tone: 'bg-orange-500/15 text-orange-600 dark:text-orange-400' },
  { id: 'pizza', label: 'Pizza', icon: Pizza, tone: 'bg-rose-500/12 text-rose-600 dark:text-rose-400' },
  { id: 'chicken', label: 'Chicken', icon: Drumstick, tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  { id: 'burgers', label: 'Burgers', icon: Sandwich, tone: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400' },
  { id: 'african', label: 'African', icon: UtensilsCrossed, tone: 'bg-orange-600/12 text-orange-700 dark:text-orange-400' },
  { id: 'healthy', label: 'Organic', icon: Leaf, tone: 'bg-green-500/15 text-green-700 dark:text-green-400' },
  { id: 'coffee', label: 'Coffee & Bakery', icon: Coffee, tone: 'bg-amber-700/12 text-amber-800 dark:text-amber-300' },
  { id: 'seafood', label: 'Seafood & Asian', icon: Fish, tone: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  { id: 'drinks', label: 'Drinks & Wine', icon: Wine, tone: 'bg-violet-500/12 text-violet-600 dark:text-violet-400' },
  { id: 'snacks', label: 'Snacks', icon: Cookie, tone: 'bg-pink-500/12 text-pink-600 dark:text-pink-400' },
  { id: 'toiletries', label: 'Toiletries', icon: Sparkles, tone: 'bg-teal-500/15 text-teal-600 dark:text-teal-400' },
  { id: 'pharmacy', label: 'Pharmacy', icon: Pill, tone: 'bg-blue-500/12 text-blue-600 dark:text-blue-400' },
];

const NAIROBI_ZONES = [
  'Kilimani',
  'Westlands',
  'Lavington',
  'Kileleshwa',
  'Karen',
  'CBD',
  'South B / C',
];

const QUICK_FILTERS = [
  { id: 'favorites', label: 'Favorites' },
  { id: 'priceTracked', label: 'Price-Matched' },
  { id: 'under30', label: 'Under 30 min' },
  { id: 'topRated', label: 'Top Rated 4.8+' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'halal', label: 'Halal' },
  { id: 'glutenFree', label: 'Gluten-Free' },
  { id: 'freeDelivery', label: 'Free Delivery' },
] as const;

type FilterId = (typeof QUICK_FILTERS)[number]['id'];
type SortOption = 'featured' | 'eta' | 'rating' | 'fee';

const SAMPLE_QUERIES = [
  'cold drinks or milkshake under 500 KES',
  'crisps cashews or snacks under 450 KES',
  'body wash toothpaste or detergent',
  'birria tacos sushi or organic sourdough',
];

const FEATURED_COMPARE_SKUS = [
  'SKU-MILK-2L',
  'SKU-RICE-2KG',
  'SKU-CHICKEN-BURGER-COMBO',
  'SKU-SPICY-WINGS-8PC',
];

export function DiscoverView({
  stores,
  menuItems,
  priceQuotes,
  colab,
  onSelectStore,
  onQuickAddItem,
  onNavigateCompare,
  onOpenVoiceOrder,
  searchActive,
  onPushSearchHistory,
  onClearSearch,
  neighborhood,
  onChangeNeighborhood,
  favoriteStoreIds,
  onToggleFavoriteStore,
  loading = false,
}: DiscoverViewProps) {
  const [category, setCategory] = useState<UberCategoryId>('all');
  const [activeFilters, setActiveFilters] = useState<FilterId[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchMeta, setSearchMeta] = useState<{
    engine: string;
    sql: string;
    matchedStores: Store[];
    matchedItems: MenuItem[];
  } | null>(null);
  const [showSql, setShowSql] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore stop error
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    };
  }, []);

  const toggleFilter = (id: FilterId) => {
    setActiveFilters((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    );
  };

  const runSearch = async (inputQuery: string) => {
    const trimmed = inputQuery.trim();
    if (!trimmed) {
      onClearSearch();
      setSearchMeta(null);
      return;
    }
    setQuery(trimmed);
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch('/api/search/text2sql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          colabUrl: colab.connected ? colab.url : '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Search failed.');
      }
      setSearchMeta({
        engine: data.engine,
        sql: data.sql,
        matchedStores: data.stores || [],
        matchedItems: data.items || [],
      });
      onPushSearchHistory();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to execute search.');
    } finally {
      setSearching(false);
    }
  };

  const handleToggleMic = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const result = String(reader.result || '');
          const base64 = result.split(',')[1] || '';
          if (!base64) return;
          setTranscribing(true);
          try {
            const res = await fetch('/api/ai/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
              }),
            });
            const data = await res.json();
            if (res.ok && data.text) {
              setQuery(data.text);
              await runSearch(data.text);
            } else {
              setSearchError(data.error || 'Voice transcription failed.');
            }
          } catch {
            setSearchError('Could not reach transcription service.');
          } finally {
            setTranscribing(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setSearchError('Microphone permission is required for voice search.');
    }
  };

  const priceLeaders = useMemo(() => {
    return FEATURED_COMPARE_SKUS.flatMap((sku) => {
      const quotes = priceQuotes.filter((q) => q.canonicalSku === sku && q.inStock);
      if (quotes.length === 0) return [];
      const sorted = [...quotes].sort((a, b) => a.priceKes - b.priceKes);
      const best = sorted[0];
      const highest = sorted[sorted.length - 1];
      return [
        {
          sku,
          itemName: best.itemName,
          bestMerchant: best.merchantName,
          bestPrice: best.priceKes,
          savings: Math.max(0, highest.priceKes - best.priceKes),
          merchantCount: quotes.length,
        },
      ];
    });
  }, [priceQuotes]);

  const trackedMerchantNames = useMemo(() => {
    const set = new Set<string>();
    for (const q of priceQuotes) {
      set.add(q.merchantName.toLowerCase());
    }
    return set;
  }, [priceQuotes]);

  const favoriteSet = useMemo(() => new Set(favoriteStoreIds), [favoriteStoreIds]);

  const storeSearchMeta = useMemo(() => {
    const map = new Map<number, string>();
    for (const st of stores) {
      const branchMeta = (st.branches || [])
        .map((b) => `${b.name} ${b.region} ${b.address} ${b.hours} ${b.features.join(' ')}`)
        .join(' ');
      map.set(
        st.id,
        `${st.name} ${st.cuisineOrAisle} ${st.dietaryTags} ${st.operator || ''} ${branchMeta}`.toLowerCase()
      );
    }
    for (const item of menuItems) {
      const prev = map.get(item.storeId) || '';
      map.set(item.storeId, `${prev} ${item.categoryTag} ${item.name}`.toLowerCase());
    }
    return map;
  }, [stores, menuItems]);

  const filteredStores = useMemo(() => {
    const list = stores.filter((store) => {
      const hay = storeSearchMeta.get(store.id) || '';

      if (category === 'supermarket' || category === 'restaurant' || category === 'pharmacy' || category === 'essentials') {
        if (store.category !== category) return false;
      } else if (category === 'fast_food') {
        if (!/(kfc|chicken inn|galito|burger king|pizza inn|debonairs|big square|fries|burger)/i.test(hay)) return false;
      } else if (category === 'pizza') {
        if (!/pizza/i.test(hay)) return false;
      } else if (category === 'chicken') {
        if (!/(chicken|wings|peri|kfc|galito|kebabish)/i.test(hay)) return false;
      } else if (category === 'burgers') {
        if (!/(burger|whopper|big square|cj)/i.test(hay)) return false;
      } else if (category === 'african') {
        if (!/(swahili|pilau|biryani|nyama|ugali|street kitchen|kenyan|samaki|chapati)/i.test(hay)) return false;
      } else if (category === 'healthy') {
        if (!/(greenspoon|healthy|organic|zucchini|salad|avocado|sourdough|bbrood|plant-based)/i.test(hay)) return false;
      } else if (category === 'coffee') {
        if (!/(java|artcaff|bbrood|coffee|espresso|latte|bakery|croissant|cappuccino)/i.test(hay)) return false;
      } else if (category === 'seafood') {
        if (!/(ocean basket|prawn|fish|calamari|sushi|ramen|noodle|asian|salmon)/i.test(hay)) return false;
      } else if (category === 'drinks') {
        if (!/(oaks|wine|gin|beer|drink|juice|soda|water|coffee|latte|shake|lassi|kombucha|red bull|tea|mocktail)/i.test(hay)) return false;
      } else if (category === 'snacks') {
        if (!/(snack|crisp|pringles|cashew|chocolate|cadbury|trail mix|samosa|hummus|protein bar|cake|ice cream)/i.test(hay)) return false;
      } else if (category === 'toiletries') {
        if (!/(linton|toiletr|body wash|deodorant|toothpaste|soap|shampoo|tissue|detergent|wipes|sanitizer|skin care|oral care)/i.test(hay)) return false;
      }

      if (activeFilters.includes('favorites') && !favoriteSet.has(store.id)) return false;
      if (activeFilters.includes('priceTracked') && !trackedMerchantNames.has(store.name.toLowerCase())) return false;
      if (activeFilters.includes('under30') && store.etaMinutes > 30) return false;
      if (activeFilters.includes('topRated') && store.rating < 4.8) return false;
      if (activeFilters.includes('freeDelivery') && store.deliveryFeeKes > 0) return false;
      const tags = store.dietaryTags.toLowerCase();
      if (activeFilters.includes('vegan') && !tags.includes('vegan')) return false;
      if (activeFilters.includes('halal') && !tags.includes('halal')) return false;
      if (activeFilters.includes('glutenFree') && !tags.includes('gluten-free')) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'eta') return a.etaMinutes - b.etaMinutes;
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'fee') return a.deliveryFeeKes - b.deliveryFeeKes;
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      return b.rating - a.rating;
    });
  }, [stores, category, activeFilters, sortBy, storeSearchMeta, favoriteSet, trackedMerchantNames]);

  const storeById = new Map(stores.map((s) => [s.id, s]));

  return (
    <div className="space-y-9 pb-12">
      {/* Storefront Hero Split */}
      <section className="rounded-3xl border border-[var(--border)] bg-[var(--card)] shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[var(--accent)] tracking-wide">
                  {stores.length} Nairobi Merchants · {menuItems.length} Items · Live Price Comparison
                </p>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] cursor-pointer">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="sr-only">Delivery Neighborhood</span>
                  <select
                    value={neighborhood}
                    onChange={(e) => onChangeNeighborhood(e.target.value)}
                    className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
                  >
                    {NAIROBI_ZONES.map((zone) => (
                      <option key={zone} value={zone}>
                        Deliver to: {zone}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[var(--text)] leading-[1.08]">
                Order smarter across kitchens, organic grocers, and essentials.
              </h1>
            </div>

            {/* Natural Language Search Bar + Voice Input */}
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query);
                }}
                className="flex items-center gap-2 p-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] transition-shadow duration-200 focus-within:ring-2 focus-within:ring-[var(--accent)] focus-within:border-transparent"
              >
                <Search className="w-4 h-4 text-[var(--muted)] ml-2.5 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Ask e.g. "spicy chicken under 1200 KES in 25 mins"'
                  className="flex-1 min-w-0 bg-transparent py-2 px-1 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      onClearSearch();
                      setSearchMeta(null);
                    }}
                    aria-label="Clear search query"
                    className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleMic}
                  aria-label={recording ? 'Stop voice search' : 'Start voice search'}
                  title={recording ? 'Stop recording' : 'Voice search (Gemini Transcribe)'}
                  className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    recording
                      ? 'bg-red-500 text-white'
                      : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="submit"
                  disabled={searching || transcribing}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {transcribing ? 'Listening...' : searching ? 'Searching...' : 'Search'}
                </button>
              </form>

              {searchError && (
                <p className="text-xs text-red-500 font-medium">{searchError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={onOpenVoiceOrder}
                  className="px-3 py-1.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20 text-[var(--accent)] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Voice Order</span>
                </button>
                <span className="text-[var(--muted)]">Try:</span>
                {SAMPLE_QUERIES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void runSearch(sample)}
                    className="px-2.5 py-1 rounded-md bg-[var(--surface)] hover:bg-[var(--border)] text-[var(--text)] transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[250px] lg:min-h-full">
            <img
              src="/src/assets/images/hero_kula_feast_1796029533100.jpg"
              alt="Fresh groceries, peri-peri chicken, and saffron rice spread"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute top-4 right-4 animate-float-slow rounded-2xl bg-white/95 text-zinc-900 px-3.5 py-2 shadow-lg border border-black/5 flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[#EA580C] shrink-0" />
              <div className="text-[11px] leading-tight">
                <p className="font-bold">Live Price Beat</p>
                <p className="text-zinc-600 tabular-nums">Save up to 24% per basket</p>
              </div>
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-6">
              <div className="w-full flex items-center justify-between gap-4 text-white">
                <div className="text-xs">
                  <p className="font-semibold text-sm">Real-Time Basket Savings</p>
                  <p className="text-white/80">
                    Compare Greenspoon, Carrefour, Naivas, Quickmart &amp; Cleanshelf
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateCompare}
                  className="px-3.5 py-2 rounded-xl bg-white text-zinc-900 text-xs font-bold hover:bg-zinc-100 transition-transform active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Compare Prices
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Uber Eats-Style Visual Category Rail */}
      {!searchActive && (
        <section aria-label="Browse categories" className="space-y-3">
          <div className="flex items-center gap-3 overflow-x-auto slim-scroll py-2.5 px-1">
            {UBER_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="group flex flex-col items-center gap-2 min-w-[76px] shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl py-1"
                >
                  <span
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center border transition-all duration-300 glovo-spring group-hover:-translate-y-1 group-hover:scale-105 group-active:scale-95 ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent shadow-md scale-105'
                        : `${cat.tone} border-[var(--border)] group-hover:border-[var(--accent)]/50`
                    }`}
                  >
                    <Icon className="w-6 h-6" strokeWidth={2} />
                  </span>
                  <span
                    className={`text-xs whitespace-nowrap transition-colors ${
                      active
                        ? 'font-bold text-[var(--text)]'
                        : 'font-medium text-[var(--muted)] group-hover:text-[var(--text)]'
                    }`}
                  >
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Live Price Leaders Strip */}
      {!searchActive && (loading || priceLeaders.length > 0) && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--text)]">
                Today&apos;s Price Leaders
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {loading
                  ? 'Fetching live shelf and combo quotes across Nairobi...'
                  : `Lowest verified shelf and combo prices across ${priceQuotes.length} live quotes`}
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateCompare}
              className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Full Matrix</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy={loading}>
            {loading
              ? [1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="space-y-2 flex-1">
                        <div className="h-3 w-24 rounded-md skeleton-shimmer" />
                        <div className="h-4 w-3/4 rounded-md skeleton-shimmer" />
                      </div>
                      <div className="w-8 h-8 rounded-lg skeleton-shimmer shrink-0" />
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                      <div className="space-y-1.5">
                        <div className="h-4 w-20 rounded-md skeleton-shimmer" />
                        <div className="h-3 w-28 rounded-md skeleton-shimmer" />
                      </div>
                      <div className="h-3 w-14 rounded-md skeleton-shimmer" />
                    </div>
                  </div>
                ))
              : priceLeaders.map((leader) => (
              <button
                key={leader.sku}
                type="button"
                onClick={onNavigateCompare}
                className="text-left p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:-translate-y-0.5 hover:shadow-md hover:border-[var(--accent)]/60 transition-all duration-200 flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs text-[var(--muted)] truncate">
                      {leader.merchantCount} merchants tracked
                    </p>
                    <h3 className="text-sm font-bold text-[var(--text)] mt-0.5 line-clamp-1">
                      {leader.itemName}
                    </h3>
                  </div>
                  <StoreLogoBadge storeName={leader.bestMerchant} size="sm" />
                </div>
                <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  <div>
                    <p className="font-mono tabular-nums text-base font-bold text-[var(--accent)]">
                      KES {leader.bestPrice.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] truncate">
                      Best at {leader.bestMerchant}
                    </p>
                  </div>
                  {leader.savings > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[var(--muted)] shrink-0">
                      Save KES {leader.savings}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search Loading Shimmer State */}
      {searching && (
        <section className="space-y-4" aria-busy="true" aria-label="Searching stores and items">
          <div className="flex items-center justify-between">
            <div className="h-5 w-48 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-24 rounded-md skeleton-shimmer" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden flex flex-col"
              >
                <div className="w-full aspect-[4/3] skeleton-shimmer" />
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-20 rounded-md skeleton-shimmer" />
                    <div className="h-3 w-16 rounded-md skeleton-shimmer" />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl skeleton-shimmer shrink-0" />
                    <div className="h-5 w-2/3 rounded-md skeleton-shimmer" />
                  </div>
                  <div className="h-3 w-4/5 rounded-md skeleton-shimmer" />
                  <div className="pt-3 border-t border-[var(--border)] flex justify-between">
                    <div className="h-3 w-28 rounded-md skeleton-shimmer" />
                    <div className="h-3 w-16 rounded-md skeleton-shimmer" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search Results View (supports Mobile Back button dismissal) */}
      {!searching && searchActive && searchMeta ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onClearSearch();
                  setSearchMeta(null);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--text)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Stores</span>
              </button>
              <div>
                <h2 className="text-xl font-bold">
                  Search Results ({searchMeta.matchedItems.length} dishes ·{' '}
                  {searchMeta.matchedStores.length} stores)
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Engine: {searchMeta.engine}
                </p>
              </div>
            </div>

            {searchMeta.sql && (
              <button
                type="button"
                onClick={() => setShowSql((s) => !s)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Code className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>{showSql ? 'Hide SQL' : 'View Generated SQL'}</span>
              </button>
            )}
          </div>

          {showSql && searchMeta.sql && (
            <pre className="p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-mono overflow-x-auto slim-scroll text-[var(--text)]">
              {searchMeta.sql}
            </pre>
          )}

          {searchMeta.matchedStores.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[var(--muted)]">Matched Stores</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {searchMeta.matchedStores.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onSelectStore(st)}
                    className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-left flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <StoreLogoBadge
                      storeSlug={st.slug}
                      storeName={st.name}
                      category={st.category}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--text)] truncate">{st.name}</p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        {st.etaMinutes} min · {st.rating.toFixed(1)} ★ · {st.locationName}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchMeta.matchedItems.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center space-y-2">
              <p className="font-semibold">No exact menu items matched "{query}".</p>
              <p className="text-sm text-[var(--muted)]">
                Try broadening your price cap or clearing filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {searchMeta.matchedItems.map((item) => {
                const st = storeById.get(item.storeId);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="text-xs text-[var(--muted)] flex items-center gap-2">
                        {st && (
                          <StoreLogoBadge
                            storeSlug={st.slug}
                            storeName={st.name}
                            category={st.category}
                            size="sm"
                          />
                        )}
                        <span>{st?.name || 'Marketplace'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{st?.etaMinutes ?? 22} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.categoryTag}</span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--text)]">{item.name}</h3>
                      <p className="text-sm text-[var(--muted)] line-clamp-2">{item.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                      <span className="font-mono tabular-nums text-base font-semibold text-[var(--text)]">
                        KES {item.priceKes.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => st && onQuickAddItem(item, st)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* Discovery Catalog Section */
        <section className="space-y-6">
          {/* Quick Filter Chips & Sort Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto slim-scroll py-2 px-1">
              {QUICK_FILTERS.map((f) => {
                const active = activeFilters.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFilter(f.id)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)] font-semibold'
                        : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--muted)]/50'
                    }`}
                  >
                    {f.id === 'favorites' && (
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          active ? 'fill-current' : ''
                        }`}
                      />
                    )}
                    <span>{f.label}</span>
                    {f.id === 'favorites' && favoriteStoreIds.length > 0 && (
                      <span className="font-mono tabular-nums text-[11px] opacity-80">
                        ({favoriteStoreIds.length})
                      </span>
                    )}
                  </button>
                );
              })}
              {(category !== 'all' || activeFilters.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setActiveFilters([]);
                  }}
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0 pb-2 lg:pb-0">
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {filteredStores.length} stores
              </span>
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
                <span className="sr-only">Sort stores by</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="eta">Sort: Fastest ETA</option>
                  <option value="rating">Sort: Top Rated</option>
                  <option value="fee">Sort: Lowest Delivery</option>
                </select>
              </label>
            </div>
          </div>

          {/* Editorial 3-Column Store Grid with Shimmer Skeletons */}
          {loading ? (
            <div
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
              aria-busy="true"
              aria-label="Loading Nairobi merchants"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  style={{ animationDelay: `${(n - 1) * 45}ms` }}
                  className="animate-card-in rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden flex flex-col"
                >
                  <div className="relative w-full aspect-[4/3] skeleton-shimmer">
                    <div className="absolute top-3 right-3 w-9 h-9 rounded-full bg-[var(--card)]/70" />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-3 w-20 rounded-md skeleton-shimmer" />
                        <div className="h-3 w-20 rounded-md skeleton-shimmer" />
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl skeleton-shimmer shrink-0" />
                        <div className="h-5 w-3/5 rounded-md skeleton-shimmer" />
                      </div>
                      <div className="h-3 w-4/5 rounded-md skeleton-shimmer" />
                      <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
                    </div>
                    <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                      <div className="h-3 w-28 rounded-md skeleton-shimmer" />
                      <div className="h-3 w-20 rounded-md skeleton-shimmer" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredStores.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center space-y-3">
              <p className="font-semibold">No stores match those active filters.</p>
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setActiveFilters([]);
                }}
                className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStores.map((store, idx) => {
                const storeMenuCount = menuItems.filter((m) => m.storeId === store.id).length;
                const isFavorite = favoriteSet.has(store.id);
                const isPriceTracked = trackedMerchantNames.has(store.name.toLowerCase());
                return (
                  <article
                    key={store.id}
                    onClick={() => onSelectStore(store)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectStore(store);
                      }
                    }}
                    style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                    className="group relative animate-card-in rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden hover:-translate-y-1 hover:shadow-lg hover:border-[var(--accent)]/50 transition-all duration-200 cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <div className="relative">
                      <StoreVisual store={store} className="w-full aspect-[4/3]" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteStore(store.id);
                        }}
                        aria-label={isFavorite ? `Remove ${store.name} from favorites` : `Save ${store.name} to favorites`}
                        className={`absolute top-3 right-3 w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition-all duration-200 cursor-pointer ${
                          isFavorite
                            ? 'bg-rose-500 border-rose-400 text-white animate-heart-pop shadow-md'
                            : 'bg-black/45 border-white/20 text-white hover:bg-black/65 hover:scale-105'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                          <span className="uppercase tracking-wider">{store.category}</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text)] font-medium">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {store.rating.toFixed(1)}
                            <span className="text-[var(--muted)] font-normal">
                              ({store.reviewCount.toLocaleString()})
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <StoreLogoBadge
                            storeSlug={store.slug}
                            storeName={store.name}
                            category={store.category}
                            size="md"
                          />
                          <h3 className="text-lg font-bold text-[var(--text)] group-hover:text-[var(--accent)] transition-colors truncate">
                            {store.name}
                          </h3>
                        </div>
                        <p className="text-xs text-[var(--muted)] line-clamp-1">
                          {store.cuisineOrAisle}
                        </p>
                        {store.dealBanner && (
                          <p className="text-xs font-medium text-[var(--accent)] line-clamp-1 pt-0.5">
                            {store.dealBanner}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                        <span>
                          {store.etaMinutes} min ·{' '}
                          {store.deliveryFeeKes === 0
                            ? 'Free delivery'
                            : `KES ${store.deliveryFeeKes} delivery`}
                          {store.branches && store.branches.length > 0
                            ? ` · ${store.branches.length} branches`
                            : ''}
                        </span>
                        <span className={isPriceTracked ? 'text-[var(--accent)] font-medium' : ''}>
                          {isPriceTracked ? `Price-matched · ${storeMenuCount}` : `${storeMenuCount} items`}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
