// src/scripts/reader-interactions.ts
export function ensureParagraphIds() {
  const article = document.querySelector('article#reader-article, #chapter-content-block, article#chapterContent, .reader-content');
  if (!article) return;
  const paragraphs = article.querySelectorAll('p');
  paragraphs.forEach((p, idx) => {
    if (!p.id) {
      p.id = `p-${idx + 1}`;
    }
  });
}

export function initReaderControls() {
  // LOGIKA FLOATING NAVBAR
  // ==========================================
  const readingNavbar = document.getElementById("readingNavbar");
  const floatingNavContainer = document.getElementById("floatingNavContainer");
  const fastScrollControls = document.getElementById("fastScrollControls");
  const staticNavButtons = document.getElementById("static-nav-buttons");

  let isStaticNavVisible = false;

  if ((window as any)._readerStaticNavObserver) {
    (window as any)._readerStaticNavObserver.disconnect();
    (window as any)._readerStaticNavObserver = null;
  }

  if (staticNavButtons && floatingNavContainer) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isStaticNavVisible = entry.isIntersecting;
          if (isStaticNavVisible) {
            floatingNavContainer.classList.add(
              "opacity-0",
              "pointer-events-none",
              "translate-y-4",
            );
            if (fastScrollControls) {
              fastScrollControls.classList.add(
                "opacity-0",
                "pointer-events-none",
                "translate-y-4",
              );
            }
          } else {
            if (
              readingNavbar &&
              !readingNavbar.classList.contains("opacity-0")
            ) {
              floatingNavContainer.classList.remove(
                "opacity-0",
                "pointer-events-none",
                "translate-y-4",
              );
              if (fastScrollControls) {
                fastScrollControls.classList.remove(
                  "opacity-0",
                  "pointer-events-none",
                  "translate-y-4",
                );
              }
            }
          }
        });
      },
      { threshold: 0 },
    );
    observer.observe(staticNavButtons);
    (window as any)._readerStaticNavObserver = observer;
  }

  if ((window as any)._readerControlsClickHandler) {
    document.removeEventListener("click", (window as any)._readerControlsClickHandler);
  }

  const handleReaderClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest("a") ||
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest("#readingNavbar") ||
      target.closest("#floatingNavContainer") ||
      target.closest("#fastScrollControls") ||
      target.closest("#tocModal") ||
      target.closest("#globalSettingsModal") ||
      target.closest("#highlighter-toolbar") ||
      target.closest("[data-tippy-root]") ||
      document.body.getAttribute("data-tippy-active") === "true" ||
      (window.getSelection()?.toString().trim().length || 0) > 0
    ) {
      return;
    }

    if (readingNavbar) {
      if (readingNavbar.classList.contains("opacity-0")) {
        readingNavbar.classList.remove(
          "opacity-0",
          "pointer-events-none",
          "-translate-y-4",
        );
        if (floatingNavContainer && !isStaticNavVisible) {
          floatingNavContainer.classList.remove(
            "opacity-0",
            "pointer-events-none",
            "translate-y-4",
          );
        }
        if (fastScrollControls && !isStaticNavVisible) {
          fastScrollControls.classList.remove(
            "opacity-0",
            "pointer-events-none",
            "translate-y-4",
          );
        }
      } else {
        readingNavbar.classList.add(
          "opacity-0",
          "pointer-events-none",
          "-translate-y-4",
        );
        if (floatingNavContainer) {
          floatingNavContainer.classList.add(
            "opacity-0",
            "pointer-events-none",
            "translate-y-4",
          );
        }
        if (fastScrollControls) {
          fastScrollControls.classList.add(
            "opacity-0",
            "pointer-events-none",
            "translate-y-4",
          );
        }
      }
    }
  };

  (window as any)._readerControlsClickHandler = handleReaderClick;
  document.addEventListener("click", handleReaderClick);

  // LOGIKA BOOKMARK SCROLL POSITION
  // ==========================================
  const match = window.location.pathname.match(/\/read\/([^/?#]+)/);
  if (match) {
    const chapterId = match[1];
    const scrollKey = `celeslib_scroll_${chapterId}`;

    // 1. Restore scroll position
    const savedScroll = localStorage.getItem(scrollKey);
    if (savedScroll) {
      const pos = parseInt(savedScroll, 10);
      if (!isNaN(pos) && pos > 0) {
        setTimeout(() => {
          window.scrollTo({ top: pos, behavior: "smooth" });
        }, 150);
      }
    }

    // 2. Simpan posisi scroll dengan debounce (500ms)
    if ((window as any)._celeslibScrollHandler) {
      window.removeEventListener("scroll", (window as any)._celeslibScrollHandler);
    }

    let timeoutId: any;
    const handleScroll = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const scrollPos =
          window.scrollY || document.documentElement.scrollTop;
        localStorage.setItem(scrollKey, scrollPos.toString());
      }, 500);
    };

    (window as any)._celeslibScrollHandler = handleScroll;
    window.addEventListener("scroll", handleScroll, { passive: true });
  }

  // SCROLL TO TOP / BOTTOM
  const btnTop = document.getElementById("readerScrollToTopBtn");
  const btnBottom = document.getElementById("readerScrollToBottomBtn");
  if (btnTop) {
    const newTop = btnTop.cloneNode(true) as HTMLElement;
    if (btnTop.parentNode) btnTop.parentNode.replaceChild(newTop, btnTop);
    newTop.addEventListener("click", (e) => {
      e.stopPropagation();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }
  if (btnBottom) {
    const newBottom = btnBottom.cloneNode(true) as HTMLElement;
    if (btnBottom.parentNode) btnBottom.parentNode.replaceChild(newBottom, btnBottom);
    newBottom.addEventListener("click", (e) => {
      e.stopPropagation();
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    });
  }
}

export function initReadHistory() {
  const article = document.getElementById("reader-article");
  if (!article) return;
  const novelId = article.dataset.novelId;
  const chapterId = article.dataset.chapterId;
  const isLoggedIn =
    article.dataset.isLoggedIn === "true" ||
    !!(window as any).Clerk?.user ||
    document.cookie.includes("__session=") ||
    /__client_uat=(?!0\b)\d+/.test(document.cookie);
  
  try {
    if (novelId && chapterId) {
      let history = JSON.parse(
        localStorage.getItem("celeslib_read_chapters") || "{}",
      );
      if (!history[novelId]) history[novelId] = [];
      if (!history[novelId].includes(chapterId)) {
        history[novelId].push(chapterId);
        localStorage.setItem(
          "celeslib_read_chapters",
          JSON.stringify(history),
        );
      }
    }
  } catch (e) {
    console.error("Gagal menyimpan local history:", e);
  }

  if (isLoggedIn && novelId && chapterId) {
    try {
      const historyKey = "celeslib_last_synced_chapter";
      const lastSynced = JSON.parse(localStorage.getItem(historyKey) || "{}");
      if (lastSynced[novelId] !== chapterId) {
        fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ novel_id: novelId, chapter_id: chapterId }),
        })
          .then((res) => {
            if (res.ok) {
              lastSynced[novelId] = chapterId;
              localStorage.setItem(historyKey, JSON.stringify(lastSynced));
            }
          })
          .catch((err) => console.error("Gagal mencatat riwayat baca:", err));
      }
    } catch (e) {
      fetch("/api/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ novel_id: novelId, chapter_id: chapterId }),
      }).catch((err) => console.error("Gagal mencatat riwayat baca:", err));
    }
  }
}

