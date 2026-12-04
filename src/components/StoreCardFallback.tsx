import { Pill, ShoppingBag, Sparkles, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { getStoreLogoUrl } from '../lib/store-logos';
import type { Store } from '../types/kula';

interface StoreLogoBadgeProps {
  storeSlug?: string;
  storeName: string;
  category?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function StoreLogoBadge({
  storeSlug,
  storeName,
  category,
  size = 'md',
}: StoreLogoBadgeProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const logoUrl = getStoreLogoUrl(storeSlug || '') || getStoreLogoUrl(storeName);

  const dims =
    size === 'sm'
      ? 'w-7 h-7 rounded-lg p-0.5'
      : size === 'lg'
      ? 'w-12 h-12 rounded-xl p-1.5'
      : 'w-9 h-9 rounded-xl p-1';

  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';

  const Icon =
    category === 'pharmacy'
      ? Pill
      : category === 'supermarket'
      ? ShoppingBag
      : category === 'essentials'
      ? Sparkles
      : UtensilsCrossed;

  if (logoUrl && !logoFailed) {
    return (
      <div
        className={`${dims} bg-white border border-[var(--border)] flex items-center justify-center overflow-hidden shrink-0 shadow-xs`}
      >
        <img
          src={logoUrl}
          alt={`${storeName} logo`}
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0`}
    >
      <Icon className={`${iconSize} text-[var(--accent)]`} />
    </div>
  );
}

interface StoreVisualProps {
  store: Store;
  className?: string;
}

export function StoreVisual({ store, className = 'w-full h-48' }: StoreVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const logoUrl = getStoreLogoUrl(store.slug) || getStoreLogoUrl(store.name);

  if (store.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[var(--surface)] ${className}`}>
        <img
          src={store.imageUrl}
          alt={store.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        {logoUrl && !logoFailed && (
          <div className="absolute bottom-3 left-3 w-12 h-12 rounded-xl bg-white border border-black/10 p-1.5 shadow-md flex items-center justify-center overflow-hidden">
            <img
              src={logoUrl}
              alt={`${store.name} logo`}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-contain"
            />
          </div>
        )}
      </div>
    );
  }

  const Icon =
    store.category === 'pharmacy'
      ? Pill
      : store.category === 'supermarket'
      ? ShoppingBag
      : store.category === 'essentials'
      ? Sparkles
      : UtensilsCrossed;

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center p-6 bg-gradient-to-br from-emerald-500/8 via-[var(--surface)] to-zinc-500/8 ${className}`}
    >
      {logoUrl && !logoFailed ? (
        <div className="w-24 h-24 rounded-2xl border border-[var(--border)] bg-white p-3 shadow-sm flex items-center justify-center mb-3 overflow-hidden transition-transform duration-300 group-hover:scale-[1.03]">
          <img
            src={logoUrl}
            alt={`${store.name} logo`}
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="w-full h-full object-contain"
          />
        </div>
      ) : (
        <div className="w-14 h-14 rounded-2xl border border-[var(--accent)]/30 bg-[var(--card)] flex items-center justify-center mb-3">
          <Icon className="w-7 h-7 text-[var(--accent)]" />
        </div>
      )}
      <span className="text-xs font-medium text-[var(--muted)] tracking-wide uppercase">
        {store.category}
      </span>
      <span className="mt-1 text-sm font-semibold text-[var(--text)] text-center line-clamp-1">
        {store.name}
      </span>
    </div>
  );
}
