// ==========================================
// THEME (dark / light / system)
// ==========================================
export function getSystemTheme(): string {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'theme-dark' : 'theme-light';
}

export function applyTheme(theme: string) {
  document.documentElement.classList.remove('dark');

  let activeTheme = theme;
  if (theme === 'theme-system') {
    activeTheme = getSystemTheme();
  }

  if (activeTheme === 'theme-dark') {
    document.documentElement.classList.add('dark');
  }
}

export function highlightActiveButtons() {
  const currentTheme = localStorage.getItem('global_theme') || 'theme-dark';

  document.querySelectorAll('.theme-btn').forEach(btn => {
    const isActive = (btn as HTMLElement).dataset.theme === currentTheme;
    btn.classList.toggle('bg-indigo-600', isActive);
    btn.classList.toggle('!text-white', isActive);
    btn.classList.toggle('border-indigo-600', isActive);
    btn.classList.toggle('shadow-sm', isActive);
    btn.classList.toggle('bg-zinc-100', !isActive);
    btn.classList.toggle('dark:bg-zinc-800', !isActive);
  });
}

// Global functions for inline handlers
declare global {
  interface Window {
    setGlobalTheme: (themeClass: string) => void;
  }
}

export function initThemeUI() {
  const settingsBtn = document.getElementById('globalSettingsToggleBtn');
  const settingsModal = document.getElementById('globalSettingsModal');
  const settingsCloseBtn = document.getElementById('globalSettingsCloseBtn');
  const gearSvg = document.getElementById('globalSettingsGearSvg');

  function openModal() {
    if(!settingsModal) return;
    highlightActiveButtons();
    settingsModal.classList.remove('hidden');
    settingsModal.classList.add('flex');
    if (window.innerWidth < 768) {
      document.body.style.overflow = 'hidden';
    }
    if (gearSvg) {
      gearSvg.classList.add('rotate-45', 'text-indigo-600', 'dark:text-indigo-400');
    }
    setTimeout(() => {
      settingsModal.classList.remove('opacity-0');
    }, 10);
  }

  function closeModal() {
    if(!settingsModal) return;
    settingsModal.classList.add('opacity-0');
    if (gearSvg) {
      gearSvg.classList.remove('rotate-45', 'text-indigo-600', 'dark:text-indigo-400');
    }
    document.body.style.overflow = '';
    setTimeout(() => { 
      settingsModal.classList.add('hidden');
      settingsModal.classList.remove('flex'); 
    }, 200);
  }

  function toggleModal(e?: Event) {
    if (e) e.stopPropagation();
    if(!settingsModal) return;
    if (settingsModal.classList.contains('hidden')) {
      openModal();
    } else {
      closeModal();
    }
  }

  if (settingsBtn && !settingsBtn.hasAttribute('data-theme-bound')) {
    settingsBtn.setAttribute('data-theme-bound', 'true');
    settingsBtn.addEventListener('click', toggleModal);
  }

  if (settingsCloseBtn && !settingsCloseBtn.hasAttribute('data-theme-bound')) {
    settingsCloseBtn.setAttribute('data-theme-bound', 'true');
    settingsCloseBtn.addEventListener('click', closeModal);
  }

  if (settingsModal && !settingsModal.hasAttribute('data-theme-bound')) {
    settingsModal.setAttribute('data-theme-bound', 'true');
    settingsModal.addEventListener('click', (e) => { 
      if (e.target === settingsModal) closeModal(); 
    });
  }

  if ((window as any)._themeKeydownHandler) {
    document.removeEventListener('keydown', (window as any)._themeKeydownHandler);
  }
  (window as any)._themeKeydownHandler = (e: KeyboardEvent) => { 
    if (e.key === 'Escape' && settingsModal && !settingsModal.classList.contains('hidden')) {
      closeModal();
    }
  };
  document.addEventListener('keydown', (window as any)._themeKeydownHandler);

  if (!(window as any)._themeMediaListenerBound) {
    (window as any)._themeMediaListenerBound = true;
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (localStorage.getItem('global_theme') === 'theme-system') {
        applyTheme('theme-system');
      }
    });
  }
}

if (typeof window !== 'undefined') {
  window.setGlobalTheme = function(themeClass: string) {
    localStorage.setItem('global_theme', themeClass);
    applyTheme(themeClass);
    highlightActiveButtons();
  };

  document.addEventListener('DOMContentLoaded', initThemeUI);
  document.addEventListener('astro:page-load', initThemeUI);
}
