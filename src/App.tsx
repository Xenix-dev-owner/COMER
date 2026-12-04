import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { ColabModal } from './components/ColabModal';
import { CompareView } from './components/CompareView';
import { ConciergeView } from './components/ConciergeView';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingChatbot } from './components/FloatingChatbot';
import { Header } from './components/Header';
import { IntroSplash } from './components/IntroSplash';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { OrderFeedbackPayload } from './components/OrderFeedbackCard';
import { OrdersView, type TransitStageUpdate } from './components/OrdersView';
import { StoreDetailDrawer } from './components/StoreDetailDrawer';
import { VoiceOrderModal } from './components/VoiceOrderModal';
import { VSCodeExtensionView } from './components/VSCodeExtensionView';
import { WorkspaceBar } from './components/WorkspaceBar';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { persistColabServerUrl, readInitialColabServerUrl } from './lib/pwa';
import { ThemeProvider, useTheme } from './lib/theme';
import type {
  ActiveOrder,
  AddonOption,
  AppTab,
  CartItem,
  ColabStatus,
  MenuItem,
  OrderFeedback,
  OrderHistoryItem,
  PriceHistoryPoint,
  PriceQuote,
  SavedBasket,
  Store,
} from './types/kula';

const CATALOG_CACHE_KEY = 'comer_catalog_cache';
const CART_STORAGE_KEY = 'kula2_cart_items';
const NEIGHBORHOOD_STORAGE_KEY = 'comer_neighborhood';
const DELIVERY_NOTE_STORAGE_KEY = 'comer_delivery_note';
const FAVORITES_STORAGE_KEY = 'comer_favorite_stores';
const ACTIVE_ORDER_STORAGE_KEY = 'comer_active_order_cache';
const ORDER_HISTORY_STORAGE_KEY = 'comer_order_history_cache';
const DEMO_USER_STORAGE_KEY = 'comer_demo_user_session';
const DEMO_SAVED_BASKETS_KEY = 'comer_demo_saved_baskets';

interface DemoUserSession {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: true;
  isDemo: true;
}

function readInitialDemoUser(): DemoUserSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DEMO_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DemoUserSession;
    if (!parsed || !parsed.isDemo || !parsed.uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function buildDemoSeedOrders(currentNeighborhood: string): OrderHistoryItem[] {
  const now = new Date();
  const makeIsoMonthsAgo = (monthsAgo: number, dayOffset: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, Math.max(2, Math.min(26, 12 + dayOffset)), 13, 15, 0);
    return d.toISOString();
  };

  return [
    {
      orderCode: 'COMER-94821',
      storeId: 1,
      storeName: 'Mama Rocks Gourmet Burgers',
      neighborhood: currentNeighborhood,
      courierName: 'Samuel K. · COMER Express Courier',
      itemCount: 2,
      itemsSummary: '1x Mango Masai Burger, 1x Sweet Potato Fries',
      totalKes: 1940,
      fulfillmentType: 'delivery',
      paymentMethod: 'mpesa',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(0, -3),
      updatedAt: makeIsoMonthsAgo(0, -3),
    },
    {
      orderCode: 'COMER-91407',
      storeId: 3,
      storeName: 'Carrefour Kilimani',
      neighborhood: currentNeighborhood,
      courierName: 'Faith W. · COMER Express Courier',
      itemCount: 4,
      itemsSummary: '2x Brookside Milk 1L, 1x Festive White Bread, 1x Raha Maize Flour 2kg',
      totalKes: 2890,
      fulfillmentType: 'delivery',
      paymentMethod: 'mpesa',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(1, 2),
      updatedAt: makeIsoMonthsAgo(1, 2),
      feedback: {
        orderCode: 'COMER-91407',
        rating: 5,
        sentiment: 'positive',
        comment: 'Fresh milk and super fast courier drop-off.',
        createdAt: makeIsoMonthsAgo(1, 2),
        updatedAt: makeIsoMonthsAgo(1, 2),
      },
    },
    {
      orderCode: 'COMER-88214',
      storeId: 2,
      storeName: 'Artcaffé Bakery & Coffee',
      neighborhood: currentNeighborhood,
      courierName: 'Brian M. · COMER Express Courier',
      itemCount: 3,
      itemsSummary: '2x Kenyan AA Flat White, 1x Almond Croissant',
      totalKes: 1620,
      fulfillmentType: 'delivery',
      paymentMethod: 'card',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(2, -1),
      updatedAt: makeIsoMonthsAgo(2, -1),
      feedback: {
        orderCode: 'COMER-88214',
        rating: 5,
        sentiment: 'positive',
        comment: 'Coffee arrived piping hot.',
        createdAt: makeIsoMonthsAgo(2, -1),
        updatedAt: makeIsoMonthsAgo(2, -1),
      },
    },
    {
      orderCode: 'COMER-84109',
      storeId: 4,
      storeName: 'Naivas Westlands',
      neighborhood: currentNeighborhood,
      courierName: 'Samuel K. · COMER Express Courier',
      itemCount: 5,
      itemsSummary: '1x Daawat Basmati Rice 2kg, 2x Elianto Cooking Oil 1L, 2x Dormans Roast Coffee',
      totalKes: 3450,
      fulfillmentType: 'delivery',
      paymentMethod: 'mpesa',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(3, 4),
      updatedAt: makeIsoMonthsAgo(3, 4),
    },
    {
      orderCode: 'COMER-79305',
      storeId: 5,
      storeName: "CJ's Kilimani",
      neighborhood: currentNeighborhood,
      courierName: 'Faith W. · COMER Express Courier',
      itemCount: 2,
      itemsSummary: '1x Grilled Peri-Peri Half Chicken, 1x Passion Mint Cooler',
      totalKes: 2150,
      fulfillmentType: 'delivery',
      paymentMethod: 'mpesa',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(4, -2),
      updatedAt: makeIsoMonthsAgo(4, -2),
    },
    {
      orderCode: 'COMER-74512',
      storeId: 6,
      storeName: 'Zucchini Greengrocers',
      neighborhood: currentNeighborhood,
      courierName: 'Brian M. · COMER Express Courier',
      itemCount: 4,
      itemsSummary: '2x Hass Avocados (4pk), 1x Organic Baby Spinach, 1x Sweet Red Capsicums',
      totalKes: 1380,
      fulfillmentType: 'pickup',
      paymentMethod: 'mpesa',
      status: 'delivered',
      stageLabel: 'Delivered',
      progress: 100,
      etaMinutes: 0,
      createdAt: makeIsoMonthsAgo(5, 1),
      updatedAt: makeIsoMonthsAgo(5, 1),
    },
  ];
}

function readInitialDemoSavedBaskets(demoUid: string): SavedBasket[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_SAVED_BASKETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
  }
  return [
    {
      id: 'demo-basket-weekly',
      userId: demoUid,
      title: 'Weekly Nairobi Essentials',
      skus: ['brookside-milk-1l', 'festive-white-bread', 'raha-maize-flour-2kg'],
      preferredMerchant: 'Naivas Westlands',
    },
    {
      id: 'demo-basket-friday',
      userId: demoUid,
      title: 'Friday Grill & Soda Night',
      skus: ['coca-cola-2l', 'lays-salted-150g'],
      preferredMerchant: 'Carrefour Kilimani',
    },
  ];
}

function parseFirestoreTimestamp(val: unknown): string {
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function sanitizeOrderCode(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 32);
  return cleaned.length >= 3 ? cleaned : `COMER-${Math.floor(10000 + Math.random() * 90000)}`;
}

