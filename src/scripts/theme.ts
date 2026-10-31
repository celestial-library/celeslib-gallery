// ==========================================
// THEME
// ==========================================
export function getSystemTheme(): string {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'theme-dark' : 'theme-light';
}

export function applyTheme(theme: string) {
  document.documentElement.classList.remove('dark', 'theme-sepia');
  if (document.body) {
    document.body.style.backgroundColor = '';
    document.body.style.color = '';
  }
  
  let activeTheme = theme;
  if (theme === 'theme-system') {
    activeTheme = getSystemTheme();
  }

  if (activeTheme === 'theme-dark') {
    document.documentElement.classList.add('dark');
  } else if (activeTheme === 'theme-sepia') {
    document.documentElement.classList.add('theme-sepia');
    if (document.body) {
      document.body.style.backgroundColor = '#f4ecd8';
      document.body.style.color = '#5b4636';
    }
  }
}

// ==========================================
// FONT SETTINGS
// ==========================================
const FONT_SIZES = ['font-size-sm', 'font-size-md', 'font-size-lg'];
const FONT_SIZE_LABELS: Record<string, string> = { 'font-size-sm': 'Kecil', 'font-size-md': 'Sedang', 'font-size-lg': 'Besar' };

export function applyFontSettings() {
  const article = document.getElementById('reader-article');
  if (!article) return;

  const fontFamily = localStorage.getItem('reader_font_family') || 'font-family-serif';
  const fontSize = localStorage.getItem('reader_font_size') || 'font-size-md';

  article.classList.remove('font-family-serif', 'font-family-sans');
  article.classList.add(fontFamily);

  article.classList.remove('font-size-sm', 'font-size-md', 'font-size-lg');
  article.classList.add(fontSize);
}

export function updateFontSizeLabel() {
  const label = document.getElementById('fontSizeLabel');
  if (!label) return;
  const current = localStorage.getItem('reader_font_size') || 'font-size-md';
  label.textContent = FONT_SIZE_LABELS[current] || 'Sedang';
}

export function highlightActiveButtons() {
  const currentTheme = localStorage.getItem('global_theme') || 'theme-dark';
  const currentFont = localStorage.getItem('reader_font_family') || 'font-family-serif';

  document.querySelectorAll('.theme-btn').forEach(btn => {
    const isActive = (btn as HTMLElement).dataset.theme === currentTheme;
    btn.classList.toggle('bg-indigo-600', isActive);
    btn.classList.toggle('!text-white', isActive);
    btn.classList.toggle('border-indigo-600', isActive);
    btn.classList.toggle('shadow-sm', isActive);
    btn.classList.toggle('bg-zinc-100', !isActive);
    btn.classList.toggle('dark:bg-zinc-800', !isActive);
  });
  document.querySelectorAll('.font-btn').forEach(btn => {
    const isActive = (btn as HTMLElement).dataset.font === currentFont;
    btn.classList.toggle('bg-indigo-600', isActive);
    btn.classList.toggle('!text-white', isActive);
    btn.classList.toggle('border-indigo-600', isActive);
    btn.classList.toggle('shadow-sm', isActive);
    btn.classList.toggle('bg-zinc-100', !isActive);
    btn.classList.toggle('dark:bg-zinc-800', !isActive);
  });
  updateFontSizeLabel();
}

export function showReaderSections() {
  const isReadPage = document.body && document.body.dataset.readPage === 'true';
  const fontSection = document.getElementById('readerFontSection');
  const sizeSection = document.getElementById('readerSizeSection');
  
  if (isReadPage) {
    if (fontSection) fontSection.classList.remove('hidden');
    if (sizeSection) sizeSection.classList.remove('hidden');
  } else {
    if (fontSection) fontSection.classList.add('hidden');
    if (sizeSection) sizeSection.classList.add('hidden');
  }
}

// Global functions for inline handlers
declare global {
  interface Window {
    setGlobalTheme: (themeClass: string) => void;
    setGlobalFont: (fontClass: string) => void;
    stepFontSize: (direction: number) => void;
  }
}

export function initThemeUI() {
  applyFontSettings();
  showReaderSections();
  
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
    if(themeClass !== 'theme-system') localStorage.setItem('reader_theme', themeClass);
    applyTheme(themeClass);
    highlightActiveButtons();
  };

  window.setGlobalFont = function(fontClass: string) {
    localStorage.setItem('reader_font_family', fontClass);
    applyFontSettings();
    highlightActiveButtons();
  };

  window.stepFontSize = function(direction: number) {
    const current = localStorage.getItem('reader_font_size') || 'font-size-md';
    let idx = FONT_SIZES.indexOf(current);
    idx = Math.max(0, Math.min(FONT_SIZES.length - 1, idx + direction));
    localStorage.setItem('reader_font_size', FONT_SIZES[idx]);
    applyFontSettings();
    updateFontSizeLabel();
  };

  document.addEventListener('DOMContentLoaded', initThemeUI);
  document.addEventListener('astro:page-load', initThemeUI);
}
