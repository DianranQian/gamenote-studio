export type UiTheme = 'paper' | 'dark' | 'light';
export type UiDensity = 'comfortable' | 'compact';

export const THEME_KEY = 'gamenote-studio.theme';
export const DENSITY_KEY = 'gamenote-studio.density';

export const UI_THEMES: {
  id: UiTheme;
  label: string;
  hint: string;
  swatch: [string, string, string];
}[] = [
  {
    id: 'paper',
    label: '纸墨',
    hint: '暖纸底色，偏手帐风',
    swatch: ['#f7efdf', '#fffaf0', '#cf755e'],
  },
  {
    id: 'dark',
    label: '深色',
    hint: '深灰底色，适合夜间',
    swatch: ['#17181c', '#262830', '#e08a72'],
  },
  {
    id: 'light',
    label: '素白',
    hint: '干净的白底，偏工具风',
    swatch: ['#f3f4f7', '#ffffff', '#c96a55'],
  },
];

export const UI_DENSITIES: { id: UiDensity; label: string; hint: string }[] = [
  { id: 'comfortable', label: '舒适', hint: '默认栏宽与留白' },
  { id: 'compact', label: '紧凑', hint: '收窄顶栏和侧栏，给画布更多空间' },
];

export function loadUiTheme(): UiTheme {
  const stored = localStorage.getItem(THEME_KEY);
  return stored === 'dark' || stored === 'light' ? stored : 'paper';
}

export function loadUiDensity(): UiDensity {
  return localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable';
}

export function applyUiTheme(theme: UiTheme): void {
  const root = document.documentElement;
  if (theme === 'paper') delete root.dataset.theme;
  else root.dataset.theme = theme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      theme === 'dark' ? '#17181c' : theme === 'light' ? '#f3f4f7' : '#f7efdf',
    );
  }
}

export function applyUiDensity(density: UiDensity): void {
  const root = document.documentElement;
  if (density === 'compact') root.dataset.density = 'compact';
  else delete root.dataset.density;
}
