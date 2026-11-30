const storageKey = 'minetrack-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const modes = ['light', 'dark', 'system'];

function readThemeMode() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (modes.includes(saved)) return saved;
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
  const dark = mode === 'dark' || (mode === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17181C' : '#FFFFFF');
}

export function setThemeMode(value) {
  if (!modes.includes(value)) return;
  mode = value;
  try { localStorage.setItem(storageKey, value); } catch { /* Applies for the current session. */ }
  applyTheme();
  listeners.forEach(listener => listener());
}

export function initTheme() {
  applyTheme();
  systemTheme.addEventListener('change', applyTheme);
}
