// src/scripts/reader-tippy.ts
import { sanitizeChapterContent } from "../lib/sanitize";
const initializedLinks = new WeakSet();
export async function initTippy() {
      const article = document.getElementById("reader-article");
      if (!article) return;

      const notesDataElement = document.getElementById("translator-notes-data");
      if (!notesDataElement) return;

      const links = article.querySelectorAll("a[href^='#']");
      if (links.length === 0) return; // Tidak ada footnote, jangan load tippy

      try {
        // Dynamic imports HANYA jika ada elemen footnote
        const tippyModule = await import("tippy.js");
        const tippy = tippyModule.default || tippyModule;
        await import("tippy.js/dist/tippy.css");
        await import("tippy.js/animations/scale.css");
        await import("tippy.js/themes/light.css");

        let translatorNotes = [];
        try {
          translatorNotes = JSON.parse(notesDataElement.dataset.notes || "[]");
        } catch (e) {
          console.error("Failed to parse translator notes", e);
        }

        links.forEach((link) => {
          // Prevent duplicate initialization if astro:page-load fires
          if (initializedLinks.has(link)) return;
          initializedLinks.add(link);

          // Extract everything after the '#' symbol
          const hrefVal = link.getAttribute("href");
          if (!hrefVal) return;
          const refId = hrefVal.substring(1);

          // Find matching note
          const note = translatorNotes.find((n: any) => n.ref_id === refId);
          if (note) {
            // Add Tailwind classes for styling (fallback if global CSS is overriden)
            link.classList.add("footnote-link");

            tippy(link, {
              content: sanitizeChapterContent(note.note_text || ""),
              animation: "scale",
              placement: "top",
              theme: "light",
              arrow: true,
              interactive: true,
              allowHTML: true,
              maxWidth: 350,
              offset: [0, 8], // Jauhkan bubble 8px dari teks cite
              trigger: "mouseenter click focus", // trigger on hover or click (mobile)
              hideOnClick: "toggle", // allows tapping on mobile to hide it
              onShow() {
                document.body.setAttribute("data-tippy-active", "true");
              },
              onHidden() {
                setTimeout(
                  () => document.body.removeAttribute("data-tippy-active"),
                  50,
                );
              },
            });
            link.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
            });
          }
        });
      } catch (err) {
        console.error("Failed to load Tippy.js dynamically", err);
      }
    }