export function initAntiCopy() {
  const contentBlock = document.getElementById("chapter-content-block");
  if (!contentBlock) return;

  // 1. Disable right-click (Context Menu)
  contentBlock.addEventListener("contextmenu", (e) => e.preventDefault());

  // 2. Hijack the Copy event
  contentBlock.addEventListener("copy", (e) => {
    e.preventDefault();
    if (e.clipboardData) {
      e.clipboardData.setData(
        "text/plain",
        "Tindakan menyalin tidak diizinkan. Dukung penulis dengan membaca langsung di Celeslib!",
      );
    }
  });

  // 3. Disable keyboard shortcuts (Ctrl+C, Ctrl+A, Ctrl+X, Ctrl+P, Ctrl+S)
  contentBlock.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey) {
      if (["c", "a", "x", "p", "s"].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
    }
  });

  // Attach Premium Modal Listeners ONCE
  const pModal = document.getElementById("premiumModal");
  const pModalContent = document.getElementById("premiumModalContent");
  const closePModal = () => {
    if (pModal && pModalContent) {
      pModal.classList.add("opacity-0", "pointer-events-none");
      pModalContent.classList.add("scale-95");
    }
  };

  const btnCancelPremium = document.getElementById("btnCancelPremium");
  if (btnCancelPremium) {
    const newBtn = btnCancelPremium.cloneNode(true) as HTMLElement;
    if (btnCancelPremium.parentNode)
      btnCancelPremium.parentNode.replaceChild(newBtn, btnCancelPremium);
    newBtn.addEventListener("click", closePModal);
  }

  const pModalBackdrop = document.getElementById("premiumModalBackdrop");
  if (pModalBackdrop) {
    const newBackdrop = pModalBackdrop.cloneNode(true) as HTMLElement;
    if (pModalBackdrop.parentNode)
      pModalBackdrop.parentNode.replaceChild(newBackdrop, pModalBackdrop);
    newBackdrop.addEventListener("click", closePModal);
  }

  const btnGoPremium = document.getElementById("btnGoPremium");
  if (btnGoPremium) {
    const newGo = btnGoPremium.cloneNode(true) as HTMLElement;
    if (btnGoPremium.parentNode)
      btnGoPremium.parentNode.replaceChild(newGo, btnGoPremium);
    newGo.addEventListener(
      "click",
      () => (window.location.href = "/premium"),
    );
  }
}
