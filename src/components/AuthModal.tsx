import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Compass,
  Cookie,
  Drumstick,
  Eye,
  EyeOff,
  Fish,
  Flame,
  Gift,
  Leaf,
  Lock,
  Mail,
  MapPin,
  Mic,
  Moon,
  Phone,
  Pill,
  Pizza,
  Sandwich,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Sun,
  TrendingDown,
  Truck,
  User as UserIcon,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { useTheme } from '../lib/theme';

export type AuthModalMode = 'login' | 'signup';

interface AuthModalProps {
  mode: AuthModalMode | null;
  variant?: 'page' | 'modal';
  onClose: () => void;
  onSwitchMode: (next: AuthModalMode) => void;
  onGoogleSignIn: () => Promise<void>;
  onDemoSignIn?: (info?: { displayName?: string; email?: string }) => void;
  onContinueAsGuest?: () => void;
  onVerificationSent?: () => void;
  googleLoading: boolean;
  neighborhood: string;
  onChangeNeighborhood: (zone: string) => void;
  onSaveDeliveryNote: (note: string) => void;
}

const NAIROBI_ZONES = [
  'Kilimani',
  'Westlands',
  'Lavington',
  'Kileleshwa',
  'Karen',
  'CBD',
  'South B / C',
];

const LANDING_CATEGORIES = [
  { id: 'all', label: 'All Stores', icon: Compass },
  { id: 'supermarket', label: 'Grocery', icon: ShoppingBasket },
  { id: 'fast_food', label: 'Fast Food', icon: Flame },
  { id: 'pizza', label: 'Pizza', icon: Pizza },
  { id: 'chicken', label: 'Chicken', icon: Drumstick },
  { id: 'burgers', label: 'Burgers', icon: Sandwich },
  { id: 'african', label: 'African', icon: UtensilsCrossed },
  { id: 'organic', label: 'Organic', icon: Leaf },
  { id: 'coffee', label: 'Coffee & Bakery', icon: Coffee },
  { id: 'seafood', label: 'Seafood & Asian', icon: Fish },
  { id: 'drinks', label: 'Drinks & Wine', icon: Wine },
  { id: 'snacks', label: 'Snacks', icon: Cookie },
  { id: 'toiletries', label: 'Toiletries', icon: Sparkles },
  { id: 'pharmacy', label: 'Pharmacy', icon: Pill },
];

const MARQUEE_ROW_ONE = [
  {
    name: 'Greenspoon Kenya',
    subtitle: 'Organic groceries & artisan pantry',
    eta: '25 min',
    image: '/src/assets/images/store_greenspoon_kenya_1796113451725.jpg',
    logo: '/logos/greenspoon.png',
  },
  {
    name: 'Artcaffé Bakery',
    subtitle: 'Sourdough, espresso & brunch bowls',
    eta: '22 min',
    image: '/src/assets/images/store_artcaffe_1796030910005.jpg',
    logo: '/logos/artcaffe.png',
  },
  {
    name: 'KFC Kenya',
    subtitle: 'Streetwise buckets & zinger combos',
    eta: '18 min',
    image: '/src/assets/images/store_kfc_kenya_1796030909165.jpg',
    logo: '/logos/kfc.png',
  },
  {
    name: 'Nairobi Street Kitchen',
    subtitle: 'Birria tacos, nyama & craft plates',
    eta: '28 min',
    image: '/src/assets/images/store_nairobi_street_kitchen_1796113451833.jpg',
    logo: '/logos/nairobi-street-kitchen.png',
  },
  {
    name: 'Quickmart Supermarket',
    subtitle: 'Daily staples, drinks & toiletries',
    eta: '24 min',
    image: '/src/assets/images/store_quickmart_supermarket_1796030909843.jpg',
    logo: '/logos/quickmart.png',
  },
];

const MARQUEE_ROW_TWO = [
  {
    name: 'Ocean Basket',
    subtitle: 'Prawns, calamari & sushi platters',
    eta: '29 min',
    image: '/src/assets/images/store_ocean_basket_1796113452838.jpg',
    logo: '/logos/ocean-basket.png',
  },
  {
    name: 'Oaks & Corks',
    subtitle: 'Chilled drinks, craft mixers & wine',
    eta: '21 min',
    image: '/src/assets/images/store_oaks_and_corks_1796113454287.jpg',
    logo: '/logos/oaks-and-corks.png',
  },
  {
    name: 'Big Square',
    subtitle: 'Smash burgers, ribs & thick shakes',
    eta: '23 min',
    image: '/src/assets/images/store_big_square_1796113452970.jpg',
    logo: '/logos/big-square.png',
  },
  {
    name: 'Zucchini Greengrocers',
    subtitle: 'Farm-fresh avocados, berries & greens',
    eta: '26 min',
    image: '/src/assets/images/store_zucchini_greengrocers_1796113452098.jpg',
    logo: '/logos/zucchini.png',
  },
  {
    name: 'Java House',
    subtitle: 'Kenyan AA coffee, wraps & pastries',
    eta: '20 min',
    image: '/src/assets/images/store_java_roasters_1796029534394.jpg',
    logo: '/logos/java-house.png',
  },
];

