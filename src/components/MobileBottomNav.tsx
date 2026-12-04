import { Code2, Compass, Package, Scale, Sparkles } from 'lucide-react';
import type { AppTab } from '../types/kula';

interface MobileBottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: Array<{ id: AppTab; label: string; icon: typeof Compass }> = [
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'compare', label: 'Compare', icon: Scale },
  { id: 'concierge', label: 'MESERO', icon: Sparkles },
  { id: 'orders', label: 'Orders', icon: Package },
  { id: 'vscode', label: 'VS Code', icon: Code2 },
];

export function MobileBottomNav({ activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-5 h-14">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-all duration-150 active:scale-95 cursor-pointer ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-1/4 right-1/4 h-0.5 rounded-full bg-[var(--accent)]" />
                )}
                <Icon className="w-4 h-4" strokeWidth={active ? 2.4 : 1.8} />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
          );
        })}
      </div>
    </nav>
  );
}
