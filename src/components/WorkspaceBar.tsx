import {
  Check,
  Download,
  LogIn,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type React from 'react';
import { useState } from 'react';
import { usePWAInstall } from '../lib/pwa';
import {
  CUSTOM_THEME_PRESETS,
  getContrastRatio,
  inferBaseFromBg,
  useTheme,
} from '../lib/theme';
import type { ColabStatus, CustomThemeConfig, ThemeMode } from '../types/kula';

interface WorkspaceBarProps {
  colab: ColabStatus;
  onOpenColabModal: () => void;
  onOpenVoiceOrder: () => void;
  user: {
    uid: string;
    displayName: string | null;
    email: string | null;
    emailVerified?: boolean;
  } | null;
  rewardsPoints: number;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onResendVerification?: () => Promise<void>;
  onSignOut: () => void;
  authLoading: boolean;
}

export function WorkspaceBar({
  colab,
  onOpenColabModal,
  onOpenVoiceOrder,
  user,
  rewardsPoints,
  onOpenAuth,
  onResendVerification,
  onSignOut,
  authLoading,
}: WorkspaceBarProps) {
  const { mode, setMode, customTheme, setCustomTheme, resetCustomTheme } = useTheme();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showCustomStudio, setShowCustomStudio] = useState(false);
  const [verifSent, setVerifSent] = useState(false);

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
    { id: 'custom', label: 'Custom', icon: Palette },
  ];

  const handleSelectTheme = (id: ThemeMode, e: React.MouseEvent<HTMLElement>) => {
    setMode(id, e);
    if (id === 'custom') {
      setShowCustomStudio(true);
    }
  };

  const updateColorField = (
    field: keyof Pick<CustomThemeConfig, 'bg' | 'surface' | 'card' | 'text' | 'accent'>,
    value: string
  ) => {
    const next: CustomThemeConfig = {
      ...customTheme,
      id: 'custom-user',
      name: 'Custom Studio',
      [field]: value,
    };
    if (field === 'bg') {
      next.base = inferBaseFromBg(value);
    }
    setCustomTheme(next, { animate: false, activateCustom: mode !== 'custom' });
  };

  const contrastRatio = getContrastRatio(customTheme.text, customTheme.bg);
  const contrastGrade =
    contrastRatio >= 7 ? 'AAA' : contrastRatio >= 4.5 ? 'AA' : 'Low contrast';

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Colab Tunnel Status & Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenColabModal}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Server
              className={`w-3.5 h-3.5 ${colab.connected ? 'text-[var(--accent)]' : 'text-amber-500'}`}
            />
            <span>
              {colab.connected
                ? `Colab AI Online: ${colab.models[0] || 'qwen3:8b'}`
                : 'Connect Colab AI'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenVoiceOrder}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Voice Order</span>
          </button>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Install App</span>
            </button>
          )}

          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Install on iOS</span>
            </button>
          )}
        </div>

        {/* Right: Theme Switcher + Firebase Google Sign-In */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Theme mode"
              className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border)] bg-[var(--card)]"
            >
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={(e) => handleSelectTheme(opt.id, e)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon
                      key={active ? `${opt.id}-active` : opt.id}
                      className={`w-3.5 h-3.5 ${active ? 'animate-theme-icon' : ''}`}
                    />
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {mode === 'custom' && (
              <button
                type="button"
                onClick={() => setShowCustomStudio(true)}
                aria-label="Customize theme colors"
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden md:inline">Customize</span>
              </button>
            )}
          </div>

          {user ? (
            <div className="flex items-center gap-2.5 text-xs">
              <div className="hidden sm:flex items-center gap-2 text-[var(--muted)]">
                <span className="w-6 h-6 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] font-bold inline-flex items-center justify-center uppercase shrink-0">
                  {(user.displayName || user.email || 'C').slice(0, 1)}
                </span>
                <span className="font-medium text-[var(--text)] max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[var(--accent)] font-semibold">
                  {rewardsPoints.toLocaleString()} pts
                </span>
                {user.emailVerified === false && onResendVerification && (
                  <button
                    type="button"
                    onClick={() => {
                      void onResendVerification().then(() => setVerifSent(true));
                    }}
                    className="ml-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold hover:bg-amber-500/25 cursor-pointer"
                  >
                    {verifSent ? 'Email sent' : 'Verify email'}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--text)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                disabled={authLoading}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Log in</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                disabled={authLoading}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[var(--text)] hover:opacity-90 text-[var(--bg)] text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <span>Sign up</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {showCustomStudio && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-theme-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCustomStudio(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--text)] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto slim-scroll animate-modal-in">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="custom-theme-title" className="text-lg font-bold tracking-tight">
                  Custom Theme Studio
                </h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Pick a curated palette or fine-tune canvas, card, text, and accent colors.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomStudio(false)}
                aria-label="Close custom theme studio"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Curated Presets */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--muted)]">Curated presets</span>
              <div className="grid grid-cols-2 gap-2.5">
                {CUSTOM_THEME_PRESETS.map((preset) => {
                  const isSelected = customTheme.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={(e) => {
                        setCustomTheme(preset, {
                          animate: true,
                          origin: e,
                          activateCustom: true,
                        });
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                          : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{preset.name}</p>
                        <p className="text-[11px] text-[var(--muted)] capitalize">
                          {preset.base} base
                        </p>
                      </div>
                      <div className="flex items-center -space-x-1 shrink-0">
                        <span
                          className="w-4 h-4 rounded-full border border-black/20"
                          style={{ backgroundColor: preset.bg }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-black/20"
                          style={{ backgroundColor: preset.card }}
                        />
                        <span
                          className="w-4 h-4 rounded-full border border-black/20"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Base Polarity */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                <p className="text-xs font-semibold">Base polarity</p>
                <p className="text-[11px] text-[var(--muted)]">
                  Controls dark/light surface borders and Tailwind dark utilities
                </p>
              </div>
              <div className="inline-flex p-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                {(['light', 'dark'] as const).map((b) => {
                  const isBaseActive = customTheme.base === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={(e) =>
                        setCustomTheme(
                          {
                            ...customTheme,
                            id: 'custom-user',
                            name: 'Custom Studio',
                            base: b,
                          },
                          { animate: true, origin: e, activateCustom: true }
                        )
                      }
                      className={`min-h-[30px] px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                        isBaseActive
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                          : 'text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Pickers */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[var(--muted)]">Color tokens</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'bg', label: 'Background' },
                    { key: 'surface', label: 'Surface' },
                    { key: 'card', label: 'Card' },
                    { key: 'text', label: 'Text' },
                    { key: 'accent', label: 'Accent' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] cursor-pointer"
                  >
                    <span className="text-xs font-medium">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[var(--muted)] uppercase">
                        {customTheme[item.key]}
                      </span>
                      <input
                        type="color"
                        aria-label={`${item.label} color`}
                        value={customTheme[item.key]}
                        onChange={(e) => updateColorField(item.key, e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer border border-[var(--border)] bg-transparent p-0"
                      />
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Contrast & Live Check */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold">Text / Background Contrast</p>
                <p className="text-[11px] text-[var(--muted)]">
                  WCAG readability check for your current palette
                </p>
              </div>
              <span
                className={`font-mono text-xs font-semibold px-2.5 py-1 rounded-md ${
                  contrastRatio >= 4.5
                    ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {contrastRatio.toFixed(1)}:1 · {contrastGrade}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  resetCustomTheme(e);
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCustomStudio(false)}
                className="min-h-[38px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-backdrop-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl p-6 space-y-4 animate-modal-in">
            <h3 className="text-base font-bold">Install COMER on iPhone / iPad</h3>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
