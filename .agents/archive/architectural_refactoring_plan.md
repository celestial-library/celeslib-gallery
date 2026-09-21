# Architectural Refactoring Plan (Phase 6)

This document outlines the Low-Priority `[SUGGESTION]` items from the `PROJECT_AUDIT_REPORT.md` that require significant structural changes. These should be tackled carefully as they involve refactoring core components.

## 1. Refactor Large Monolithic Files
Several files exceed 500 lines, heavily mixing Astro HTML templates, complex Tailwind styles, and inline vanilla JS `<script>` tags.

### Tasks
- `[x]` **`src/components/admin/BatchChapterStudio.astro` (863 lines):**
  - Extract the UI modals (e.g., Error Modal, Success Modal) into separate `.astro` components.
  - Move the complex drag-and-drop and API batching logic from the inline `<script>` into a separate TypeScript file or a dedicated `client:load` framework component (like React/Preact) if interactivity requires it.
- `[x]` **`src/pages/read/[id].astro` (733 lines):**
  - Extract the Chapter Navigation (Prev/Next buttons) into a `<ChapterNav>` component.
  - Extract the TOC Modal and Settings Modal into their own components.
- `[x]` **`src/pages/series/[slug].astro` (581 lines) & `src/pages/search.astro` (549 lines):**
  - Break down the layout into reusable sub-components (e.g., `<NovelHero>`, `<NovelStats>`, `<ChapterList>`).
- `[x]` **`src/layouts/MainLayout.astro` (520 lines):**
  - Extract the global Navbar and Footer.
  - Move the global theme-switching vanilla JS into a dedicated `.ts` script file and import it.

## 2. Standardize Tailwind CSS Patterns
The project currently mixes arbitrary values (e.g., `bg-[#0a0a0a]`), custom inline styles, and semantic classes inconsistently.

### Tasks
- `[x]` **Unify Color Palette:**
  - Audit `tailwind.config.mjs` and define semantic color tokens (e.g., `background: '#0a0a0a'`).
  - Replace instances of `bg-[#0a0a0a]`, `bg-[#14141a]` across all pages with standard semantic utility classes (like `bg-background-dark` or relying on existing `zinc` shades).
- `[x]` **Clean up Arbitrary Values:**
  - Replace `text-[10px]`, `aspect-3/4.5`, etc., with standard classes where possible, or extend the Tailwind theme to include them as standard utilities.
- `[x]` **Remove Inline Styles for Masks:**
  - `HeroCarousel.astro`: Move inline `style="mask-image: ..."` logic into the Tailwind configuration via an official plugin or standard CSS class in `global.css`.
