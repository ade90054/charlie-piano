// Applies the chosen look: light, dark or the device's own setting, plus a
// background colour. The CSS does the rest through data-theme and data-bg.
import { settings, subscribe } from './store.js';

export const BACKGROUNDS = {
  cream: { name: 'Sunshine', light: '#fff8e7', dark: '#1b1914' },
  sky: { name: 'Sky', light: '#eaf5ff', dark: '#111a26' },
  mint: { name: 'Mint', light: '#e9f9ef', dark: '#0f1e18' },
  peach: { name: 'Peach', light: '#fff0e6', dark: '#221713' },
  lavender: { name: 'Lavender', light: '#f3eeff', dark: '#1a1527' },
};

const dark = matchMedia('(prefers-color-scheme: dark)');

export function resolvedTheme(s = settings()) {
  if (s.theme === 'dark' || s.theme === 'light') return s.theme;
  return dark.matches ? 'dark' : 'light';
}

export function applyTheme(s = settings()) {
  const theme = resolvedTheme(s);
  const bg = BACKGROUNDS[s.bg] ? s.bg : 'cream';
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.bg = bg;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BACKGROUNDS[bg][theme]);
}

export function startTheme() {
  applyTheme();
  subscribe((st) => applyTheme(st.settings));
  dark.addEventListener('change', () => applyTheme());
}