function serializeOrderItemsForFirestore(items: CartItem[]) {
  return items.slice(0, 25).map((item, idx) => {
    const addonsSum = item.selectedAddons.reduce((sum, a) => sum + a.priceKes, 0);
    const addonSuffix =
      item.selectedAddons.length > 0
        ? ` (+${item.selectedAddons.map((a) => a.name).join(', ')})`
        : '';
    const displayName = `${item.name}${addonSuffix}`.trim().slice(0, 120) || 'COMER Item';
    const entry: Record<string, string | number> = {
      cartKey: (item.cartKey || `item-${idx + 1}`).slice(0, 120),
      menuItemId: Math.max(1, Math.round(Number(item.menuItemId) || idx + 1)),
      storeId: Math.max(1, Math.round(Number(item.storeId) || 1)),
      storeName: (item.storeName || 'COMER Merchant').slice(0, 100),
      name: displayName,
      unitPriceKes: Math.max(0, Math.min(200000, Math.round(item.unitPriceKes + addonsSum))),
      quantity: Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1))),
    };
    if (item.spiceLevel && item.spiceLevel.trim()) {
      entry.spiceLevel = item.spiceLevel.trim().slice(0, 40);
    }
    return entry;
  });
}

function parseSerializedOrderItems(
  raw: unknown,
  fallbackStoreId = 1,
  fallbackStoreName = 'COMER Merchant'
): CartItem[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((it, idx) => ({
      cartKey: String(it.cartKey || `item-${idx + 1}`),
      menuItemId: Math.max(1, Number(it.menuItemId || idx + 1)),
      storeId: Math.max(1, Number(it.storeId || fallbackStoreId)),
      storeName: String(it.storeName || fallbackStoreName),
      name: String(it.name || 'Item'),
      unitPriceKes: Math.max(0, Number(it.unitPriceKes || 0)),
      quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
      spiceLevel: typeof it.spiceLevel === 'string' ? it.spiceLevel : undefined,
      selectedAddons: Array.isArray(it.selectedAddons)
        ? (it.selectedAddons as AddonOption[])
        : [],
    }));
}