export function initActionButtons() {
    const article = document.getElementById("reader-article");
    if (!article) return;
    const novelId = article.dataset.novelId;
    const chapterId = article.dataset.chapterId;

    const btnVote = document.getElementById("btnVoteNovel");
    const btnReport = document.getElementById("btnReportTypo");
    const reportModal = document.getElementById("reportModal");
    const btnCancelReport = document.getElementById("btnCancelReport");
    const btnSubmitReport = document.getElementById("btnSubmitReport");
    const reportModalBackdrop = document.getElementById("reportModalBackdrop");
    const subjectEl = document.getElementById(
      "reportSubject",
    ) as HTMLInputElement | null;
    const descriptionEl = document.getElementById(
      "reportDescription",
    ) as HTMLTextAreaElement | null;

    // Custom Select Logic
    const customSelectContainer = document.getElementById("customSelectContainer");
    const customSelectTrigger = document.getElementById("customSelectTrigger");
    const customSelectMenu = document.getElementById("customSelectMenu");
    const customSelectLabel = document.getElementById("customSelectLabel");
    
    if (customSelectTrigger && customSelectMenu && subjectEl && customSelectLabel) {
      customSelectTrigger.addEventListener("click", () => {
        customSelectMenu.classList.toggle("hidden");
        customSelectMenu.classList.toggle("flex");
      });
      
      customSelectMenu.querySelectorAll("li").forEach(li => {
        li.addEventListener("click", () => {
          const value = (li as HTMLElement).dataset.value;
          if (value && subjectEl) {
            subjectEl.value = value;
            customSelectLabel.innerText = value;
          }
          customSelectMenu.classList.add("hidden");
          customSelectMenu.classList.remove("flex");
        });
      });

      if ((window as any)._tippySelectClickHandler) {
        document.removeEventListener("click", (window as any)._tippySelectClickHandler);
      }
      const selectClickHandler = (e: MouseEvent) => {
        if (customSelectContainer && !customSelectContainer.contains(e.target as Node)) {
          customSelectMenu.classList.add("hidden");
          customSelectMenu.classList.remove("flex");
        }
      };
      (window as any)._tippySelectClickHandler = selectClickHandler;
      document.addEventListener("click", selectClickHandler);
    }

    if (btnVote) {
      // Anti-duplicate listener logic for ViewTransitions
      const newBtnVote = btnVote.cloneNode(true) as HTMLElement;
      if (btnVote.parentNode)
        btnVote.parentNode.replaceChild(newBtnVote, btnVote);
      const textSpan = newBtnVote.querySelector(".vote-text");

      // Initial fetch to get vote status
      fetch(
        `/api/novels/vote_status?chapter_id=${chapterId}&novel_id=${novelId}`,
      )
        .then((res) => res.json())
        .then((data: any) => {
          if (data.hasVoted) {
            newBtnVote.classList.add("voted");
            if (textSpan) textSpan.innerHTML = "Voted";
          }
        })
        .catch((e) => console.error("Failed to fetch vote status", e));

      newBtnVote.addEventListener("click", async () => {
        newBtnVote.classList.add("opacity-50", "pointer-events-none");
        if (textSpan) textSpan.innerHTML = "Voting...";

        try {
          const res = await fetch("/api/novels/vote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ novel_id: novelId, chapter_id: chapterId }),
          });
          const data = (await res.json()) as any;

          if (!res.ok) {
            window.dispatchEvent(
              new CustomEvent("show-toast", {
                detail: {
                  message: data.error || "Gagal memproses vote",
                  type: "error",
                },
              }),
            );
            newBtnVote.classList.remove("opacity-50", "pointer-events-none");
            if (textSpan)
              textSpan.innerHTML = newBtnVote.classList.contains("voted")
                ? "Voted"
                : "Vote";
          } else {
            newBtnVote.classList.remove("opacity-50", "pointer-events-none");
            if (data.action === "unvoted") {
              window.dispatchEvent(
                new CustomEvent("show-toast", {
                  detail: {
                    message: "Vote berhasil dibatalkan.",
                    type: "info",
                  },
                }),
              );
              newBtnVote.classList.remove("voted");
              if (textSpan) textSpan.innerHTML = "Vote";
            } else {
              window.dispatchEvent(
                new CustomEvent("show-toast", {
                  detail: {
                    message: "Terima kasih! Vote Anda telah dicatat.",
                    type: "success",
                  },
                }),
              );
              newBtnVote.classList.add("voted");
              if (textSpan) textSpan.innerHTML = "Voted";
            }
          }
        } catch (e) {
          console.error("API Fetch Error:", e);
          window.dispatchEvent(
            new CustomEvent("show-toast", {
              detail: { message: "Terjadi kesalahan jaringan.", type: "error" },
            }),
          );
          newBtnVote.classList.remove("opacity-50", "pointer-events-none");
          if (textSpan)
            textSpan.innerHTML = newBtnVote.classList.contains("voted")
              ? "Voted"
              : "Vote";
        }
      });
    }

    // Modal Logic
    const openModal = () => {
      if (reportModal)
        reportModal.classList.remove("opacity-0", "pointer-events-none");
    };

    const closeModal = () => {
      if (reportModal)
        reportModal.classList.add("opacity-0", "pointer-events-none");
      if (descriptionEl) descriptionEl.value = "";
    };

    if (btnReport) {
      const newBtnReport = btnReport.cloneNode(true) as HTMLElement;
      if (btnReport.parentNode)
        btnReport.parentNode.replaceChild(newBtnReport, btnReport);
      newBtnReport.addEventListener("click", openModal);
    }

    if (btnCancelReport) btnCancelReport.addEventListener("click", closeModal);
    if (reportModalBackdrop)
      reportModalBackdrop.addEventListener("click", closeModal);

    if (btnSubmitReport) {
      const newBtnSubmit = btnSubmitReport.cloneNode(true) as HTMLElement;
      if (btnSubmitReport.parentNode)
        btnSubmitReport.parentNode.replaceChild(newBtnSubmit, btnSubmitReport);

      newBtnSubmit.addEventListener("click", async () => {
        const subject = subjectEl?.value;
        const description = descriptionEl?.value;

        if (!description || description.trim() === "") {
          window.dispatchEvent(
            new CustomEvent("show-toast", {
              detail: {
                message: "Deskripsi tidak boleh kosong",
                type: "error",
              },
            }),
          );
          return;
        }

        newBtnSubmit.classList.add("opacity-50", "pointer-events-none");
        newBtnSubmit.innerHTML = "Mengirim...";

        try {
          const res = await fetch("/api/reports", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              target_id: chapterId,
              category: "chapter_error",
              subject,
              description,
            }),
          });
          const data = (await res.json()) as any;

          if (!res.ok) {
            window.dispatchEvent(
              new CustomEvent("show-toast", {
                detail: {
                  message: data.error || "Gagal mengirim laporan",
                  type: "error",
                },
              }),
            );
          } else {
            window.dispatchEvent(
              new CustomEvent("show-toast", {
                detail: {
                  message: "Laporan berhasil dikirim. Terima kasih!",
                  type: "success",
                },
              }),
            );
            closeModal();
          }
        } catch (e) {
          console.error("API Fetch Error:", e);
          window.dispatchEvent(
            new CustomEvent("show-toast", {
              detail: { message: "Terjadi kesalahan jaringan.", type: "error" },
            }),
          );
        } finally {
          newBtnSubmit.classList.remove("opacity-50", "pointer-events-none");
          newBtnSubmit.innerHTML = "Kirim";
        }
      });
    }
  }

