import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CustomThemeConfig, ThemeMode } from '../types/kula';

export type ThemeTransitionOrigin =
  | React.MouseEvent<HTMLElement>
  | MouseEvent
  | HTMLElement
  | { x: number; y: number }
  | null
  | undefined;

export interface SetCustomThemeOptions {
  animate?: boolean;
  origin?: ThemeTransitionOrigin;
  activateCustom?: boolean;
}

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: 'light' | 'dark';
  setMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void;
  customTheme: CustomThemeConfig;
  setCustomTheme: (next: CustomThemeConfig, options?: SetCustomThemeOptions) => void;
  resetCustomTheme: (origin?: ThemeTransitionOrigin) => void;
}

const THEME_STORAGE_KEY = 'kula2_theme_mode';
const CUSTOM_THEME_STORAGE_KEY = 'kula2_custom_theme';

export const CUSTOM_THEME_PRESETS: CustomThemeConfig[] = [
  {
    id: 'comer-orange-white',
    name: 'COMER Logo Orange',
    base: 'light',
    bg: '#ffffff',
    surface: '#fff7f2',
    card: '#ffffff',
    text: '#16110e',
    accent: '#ea580c',
  },
  {
    id: 'comer-obsidian-orange',
    name: 'COMER Obsidian Orange',
    base: 'dark',
    bg: '#0c0907',
    surface: '#16110e',
    card: '#1e1713',
    text: '#fffaf6',
    accent: '#ff731d',
  },
  {
    id: 'savanna-sunset',
    name: 'Savanna Sunset',
    base: 'light',
    bg: '#fbf7f2',
    surface: '#f3ebe1',
    card: '#ffffff',
    text: '#1c140d',
    accent: '#d95f26',
  },
  {
    id: 'coastal-slate',
    name: 'Coastal Slate',
    base: 'dark',
    bg: '#0b1320',
    surface: '#121d2f',
    card: '#18263d',
    text: '#f1f5f9',
    accent: '#38bdf8',
  },
];

const DEFAULT_CUSTOM_THEME: CustomThemeConfig = CUSTOM_THEME_PRESETS[0];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeHex(hex: string, fallback: string): string {
  return HEX_COLOR_RE.test(hex) ? hex.toLowerCase() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#000000').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(hexA: string, hexB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(
    r1 * w + r2 * (1 - w),
    g1 * w + g2 * (1 - w),
    b1 * w + b2 * (1 - w)
  );
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function inferBaseFromBg(bgHex: string): 'light' | 'dark' {
  return getRelativeLuminance(bgHex) < 0.25 ? 'dark' : 'light';
}

function computeDerivedVars(theme: CustomThemeConfig) {
  const bg = normalizeHex(theme.bg, DEFAULT_CUSTOM_THEME.bg);
  const surface = normalizeHex(theme.surface, DEFAULT_CUSTOM_THEME.surface);
  const card = normalizeHex(theme.card, DEFAULT_CUSTOM_THEME.card);
  const text = normalizeHex(theme.text, DEFAULT_CUSTOM_THEME.text);
  const accent = normalizeHex(theme.accent, DEFAULT_CUSTOM_THEME.accent);

  const muted = mixHex(text, bg, 0.65);
  const border = mixHex(text, bg, theme.base === 'dark' ? 0.18 : 0.14);
  const accentHover =
    theme.base === 'dark'
      ? mixHex(accent, '#ffffff', 0.85)
      : mixHex(accent, '#000000', 0.86);
  const accentLum = getRelativeLuminance(accent);
  const accentFg = accentLum > 0.44 ? '#09090b' : '#ffffff';

  return {
    '--bg': bg,
    '--surface': surface,
    '--card': card,
    '--text': text,
    '--muted': muted,
    '--border': border,
    '--accent': accent,
    '--accent-hover': accentHover,
    '--accent-fg': accentFg,
  } as const;
}

const CUSTOM_CSS_KEYS = [
  '--bg',
  '--surface',
  '--card',
  '--text',
  '--muted',
  '--border',
  '--accent',
  '--accent-hover',
  '--accent-fg',
] as const;

function readInitialCustomTheme(): CustomThemeConfig {
  if (typeof window === 'undefined') return DEFAULT_CUSTOM_THEME;
  try {
    const raw = window.localStorage.getItem(CUSTOM_THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_THEME;
    const parsed = JSON.parse(raw) as Partial<CustomThemeConfig>;
    const bg = normalizeHex(String(parsed.bg || ''), DEFAULT_CUSTOM_THEME.bg);
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : 'custom-user',
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : 'Custom Studio',
      base:
        parsed.base === 'light' || parsed.base === 'dark'
          ? parsed.base
          : inferBaseFromBg(bg),
      bg,
      surface: normalizeHex(String(parsed.surface || ''), DEFAULT_CUSTOM_THEME.surface),
      card: normalizeHex(String(parsed.card || ''), DEFAULT_CUSTOM_THEME.card),
      text: normalizeHex(String(parsed.text || ''), DEFAULT_CUSTOM_THEME.text),
      accent: normalizeHex(String(parsed.accent || ''), DEFAULT_CUSTOM_THEME.accent),
    };
  } catch {
    return DEFAULT_CUSTOM_THEME;
  }
}

function resolvePolarity(
  mode: ThemeMode,
  systemDark: boolean,
  customTheme: CustomThemeConfig
): 'light' | 'dark' {
  if (mode === 'system') return systemDark ? 'dark' : 'light';
  if (mode === 'custom') return customTheme.base;
  return mode;
}

