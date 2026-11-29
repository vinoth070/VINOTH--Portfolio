export type ThemeId = 'light' | 'dark' | 'ocean' | 'sunset';

export interface ThemePalette {
  id: ThemeId;
  label: string;
  tagline: string;
  swatches: [string, string, string];
}

export const THEME_STORAGE_KEY = 'vinoth_portfolio_theme_v1';

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'light',
    label: 'Studio Light',
    tagline: 'Clean monochrome canvas',
    swatches: ['#FFFFFF', '#1E232A', '#B600A8'],
  },
  {
    id: 'dark',
    label: 'Dark Mode',
    tagline: 'Obsidian studio contrast',
    swatches: ['#0B0D11', '#EDF2F7', '#9D4EDD'],
  },
  {
    id: 'ocean',
    label: 'Ocean Blue',
    tagline: 'Deep marine & crisp sky',
    swatches: ['#EEF6FF', '#0B2545', '#0284C7'],
  },
  {
    id: 'sunset',
    label: 'Warm Sunset',
    tagline: 'Ivory linen & ember glow',
    swatches: ['#FFF7F0', '#381812', '#D94E28'],
  },
];

const VALID_THEMES = new Set<ThemeId>(['light', 'dark', 'ocean', 'sunset']);

export function getSavedTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && VALID_THEMES.has(raw as ThemeId)) {
      return raw as ThemeId;
    }
  } catch {
    // localStorage unavailable (private browsing / SSR)
  }
  return 'light';
}

export function applyTheme(theme: ThemeId): void {
  const safeTheme = VALID_THEMES.has(theme) ? theme : 'light';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', safeTheme);
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
  } catch {
    // ignore quota or storage access errors
  }
}
