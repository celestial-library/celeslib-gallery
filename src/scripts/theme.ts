type Theme = 'theme-dark' | 'theme-light' | 'theme-system';

const KEY = 'global_theme';

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolve(theme: Theme): boolean {
  if (theme === 'theme-light') return false;
  if (theme === 'theme-dark') return true;
  return systemPrefersDark();
}

function apply(theme: Theme): void {
  document.documentElement.classList.toggle('dark', resolve(theme));
  document.querySelectorAll<HTMLElement>('.theme-btn').forEach((btn) => {
    const active = btn.dataset.theme === theme;
    btn.classList.toggle('ring-2', active);
    btn.classList.toggle('ring-indigo-500', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

export function setGlobalTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme);
  apply(theme);
}

function currentTheme(): Theme {
  const stored = localStorage.getItem(KEY) as Theme | null;
  return stored === 'theme-light' || stored === 'theme-system' || stored === 'theme-dark' ? stored : 'theme-dark';
}

function init(): void {
  apply(currentTheme());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (currentTheme() === 'theme-system') apply('theme-system');
  });
}

declare global {
  interface Window {
    setGlobalTheme: (theme: Theme) => void;
    toggleTheme: () => void;
  }
}

window.setGlobalTheme = setGlobalTheme;
window.toggleTheme = () => setGlobalTheme(resolve(currentTheme()) ? 'theme-light' : 'theme-dark');

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}

document.addEventListener('astro:page-load', init);