function applyThemeToDom(
  mode: ThemeMode,
  resolved: 'light' | 'dark',
  customTheme: CustomThemeConfig
) {
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }

  let themeColor = resolved === 'dark' ? '#0c0907' : '#ea580c';
  if (mode === 'custom') {
    root.dataset.theme = 'custom';
    const vars = computeDerivedVars(customTheme);
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }
    themeColor = vars['--accent'];
  } else {
    delete root.dataset.theme;
    for (const key of CUSTOM_CSS_KEYS) {
      root.style.removeProperty(key);
    }
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', themeColor);
  }
}

function resolveOriginPoint(origin?: ThemeTransitionOrigin): { x: number; y: number } {
  const fallback = {
    x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 160) : 0,
    y: 28,
  };
  if (!origin || typeof window === 'undefined') return fallback;

  if (origin instanceof HTMLElement) {
    const rect = origin.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  if ('x' in origin && 'y' in origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
    return { x: origin.x, y: origin.y };
  }

  if ('clientX' in origin && 'clientY' in origin) {
    // Keyboard activation on buttons emits clientX = 0, clientY = 0; prefer button center
    if (origin.clientX === 0 && origin.clientY === 0 && 'currentTarget' in origin && origin.currentTarget instanceof HTMLElement) {
      const rect = origin.currentTarget.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return { x: origin.clientX, y: origin.clientY };
  }

  return fallback;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'system',
  resolved: 'light',
  setMode: () => {},
  customTheme: DEFAULT_CUSTOM_THEME,
  setCustomTheme: () => {},
  resetCustomTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'system';
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system' || saved === 'custom') {
      return saved;
    }
    return 'system';
  });

  const [customTheme, setCustomThemeState] = useState<CustomThemeConfig>(readInitialCustomTheme);

  const [systemDark, setSystemDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const fallbackTimerRef = useRef<number | null>(null);
  const activeTransitionRef = useRef<{ skipTransition?: () => void } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved = resolvePolarity(mode, systemDark, customTheme);

  useEffect(() => {
    applyThemeToDom(mode, resolved, customTheme);
  }, [mode, resolved, customTheme]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const triggerThemeAnimation = (
    commitState: () => void,
    nextMode: ThemeMode,
    nextCustom: CustomThemeConfig,
    origin?: ThemeTransitionOrigin
  ) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      commitState();
      return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nextResolved = resolvePolarity(nextMode, systemDark, nextCustom);

    if (prefersReducedMotion) {
      commitState();
      applyThemeToDom(nextMode, nextResolved, nextCustom);
      return;
    }

    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
        skipTransition: () => void;
      };
    };

    if (typeof docWithVT.startViewTransition === 'function') {
      try {
        activeTransitionRef.current?.skipTransition?.();
      } catch {
        // ignore if previous transition already finished
      }

      const { x, y } = resolveOriginPoint(origin);
      const endRadius =
        Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        ) + 24;

      const root = document.documentElement;
      root.classList.add('theme-transitioning', 'theme-vt-snapshot');

      const transition = docWithVT.startViewTransition(() => {
        flushSync(() => {
          commitState();
        });
        applyThemeToDom(nextMode, nextResolved, nextCustom);
      });
      activeTransitionRef.current = transition;

      transition.ready
        .then(() => {
          root.classList.remove('theme-vt-snapshot');
          const duration = 960;
          const glideCurve = 'cubic-bezier(0.16, 1, 0.3, 1)';

          // Instant-launch exponential radial reveal with an unhurried, silky settle
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration,
              easing: glideCurve,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          // Soft origin entrance fade so the opening wavefront blends organically
          root.animate(
            {
              opacity: [0.85, 1],
            },
            {
              duration: 220,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          // Lightweight GPU-only depth fade on the outgoing theme (no blur/scale seams)
          root.animate(
            {
              opacity: [1, 0.82],
            },
            {
              duration,
              easing: glideCurve,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        })
        .catch(() => {
          root.classList.remove('theme-vt-snapshot');
        });

      transition.finished
        .finally(() => {
          root.classList.remove('theme-transitioning', 'theme-vt-snapshot');
          if (activeTransitionRef.current === transition) {
            activeTransitionRef.current = null;
          }
        })
        .catch(() => {});
      return;
    }

    // Fallback smooth color cross-fade when View Transitions API is unavailable
    const root = document.documentElement;
    root.classList.add('theme-color-transition');
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
    }
    commitState();
    applyThemeToDom(nextMode, nextResolved, nextCustom);
    fallbackTimerRef.current = window.setTimeout(() => {
      root.classList.remove('theme-color-transition');
      fallbackTimerRef.current = null;
    }, 760);
  };

  const setMode = (next: ThemeMode, origin?: ThemeTransitionOrigin) => {
    if (next === mode) return;
    triggerThemeAnimation(
      () => {
        setModeState(next);
      },
      next,
      customTheme,
      origin
    );
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  };

  const setCustomTheme = (next: CustomThemeConfig, options?: SetCustomThemeOptions) => {
    const nextMode = options?.activateCustom ? 'custom' : mode;
    const applyUpdate = () => {
      setCustomThemeState(next);
      if (options?.activateCustom) {
        setModeState('custom');
      }
    };

    if (options?.animate) {
      triggerThemeAnimation(applyUpdate, nextMode, next, options.origin);
    } else {
      applyUpdate();
    }

    try {
      window.localStorage.setItem(CUSTOM_THEME_STORAGE_KEY, JSON.stringify(next));
      if (options?.activateCustom) {
        window.localStorage.setItem(THEME_STORAGE_KEY, 'custom');
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const resetCustomTheme = (origin?: ThemeTransitionOrigin) => {
    setCustomTheme(DEFAULT_CUSTOM_THEME, {
      animate: true,
      origin,
      activateCustom: true,
    });
  };

  return (
    <ThemeContext.Provider
      value={{ mode, resolved, setMode, customTheme, setCustomTheme, resetCustomTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
