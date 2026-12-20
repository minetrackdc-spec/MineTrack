const storageKey = 'minetrack-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const colors = {
  light: '#FFFFFF',
  dark: '#17181C',
  'light-blue': '#EEF6FF',
  'green-beige': '#F5EFE4',
};
const isThemeMode = (value) => value === 'system' || Object.hasOwn(colors, value);

function readThemeMode() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (isThemeMode(saved)) return saved;
  } catch { /* Storage can be unavailable in private contexts. */ }
  return 'system';
}

let mode = readThemeMode();
const listeners = new Set();

export function getThemeMode() {
  return mode;
}

export function subscribeThemeMode(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function applyTheme() {
  const theme = mode === 'system' ? (systemTheme.matches ? 'dark' : 'light') : mode;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[theme]);
}

export function setThemeMode(value) {
  if (!isThemeMode(value)) return;
  mode = value;
  try { localStorage.setItem(storageKey, value); } catch { /* Applies for the current session. */ }
  applyTheme();
  listeners.forEach(listener => listener());
}

export function initTheme() {
  applyTheme();
  systemTheme.addEventListener('change', applyTheme);
}
