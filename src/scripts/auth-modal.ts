// src/scripts/auth-modal.ts
declare global {
  interface Window {
    Clerk?: any;
  }
}

export function initLoginModal() {
  const openBtn = document.getElementById('openLoginModalBtn');
  const modal = document.getElementById('customLoginModal');
  const content = document.getElementById('customLoginModalContent');

  if (!modal || !content) return;

  // View Elements
  const loginView = document.getElementById('loginView');
  const signUpView = document.getElementById('signUpView');
  const otpView = document.getElementById('otpView');

  // Switch View Buttons
  const showSignUpBtn = document.getElementById('showSignUpBtn');
  const showLoginBtn = document.getElementById('showLoginBtn');
  const backToLoginBtn = document.getElementById('backToLoginBtn');

  // Forms
  const loginForm = document.getElementById('loginForm');
  const signUpForm = document.getElementById('signUpForm');
  const otpForm = document.getElementById('otpForm');

  // View Switcher Logic
  function showView(view: HTMLElement | null) {
    [loginView, signUpView, otpView].forEach(v => {
      if (v) v.classList.add('hidden');
      if (v) v.classList.remove('flex');
    });
    if (view) {
      view.classList.remove('hidden');
      view.classList.add('flex');
    }
  }

  if (showSignUpBtn) {
    showSignUpBtn.addEventListener('click', (e) => {
      e.preventDefault();
      showView(signUpView);
    });
  }

  if (showLoginBtn) {
    showLoginBtn.addEventListener('click', (e) => {
      e.preventDefault();
      showView(loginView);
    });
  }

  if (backToLoginBtn) {
    backToLoginBtn.addEventListener('click', (e) => {
      e.preventDefault();
      showView(loginView);
    });
  }

  let isOpen = false;

  function openModal() {
    if (!modal || !content) return;
    isOpen = true;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
    showView(loginView); // Reset to login view when opened
    void modal.offsetWidth;
    modal.classList.remove('opacity-0');
    content.classList.remove('translate-y-full', 'md:scale-95');
    content.classList.add('translate-y-0', 'md:scale-100');
  }

  function closeModal() {
    if (!modal || !content) return;
    isOpen = false;
    modal.classList.add('opacity-0');
    content.classList.remove('translate-y-0', 'md:scale-100');
    content.classList.add('translate-y-full', 'md:scale-95');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!isOpen && modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
    }, 300);
  }

  if (openBtn) {
    openBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openModal();
    });
  }

  // Global listener so any component can trigger login
  if ((window as any)._authOpenModalHandler) {
    window.removeEventListener('open-login-modal', (window as any)._authOpenModalHandler);
  }
  (window as any)._authOpenModalHandler = openModal;
  window.addEventListener('open-login-modal', openModal);

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  if ((window as any)._authKeydownHandler) {
    document.removeEventListener('keydown', (window as any)._authKeydownHandler);
  }
  (window as any)._authKeydownHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen) closeModal();
  };
  document.addEventListener('keydown', (window as any)._authKeydownHandler);

  // --- Authentication Logic ---
  
  // Set loading state for a button
  function setLoading(btn: HTMLButtonElement | null, isLoading: boolean, originalHtml: string) {
    if (!btn) return;
    if (isLoading) {
      btn.setAttribute('data-original-html', originalHtml);
      btn.disabled = true;
      btn.innerHTML = `<svg class="animate-spin h-5 w-5 text-current" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;
    } else {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
      btn.removeAttribute('data-original-html');
    }
  }

  // Restore buttons on back-forward cache (BFCache) hit
  if ((window as any)._authPageshowHandler) {
    window.removeEventListener('pageshow', (window as any)._authPageshowHandler);
  }
  (window as any)._authPageshowHandler = (e: PageTransitionEvent) => {
    if (e.persisted) {
      document.querySelectorAll<HTMLButtonElement>('button[data-original-html]').forEach(btn => {
        const originalHtml = btn.getAttribute('data-original-html');
        if (originalHtml) {
          btn.innerHTML = originalHtml;
        }
        btn.disabled = false;
        btn.removeAttribute('data-original-html');
      });
    }
  };
  window.addEventListener('pageshow', (window as any)._authPageshowHandler);

  // Helper to format Clerk errors
  function getClerkError(err: any) {
    if (err.errors && err.errors.length > 0) {
      const code = err.errors[0].code;
      if (code === 'captcha_invalid' || code === 'not_allowed_access') {
        return 'Pendaftaran gagal karena aktivitas mencurigakan. Silakan coba beberapa saat lagi.';
      }
      return err.errors[0].longMessage || err.errors[0].message || 'An error occurred';
    }
    return err.message || 'An error occurred';
  }

  // Login Form Submit
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (document.getElementById('loginEmail') as HTMLInputElement | null)?.value;
      const password = (document.getElementById('loginPassword') as HTMLInputElement | null)?.value;
      const btn = document.getElementById('loginSubmitBtn') as HTMLButtonElement | null;
      const errorEl = document.getElementById('loginError') as HTMLElement | null;
      
      if (!email || !password || !window.Clerk?.client || !btn || !errorEl) return;
      
      errorEl.classList.add('hidden');
      const originalHtml = btn.innerHTML;
      setLoading(btn, true, originalHtml);

      try {
        const res = await window.Clerk.client.signIn.create({
          identifier: email,
          password: password
        });
        
        if (res.status === "complete") {
          await window.Clerk.setActive({ session: res.createdSessionId });
          window.location.reload();
        } else {
          console.log("SignIn status not complete", res);
          setLoading(btn, false, originalHtml);
        }
      } catch (err: any) {
        console.error(err);
        errorEl.textContent = getClerkError(err);
        errorEl.classList.remove('hidden');
        setLoading(btn, false, originalHtml);
      }
    });
  }

  // Sign Up Form Submit
  if (signUpForm) {
    signUpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = (document.getElementById('signUpEmail') as HTMLInputElement | null)?.value;
      const password = (document.getElementById('signUpPassword') as HTMLInputElement | null)?.value;
      const btn = document.getElementById('signUpSubmitBtn') as HTMLButtonElement | null;
      const errorEl = document.getElementById('signUpError') as HTMLElement | null;
      
      if (!email || !password || !window.Clerk?.client || !btn || !errorEl) return;
      
      errorEl.classList.add('hidden');
      const originalHtml = btn.innerHTML;
      setLoading(btn, true, originalHtml);

      try {
        const res = await window.Clerk.client.signUp.create({
          emailAddress: email,
          password: password
        });
        
        await res.prepareEmailAddressVerification({ strategy: 'email_code' });
        showView(otpView);
        setLoading(btn, false, originalHtml);
      } catch (err: any) {
        console.error(err);
        errorEl.textContent = getClerkError(err);
        errorEl.classList.remove('hidden');
        setLoading(btn, false, originalHtml);
      }
    });
  }

  // OTP Verify Form Submit
  if (otpForm) {
    otpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = (document.getElementById('otpCode') as HTMLInputElement | null)?.value;
      const btn = document.getElementById('otpSubmitBtn') as HTMLButtonElement | null;
      const errorEl = document.getElementById('otpError') as HTMLElement | null;
      
      if (!code || !window.Clerk?.client || !btn || !errorEl) return;
      
      errorEl.classList.add('hidden');
      const originalHtml = btn.innerHTML;
      setLoading(btn, true, originalHtml);

      try {
        const attempt = await window.Clerk.client.signUp.attemptEmailAddressVerification({
          code: code
        });
        
        if (attempt.status === "complete") {
          await window.Clerk.setActive({ session: attempt.createdSessionId });
          window.location.reload();
        } else {
          console.log("Verification not complete", attempt);
          setLoading(btn, false, originalHtml);
        }
      } catch (err: any) {
        console.error(err);
        errorEl.textContent = getClerkError(err);
        errorEl.classList.remove('hidden');
        setLoading(btn, false, originalHtml);
      }
    });
  }

  // Google SSO Buttons
  const ssoBtns = document.querySelectorAll<HTMLButtonElement>('.sso-google-btn');
  ssoBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!window.Clerk?.client) return;
      
      const originalHtml = btn.innerHTML;
      setLoading(btn, true, originalHtml);
      
      try {
        await window.Clerk.client.signIn.authenticateWithRedirect({
          strategy: 'oauth_google',
          redirectUrl: '/auth-callback',
          redirectUrlComplete: window.location.href,
        });
      } catch (err) {
        console.error('SSO Error:', err);
        setLoading(btn, false, originalHtml);
      }
    });
  });
}
