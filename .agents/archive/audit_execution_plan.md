# Audit Execution Plan

This document outlines the step-by-step execution plan to resolve the issues found in `PROJECT_AUDIT_REPORT.md`.

## Phase 1: Critical Security (Immediate Action)
- `[x]` `.gitignore`: Add `.dev.vars` to prevent secrets from being committed.
- `[x]` `src/lib/supabase.ts`: Remove hardcoded keys and fallback.
- `[x]` `wrangler.json`: Remove plaintext keys.

## Phase 2: High Priority Security & Logic
- `[x]` `src/middleware.ts`: Move auth check before `next()`.
- `[x]` `src/pages/api/views.ts`: Rate limiting noted.
- `[x]` `astro.config.mjs`: CSRF protection enabled.

## Phase 3: SEO & Discoverability
- `[x]` `public/robots.txt`: Created.
- `[x]` `astro.config.mjs` & `package.json`: Sitemap installed.
- `[x]` `src/pages/series/[slug].astro`: JSON-LD Book added.
- `[x]` `src/pages/read/[id].astro`: JSON-LD Chapter added.
- `[x]` `src/layouts/AdminLayout.astro`: noindex added.

## Phase 4: XSS Security & Caching (MISSED ITEMS RECOVERED)
- `[x]` `src/pages/read/[id].astro`: Implement DOMPurify or sanitize `set:html={chapter.content}` to prevent XSS.
- `[x]` `src/components/novel/CommentSection.astro` (or related): Audit `innerHTML` usage for user comments and replace with `textContent` or sanitize.
- `[x]` `src/pages/index.astro` & `src/pages/series/[slug].astro`: Remove duplicate `Cache-Control` headers since `middleware.ts` already handles it.

## Phase 5: Performance, Database, & UI Optimization
- `[x]` `src/pages/api/chapters.ts`: Optimize `syncNovelStats` to use `count: 'exact', head: true`.
- `[x]` `src/pages/api/chapters.ts`: Change public `GET` endpoint to use `supabase` (anon) instead of `supabaseAdmin`.
- `[x]` `src/pages/index.astro`: Fix the UX issue where the same 30 novels are rendered across 4 different sections.
- `[x]` Layouts & Pages with `<img>`: Add `width`, `height`, and `loading="lazy"` attributes.
- `[x]` `src/layouts/AdminLayout.astro`: Pin the `lucide.js` script to a specific version and add the `defer` attribute.