function readInitialActiveOrder(): ActiveOrder | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveOrder;
    if (!parsed || typeof parsed.orderCode !== 'string' || parsed.status === 'delivered') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readInitialOrderHistory(): OrderHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ORDER_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readInitialCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readInitialString(key: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readInitialFavorites(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

function KulaAppShell() {
  const { mode } = useTheme();
  const modeRef = useRef(mode);
  const userProfileReadyRef = useRef(false);
  modeRef.current = mode;
  const [activeTab, setActiveTab] = useState<AppTab>('discover');

  // Catalog state
  const [stores, setStores] = useState<Store[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [priceQuotes, setPriceQuotes] = useState<PriceQuote[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryPoint[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Overlays & Back-button state
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [searchActive, setSearchActive] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [colabModalOpen, setColabModalOpen] = useState(false);
  const [voiceOrderOpen, setVoiceOrderOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(null);
  const [firstPageAuthMode, setFirstPageAuthMode] = useState<AuthModalMode>('login');
  const [guestMode, setGuestMode] = useState(false);
  const [verifBannerDismissed, setVerifBannerDismissed] = useState(false);
  const [verifSending, setVerifSending] = useState(false);
  const [verifChecking, setVerifChecking] = useState(false);
  const [verifSentToast, setVerifSentToast] = useState(false);
  const [verifMessage, setVerifMessage] = useState('');
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);

  // Personalization state (Delivery Neighborhood, Favorites & Note)
  const [neighborhood, setNeighborhood] = useState(() =>
    readInitialString(NEIGHBORHOOD_STORAGE_KEY, 'Kilimani')
  );
  const [deliveryNote, setDeliveryNote] = useState(() =>
    readInitialString(DELIVERY_NOTE_STORAGE_KEY, '')
  );
  const deliveryNoteRef = useRef(deliveryNote);
  deliveryNoteRef.current = deliveryNote;
  const [favoriteStoreIds, setFavoriteStoreIds] = useState<number[]>(readInitialFavorites);

  // Cart & Orders
  const [cartItems, setCartItems] = useState<CartItem[]>(readInitialCart);
  const [activeOrder, setActiveOrder] = useState<ActiveOrder | null>(readInitialActiveOrder);
  const activeOrderRef = useRef(activeOrder);
  activeOrderRef.current = activeOrder;
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>(readInitialOrderHistory);
  const [feedbackByOrderCode, setFeedbackByOrderCode] = useState<Record<string, OrderFeedback>>({});

  const orderHistoryWithFeedback = useMemo(
    () =>
      orderHistory.map((ord) => {
        const fsFeedback = feedbackByOrderCode[ord.orderCode];
        if (!fsFeedback && !ord.feedback) return ord;
        return {
          ...ord,
          feedback: fsFeedback || ord.feedback,
        };
      }),
    [orderHistory, feedbackByOrderCode]
  );

  // Colab Tunnel state
  const [colab, setColab] = useState<ColabStatus>(() => ({
    url: readInitialColabServerUrl(),
    connected: false,
    models: [],
  }));

  // Firebase Auth, Demo Session & Firestore state
  const [user, setUser] = useState<User | null>(null);
  const [demoUser, setDemoUser] = useState<DemoUserSession | null>(readInitialDemoUser);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [introSplashKey, setIntroSplashKey] = useState(0);
  const [introSplashSubtitle, setIntroSplashSubtitle] = useState<string | null>(null);
  const authTransitionRef = useRef<{ settled: boolean; uid: string | null }>({
    settled: false,
    uid: null,
  });
  const [rewardsPoints, setRewardsPoints] = useState(120);
  const [savedBaskets, setSavedBaskets] = useState<SavedBasket[]>(() => {
    const existingDemo = readInitialDemoUser();
    return existingDemo ? readInitialDemoSavedBaskets(existingDemo.uid) : [];
  });

  const isFirebaseVerified = Boolean(user && emailVerifiedState);
  const isDemoSignedIn = Boolean(!user && demoUser);
  const isSignedIn = isFirebaseVerified || isDemoSignedIn;
  const effectiveUser = user
    ? {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        emailVerified: emailVerifiedState,
      }
    : demoUser
      ? {
          uid: demoUser.uid,
          displayName: demoUser.displayName,
          email: demoUser.email,
          emailVerified: true,
        }
      : null;

  const testAndConnectColab = useCallback(async (rawUrl: string) => {
    const clean = rawUrl.trim();
    if (!clean) {
      return { ok: false, error: 'Please enter a valid https://...trycloudflare.com URL.' };
    }
    try {
      const res = await fetch('/api/colab/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ colabUrl: clean }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        persistColabServerUrl(data.origin || clean);
        setColab({
          url: data.origin || clean,
          connected: true,
          models: data.models || ['qwen3:8b'],
          lastCheckedAt: new Date().toISOString(),
        });
        return { ok: true, pingReply: data.pingReply };
      }
      setColab((prev) => ({
        ...prev,
        url: clean,
        connected: false,
        error: data.error,
      }));
      return { ok: false, error: data.error || 'Connection failed.' };
    } catch {
      return { ok: false, error: 'Network error testing Colab tunnel.' };
    }
  }, []);

  // Auto-connect Colab on boot if ?server= or saved URL exists
  useEffect(() => {
    const initialUrl = readInitialColabServerUrl();
    if (initialUrl) {
      void testAndConnectColab(initialUrl);
    }
  }, [testAndConnectColab]);

  // Persist cart & local order fallback cache across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore storage quota errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      if (activeOrder && activeOrder.status !== 'delivered') {
        window.localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(activeOrder));
      } else {
        window.localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [activeOrder]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(orderHistory.slice(0, 30)));
    } catch {
      // ignore storage quota errors
    }
  }, [orderHistory]);

  // Load catalog with offline localStorage fallback
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/catalog');
        if (!res.ok) throw new Error('Catalog fetch failed');
        const data = await res.json();
        if (!active) return;
        setStores(data.stores || []);
        setMenuItems(data.menuItems || []);
        setPriceQuotes(data.priceQuotes || []);
        setPriceHistory(data.priceHistory || []);
        try {
          window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(data));
        } catch {
          // ignore quota
        }
      } catch {
        try {
          const cached = window.localStorage.getItem(CATALOG_CACHE_KEY);
          if (cached && active) {
            const parsed = JSON.parse(cached);
            setStores(parsed.stores || []);
            setMenuItems(parsed.menuItems || []);
            setPriceQuotes(parsed.priceQuotes || []);
            setPriceHistory(parsed.priceHistory || []);
          }
        } catch {
          // ignore cache error
        }
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const scrollToPageTop = useCallback(() => {
    if (typeof window === 'undefined') return;
    const resetScroll = () => {
      const htmlEl = document.documentElement;
      const prevBehavior = htmlEl.style.scrollBehavior;
      htmlEl.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      htmlEl.scrollTop = 0;
      document.body.scrollTop = 0;
      if (document.scrollingElement) {
        document.scrollingElement.scrollTop = 0;
      }
      const rootEl = document.getElementById('root');
      if (rootEl) rootEl.scrollTop = 0;
      const mainEl = document.querySelector('main');
      if (mainEl) mainEl.scrollTop = 0;
      htmlEl.style.scrollBehavior = prevBehavior;
    };

    resetScroll();
    window.requestAnimationFrame(() => {
      resetScroll();
    });
  }, []);

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      setActiveTab(tab);
      scrollToPageTop();
    },
    [scrollToPageTop]
  );

  // Reset scroll position synchronously and after paint whenever switching tabs
  useLayoutEffect(() => {
    scrollToPageTop();
  }, [activeTab, scrollToPageTop]);

  // Persist neighborhood, deliveryNote, and favorite stores
  useEffect(() => {
    try {
      window.localStorage.setItem(NEIGHBORHOOD_STORAGE_KEY, neighborhood);
    } catch {
      // ignore storage errors
    }
  }, [neighborhood]);

  useEffect(() => {
    try {
      if (deliveryNote) {
        window.localStorage.setItem(DELIVERY_NOTE_STORAGE_KEY, deliveryNote);
      }
    } catch {
      // ignore storage errors
    }
  }, [deliveryNote]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteStoreIds));
    } catch {
      // ignore storage errors
    }
  }, [favoriteStoreIds]);

  // Prevent double scrollbars when an overlay drawer or modal is open (scrollbar-gutter: stable prevents shift)
  useEffect(() => {
    const hasOverlay = Boolean(
      selectedStore || cartOpen || colabModalOpen || voiceOrderOpen || authModalMode
    );
    document.documentElement.style.overflow = hasOverlay ? 'hidden' : '';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [selectedStore, cartOpen, colabModalOpen, voiceOrderOpen, authModalMode]);

  // Handle mobile/browser Back button for search results & store drawer (PWA Change 4)
  useEffect(() => {
    const onPopState = () => {
      if (selectedStore) {
        setSelectedStore(null);
      } else if (searchActive) {
        setSearchActive(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [selectedStore, searchActive]);

  const handleOpenStore = (store: Store) => {
    window.history.pushState({ kulaDrawer: store.slug }, '');
    setSelectedStore(store);
  };

  const handlePushSearchHistory = () => {
    if (!searchActive) {
      window.history.pushState({ kulaSearch: true }, '');
      setSearchActive(true);
    }
  };

  // Firebase Auth listener + Firestore user profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const prevAuth = authTransitionRef.current;
      const nextUid = nextUser?.uid ?? null;
      if (!prevAuth.settled) {
        authTransitionRef.current = { settled: true, uid: nextUid };
      } else {
        if (!prevAuth.uid && nextUid) {
          const firstName = (nextUser?.displayName || '').trim().split(/\s+/)[0];
          setDemoUser(null);
          try {
            window.sessionStorage.removeItem(DEMO_USER_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          setIntroSplashSubtitle(firstName ? `Welcome, ${firstName}` : 'Welcome to COMER');
          setIntroSplashKey((k) => k + 1);
          setIntroOpen(true);
          setGuestMode(false);
          setAuthModalMode(null);
          scrollToPageTop();
        }
        authTransitionRef.current = { settled: true, uid: nextUid };
      }

      setUser(nextUser);
      setEmailVerifiedState(Boolean(nextUser?.emailVerified));
      setAuthReady(true);

      if (!nextUser) {
        userProfileReadyRef.current = false;
        setVerifSentToast(false);
        setVerifMessage('');
        setVerifBannerDismissed(false);
        return;
      }

      try {
        const idToken = await nextUser.getIdToken();
        await fetch('/api/users/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ displayName: nextUser.displayName || '' }),
        });

        const histRes = await fetch('/api/orders/history', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (histRes.ok) {
          const histData = await histRes.json();
          const rawSqlRows = Array.isArray(histData.orders) ? histData.orders : [];
          const sqlRows: OrderHistoryItem[] = rawSqlRows.map((row: Record<string, unknown>) => {
            const storeId = Number(row.storeId || 1);
            const storeName = String(row.storeName || 'COMER Merchant');
            const parsedItems = parseSerializedOrderItems(row.itemsJson, storeId, storeName);
            const computedSummary =
              typeof row.itemsSummary === 'string' && row.itemsSummary
                ? row.itemsSummary
                : parsedItems
                    .map((it) => `${it.quantity}x ${it.name}`)
                    .join(', ')
                    .slice(0, 240) || undefined;
            const computedCount =
              typeof row.itemCount === 'number'
                ? row.itemCount
                : parsedItems.reduce((sum, it) => sum + it.quantity, 0) || undefined;
            return {
              orderCode: String(row.orderCode || ''),
              storeId,
              storeName,
              itemCount: computedCount,
              itemsSummary: computedSummary,
              items: parsedItems.length > 0 ? parsedItems : undefined,
              totalKes: Number(row.totalKes || 0),
              fulfillmentType: (row.fulfillmentType === 'pickup' ? 'pickup' : 'delivery') as
                | 'delivery'
                | 'pickup',
              paymentMethod: (row.paymentMethod === 'card' ? 'card' : 'mpesa') as 'mpesa' | 'card',
              status: String(row.status || 'confirmed'),
              etaMinutes: typeof row.etaMinutes === 'number' ? row.etaMinutes : undefined,
              createdAt:
                typeof row.createdAt === 'string' && row.createdAt
                  ? row.createdAt
                  : new Date().toISOString(),
            };
          });
          if (sqlRows.length > 0) {
            setOrderHistory((prev) => {
              const map = new Map<string, OrderHistoryItem>();
              for (const row of sqlRows) map.set(row.orderCode, row);
              for (const row of prev) {
                const existing = map.get(row.orderCode);
                map.set(
                  row.orderCode,
                  existing
                    ? {
                        ...existing,
                        ...row,
                        items: row.items || existing.items,
                        feedback: row.feedback || existing.feedback,
                      }
                    : row
                );
              }
              return Array.from(map.values()).sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt)
              );
            });
          }
        }
      } catch (err) {
        console.warn('Backend user sync skipped:', err);
      }

      if (!nextUser.emailVerified) {
        userProfileReadyRef.current = false;
        setSavedBaskets([]);
        return;
      }

      const userRef = doc(db, 'users', nextUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const profileDoc: Record<string, unknown> = {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || '').slice(0, 100),
            themePreference: modeRef.current,
            rewardsPoints: 120,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (deliveryNoteRef.current.trim()) {
            profileDoc.deliveryNote = deliveryNoteRef.current.trim().slice(0, 240);
          }
          await setDoc(userRef, profileDoc);
          setRewardsPoints(120);
        } else {
          const data = snap.data();
          if (typeof data.rewardsPoints === 'number') {
            setRewardsPoints(data.rewardsPoints);
          }
        }
        userProfileReadyRef.current = true;
      } catch (err) {
        console.warn('Firestore user profile sync skipped:', err);
      }
    });
    return () => unsub();
  }, []);

  // Sync themePreference to Firestore when verified user changes theme while signed in
  useEffect(() => {
    if (!authReady || !user || !emailVerifiedState || !userProfileReadyRef.current) return;
    const userRef = doc(db, 'users', user.uid);
    updateDoc(userRef, {
      themePreference: mode,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Theme sync skipped:', err);
    });
  }, [authReady, user, emailVerifiedState, mode]);

  // Firestore real-time listener for savedBaskets (only when authenticated & verified)
  useEffect(() => {
    if (!authReady || !user || !emailVerifiedState) return;
    const basketsPath = `users/${user.uid}/savedBaskets`;
    const q = query(collection(db, basketsPath), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: SavedBasket[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || user.uid),
            title: String(data.title || 'Saved Basket'),
            skus: Array.isArray(data.skus) ? data.skus : [],
            preferredMerchant: data.preferredMerchant ? String(data.preferredMerchant) : undefined,
          };
        });
        setSavedBaskets(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, basketsPath);
      }
    );
    return () => unsub();
  }, [authReady, user, emailVerifiedState]);

  // Firestore real-time listener for activeOrders transit tracking
  useEffect(() => {
    if (!authReady || !user || !emailVerifiedState) return;
    const activeOrdersPath = `users/${user.uid}/activeOrders`;
    const q = query(collection(db, activeOrdersPath), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const activeDocs: ActiveOrder[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const rawItems = Array.isArray(data.items) ? data.items : [];
            const mappedItems: CartItem[] = rawItems.map((it: Record<string, unknown>, idx: number) => ({
              cartKey: String(it.cartKey || `item-${idx + 1}`),
              menuItemId: Number(it.menuItemId || idx + 1),
              storeId: Number(it.storeId || data.storeId || 1),
              storeName: String(it.storeName || data.storeName || 'COMER Merchant'),
              name: String(it.name || 'Item'),
              unitPriceKes: Number(it.unitPriceKes || 0),
              quantity: Number(it.quantity || 1),
              spiceLevel: typeof it.spiceLevel === 'string' ? it.spiceLevel : undefined,
              selectedAddons: [],
            }));
            return {
              orderCode: String(data.orderCode || d.id),
              userId: String(data.userId || user.uid),
              storeId: Number(data.storeId || 1),
              storeName: String(data.storeName || 'COMER Merchant'),
              neighborhood: String(data.neighborhood || 'Kilimani'),
              courierName: String(data.courierName || 'Samuel K. · COMER Express Courier'),
              items: mappedItems,
              subtotalKes: Number(data.subtotalKes || 0),
              deliveryFeeKes: Number(data.deliveryFeeKes || 0),
              discountKes: Number(data.discountKes || 0),
              tipKes: Number(data.tipKes || 0),
              totalKes: Number(data.totalKes || 0),
              fulfillmentType: (data.fulfillmentType === 'pickup' ? 'pickup' : 'delivery') as 'delivery' | 'pickup',
              paymentMethod: (data.paymentMethod === 'card' ? 'card' : 'mpesa') as 'mpesa' | 'card',
              status: String(data.status || 'confirmed'),
              stageLabel: String(data.stageLabel || 'Order Confirmed'),
              liveStep: Number(data.liveStep ?? 0),
              progress: Number(data.progress ?? 15),
              etaMinutes: Number(data.etaMinutes ?? 22),
              distanceRemainingKm: Number(data.distanceRemainingKm ?? 3.2),
              createdAt: parseFirestoreTimestamp(data.createdAt),
              updatedAt: parseFirestoreTimestamp(data.updatedAt),
            };
          })
          .filter((o) => o.status !== 'delivered')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        setActiveOrder(activeDocs[0] || null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, activeOrdersPath);
      }
    );
    return () => unsub();
  }, [authReady, user, emailVerifiedState]);

  // Firestore real-time listener for orderHistory
  useEffect(() => {
    if (!authReady || !user || !emailVerifiedState) return;
    const orderHistoryPath = `users/${user.uid}/orderHistory`;
    const q = query(collection(db, orderHistoryPath), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const fsOrders: OrderHistoryItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const storeId = Number(data.storeId || 1);
          const storeName = String(data.storeName || 'COMER Merchant');
          const parsedItems = parseSerializedOrderItems(data.items, storeId, storeName);
          return {
            orderCode: String(data.orderCode || d.id),
            storeId,
            storeName,
            neighborhood: typeof data.neighborhood === 'string' ? data.neighborhood : undefined,
            courierName: typeof data.courierName === 'string' ? data.courierName : undefined,
            itemCount: typeof data.itemCount === 'number' ? data.itemCount : undefined,
            itemsSummary: typeof data.itemsSummary === 'string' ? data.itemsSummary : undefined,
            items: parsedItems.length > 0 ? parsedItems : undefined,
            totalKes: Number(data.totalKes || 0),
            fulfillmentType: (data.fulfillmentType === 'pickup' ? 'pickup' : 'delivery') as 'delivery' | 'pickup',
            paymentMethod: (data.paymentMethod === 'card' ? 'card' : 'mpesa') as 'mpesa' | 'card',
            status: String(data.status || 'confirmed'),
            stageLabel: typeof data.stageLabel === 'string' ? data.stageLabel : undefined,
            progress: typeof data.progress === 'number' ? data.progress : undefined,
            etaMinutes: typeof data.etaMinutes === 'number' ? data.etaMinutes : undefined,
            createdAt: parseFirestoreTimestamp(data.createdAt),
            updatedAt: parseFirestoreTimestamp(data.updatedAt),
          };
        });
        setOrderHistory((prev) => {
          const merged = new Map<string, OrderHistoryItem>();
          for (const item of prev) merged.set(item.orderCode, item);
          for (const item of fsOrders) {
            const existing = merged.get(item.orderCode);
            merged.set(
              item.orderCode,
              existing
                ? {
                    ...existing,
                    ...item,
                    items: item.items || existing.items,
                    feedback: existing.feedback,
                  }
                : item
            );
          }
          return Array.from(merged.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, orderHistoryPath);
      }
    );
    return () => unsub();
  }, [authReady, user, emailVerifiedState]);

  // Firestore real-time listener for post-delivery orderFeedback
  useEffect(() => {
    if (!authReady || !user || !emailVerifiedState) return;
    const feedbackPath = `users/${user.uid}/orderFeedback`;
    const q = query(collection(db, feedbackPath), where('userId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const nextMap: Record<string, OrderFeedback> = {};
        for (const d of snapshot.docs) {
          const data = d.data();
          const code = String(data.orderCode || d.id);
          const rawSentiment = String(data.sentiment || 'neutral');
          const sentiment: OrderFeedback['sentiment'] =
            rawSentiment === 'positive' || rawSentiment === 'negative'
              ? rawSentiment
              : 'neutral';
          nextMap[code] = {
            orderCode: code,
            rating: Math.max(1, Math.min(5, Number(data.rating || 5))),
            sentiment,
            comment: typeof data.comment === 'string' ? data.comment : '',
            createdAt: parseFirestoreTimestamp(data.createdAt),
            updatedAt: parseFirestoreTimestamp(data.updatedAt),
          };
        }
        setFeedbackByOrderCode(nextMap);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, feedbackPath);
      }
    );
    return () => unsub();
  }, [authReady, user, emailVerifiedState]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoSignIn = useCallback(
    (info?: { displayName?: string; email?: string }) => {
      const cleanName = (info?.displayName || '').trim() || 'Wanjiku Kamau';
      const cleanEmail = (info?.email || '').trim() || 'demo@comer.co.ke';
      const session: DemoUserSession = {
        uid: 'demo-comer-user',
        displayName: cleanName,
        email: cleanEmail,
        emailVerified: true,
        isDemo: true,
      };
      setDemoUser(session);
      try {
        window.sessionStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(session));
      } catch {
        // ignore storage errors
      }

      setOrderHistory((prev) =>
        prev.length > 0 ? prev : buildDemoSeedOrders(neighborhood || 'Kilimani')
      );
      setSavedBaskets((prev) =>
        prev.length > 0 ? prev : readInitialDemoSavedBaskets(session.uid)
      );
      setRewardsPoints((prev) => (prev < 240 ? 240 : prev));
      setGuestMode(false);
      setAuthModalMode(null);

      const firstName = cleanName.split(/\s+/)[0];
      setIntroSplashSubtitle(firstName ? `Welcome, ${firstName}` : 'Welcome to COMER');
      setIntroSplashKey((k) => k + 1);
      setIntroOpen(true);
      scrollToPageTop();
    },
    [neighborhood, scrollToPageTop]
  );

  const handleIntroComplete = useCallback(() => {
    setIntroOpen(false);
  }, []);

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setVerifSending(true);
    setVerifMessage('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifSentToast(true);
      setVerifMessage('Verification email sent — check your inbox and spam folder.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('too-many-requests')) {
        setVerifMessage('Please wait a minute before requesting another verification email.');
      } else {
        setVerifMessage('Could not send verification email right now. Try again shortly.');
      }
    } finally {
      setVerifSending(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setVerifChecking(true);
    setVerifMessage('');
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (auth.currentUser.emailVerified) {
        await ensureUserProfileExists(auth.currentUser);
        setEmailVerifiedState(true);
        setVerifBannerDismissed(true);
      } else {
        setVerifMessage('Not verified yet — click the link in your email inbox, then check again.');
      }
    } catch {
      setVerifMessage('Unable to refresh verification status right now.');
    } finally {
      setVerifChecking(false);
    }
  };

  const handleSignOut = async () => {
    setDemoUser(null);
    try {
      window.sessionStorage.removeItem(DEMO_USER_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    await signOut(auth).catch(() => undefined);
    setActiveOrder(null);
    setOrderHistory([]);
    setFeedbackByOrderCode({});
    setSavedBaskets([]);
    setIntroOpen(false);
    setGuestMode(false);
    setAuthModalMode(null);
    setFirstPageAuthMode('login');
  };

  const handleToggleFavoriteStore = (storeId: number) => {
    setFavoriteStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  };

  const handleSaveBasket = async (
    title: string,
    skus: string[],
    preferredMerchant: string
  ) => {
    if (isDemoSignedIn && demoUser) {
      const newBasket: SavedBasket = {
        id: `demo-basket-${Date.now()}`,
        userId: demoUser.uid,
        title: title.slice(0, 80),
        skus: skus.slice(0, 25),
        preferredMerchant: preferredMerchant.slice(0, 80),
      };
      setSavedBaskets((prev) => {
        const next = [newBasket, ...prev];
        try {
          window.localStorage.setItem(DEMO_SAVED_BASKETS_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
      return;
    }

    if (!user || !emailVerifiedState) {
      setAuthModalMode('login');
      return;
    }
    const basketsPath = `users/${user.uid}/savedBaskets`;
    try {
      await addDoc(collection(db, basketsPath), {
        userId: user.uid,
        title: title.slice(0, 80),
        skus: skus.slice(0, 25),
        preferredMerchant: preferredMerchant.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, basketsPath);
    }
  };

  const addToCart = (
    item: MenuItem,
    store: Store,
    spiceLevel = 'Standard',
    selectedAddons: AddonOption[] = [],
    quantity = 1
  ) => {
    const addonKey = selectedAddons
      .map((a) => a.name)
      .sort()
      .join(',');
    const cartKey = `${item.id}::${spiceLevel}::${addonKey}`;
    setCartItems((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + quantity } : c
        );
      }
      return [
        ...prev,
        {
          cartKey,
          menuItemId: item.id,
          storeId: store.id,
          storeName: store.name,
          name: item.name,
          unitPriceKes: item.priceKes,
          quantity,
          spiceLevel,
          selectedAddons,
        },
      ];
    });
  };

  const handleVoiceAddItems = (
    entries: Array<{ menuItem: MenuItem; store: Store; quantity: number }>,
    openCartAfter: boolean
  ) => {
    for (const entry of entries) {
      addToCart(entry.menuItem, entry.store, 'Standard', [], entry.quantity);
    }
    if (openCartAfter) {
      setCartOpen(true);
    }
  };

  const addStoreComparisonItemsToCart = (merchantName: string, skus: string[]) => {
    const matchedStore =
      stores.find((s) => s.name.toLowerCase() === merchantName.toLowerCase()) ||
      stores.find((s) => s.name.toLowerCase().includes(merchantName.split(' ')[0].toLowerCase())) ||
      stores[0];
    if (!matchedStore) return;

    for (const sku of skus) {
      const quote = priceQuotes.find(
        (q) => q.merchantName === merchantName && q.canonicalSku === sku
      );
      if (!quote) continue;
      const syntheticItem: MenuItem = {
        id: quote.id + 100000,
        storeId: matchedStore.id,
        canonicalSku: quote.canonicalSku,
        name: `${quote.itemName} (${merchantName})`,
        description: `${quote.unitSize} price-matched item`,
        priceKes: quote.priceKes,
        unitLabel: quote.unitSize,
        categoryTag: quote.categoryGroup,
        dietaryTags: '',
        spiceOptions: 'Standard',
        addonsJson: '[]',
        calories: 0,
        isAvailable: true,
      };
      addToCart(syntheticItem, { ...matchedStore, name: merchantName });
    }
    setCartOpen(true);
  };

  const updateCartQty = (cartKey: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const ensureUserProfileExists = async (currentUser: User) => {
    if (userProfileReadyRef.current) return;
    const userPath = `users/${currentUser.uid}`;
    const userRef = doc(db, 'users', currentUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const profileDoc: Record<string, unknown> = {
          uid: currentUser.uid,
          displayName: (currentUser.displayName || '').slice(0, 100),
          themePreference: modeRef.current,
          rewardsPoints: 120,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (deliveryNoteRef.current.trim()) {
          profileDoc.deliveryNote = deliveryNoteRef.current.trim().slice(0, 240);
        }
        await setDoc(userRef, profileDoc);
      }
      userProfileReadyRef.current = true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  };

  const handlePlaceOrder = async (checkout: {
    fulfillmentType: 'delivery' | 'pickup';
    paymentMethod: 'mpesa' | 'card';
    promoCode: string;
    tipKes: number;
    subtotalKes: number;
    deliveryFeeKes: number;
    discountKes: number;
    totalKes: number;
  }) => {
    const firstItem = cartItems[0];
    if (!firstItem) return;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (user) {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    }

    let ord: { orderCode?: string } | undefined;
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          storeId: firstItem.storeId,
          storeName: firstItem.storeName,
          items: cartItems,
          ...checkout,
          etaMinutes: 22,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        ord = data.order;
      }
    } catch {
      // Proceed with local/Firestore order tracking cleanly
    }
    const orderCode = sanitizeOrderCode(
      ord?.orderCode || `COMER-${Math.floor(10000 + Math.random() * 90000)}`
    );
    const cleanStoreId = Math.max(1, Math.round(Number(firstItem.storeId) || 1));
    const cleanStoreName = (firstItem.storeName || 'COMER Merchant').slice(0, 100);
    const cleanNeighborhood = (neighborhood || 'Kilimani').slice(0, 80);
    const courierName =
      checkout.fulfillmentType === 'pickup'
        ? 'Store Pickup Counter'
        : 'Samuel K. · COMER Express Courier';
    const initialDistanceKm = checkout.fulfillmentType === 'pickup' ? 0 : 3.2;
    const nowIso = new Date().toISOString();

    const newOrder: ActiveOrder = {
      orderCode,
      userId: user?.uid,
      storeId: cleanStoreId,
      storeName: cleanStoreName,
      neighborhood: cleanNeighborhood,
      courierName,
      items: [...cartItems],
      subtotalKes: Math.max(0, Math.min(500000, Math.round(checkout.subtotalKes))),
      deliveryFeeKes: Math.max(0, Math.min(10000, Math.round(checkout.deliveryFeeKes))),
      discountKes: Math.max(0, Math.min(500000, Math.round(checkout.discountKes))),
      tipKes: Math.max(0, Math.min(20000, Math.round(checkout.tipKes))),
      totalKes: Math.max(0, Math.min(500000, Math.round(checkout.totalKes))),
      fulfillmentType: checkout.fulfillmentType,
      paymentMethod: checkout.paymentMethod,
      status: 'confirmed',
      stageLabel: 'Order Confirmed',
      liveStep: 0,
      progress: 15,
      etaMinutes: 22,
      distanceRemainingKm: initialDistanceKm,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const totalItemCount = Math.max(
      1,
      Math.min(
        200,
        cartItems.reduce((sum, item) => sum + Math.max(1, Math.round(item.quantity)), 0)
      )
    );
    const itemsSummary =
      cartItems
        .map((item) => `${item.quantity}x ${item.name}`)
        .join(', ')
        .slice(0, 240) || cleanStoreName;

    const historyEntry: OrderHistoryItem = {
      orderCode,
      storeId: cleanStoreId,
      storeName: cleanStoreName,
      neighborhood: cleanNeighborhood,
      courierName,
      itemCount: totalItemCount,
      itemsSummary,
      items: [...cartItems],
      totalKes: newOrder.totalKes,
      fulfillmentType: newOrder.fulfillmentType,
      paymentMethod: newOrder.paymentMethod,
      status: 'confirmed',
      stageLabel: 'Order Confirmed',
      progress: 15,
      etaMinutes: 22,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setActiveOrder(newOrder);
    setOrderHistory((prev) => [
      historyEntry,
      ...prev.filter((existing) => existing.orderCode !== orderCode),
    ]);

    const earnedPoints = Math.min(500, Math.max(10, Math.floor(checkout.totalKes / 50)));
    if (user && emailVerifiedState) {
      await ensureUserProfileExists(user);

      const serializedItems = serializeOrderItemsForFirestore(cartItems);
      const activeOrderPath = `users/${user.uid}/activeOrders/${orderCode}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'activeOrders', orderCode), {
          orderCode,
          userId: user.uid,
          storeId: cleanStoreId,
          storeName: cleanStoreName,
          neighborhood: cleanNeighborhood,
          courierName,
          items: serializedItems,
          subtotalKes: newOrder.subtotalKes,
          deliveryFeeKes: newOrder.deliveryFeeKes,
          discountKes: newOrder.discountKes,
          tipKes: newOrder.tipKes,
          totalKes: newOrder.totalKes,
          fulfillmentType: newOrder.fulfillmentType,
          paymentMethod: newOrder.paymentMethod,
          status: 'confirmed',
          stageLabel: 'Order Confirmed',
          liveStep: 0,
          progress: 15,
          etaMinutes: 22,
          distanceRemainingKm: initialDistanceKm,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, activeOrderPath);
      }

      const orderHistoryPath = `users/${user.uid}/orderHistory/${orderCode}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'orderHistory', orderCode), {
          orderCode,
          userId: user.uid,
          storeId: cleanStoreId,
          storeName: cleanStoreName,
          neighborhood: cleanNeighborhood,
          courierName,
          itemCount: totalItemCount,
          itemsSummary,
          ...(serializedItems.length >= 1 && serializedItems.length <= 25
            ? { items: serializedItems }
            : {}),
          totalKes: newOrder.totalKes,
          fulfillmentType: newOrder.fulfillmentType,
          paymentMethod: newOrder.paymentMethod,
          status: 'confirmed',
          stageLabel: 'Order Confirmed',
          progress: 15,
          etaMinutes: 22,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, orderHistoryPath);
      }

      const userPath = `users/${user.uid}`;
      try {
        const nextPts = rewardsPoints + earnedPoints;
        await updateDoc(doc(db, 'users', user.uid), {
          rewardsPoints: nextPts,
          updatedAt: serverTimestamp(),
        });
        setRewardsPoints(nextPts);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    } else {
      setRewardsPoints((p) => p + earnedPoints);
    }

    setCartItems([]);
    setCartOpen(false);
    handleSelectTab('orders');
  };

  const handleTransitUpdate = useCallback(
    async (orderCode: string, update: TransitStageUpdate) => {
      const updatedIso = new Date().toISOString();
      setActiveOrder((prev) => {
        if (!prev || prev.orderCode !== orderCode) return prev;
        if ((prev.liveStep ?? 0) >= update.liveStep && (prev.progress ?? 0) >= update.progress) {
          return prev;
        }
        return {
          ...prev,
          status: update.status,
          stageLabel: update.stageLabel,
          liveStep: update.liveStep,
          progress: update.progress,
          etaMinutes: update.etaMinutes,
          distanceRemainingKm: update.distanceRemainingKm,
          updatedAt: updatedIso,
        };
      });

      setOrderHistory((prev) =>
        prev.map((item) =>
          item.orderCode === orderCode && item.status !== 'delivered'
            ? {
                ...item,
                status: update.status,
                stageLabel: update.stageLabel,
                progress: update.progress,
                etaMinutes: update.etaMinutes,
                updatedAt: updatedIso,
              }
            : item
        )
      );

      if (!user || !emailVerifiedState) return;
      if (
        !activeOrderRef.current ||
        activeOrderRef.current.orderCode !== orderCode ||
        activeOrderRef.current.status === 'delivered'
      ) {
        return;
      }

      const activeOrderPath = `users/${user.uid}/activeOrders/${orderCode}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'activeOrders', orderCode), {
          status: update.status,
          stageLabel: update.stageLabel.slice(0, 80),
          liveStep: Math.max(0, Math.min(4, Math.round(update.liveStep))),
          progress: Math.max(0, Math.min(100, update.progress)),
          etaMinutes: Math.max(0, Math.min(180, Math.round(update.etaMinutes))),
          distanceRemainingKm: Math.max(0, Math.min(50, update.distanceRemainingKm)),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, activeOrderPath);
      }

      const orderHistoryPath = `users/${user.uid}/orderHistory/${orderCode}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'orderHistory', orderCode), {
          status: update.status,
          stageLabel: update.stageLabel.slice(0, 80),
          progress: Math.max(0, Math.min(100, update.progress)),
          etaMinutes: Math.max(0, Math.min(180, Math.round(update.etaMinutes))),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, orderHistoryPath);
      }
    },
    [user, emailVerifiedState]
  );

  const handleCompleteActiveOrder = useCallback(
    async (orderCode: string) => {
      const completedIso = new Date().toISOString();
      setActiveOrder((prev) => (prev?.orderCode === orderCode ? null : prev));
      setOrderHistory((prev) =>
        prev.map((item) =>
          item.orderCode === orderCode
            ? {
                ...item,
                status: 'delivered',
                stageLabel: 'Delivered',
                progress: 100,
                etaMinutes: 0,
                updatedAt: completedIso,
              }
            : item
        )
      );

      if (!user || !emailVerifiedState) return;

      const orderHistoryPath = `users/${user.uid}/orderHistory/${orderCode}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'orderHistory', orderCode), {
          status: 'delivered',
          stageLabel: 'Delivered',
          progress: 100,
          etaMinutes: 0,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, orderHistoryPath);
      }

      const activeOrderPath = `users/${user.uid}/activeOrders/${orderCode}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'activeOrders', orderCode));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, activeOrderPath);
      }
    },
    [user, emailVerifiedState]
  );

  const handleQuickReorder = useCallback(
    (ord: OrderHistoryItem): number => {
      const resolveStore = (storeId?: number, storeName?: string): Store =>
        stores.find((s) => (storeId ? s.id === storeId : false)) ||
        stores.find(
          (s) => storeName && s.name.toLowerCase() === storeName.toLowerCase()
        ) ||
        stores.find(
          (s) =>
            storeName &&
            s.name.toLowerCase().includes(storeName.split(' ')[0].toLowerCase())
        ) || {
          id: storeId || ord.storeId || 1,
          slug: 'reorder-store',
          name: storeName || ord.storeName || 'COMER Merchant',
          category: 'restaurant',
          cuisineOrAisle: 'Express Reorder',
          rating: 4.8,
          reviewCount: 100,
          etaMinutes: 25,
          deliveryFeeKes: 150,
          freeDeliveryThresholdKes: 2000,
          dietaryTags: '',
          imageUrl: '',
          isFeatured: false,
          locationName: ord.neighborhood || neighborhood,
          dealBanner: '',
        };

      let addedTotal = 0;

      if (Array.isArray(ord.items) && ord.items.length > 0) {
        for (const item of ord.items) {
          const targetStore = resolveStore(item.storeId, item.storeName);
          const matchedMenuItem = menuItems.find((m) => m.id === item.menuItemId);
          const menuItemObj: MenuItem = matchedMenuItem || {
            id: Math.max(1, Number(item.menuItemId) || 1),
            storeId: targetStore.id,
            canonicalSku: `reorder-${item.menuItemId}`,
            name: item.name,
            description: `Reordered from ${ord.orderCode}`,
            priceKes: Math.max(0, Number(item.unitPriceKes) || 0),
            unitLabel: '1 item',
            categoryTag: 'Reorder',
            dietaryTags: '',
            spiceOptions: item.spiceLevel || 'Standard',
            addonsJson: '[]',
            calories: 0,
            isAvailable: true,
          };
          const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
          addToCart(
            menuItemObj,
            targetStore,
            item.spiceLevel || 'Standard',
            item.selectedAddons || [],
            qty
          );
          addedTotal += qty;
        }
      } else {
        const targetStore = resolveStore(ord.storeId, ord.storeName);
        const tokens = (ord.itemsSummary || '')
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean);

        const parsedEntries = tokens.map((token, idx) => {
          const match = token.match(/^(\d+)\s*[x×]\s*(.+)$/i);
          const qty = match ? Math.max(1, Math.min(99, parseInt(match[1], 10))) : 1;
          const rawName = (match ? match[2] : token).replace(/\s*\(\+[^)]*\)\s*$/, '').trim();
          return { qty, rawName, idx };
        });

        const totalUnits = parsedEntries.reduce((sum, entry) => sum + entry.qty, 0) || 1;
        const approxUnitKes = Math.max(50, Math.round((Number(ord.totalKes) || 0) / totalUnits));

        for (const entry of parsedEntries) {
          const needle = entry.rawName.toLowerCase();
          const matchedMenuItem =
            menuItems.find(
              (m) => m.storeId === targetStore.id && m.name.toLowerCase() === needle
            ) ||
            menuItems.find(
              (m) =>
                m.storeId === targetStore.id &&
                (m.name.toLowerCase().includes(needle) || needle.includes(m.name.toLowerCase()))
            ) ||
            menuItems.find((m) => m.name.toLowerCase() === needle);

          const menuItemObj: MenuItem = matchedMenuItem || {
            id: 900000 + targetStore.id * 100 + entry.idx,
            storeId: targetStore.id,
            canonicalSku: `reorder-legacy-${targetStore.id}-${entry.idx}`,
            name: entry.rawName || targetStore.name,
            description: `Reordered from ${ord.orderCode}`,
            priceKes: approxUnitKes,
            unitLabel: '1 item',
            categoryTag: 'Reorder',
            dietaryTags: '',
            spiceOptions: 'Standard',
            addonsJson: '[]',
            calories: 0,
            isAvailable: true,
          };

          addToCart(menuItemObj, targetStore, 'Standard', [], entry.qty);
          addedTotal += entry.qty;
        }
      }

      if (addedTotal > 0) {
        setCartOpen(true);
      }
      return addedTotal;
    },
    [stores, menuItems, neighborhood]
  );

  const handleSubmitOrderFeedback = useCallback(
    async (order: OrderHistoryItem, payload: OrderFeedbackPayload) => {
      const cleanOrderCode = sanitizeOrderCode(order.orderCode);
      const cleanRating = Math.max(1, Math.min(5, Math.round(payload.rating)));
      const cleanSentiment = payload.sentiment;
      const cleanComment = payload.comment.trim().slice(0, 500);
      const nowIso = new Date().toISOString();

      const nextFeedback: OrderFeedback = {
        orderCode: cleanOrderCode,
        rating: cleanRating,
        sentiment: cleanSentiment,
        comment: cleanComment,
        createdAt: order.feedback?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      setFeedbackByOrderCode((prev) => ({
        ...prev,
        [order.orderCode]: nextFeedback,
        [cleanOrderCode]: nextFeedback,
      }));

      setOrderHistory((prev) =>
        prev.map((item) =>
          item.orderCode === order.orderCode || item.orderCode === cleanOrderCode
            ? { ...item, feedback: nextFeedback }
            : item
        )
      );

      if (!user || !emailVerifiedState) return;

      await ensureUserProfileExists(user);

      const cleanStoreId = Math.max(1, Math.min(100000, Math.round(Number(order.storeId) || 1)));
      const cleanStoreName = (order.storeName || 'COMER Merchant').slice(0, 100);
      const cleanNeighborhood = (order.neighborhood || neighborhood || 'Kilimani').slice(0, 80);
      const cleanCourier = (order.courierName || 'Samuel K. · COMER Express Courier').slice(0, 100);
      const cleanSummary = (order.itemsSummary || cleanStoreName).slice(0, 240);
      const cleanCount = Math.max(1, Math.min(200, Math.round(Number(order.itemCount) || 1)));

      const orderHistoryPath = `users/${user.uid}/orderHistory/${cleanOrderCode}`;
      const orderHistoryRef = doc(db, 'users', user.uid, 'orderHistory', cleanOrderCode);
      try {
        const histSnap = await getDoc(orderHistoryRef);
        if (!histSnap.exists()) {
          await setDoc(orderHistoryRef, {
            orderCode: cleanOrderCode,
            userId: user.uid,
            storeId: cleanStoreId,
            storeName: cleanStoreName,
            neighborhood: cleanNeighborhood,
            courierName: cleanCourier,
            itemCount: cleanCount,
            itemsSummary: cleanSummary,
            totalKes: Math.max(0, Math.min(500000, Math.round(Number(order.totalKes) || 0))),
            fulfillmentType: order.fulfillmentType === 'pickup' ? 'pickup' : 'delivery',
            paymentMethod: order.paymentMethod === 'card' ? 'card' : 'mpesa',
            status: 'delivered',
            stageLabel: 'Delivered',
            progress: 100,
            etaMinutes: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (histSnap.data()?.status !== 'delivered') {
          await updateDoc(orderHistoryRef, {
            status: 'delivered',
            stageLabel: 'Delivered',
            progress: 100,
            etaMinutes: 0,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, orderHistoryPath);
      }

      const feedbackPath = `users/${user.uid}/orderFeedback/${cleanOrderCode}`;
      const feedbackRef = doc(db, 'users', user.uid, 'orderFeedback', cleanOrderCode);
      try {
        const existingFeedback = await getDoc(feedbackRef);
        if (existingFeedback.exists()) {
          await updateDoc(feedbackRef, {
            rating: cleanRating,
            sentiment: cleanSentiment,
            comment: cleanComment,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(feedbackRef, {
            orderCode: cleanOrderCode,
            userId: user.uid,
            storeId: cleanStoreId,
            storeName: cleanStoreName,
            rating: cleanRating,
            sentiment: cleanSentiment,
            comment: cleanComment,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, feedbackPath);
      }
    },
    [user, emailVerifiedState, neighborhood]
  );

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <>
      {introOpen && (
        <IntroSplash
          key={introSplashKey}
          ready={authReady}
          replayKey={introSplashKey}
          subtitle={introSplashSubtitle}
          onComplete={handleIntroComplete}
        />
      )}
      {!authReady ? (
        <div className="min-h-screen w-full bg-black" aria-hidden="true" />
      ) : !user && !demoUser && !guestMode ? (
        <>
          <AuthModal
            variant="page"
            mode={firstPageAuthMode}
            onClose={() => setGuestMode(true)}
            onSwitchMode={(m) => setFirstPageAuthMode(m)}
            onGoogleSignIn={handleGoogleSignIn}
            onDemoSignIn={handleDemoSignIn}
            onContinueAsGuest={() => setGuestMode(true)}
            onVerificationSent={() => {
              setVerifSentToast(true);
              setVerifMessage('Verification email sent — check your inbox and spam folder.');
            }}
            googleLoading={authLoading}
            neighborhood={neighborhood}
            onChangeNeighborhood={setNeighborhood}
            onSaveDeliveryNote={setDeliveryNote}
          />
          <OfflineIndicator />
        </>
      ) : (
        <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)] pb-16 md:pb-0">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
      />

      <WorkspaceBar
        colab={colab}
        onOpenColabModal={() => setColabModalOpen(true)}
        onOpenVoiceOrder={() => setVoiceOrderOpen(true)}
        user={effectiveUser}
        rewardsPoints={rewardsPoints}
        onOpenAuth={(m) => setAuthModalMode(m)}
        onResendVerification={handleResendVerification}
        onSignOut={handleSignOut}
        authLoading={authLoading}
      />

      {user && !emailVerifiedState && !verifBannerDismissed && (
        <div className="border-b border-amber-500/30 bg-amber-500/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <p className="text-[var(--text)]">
                Verify <strong>{user.email}</strong> via the link we sent to unlock Rewards, Saved Baskets, and live Firestore order tracking.
              </p>
              {verifMessage && (
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  {verifMessage}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCheckVerification()}
                disabled={verifChecking}
                className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer disabled:opacity-50"
              >
                {verifChecking ? 'Checking...' : "I've verified my email"}
              </button>
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                disabled={verifSending}
                className="font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                {verifSentToast ? 'Verification email sent' : verifSending ? 'Sending...' : 'Resend verification email'}
              </button>
              <button
                type="button"
                onClick={() => setVerifBannerDismissed(true)}
                className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {catalogLoading && activeTab !== 'discover' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" aria-busy="true">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-72 rounded-2xl border border-[var(--border)] skeleton-shimmer"
              />
            ))}
          </div>
        ) : (
          <div key={activeTab} className="animate-tab-enter">
            {activeTab === 'discover' && (
              <DiscoverView
                stores={stores}
                menuItems={menuItems}
                priceQuotes={priceQuotes}
                colab={colab}
                onSelectStore={handleOpenStore}
                onQuickAddItem={(item, st) => {
                  addToCart(item, st);
                  setCartOpen(true);
                }}
                onNavigateCompare={() => handleSelectTab('compare')}
                onOpenVoiceOrder={() => setVoiceOrderOpen(true)}
                searchActive={searchActive}
                onPushSearchHistory={handlePushSearchHistory}
                onClearSearch={() => setSearchActive(false)}
                neighborhood={neighborhood}
                onChangeNeighborhood={setNeighborhood}
                favoriteStoreIds={favoriteStoreIds}
                onToggleFavoriteStore={handleToggleFavoriteStore}
                loading={catalogLoading}
              />
            )}

            {activeTab === 'compare' && (
              <CompareView
                priceQuotes={priceQuotes}
                priceHistory={priceHistory}
                stores={stores}
                menuItems={menuItems}
                colab={colab}
                onAddStoreItemsToCart={addStoreComparisonItemsToCart}
                savedBaskets={savedBaskets}
                onSaveBasket={handleSaveBasket}
                isSignedIn={isSignedIn}
                onRequestSignIn={() => setAuthModalMode('login')}
              />
            )}

            {activeTab === 'concierge' && (
              <ConciergeView
                colab={colab}
                stores={stores}
                onQuickAddItem={(item, st) => {
                  addToCart(item, st);
                  setCartOpen(true);
                }}
                onTestAndConnectColab={testAndConnectColab}
                onDisconnectColab={() => {
                  persistColabServerUrl('');
                  setColab({ url: '', connected: false, models: [] });
                }}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView
                activeOrder={activeOrder}
                orderHistory={orderHistoryWithFeedback}
                neighborhood={neighborhood}
                isSignedIn={isSignedIn}
                onRequestSignIn={() => setAuthModalMode('login')}
                onBrowseStores={() => handleSelectTab('discover')}
                onTransitUpdate={handleTransitUpdate}
                onCompleteOrder={handleCompleteActiveOrder}
                onQuickReorder={handleQuickReorder}
                onSubmitFeedback={handleSubmitOrderFeedback}
              />
            )}

            {activeTab === 'vscode' && (
              <VSCodeExtensionView colab={colab} priceQuotes={priceQuotes} />
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)] mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2.5 tabular-nums">
            <span className="w-5 h-5 rounded-md bg-white border border-[var(--border)] overflow-hidden shrink-0 inline-flex items-center justify-center">
              <img
                src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
                alt=""
                aria-hidden="true"
                className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
              />
            </span>
            <p>
              COMER · {stores.length} Nairobi merchants · {menuItems.length} foods, drinks, snacks &amp; toiletries ·{' '}
              {priceQuotes.length} live price quotes
            </p>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleSelectTab('compare')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Price Matrix
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('vscode')}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              VS Code Extension
            </button>
            <button
              type="button"
              onClick={() => setColabModalOpen(true)}
              className="hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Colab AI Setup
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />

      <StoreDetailDrawer
        store={selectedStore}
        menuItems={menuItems}
        onClose={() => setSelectedStore(null)}
        onAddToCart={(item, st, spice, addons) => {
          addToCart(item, st, spice, addons);
          setSelectedStore(null);
          setCartOpen(true);
        }}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onUpdateQty={updateCartQty}
        onClearCart={() => setCartItems([])}
        onOpenVoiceOrder={() => {
          setCartOpen(false);
          setVoiceOrderOpen(true);
        }}
        onPlaceOrder={handlePlaceOrder}
      />

      <VoiceOrderModal
        isOpen={voiceOrderOpen}
        onClose={() => setVoiceOrderOpen(false)}
        menuItems={menuItems}
        stores={stores}
        onAddItemsToCart={handleVoiceAddItems}
        onOpenCart={() => setCartOpen(true)}
      />

      <ColabModal
        isOpen={colabModalOpen}
        onClose={() => setColabModalOpen(false)}
        colab={colab}
        onTestAndConnect={testAndConnectColab}
        onDisconnect={() => {
          persistColabServerUrl('');
          setColab({ url: '', connected: false, models: [] });
        }}
      />

      <AuthModal
        mode={authModalMode}
        onClose={() => setAuthModalMode(null)}
        onSwitchMode={(m) => setAuthModalMode(m)}
        onGoogleSignIn={handleGoogleSignIn}
        onDemoSignIn={handleDemoSignIn}
        onVerificationSent={() => {
          setVerifSentToast(true);
          setVerifMessage('Verification email sent — check your inbox and spam folder.');
        }}
        googleLoading={authLoading}
        neighborhood={neighborhood}
        onChangeNeighborhood={setNeighborhood}
        onSaveDeliveryNote={setDeliveryNote}
      />

      <FloatingChatbot
        colab={colab}
        stores={stores}
        pauseWakeListening={voiceOrderOpen || introOpen}
        onQuickAddItem={(item, st) => {
          addToCart(item, st);
          setCartOpen(true);
        }}
        onTestAndConnectColab={testAndConnectColab}
        onDisconnectColab={() => {
          persistColabServerUrl('');
          setColab({ url: '', connected: false, models: [] });
        }}
      />

      <OfflineIndicator />
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <KulaAppShell />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