const PREVIEW_BASKETS = {
  grocery: {
    label: 'Grocery & Toiletries (4 items)',
    items: 'Fresh Milk 2L · Basmati Rice 2kg · Body Wash 400ml · Hass Avocados 4pk',
    savings: 'Save KES 480',
    stores: [
      { name: 'Quickmart', total: 2140, width: 72, winner: true },
      { name: 'Naivas', total: 2290, width: 79, winner: false },
      { name: 'Carrefour', total: 2380, width: 85, winner: false },
      { name: 'Greenspoon', total: 2620, width: 100, winner: false },
    ],
  },
  combos: {
    label: 'Fast Food & Combos (2 meals)',
    items: 'Chicken Burger Combo · Spicy Wings 8pc · Chilled Soda 500ml',
    savings: 'Save KES 390',
    stores: [
      { name: 'Chicken Inn', total: 1490, width: 74, winner: true },
      { name: "Galito's", total: 1620, width: 82, winner: false },
      { name: 'KFC Kenya', total: 1750, width: 91, winner: false },
      { name: 'Big Square', total: 1880, width: 100, winner: false },
    ],
  },
} as const;

function mapAuthError(err: unknown): { message: string; code?: string } {
  const errObj = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown }) : null;
  const raw = err instanceof Error ? err.message : String(errObj?.message || err || '');
  const codeFromProp = typeof errObj?.code === 'string' ? errObj.code : undefined;
  const codeMatch = raw.match(/\((auth\/[^)]+)\)/);
  const code = codeFromProp || codeMatch?.[1];

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Incorrect email or password. Try again, reset your password, or use Demo Sign-In below.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message: 'An account with this email already exists. Switch to Log in instead.',
      };
    case 'auth/weak-password':
      return { code, message: 'Please choose a password with at least 6 characters.' };
    case 'auth/invalid-email':
      return { code, message: 'Please enter a valid email address.' };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Google sign-in popup was closed before completing. Try again or use Demo Sign-In below.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Browser blocked the sign-in popup. Allow popups for this site or use Demo Sign-In below.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message:
          'This preview domain is not allowlisted for Google popup yet. Use Demo Sign-In below to run the full COMER demo right away.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Email/password sign-in is disabled in Firebase Console for this project. Use Continue with Google or Demo Sign-In below.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error reaching authentication. Check your connection or use Demo Sign-In below.',
      };
    default:
      return {
        code,
        message: 'Unable to complete sign-in with this provider right now. Try Google Sign-In or Demo Sign-In below.',
      };
  }
}

function getPasswordStrength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const labels = ['Too short', 'Fair', 'Good', 'Strong', 'Very strong'];
  return { score, label: labels[score] || 'Fair' };
}

