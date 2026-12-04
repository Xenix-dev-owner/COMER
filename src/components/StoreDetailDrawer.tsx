import { ChevronDown, ChevronUp, Clock, MapPin, Phone, Plus, Search, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AddonOption, MenuItem, Store } from '../types/kula';
import { StoreLogoBadge, StoreVisual } from './StoreCardFallback';

interface StoreDetailDrawerProps {
  store: Store | null;
  menuItems: MenuItem[];
  onClose: () => void;
  onAddToCart: (
    item: MenuItem,
    store: Store,
    spiceLevel: string,
    addons: AddonOption[]
  ) => void;
}

export function StoreDetailDrawer({
  store,
  menuItems,
  onClose,
  onAddToCart,
}: StoreDetailDrawerProps) {
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [spice, setSpice] = useState('');
  const [selectedAddons, setSelectedAddons] = useState<AddonOption[]>([]);
  const [menuQuery, setMenuQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [branchesExpanded, setBranchesExpanded] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [branchRegionFilter, setBranchRegionFilter] = useState('All');
  const [visibleLimit, setVisibleLimit] = useState(60);

  useEffect(() => {
    setCustomizingItem(null);
    setMenuQuery('');
    setActiveCategory('All');
    setVisibleLimit(60);
    setBranchesExpanded(false);
    setBranchRegionFilter('All');
    setSelectedBranchId(store?.branches?.[0]?.id ?? null);
    if (!store) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store?.id, store, onClose]);

  useEffect(() => {
    setVisibleLimit(60);
  }, [activeCategory, menuQuery]);

  const storeItems = useMemo(
    () => (store ? menuItems.filter((m) => m.storeId === store.id) : []),
    [store, menuItems]
  );

  const menuCategories = useMemo(() => {
    const tags = Array.from(new Set(storeItems.map((m) => m.categoryTag).filter(Boolean)));
    return ['All', ...tags];
  }, [storeItems]);

  const filteredItems = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return storeItems.filter((item) => {
      if (activeCategory !== 'All' && item.categoryTag !== activeCategory) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.categoryTag.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [storeItems, activeCategory, menuQuery]);

  const branches = useMemo(() => store?.branches || [], [store]);

  const branchRegions = useMemo(() => {
    const regions = Array.from(new Set(branches.map((b) => b.region)));
    return ['All', ...regions];
  }, [branches]);

  const filteredBranches = useMemo(() => {
    if (branchRegionFilter === 'All') return branches;
    return branches.filter((b) => b.region === branchRegionFilter);
  }, [branches, branchRegionFilter]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || branches[0] || null,
    [branches, selectedBranchId]
  );

  const departments = useMemo(() => {
    if (!store?.departmentsJson) return [];
    try {
      const parsed = JSON.parse(store.departmentsJson);
      return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === 'string') : [];
    } catch {
      return [];
    }
  }, [store]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );

  if (!store) return null;

  const openItemCustomizer = (item: MenuItem) => {
    if (!item.isAvailable || item.priceKes <= 0) return;
    const options = item.spiceOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSpice(options[0] || 'Standard');
    setSelectedAddons([]);
    setCustomizingItem(item);
  };

  const parsedAddons = (item: MenuItem): AddonOption[] => {
    try {
      const list = JSON.parse(item.addonsJson);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };

  const toggleAddon = (addon: AddonOption) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.name === addon.name)
        ? prev.filter((a) => a.name !== addon.name)
        : [...prev, addon]
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-backdrop-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-full bg-[var(--card)] border-l border-[var(--border)] shadow-2xl flex flex-col overflow-hidden animate-drawer-in">
        {/* Store Hero Header */}
        <div className="relative shrink-0">
          <StoreVisual store={store} className="w-full h-44 sm:h-52" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close store drawer"
            className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 border-b border-[var(--border)] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <StoreLogoBadge
                storeSlug={store.slug}
                storeName={store.name}
                category={store.category}
                size="lg"
              />
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--text)] truncate">
                  {store.name}
                </h2>
                <p className="text-xs text-[var(--muted)] truncate">{store.locationName}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-sm font-semibold shrink-0">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {store.rating.toFixed(1)} ({store.reviewCount.toLocaleString()})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
            <span>
              {store.etaMinutes} min ·{' '}
              {store.deliveryFeeKes === 0
                ? 'Free delivery'
                : `KES ${store.deliveryFeeKes} delivery (Free over KES ${store.freeDeliveryThresholdKes.toLocaleString()})`}
            </span>
            {store.operator && <span>· {store.operator}</span>}
            {store.centralContact && (
              <span className="inline-flex items-center gap-1 text-[var(--text)] font-medium tabular-nums">
                <Phone className="w-3 h-3 text-[var(--accent)]" />
                {store.centralContact}
              </span>
            )}
          </div>

          {departments.length > 0 && (
            <p className="text-[11px] text-[var(--muted)]">
              <span className="font-semibold text-[var(--text)]">Departments: </span>
              {departments.join(' · ')}
            </p>
          )}

          {branches.length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text)] truncate">
                      {activeBranch
                        ? `Dispatching from ${activeBranch.name} (${activeBranch.region})`
                        : `${branches.length} Nairobi Branches`}
                    </p>
                    {activeBranch && (
                      <p className="text-[11px] text-[var(--muted)] truncate">
                        {activeBranch.address} · {activeBranch.hours}
                        {activeBranch.features.length > 0
                          ? ` · ${activeBranch.features.join(' · ')}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBranchesExpanded((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{branchesExpanded ? 'Hide branches' : `All ${branches.length} branches`}</span>
                  {branchesExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {branchesExpanded && (
                <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
                  {branchRegions.length > 2 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-1">
                      {branchRegions.map((reg) => (
                        <button
                          key={reg}
                          type="button"
                          onClick={() => setBranchRegionFilter(reg)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                            branchRegionFilter === reg
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {reg}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="max-h-48 overflow-y-auto slim-scroll space-y-1.5 py-1 px-1">
                    {filteredBranches.map((branch) => {
                      const isSelected = activeBranch?.id === branch.id;
                      return (
                        <button
                          key={branch.id}
                          type="button"
                          onClick={() => setSelectedBranchId(branch.id)}
                          className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[var(--accent)] bg-[var(--accent)]/8'
                              : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--muted)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--text)]">
                              {branch.name}
                            </span>
                            <span className="text-[11px] font-medium text-[var(--accent)] shrink-0">
                              {branch.region}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--muted)] mt-0.5">
                            {branch.address}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted)] mt-1">
                            <span className="inline-flex items-center gap-1 text-[var(--text)] font-medium">
                              <Clock className="w-3 h-3 text-[var(--accent)]" />
                              {branch.hours}
                            </span>
                            {branch.features.length > 0 && (
                              <span>· {branch.features.join(' · ')}</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {store.dealBanner && (
            <p className="text-xs font-semibold text-[var(--accent)]">{store.dealBanner}</p>
          )}

          {!customizingItem && storeItems.length > 2 && (
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
                <Search className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
                <input
                  type="text"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder={`Search ${storeItems.length} items in ${store.name}...`}
                  className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                />
                {menuQuery && (
                  <button
                    type="button"
                    onClick={() => setMenuQuery('')}
                    aria-label="Clear menu filter"
                    className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {menuCategories.length > 2 && (
                <div className="flex items-center gap-1.5 overflow-x-auto slim-scroll pb-1.5">
                  {menuCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        activeCategory === cat
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Menu List or Item Customizer */}
        <div className="flex-1 overflow-y-auto slim-scroll p-5 sm:p-6 space-y-3.5">
          {customizingItem ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold">{customizingItem.name}</h3>
                <button
                  type="button"
                  onClick={() => setCustomizingItem(null)}
                  className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Back to menu
                </button>
              </div>
              <p className="text-sm text-[var(--muted)]">{customizingItem.description}</p>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--text)]">
                  Spice &amp; Prep Preference
                </label>
                <div className="flex flex-wrap gap-2">
                  {customizingItem.spiceOptions
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSpice(opt)}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                          spice === opt
                            ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                </div>
              </div>

              {parsedAddons(customizingItem).length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--text)]">
                    Extras &amp; Pairings
                  </label>
                  <div className="space-y-2">
                    {parsedAddons(customizingItem).map((addon) => {
                      const checked = selectedAddons.some((a) => a.name === addon.name);
                      return (
                        <label
                          key={addon.name}
                          className="flex items-center justify-between p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAddon(addon)}
                              className="accent-[var(--accent)] w-4 h-4"
                            />
                            <span className="text-sm font-medium">{addon.name}</span>
                          </div>
                          <span className="font-mono tabular-nums text-xs text-[var(--muted)]">
                            +KES {addon.priceKes}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onAddToCart(customizingItem, store, spice, selectedAddons);
                  setCustomizingItem(null);
                }}
                className="w-full py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer tabular-nums"
              >
                Add to Cart · KES{' '}
                {(
                  customizingItem.priceKes +
                  selectedAddons.reduce((sum, a) => sum + a.priceKes, 0)
                ).toLocaleString()}
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold">No items match "{menuQuery}"</p>
              <button
                type="button"
                onClick={() => {
                  setMenuQuery('');
                  setActiveCategory('All');
                }}
                className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Reset menu filters
              </button>
            </div>
          ) : (
            <>
              {visibleItems.map((item) => {
                const canOrder = item.isAvailable && item.priceKes > 0;
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)]/50 transition-colors duration-150 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-xs text-[var(--muted)]">
                        {item.categoryTag} · {item.unitLabel}
                        {item.calories > 0 ? ` · ${item.calories} kcal` : ''}
                      </div>
                      <h4 className="text-base font-bold text-[var(--text)]">{item.name}</h4>
                      <p className="text-xs text-[var(--muted)] leading-relaxed">
                        {item.description}
                      </p>
                      <p className="font-mono tabular-nums text-sm font-semibold text-[var(--text)] pt-1">
                        {canOrder ? `KES ${item.priceKes.toLocaleString()}` : 'Price check in-store'}
                      </p>
                    </div>
                    {canOrder ? (
                      <button
                        type="button"
                        onClick={() => openItemCustomizer(item)}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    ) : (
                      <span className="min-h-[40px] px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] text-xs font-medium inline-flex items-center shrink-0">
                        Unpriced
                      </span>
                    )}
                  </div>
                );
              })}

              {filteredItems.length > visibleItems.length && (
                <div className="pt-2 pb-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 60)}
                    className="px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] cursor-pointer"
                  >
                    Load more items (showing {visibleItems.length} of {filteredItems.length})
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
