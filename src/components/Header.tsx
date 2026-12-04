import { ShoppingBag } from 'lucide-react';
import type { AppTab } from '../types/kula';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  cartCount: number;
  onOpenCart: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'discover', label: 'Discover' },
  { id: 'compare', label: 'Compare' },
  { id: 'concierge', label: 'MESERO' },
  { id: 'orders', label: 'Orders' },
  { id: 'vscode', label: 'VS Code' },
];

export function Header({ activeTab, onSelectTab, cartCount, onOpenCart }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Brand mark & single-line wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
        >
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white border border-[var(--border)] overflow-hidden shadow-xs shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
            <img
              src="/assets/aistudio/COMER_Logo_f14e0d5e.png"
              alt=""
              aria-hidden="true"
              className="w-full h-full object-contain -translate-x-[3%] translate-y-[10.5%] scale-[2.2]"
            />
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-[var(--text)]">
            COMER
          </span>
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded ${
                  active
                    ? 'text-[var(--text)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute left-0 right-0 -bottom-[17px] h-0.5 bg-[var(--accent)] rounded-full transition-all duration-200 origin-center ${
                    active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-2 transition-all duration-150 active:scale-[0.98] shadow-xs whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--accent)]"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-xs bg-black/20 px-1.5 py-0.5 rounded-md">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