function RevealBlock({
  children,
  className = '',
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 glovo-spring ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-6 scale-[0.985]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function AuthModal({
  mode,
  variant = 'modal',
  onClose,
  onSwitchMode,
  onGoogleSignIn,
  onDemoSignIn,
  onContinueAsGuest,
  onVerificationSent,
  googleLoading,
  neighborhood,
  onChangeNeighborhood,
  onSaveDeliveryNote,
}: AuthModalProps) {
  const { resolved, setMode } = useTheme();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [forgotMode, setForgotMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [successMsg, setSuccessMsg] = useState('');
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);
  const [previewBasketKey, setPreviewBasketKey] = useState<'grocery' | 'combos'>('grocery');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const isPage = variant === 'page';

  useEffect(() => {
    if (!mode) return;
    setErrorMsg('');
    setErrorCode(undefined);
    setSuccessMsg('');
    setForgotMode(false);
    if (isPage) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isPage, onClose]);

  if (!mode) return null;

  const isSignUp = mode === 'signup';
  const strength = getPasswordStrength(password);

  const jumpToAuth = (targetMode: AuthModalMode) => {
    onSwitchMode(targetMode);
    setForgotMode(false);
    const el = document.getElementById('auth-card');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDemoClick = () => {
    setErrorMsg('');
    setErrorCode(undefined);
    setSuccessMsg('');
    onDemoSignIn?.({
      displayName: fullName.trim() || undefined,
      email: email.trim() || undefined,
    });
    if (!isPage) onClose();
  };

  const handleGoogleClick = async () => {
    setErrorMsg('');
    setErrorCode(undefined);
    setSuccessMsg('');
    try {
      await onGoogleSignIn();
      if (!isPage) onClose();
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorCode(mapped.code);
      setErrorMsg(mapped.message);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorCode(undefined);
    setSuccessMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (forgotMode) {
      setSubmitting(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setSuccessMsg(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
      } catch (err) {
        const mapped = mapAuthError(err);
        setErrorCode(mapped.code);
        setErrorMsg(mapped.message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (isSignUp) {
      if (!fullName.trim()) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (!acceptedTerms) {
        setErrorMsg('Please accept the COMER Terms & Privacy notice to create your account.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSignUp) {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) });
        const deliveryParts = [
          neighborhood ? `Zone: ${neighborhood}` : '',
          phone.trim() ? `Phone: ${phone.trim()}` : '',
          promoCode.trim() ? `Ref: ${promoCode.trim().toUpperCase()}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        if (deliveryParts) {
          onSaveDeliveryNote(deliveryParts.slice(0, 240));
        }
        try {
          await sendEmailVerification(cred.user);
          onVerificationSent?.();
          if (!isPage) {
            setSuccessMsg(
              `Welcome to COMER, ${fullName.trim()}! We sent a verification link to ${cleanEmail} so you can sync Rewards & Saved Baskets.`
            );
          }
        } catch (verifErr) {
          console.warn('Initial verification email could not be sent:', verifErr);
          if (!isPage) {
            setSuccessMsg(
              `Welcome to COMER, ${fullName.trim()}! Use the verification banner above to send your verification link.`
            );
          }
        }
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (!isPage) onClose();
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setErrorCode(mapped.code);
      setErrorMsg(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  const authCardContent = (
    <div id="auth-card" className="flex flex-col">
      {/* Auth Switch Header */}
      <div className="px-6 sm:px-8 pt-6 pb-4 flex items-center justify-between gap-4 border-b border-[var(--border)]">
        {!isPage && (
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="w-8 h-8 rounded-xl bg-white border border-[var(--border)] overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
                alt=""
                aria-hidden="true"
                className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
              />
            </span>
            <span className="font-display text-lg font-bold">COMER</span>
          </div>
        )}

        {/* Animated Segmented Switch (Log in / Sign up) */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="relative grid grid-cols-2 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] w-full max-w-[240px]"
        >
          <span
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[var(--card)] shadow-sm transition-transform duration-300 glovo-spring ${
              isSignUp ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            role="tab"
            aria-selected={!isSignUp}
            onClick={() => {
              setForgotMode(false);
              onSwitchMode('login');
            }}
            className={`relative z-10 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              !isSignUp ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isSignUp}
            onClick={() => {
              setForgotMode(false);
              onSwitchMode('signup');
            }}
            className={`relative z-10 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              isSignUp ? 'text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            Sign up
          </button>
        </div>

        {!isPage ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <span className="text-xs font-semibold text-[var(--accent)] tabular-nums whitespace-nowrap shrink-0">
            120 pts bonus
          </span>
        )}
      </div>

      {/* Form Body */}
      <div className="p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5">
          <h1 id="auth-modal-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {forgotMode
              ? 'Reset your password'
              : isSignUp
              ? 'Create your COMER account'
              : 'Welcome back to COMER'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            {forgotMode
              ? 'Enter your email and we will send a password reset link.'
              : isSignUp
              ? 'Get 120 Welcome Rewards points, saved price-matrix baskets, and faster checkout.'
              : 'Sign in to access your saved baskets, delivery zone, and rewards points.'}
          </p>
        </div>

        {/* 1-Tap Google Sign-In & Instant Demo Sign-In */}
        {!forgotMode && (
          <>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleGoogleClick()}
                disabled={googleLoading || submitting}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--card)] hover:border-[var(--accent)] text-sm font-semibold flex items-center justify-center gap-3 transition-all duration-150 active:scale-[0.99] cursor-pointer disabled:opacity-50"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {googleLoading
                    ? 'Connecting with Google...'
                    : isSignUp
                    ? 'Sign up with Google (Instant)'
                    : 'Continue with Google'}
                </span>
              </button>

              {onDemoSignIn && (
                <button
                  type="button"
                  onClick={handleDemoClick}
                  disabled={googleLoading || submitting}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:bg-[var(--accent)]/16 text-xs sm:text-sm font-bold text-[var(--accent)] flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Demo Sign-In (Instant Access)</span>
                </button>
              )}
            </div>

            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-[var(--border)]" />
              <span className="px-3 text-[11px] uppercase tracking-wider font-medium text-[var(--muted)]">
                or with email &amp; password
              </span>
              <div className="flex-1 border-t border-[var(--border)]" />
            </div>
          </>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400 leading-relaxed space-y-2">
            <p>{errorMsg}</p>
            <div className="flex flex-wrap items-center gap-3">
              {onDemoSignIn && (
                <button
                  type="button"
                  onClick={handleDemoClick}
                  className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] font-bold cursor-pointer"
                >
                  Sign in with Demo Account →
                </button>
              )}
              {errorCode === 'auth/operation-not-allowed' && (
                <a
                  href="https://console.firebase.google.com/project/refreshing-shard-pbpf3/authentication/providers"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold underline hover:opacity-80"
                >
                  Open Firebase Sign-in Method Settings →
                </a>
              )}
            </div>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-3 text-xs text-[var(--text)] flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <p className="leading-relaxed">{successMsg}</p>
              {!isPage && (
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Continue shopping on COMER →
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {isSignUp && !forgotMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="auth-name" className="text-xs font-semibold text-[var(--text)]">
                  Full Name
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
                  <UserIcon className="w-4 h-4 text-[var(--muted)] shrink-0" />
                  <input
                    id="auth-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Wanjiku Kamau"
                    className="w-full bg-transparent text-sm focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-phone" className="text-xs font-semibold text-[var(--text)]">
                  M-Pesa / Phone (Optional)
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
                  <Phone className="w-4 h-4 text-[var(--muted)] shrink-0" />
                  <input
                    id="auth-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+254 712 345 678"
                    className="w-full bg-transparent text-sm focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="text-xs font-semibold text-[var(--text)]">
              Email Address
            </label>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
              <Mail className="w-4 h-4 text-[var(--muted)] shrink-0" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-transparent text-sm focus:outline-none"
                required
              />
            </div>
          </div>

          {!forgotMode && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="text-xs font-semibold text-[var(--text)]"
                >
                  Password
                </label>
                {!isSignUp && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
                <Lock className="w-4 h-4 text-[var(--muted)] shrink-0" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isSignUp ? 'At least 6 characters' : 'Enter your password'}
                  className="w-full bg-transparent text-sm focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {isSignUp && password.length > 0 && (
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 grid grid-cols-4 gap-1 h-1">
                    {[1, 2, 3, 4].map((step) => (
                      <span
                        key={step}
                        className={`rounded-full transition-colors ${
                          strength.score >= step
                            ? strength.score >= 3
                              ? 'bg-[var(--accent)]'
                              : 'bg-amber-500'
                            : 'bg-[var(--border)]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] text-[var(--muted)] shrink-0">
                    {strength.label}
                  </span>
                </div>
              )}
            </div>
          )}

          {isSignUp && !forgotMode && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="auth-zone"
                    className="text-xs font-semibold text-[var(--text)] flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Delivery Neighborhood</span>
                  </label>
                  <select
                    id="auth-zone"
                    value={neighborhood}
                    onChange={(e) => onChangeNeighborhood(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
                  >
                    {NAIROBI_ZONES.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}, Nairobi
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="auth-promo"
                    className="text-xs font-semibold text-[var(--text)] flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Promo / Referral Code</span>
                  </label>
                  <input
                    id="auth-promo"
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="COMER20 (Optional)"
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[var(--muted)] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded accent-[var(--accent)] cursor-pointer"
                />
                <span>
                  I agree to COMER&apos;s delivery terms and personalized basket price alerts.
                </span>
              </label>
            </>
          )}

          <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
            {forgotMode && (
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
              >
                Back to Log in
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="flex-1 min-h-[46px] px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.99] shadow-sm cursor-pointer disabled:opacity-50"
            >
              <span>
                {submitting
                  ? 'Please wait...'
                  : forgotMode
                  ? 'Send Reset Link'
                  : isSignUp
                  ? 'Create COMER Account'
                  : 'Log in to COMER'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        {!forgotMode && (
          <div className="space-y-3 pt-1">
            <p className="text-center text-xs text-[var(--muted)]">
              {isSignUp ? 'Already have an account?' : 'New to COMER?'}{' '}
              <button
                type="button"
                onClick={() => onSwitchMode(isSignUp ? 'login' : 'signup')}
                className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {isSignUp ? 'Log in here' : 'Create an account'}
              </button>
            </p>

            {isPage && onContinueAsGuest && (
              <div className="pt-3 border-t border-[var(--border)] flex justify-center">
                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Browse stores &amp; prices as guest</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Full Scrollable Glovo + Uber Eats First Page Experience
  if (isPage) {
    const activePreviewBasket = PREVIEW_BASKETS[previewBasketKey];
    const activeLandingCat = LANDING_CATEGORIES[activeCategoryIdx] || LANDING_CATEGORIES[0];

    return (
      <div
        className="min-h-screen w-full bg-[var(--bg)] text-[var(--text)] flex flex-col"
        role="main"
        aria-labelledby="auth-modal-title"
      >
        {/* Top Bar Contract: 3 Clean Zones */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#auth-hero"
              className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <span className="w-9 h-9 rounded-xl bg-white border border-[var(--border)] overflow-hidden shadow-xs flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
                />
              </span>
              <span className="font-display text-xl font-extrabold tracking-tight text-[var(--text)]">
                COMER
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--muted)]">
              <a
                href="#how-it-works"
                className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0"
              >
                How it works
              </a>
              <a
                href="#about-us"
                className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0"
              >
                About us
              </a>
              <a
                href="#contact-us"
                className="hover:text-[var(--text)] transition-colors whitespace-nowrap shrink-0"
              >
                Contact us
              </a>
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={(e) => setMode(resolved === 'dark' ? 'light' : 'dark', e)}
                aria-label={
                  resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)] transition-all duration-200 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {resolved === 'dark' ? (
                  <Sun key="sun" className="w-4 h-4 text-[var(--accent)] animate-theme-icon" />
                ) : (
                  <Moon key="moon" className="w-4 h-4 text-[var(--accent)] animate-theme-icon" />
                )}
                <span className="hidden sm:inline">
                  {resolved === 'dark' ? 'Light' : 'Dark'}
                </span>
              </button>
              {onContinueAsGuest && (
                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-bold whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] cursor-pointer"
                >
                  Explore Stores
                </button>
              )}
            </div>
          </div>
        </header>

        {/* SECTION 1: Glovo Vibrant Orange Split Hero + Live Auth Card */}
        <section
          id="auth-hero"
          className="relative overflow-hidden border-b border-[var(--border)] bg-gradient-to-b from-[var(--brand-soft)] via-[var(--bg)] to-[var(--bg)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Showcase Stage: COMER Orange & White Energy */}
            <div className="lg:col-span-6 relative rounded-3xl bg-gradient-to-br from-[#FF7A1A] via-[#EA580C] to-[#C2410C] text-white p-7 sm:p-10 flex flex-col justify-between gap-8 overflow-hidden shadow-xl">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/15 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-black/15 blur-3xl pointer-events-none" />

              <div className="relative z-10 space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-white/90">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>Delivering across {neighborhood}, Nairobi &amp; 6 nearby zones</span>
                </div>

                <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.06] text-white">
                  Anything from kitchens &amp; organic aisles, priced right.
                </h2>

                <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-xl">
                  Compare identical grocery staples, cold drinks, snacks, toiletries, and hot meals
                  across 28 Nairobi stores in real time before you tap checkout.
                </p>
              </div>

              {/* Glovo-style Floating Photo Collage + Live Benefit Cards */}
              <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 items-center py-2">
                {[
                  {
                    src: '/src/assets/images/hero_kula_feast_1796029533100.jpg',
                    label: 'Hot Meals',
                    anim: 'animate-float-slow',
                  },
                  {
                    src: '/src/assets/images/store_greenspoon_kenya_1796113451725.jpg',
                    label: 'Organic',
                    anim: 'animate-float-delayed',
                  },
                  {
                    src: '/src/assets/images/store_artcaffe_1796030910005.jpg',
                    label: 'Bakery',
                    anim: 'animate-float-slow',
                  },
                  {
                    src: '/src/assets/images/store_quickmart_supermarket_1796030909843.jpg',
                    label: 'Groceries',
                    anim: 'animate-float-delayed',
                  },
                ].map((bubble) => (
                  <div
                    key={bubble.label}
                    className={`${bubble.anim} rounded-2xl bg-white p-1.5 shadow-lg text-zinc-900`}
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100">
                      <img
                        src={bubble.src}
                        alt={bubble.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="text-[11px] font-bold text-center pt-1.5 pb-0.5 truncate">
                      {bubble.label}
                    </p>
                  </div>
                ))}
              </div>

              {/* Dual Floating Proof Cards + Scroll Down Cue */}
              <div className="relative z-10 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white text-zinc-950 p-3.5 shadow-md flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center shrink-0">
                      <TrendingDown className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold">Beat Store Markups</p>
                      <p className="text-[11px] text-zinc-600 tabular-nums">
                        Save up to KES 480 / basket
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-zinc-950 text-white p-3.5 shadow-md flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[#FF6B00] text-white flex items-center justify-center shrink-0">
                      <Gift className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold">22 min Avg Delivery</p>
                      <p className="text-[11px] text-zinc-300 tabular-nums">
                        Code COMER20 · 20% off
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between gap-4 border-t border-white/20">
                  <span className="text-xs text-white/85 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>28 merchants · 195 items · M-Pesa Express</span>
                  </span>
                  <a
                    href="#explore-categories"
                    className="text-xs font-bold text-white hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Scroll to explore</span>
                    <ChevronDown className="w-4 h-4 animate-scroll-bounce" />
                  </a>
                </div>
              </div>
            </div>

            {/* Right Auth Card: Crisp White / Dark Surface */}
            <div className="lg:col-span-6 rounded-3xl border border-[var(--border)] bg-[var(--card)] shadow-xl overflow-hidden flex flex-col justify-center">
              {authCardContent}
            </div>
          </div>
        </section>

        {/* SECTION 2: Scroll-Revealed Uber Eats Categories & Glovo Dual Marquee Glide */}
        <section
          id="explore-categories"
          className="py-14 sm:py-20 space-y-10 border-b border-[var(--border)] overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <RevealBlock className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-bold text-[var(--accent)] tracking-wide">
                  Uber Eats-Grade Variety · COMER Orange &amp; White Clarity
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text)]">
                  From artisan sourdough to midnight spicy wings.
                </h2>
                <p className="text-sm text-[var(--muted)]">
                  Explore 14 curated categories spanning organic grocers, supermarkets, pharmacies,
                  coffee roasters, and quick-service kitchens across Nairobi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => jumpToAuth('signup')}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-bold inline-flex items-center gap-2 self-start cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Join &amp; Save KES 480</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </RevealBlock>

            {/* Interactive Uber Eats Category Rail */}
            <RevealBlock delayMs={80}>
              <div className="flex items-center gap-3 overflow-x-auto slim-scroll py-2.5 px-1">
                {LANDING_CATEGORIES.map((cat, idx) => {
                  const Icon = cat.icon;
                  const active = activeCategoryIdx === idx;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategoryIdx(idx)}
                      className="group flex flex-col items-center gap-2 min-w-[82px] shrink-0 cursor-pointer py-1"
                    >
                      <span
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center border transition-all duration-300 glovo-spring group-hover:-translate-y-1 group-hover:scale-105 ${
                          active
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent shadow-md scale-105'
                            : 'bg-[var(--surface)] text-[var(--accent)] border-[var(--border)] group-hover:border-[var(--accent)]'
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
              <p className="text-xs text-[var(--muted)] pt-2">
                Selected aisle:{' '}
                <span className="font-semibold text-[var(--text)]">{activeLandingCat.label}</span> ·
                Sign in or browse as guest to add items straight to your cart.
              </p>
            </RevealBlock>
          </div>

          {/* Dual Glovo-Style Animated Store Marquee Rows (pause on hover) */}
          <div className="space-y-4 marquee-track">
            <div className="flex w-max animate-marquee-left gap-4 px-2">
              {[...MARQUEE_ROW_ONE, ...MARQUEE_ROW_ONE].map((st, idx) => (
                <button
                  key={`${st.name}-${idx}`}
                  type="button"
                  onClick={() => jumpToAuth('signup')}
                  className="w-[270px] sm:w-[300px] text-left rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden hover:-translate-y-1 hover:border-[var(--accent)] hover:shadow-lg transition-all duration-200 shrink-0 cursor-pointer"
                >
                  <div className="aspect-[16/10] bg-[var(--surface)] overflow-hidden">
                    <img
                      src={st.image}
                      alt={st.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex items-center gap-3">
                    <img
                      src={st.logo}
                      alt=""
                      aria-hidden="true"
                      className="w-9 h-9 rounded-xl object-contain bg-white border border-[var(--border)] p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--text)] truncate">{st.name}</p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        {st.eta} · {st.subtitle}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex w-max animate-marquee-right gap-4 px-2">
              {[...MARQUEE_ROW_TWO, ...MARQUEE_ROW_TWO].map((st, idx) => (
                <button
                  key={`${st.name}-${idx}`}
                  type="button"
                  onClick={() => jumpToAuth('signup')}
                  className="w-[270px] sm:w-[300px] text-left rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden hover:-translate-y-1 hover:border-[var(--accent)] hover:shadow-lg transition-all duration-200 shrink-0 cursor-pointer"
                >
                  <div className="aspect-[16/10] bg-[var(--surface)] overflow-hidden">
                    <img
                      src={st.image}
                      alt={st.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex items-center gap-3">
                    <img
                      src={st.logo}
                      alt=""
                      aria-hidden="true"
                      className="w-9 h-9 rounded-xl object-contain bg-white border border-[var(--border)] p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[var(--text)] truncate">{st.name}</p>
                      <p className="text-xs text-[var(--muted)] truncate">
                        {st.eta} · {st.subtitle}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: Scroll-Revealed Asymmetric Bento (Interactive Price Matrix + Voice Order) */}
        <section
          id="compare-preview"
          className="py-14 sm:py-20 max-w-7xl mx-auto w-full px-4 sm:px-6 space-y-10"
        >
          <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Wide Price Matrix Preview Card */}
            <div className="lg:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[var(--accent)]">Live Basket Price Matrix</p>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                    See which Nairobi store wins your exact basket.
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--muted)]">
                    {activePreviewBasket.items}
                  </p>
                </div>

                <div className="inline-flex p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewBasketKey('grocery')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      previewBasketKey === 'grocery'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    Groceries
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBasketKey('combos')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      previewBasketKey === 'combos'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    Combos
                  </button>
                </div>
              </div>

              <div className="space-y-3.5">
                {activePreviewBasket.stores.map((row) => (
                  <div key={row.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[var(--text)]">
                        {row.name}
                        {row.winner && (
                          <span className="ml-2 text-[var(--accent)] font-bold">
                            · Best Total ({activePreviewBasket.savings})
                          </span>
                        )}
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          row.winner ? 'text-[var(--accent)] font-bold' : 'text-[var(--muted)]'
                        }`}
                      >
                        KES {row.total.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-[var(--surface)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500 glovo-spring"
                        style={{
                          width: `${row.width}%`,
                          backgroundColor: row.winner ? 'var(--accent)' : 'var(--muted)',
                          opacity: row.winner ? 1 : 0.35,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Voice Order Showcase Card */}
            <div
              id="voice-tracking"
              className="lg:col-span-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--accent)]">Hands-Free Voice Order</p>
                <h3 className="font-display text-2xl font-extrabold tracking-tight">
                  Speak naturally. Your cart builds itself.
                </h3>
                <p className="text-xs sm:text-sm text-[var(--muted)]">
                  Tap the mic inside COMER and say what you crave—items, quantities, and drinks map
                  to live store stock automatically.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
                    <Mic className="w-5 h-5" />
                  </span>
                  <div className="flex items-center gap-1 h-8 flex-1">
                    {[0.4, 0.9, 0.6, 1, 0.7, 0.85, 0.5, 0.95, 0.65, 0.8, 0.5].map((h, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full bg-[var(--accent)] animate-voice-bar"
                        style={{
                          height: `${Math.round(h * 28)}px`,
                          animationDelay: `${i * 110}ms`,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs font-medium italic text-[var(--text)]">
                  &ldquo;Add two spicy chicken burger combos and chilled mango juice from{' '}
                  {neighborhood}.&rdquo;
                </p>
              </div>

              <button
                type="button"
                onClick={() => jumpToAuth('signup')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--text)] text-[var(--bg)] hover:opacity-90 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity"
              >
                <span>Sign up to try Voice Order</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </RevealBlock>
        </section>

        {/* SECTION 4: Scroll-Revealed How It Works + Final CTA */}
        <section
          id="how-it-works"
          className="py-12 sm:py-16 border-t border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <RevealBlock className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: '01.',
                  title: 'Pick your Nairobi neighborhood',
                  desc: 'Set Kilimani, Westlands, Lavington, Karen, or CBD once so delivery fees and ETAs stay accurate.',
                  icon: MapPin,
                },
                {
                  num: '02.',
                  title: 'Beat markups across 28 stores',
                  desc: 'Compare Greenspoon, Carrefour, Naivas, Quickmart, KFC, and Artcaffé side by side.',
                  icon: TrendingDown,
                },
                {
                  num: '03.',
                  title: 'Track live & pay with M-Pesa',
                  desc: 'Watch courier progress stream in real time while earning COMER Rewards on every order.',
                  icon: Truck,
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-[var(--accent)]">
                        {step.num}
                      </span>
                      <Icon className="w-5 h-5 text-[var(--accent)]" />
                    </div>
                    <h3 className="text-lg font-bold text-[var(--text)]">{step.title}</h3>
                    <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                );
              })}
            </RevealBlock>

            <RevealBlock
              delayMs={100}
              className="rounded-3xl bg-gradient-to-r from-[#FF7A1A] via-[#EA580C] to-[#C2410C] text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-xl"
            >
              <div className="space-y-2 max-w-xl">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Ready to order smarter across Nairobi?
                </h2>
                <p className="text-xs sm:text-sm text-white/90">
                  Create your free COMER account in seconds to claim 120 Welcome Rewards points and
                  sync your baskets.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToAuth('login')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/40 bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => jumpToAuth('signup')}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-white text-[#C2410C] hover:bg-orange-50 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-md"
                >
                  <span>Create Free Account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* SECTION 5: About Us */}
        <section id="about-us" className="py-14 sm:py-20 border-t border-[var(--border)] bg-[var(--bg)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs font-bold text-[var(--accent)] tracking-wide">
                  About COMER
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text)]">
                  Built in Nairobi to bring transparency to every delivery basket.
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  COMER unifies organic grocers, neighborhood supermarkets, pharmacies, coffee
                  roasters, and kitchens in one clean workspace—so households and teams can compare
                  identical shelf prices, place hands-free voice orders, and track couriers live
                  without paying hidden markups.
                </p>
                <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[var(--border)]">
                  <div>
                    <p className="font-mono text-xl font-extrabold text-[var(--accent)] tabular-nums">
                      28
                    </p>
                    <p className="text-xs text-[var(--muted)]">Nairobi merchants</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-extrabold text-[var(--text)] tabular-nums">
                      195+
                    </p>
                    <p className="text-xs text-[var(--muted)]">Foods, drinks &amp; care</p>
                  </div>
                  <div>
                    <p className="font-mono text-xl font-extrabold text-[var(--text)] tabular-nums">
                      22 min
                    </p>
                    <p className="text-xs text-[var(--muted)]">Average dispatch ETA</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden">
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--surface)]">
                    <img
                      src="/src/assets/images/store_greenspoon_kenya_1796113451725.jpg"
                      alt="Fresh organic produce and groceries"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-bold text-[var(--text)]">Organic &amp; Staples</p>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Greenspoon, Zucchini, Carrefour, Naivas &amp; Quickmart
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden mt-6">
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--surface)]">
                    <img
                      src="/src/assets/images/store_nairobi_street_kitchen_1796113451833.jpg"
                      alt="Nairobi kitchens and hot meals"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-sm font-bold text-[var(--text)]">Local Kitchens</p>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      Hot meals, coffee roasters &amp; quick-service favorites
                    </p>
                  </div>
                </div>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* SECTION 6: Contact Us */}
        <section
          id="contact-us"
          className="py-14 sm:py-20 border-t border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-bold text-[var(--accent)] tracking-wide">
                  Contact us
                </p>
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-[var(--text)]">
                  Partner with COMER or reach support.
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  Questions about merchant onboarding, delivery coverage in Nairobi, or an active
                  order? Send our local team a note and we&apos;ll reply promptly.
                </p>
                <div className="space-y-2 pt-2 text-xs text-[var(--text)]">
                  <p>
                    <span className="font-semibold">Support email:</span>{' '}
                    <span className="text-[var(--muted)]">support@comer.co.ke</span>
                  </p>
                  <p>
                    <span className="font-semibold">Dispatch hub:</span>{' '}
                    <span className="text-[var(--muted)]">Kilimani · Westlands · Nairobi CBD</span>
                  </p>
                  <p>
                    <span className="font-semibold">Operating hours:</span>{' '}
                    <span className="text-[var(--muted)]">Daily, 7:00 AM – 11:30 PM EAT</span>
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
                {contactSubmitted ? (
                  <div className="py-6 space-y-3">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--accent)]">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Message received</span>
                    </div>
                    <p className="text-sm text-[var(--muted)]">
                      Thanks, {contactName || 'friend'}. Our Nairobi support team has received your
                      message and will reply to {contactEmail || 'your inbox'} shortly.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContactSubmitted(false);
                        setContactMessage('');
                      }}
                      className="px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
                    >
                      Send another message
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) return;
                      setContactSubmitted(true);
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="contact-name" className="text-xs font-semibold">
                          Your Name
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Amani Ochieng"
                          className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="contact-email" className="text-xs font-semibold">
                          Email Address
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="contact-message" className="text-xs font-semibold">
                        How can we help?
                      </label>
                      <textarea
                        id="contact-message"
                        rows={3}
                        required
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Store partnership inquiry, delivery question, or feedback..."
                        className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>Send Message</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}
              </div>
            </RevealBlock>
          </div>
        </section>

        <footer className="border-t border-[var(--border)] bg-[var(--bg)] py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--muted)]">
            <div className="flex items-center gap-2.5">
              <span className="w-5 h-5 rounded-md bg-white border border-[var(--border)] overflow-hidden inline-flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
                />
              </span>
              <span>COMER · Kilimani · Westlands · Lavington · Kileleshwa · Karen · CBD</span>
            </div>
            <span className="tabular-nums">28 merchants · 195 items · 138 live price quotes</span>
          </div>
        </footer>
      </div>
    );
  }

  // Modal Overlay Variant (for guests signing in from inside the store)
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-3xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 max-h-[92vh] animate-modal-in">
        {/* Left COMER Orange & White Showcase Panel */}
        <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-8 overflow-hidden bg-gradient-to-br from-[#FF7A1A] via-[#EA580C] to-[#C2410C] text-white">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-12 w-64 h-64 rounded-full bg-black/15 blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-white border border-black/10 overflow-hidden shadow-md flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
                alt=""
                aria-hidden="true"
                className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
              />
            </span>
            <div>
              <p className="font-display text-2xl font-extrabold tracking-tight text-white leading-none">
                COMER
              </p>
              <p className="text-xs font-semibold text-white/85 mt-0.5">
                Food · Groceries · Live Price Intelligence
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-3.5 my-6">
            <div className="animate-float-slow rounded-2xl bg-white p-4 shadow-lg flex items-center gap-3.5 text-zinc-950">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center shrink-0">
                <TrendingDown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold">Beat Store Markups</p>
                <p className="text-[11px] text-zinc-600 tabular-nums">
                  Save up to KES 480 per basket across 28 stores
                </p>
              </div>
            </div>

            <div className="animate-float-delayed ml-5 rounded-2xl bg-white p-4 shadow-lg flex items-center gap-3.5 text-zinc-950">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#EA580C] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold">22 min Average Delivery</p>
                <p className="text-[11px] text-zinc-600">
                  Live courier map · M-Pesa Express &amp; Card
                </p>
              </div>
            </div>

            <div className="animate-float-slow rounded-2xl bg-zinc-950 text-white p-4 shadow-xl flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B00] text-white flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold">120 Welcome Rewards Points</p>
                <p className="text-[11px] text-zinc-300">
                  Code <span className="font-mono font-bold text-[#FF8B42]">COMER20</span> for 20%
                  off
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 space-y-1">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-white leading-tight">
              Anything from Nairobi kitchens &amp; organic aisles, priced right.
            </h2>
            <p className="text-xs font-medium text-white/85 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Cloud-synced baskets &amp; rewards across devices</span>
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 overflow-y-auto slim-scroll max-h-[92vh]">{authCardContent}</div>
      </div>
    </div>
  );
}
