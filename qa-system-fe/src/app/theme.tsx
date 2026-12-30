import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/** Concrete themes: each has a token block in index.css under `[data-theme="<id>"]` (ported from the ERP design system). */
export type ThemeId = 'light' | 'dark' | 'midnight' | 'graphite' | 'ocean';
/** What the user picks: a concrete theme or `system` (light/dark by OS preference). */
export type ThemeChoice = ThemeId | 'system';
export type ThemeFamily = 'light' | 'dark';

export interface ThemeDef {
  id: ThemeId;
  /** `dark` family also gets the `dark` class on <html> so `dark:` variants work. */
  family: ThemeFamily;
  /** Preview colours: sidebar / main bg / card / accent / text / border. */
  swatches: { sidebar: string; main: string; card: string; accent: string; text: string; border: string };
}

/** Swatch colours copied from the ERP design system; keep in sync with index.css when adding a theme. */
export const THEMES: ThemeDef[] = [
  { id: 'light', family: 'light', swatches: { sidebar: '#fbfbfc', main: '#f6f7f9', card: '#ffffff', accent: '#2f6fed', text: '#1d2433', border: '#e3e6eb' } },
  { id: 'dark', family: 'dark', swatches: { sidebar: '#15171c', main: '#111318', card: '#1e2128', accent: '#5b8cff', text: '#e6e8ec', border: '#2a2f38' } },
  { id: 'midnight', family: 'dark', swatches: { sidebar: '#0d1628', main: '#0b1222', card: '#142139', accent: '#4f8cff', text: '#e4eaf5', border: '#1f2e4a' } },
  { id: 'graphite', family: 'light', swatches: { sidebar: '#1f2329', main: '#f4f5f7', card: '#ffffff', accent: '#3d5bd9', text: '#c9ced6', border: '#dfe2e7' } },
  { id: 'ocean', family: 'light', swatches: { sidebar: '#0f3b43', main: '#f3f7f8', card: '#ffffff', accent: '#0e7c86', text: '#cfe4e7', border: '#dce7e9' } },
];
export const getThemeDef = (id: ThemeId): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[0]!;
const isThemeId = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

/** Kept for older imports. */
export type ThemePref = ThemeChoice;
const KEY = 'qa.theme'; // UI preference only

interface ThemeCtx {
  /** The user's choice (may be `system`). */
  theme: ThemeChoice;
  /** The concrete theme applied right now. */
  resolved: ThemeId;
  family: ThemeFamily;
  setTheme: (t: ThemeChoice) => void;
  /** Light <-> dark shortcut used by the command palette. */
  toggle: () => void;
}
const ThemeContext = createContext<ThemeCtx | null>(null);

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
/** Midnight is the default until the user picks something (an explicit "system" choice is stored and kept). */
export const DEFAULT_THEME: ThemeId = 'midnight';
function readPref(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return isThemeId(v) || v === 'system' ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(readPref);
  const [sys, setSys] = useState(systemDark);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSys(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const resolved: ThemeId = theme === 'system' ? (sys ? 'dark' : 'light') : theme;
  const family = getThemeDef(resolved).family;
  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute('data-theme', resolved);
    el.classList.toggle('dark', family === 'dark');
  }, [resolved, family]);
  const setTheme = useCallback((t: ThemeChoice) => {
    setThemeState(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* UI preference only */
    }
  }, []);
  const value = useMemo<ThemeCtx>(
    () => ({ theme, resolved, family, setTheme, toggle: () => setTheme(family === 'dark' ? 'light' : 'dark') }),
    [theme, resolved, family, setTheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeCtx {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