export function initHighlighter() {
    const article = document.getElementById("reader-article");
    if (!article) return;
    const novelId = article.dataset.novelId;
    const chapterId = article.dataset.chapterId;
    const isLoggedIn =
      article.dataset.isLoggedIn === "true" ||
      !!(window as any).Clerk?.user ||
      document.cookie.includes("__session=") ||
      /__client_uat=(?!0\b)\d+/.test(document.cookie);
    const isPremium = article.dataset.isPremium === "true";
    const lastPId = article.dataset.lastParagraphId;

    if (lastPId) {
      const targetP = document.getElementById(lastPId);
      if (targetP) {
        targetP.classList.add(
          "bookmark-highlight",
          "border-l-4",
          "border-indigo-500",
          "pl-4",
          "bg-indigo-50/50",
          "dark:bg-indigo-500/10",
          "rounded-r-lg",
        );
      }
    }

    if (window.location.hash) {
      const target = document.getElementById(window.location.hash.substring(1));
      if (target) {
        setTimeout(
          () => target.scrollIntoView({ behavior: "smooth", block: "center" }),
          500,
        );
      }
    }

    // Load saved highlights
    if (isLoggedIn) {
      fetch(`/api/highlights?chapter_id=${chapterId}`)
        .then((res) => res.json())
        .then((highlights) => {
          if (Array.isArray(highlights)) {
            highlights.forEach((h) =>
              applyHighlightToDOM(
                h.paragraph_id,
                h.start_offset,
                h.end_offset,
                h.color,
              ),
            );
          }
        })
        .catch((e) => console.error("Failed loading highlights", e));
    }

    const toolbar = document.getElementById("highlighter-toolbar");
    let currentSelection: {
      paragraph_id: string;
      start_offset: number;
      end_offset: number;
      text_content: string;
      range: Range;
    } | null = null;

    let selectionTimeout: any;

    if (toolbar) {
      toolbar.addEventListener('mousedown', (e) => e.preventDefault());
      toolbar.addEventListener('touchstart', (e) => e.preventDefault());
    }

    if ((window as any)._tippySelectionChangeHandler) {
      document.removeEventListener("selectionchange", (window as any)._tippySelectionChangeHandler);
    }

    const handleSelectionChange = () => {
      clearTimeout(selectionTimeout);
      selectionTimeout = setTimeout(() => {
        if (!toolbar) return;
        
        const sel = window.getSelection();
        if (
          sel &&
          sel.toString().trim().length > 0 &&
          article.contains(sel.anchorNode)
        ) {
          const range = sel.getRangeAt(0);
          const rect = range.getBoundingClientRect();

          if (rect.width === 0 && rect.height === 0) return;

          toolbar.style.left = `${window.scrollX + rect.left + rect.width / 2}px`;
          // Slightly higher on mobile
          toolbar.style.top = `${window.scrollY + rect.top - 45}px`;
          toolbar.classList.remove("opacity-0", "pointer-events-none");

          // Hide navbars if they are currently visible
          const readingNavbar = document.getElementById("readingNavbar");
          const floatingNavContainer = document.getElementById("floatingNavContainer");
          if (readingNavbar)
            readingNavbar.classList.add("opacity-0", "pointer-events-none", "-translate-y-4");
          if (floatingNavContainer)
            floatingNavContainer.classList.add("opacity-0", "pointer-events-none", "translate-y-4");

          let pNode = sel.anchorNode as HTMLElement | null;
          while (pNode && pNode.nodeName !== "P")
            pNode = pNode.parentNode as HTMLElement | null;

          if (pNode && pNode.id) {
            const preCaretRange = range.cloneRange();
            preCaretRange.selectNodeContents(pNode);
            preCaretRange.setEnd(range.startContainer, range.startOffset);
            const startOffset = preCaretRange.toString().length;

            currentSelection = {
              paragraph_id: pNode.id,
              start_offset: startOffset,
              end_offset: startOffset + sel.toString().length,
              text_content: sel.toString().trim(),
              range: range.cloneRange(),
            };
          } else {
            currentSelection = null;
          }
        } else {
          if (toolbar) toolbar.classList.add("opacity-0", "pointer-events-none");
          currentSelection = null;
        }
      }, 300);
    };

    (window as any)._tippySelectionChangeHandler = handleSelectionChange;
    document.addEventListener("selectionchange", handleSelectionChange);

    document.querySelectorAll(".color-btn").forEach((btn) => {
      const newBtn = btn.cloneNode(true) as HTMLElement;
      if (btn.parentNode) btn.parentNode.replaceChild(newBtn, btn);

      newBtn.addEventListener("click", async (e) => {
        if (!isPremium) {
          const pModal = document.getElementById("premiumModal");
          const pModalContent = document.getElementById("premiumModalContent");
          if (pModal && pModalContent) {
            pModal.classList.remove("opacity-0", "pointer-events-none");
            pModalContent.classList.remove("scale-95");
          }
          return;
        }

        if (currentSelection) {
          const color = (e.target as HTMLElement).dataset.color;
          applyHighlightToDOM(
            currentSelection.paragraph_id,
            currentSelection.start_offset,
            currentSelection.end_offset,
            color || "yellow",
            currentSelection.range,
          );

          toolbar?.classList.add("opacity-0", "pointer-events-none");
          window.getSelection()?.removeAllRanges();

          const highlightData = {
            ...currentSelection,
            chapter_id: chapterId,
            color,
          };
          currentSelection = null;

          try {
            await fetch("/api/highlights", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(highlightData),
            });
          } catch (err) {
            console.error("Gagal simpan highlight ke server", err);
          }
        }
      });
    });

    const btnMark = document.getElementById("btn-mark-progress");
    if (btnMark) {
      const newBtnMark = btnMark.cloneNode(true) as HTMLElement;
      if (btnMark.parentNode)
        btnMark.parentNode.replaceChild(newBtnMark, btnMark);
      newBtnMark.addEventListener("click", async () => {
        if (!isPremium) {
          const pModal = document.getElementById("premiumModal");
          const pModalContent = document.getElementById("premiumModalContent");
          if (pModal && pModalContent) {
            pModal.classList.remove("opacity-0", "pointer-events-none");
            pModalContent.classList.remove("scale-95");
            pModalContent.classList.add("scale-100");
          }
          return;
        }

        const userLoggedIn =
          article.dataset.isLoggedIn === "true" ||
          !!(window as any).Clerk?.user ||
          document.cookie.includes("__session=") ||
          /__client_uat=(?!0\b)\d+/.test(document.cookie);

        if (!userLoggedIn) {
          window.dispatchEvent(
            new CustomEvent("show-toast", {
              detail: {
                message: "Anda harus login untuk menandai progress.",
                type: "error",
              },
            }),
          );
          return;
        }

        if (currentSelection) {
          const toolbar = document.getElementById("highlighter-toolbar");
          if (toolbar)
            toolbar.classList.add("opacity-0", "pointer-events-none");
          window.getSelection()?.removeAllRanges();
          const pId = currentSelection.paragraph_id;
          currentSelection = null;

          try {
            const res = await fetch("/api/history", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                novel_id: novelId,
                chapter_id: chapterId,
                last_paragraph_id: pId,
              }),
            });
            if (res.ok) {
              // Hapus class highlight dari paragraf sebelumnya
              document.querySelectorAll(".bookmark-highlight").forEach((el) => {
                el.classList.remove(
                  "bookmark-highlight",
                  "border-l-4",
                  "border-indigo-500",
                  "pl-4",
                  "bg-indigo-50/50",
                  "dark:bg-indigo-500/10",
                  "rounded-r-lg",
                );
              });

              // Tambah class highlight ke paragraf terpilih
              const targetP = document.getElementById(pId);
              if (targetP) {
                targetP.classList.add(
                  "bookmark-highlight",
                  "border-l-4",
                  "border-indigo-500",
                  "pl-4",
                  "bg-indigo-50/50",
                  "dark:bg-indigo-500/10",
                  "rounded-r-lg",
                );
              }

              window.dispatchEvent(
                new CustomEvent("show-toast", {
                  detail: {
                    message: "Berhasil ditandai sebagai bacaan terakhir.",
                    type: "success",
                  },
                }),
              );
            } else {
              window.dispatchEvent(
                new CustomEvent("show-toast", {
                  detail: {
                    message: "Gagal menandai progress.",
                    type: "error",
                  },
                }),
              );
            }
          } catch (e) {
            console.error(e);
            window.dispatchEvent(
              new CustomEvent("show-toast", {
                detail: { message: "Terjadi kesalahan.", type: "error" },
              }),
            );
          }
        }
      });
    }
  }

export function applyHighlightToDOM(
    paragraphId: string,
    start: number,
    end: number,
    color: string,
    existingRange: Range | null = null,
  ) {
    const p = document.getElementById(paragraphId);
    if (!p) return;

    let bgClass = "bg-yellow-200/50 dark:bg-yellow-400/30";
    if (color === "red") bgClass = "bg-red-200/50 dark:bg-red-400/30";
    if (color === "green") bgClass = "bg-green-200/50 dark:bg-green-400/30";

    if (existingRange) {
      try {
        const mark = document.createElement("mark");
        mark.className = `${bgClass} rounded-sm text-inherit mix-blend-multiply dark:mix-blend-lighten transition-colors`;
        existingRange.surroundContents(mark);
      } catch (e) {
        console.warn("Gagal menyorot node kompleks", e);
      }
    } else {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
      let currentOffset = 0;
      let node;
      let startNode = null;
      let endNode = null;
      let nodeStartOffset = 0;
      let nodeEndOffset = 0;

      while ((node = walker.nextNode())) {
        const len = node.nodeValue?.length || 0;
        if (!startNode && currentOffset + len > start) {
          startNode = node;
          nodeStartOffset = start - currentOffset;
        }
        if (startNode && currentOffset + len >= end) {
          endNode = node;
          nodeEndOffset = end - currentOffset;
          break;
        }
        currentOffset += len;
      }

      if (startNode && endNode) {
        try {
          const range = document.createRange();
          range.setStart(startNode, nodeStartOffset);
          range.setEnd(endNode, nodeEndOffset);
          const mark = document.createElement("mark");
          mark.className = `${bgClass} rounded-sm text-inherit mix-blend-multiply dark:mix-blend-lighten transition-colors`;
          range.surroundContents(mark);
        } catch (e) {}
      }
    }
  }

