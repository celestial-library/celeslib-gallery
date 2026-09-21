# Celeslib — 360° Technical Audit Report

**Date:** 2026-09-21  
**Auditor:** Principal Software Architect (AI Agent)  
**Stack:** Astro v6 (SSR) + Clerk Auth + Supabase PostgreSQL + Cloudflare Workers + Tailwind CSS v4  

---

## Executive Summary

The Celeslib codebase is functionally operational with a well-structured separation between public and admin clients. However, this audit uncovered **2 critical**, **12 warning-level**, and **9 suggestion-level** issues across security, performance, SEO, and code architecture. The most urgent finding is that **secret API keys have been committed to Git history** and are also **hardcoded in source files**.

---

## 1. Security Audit

### 1.1 Secret Key Exposure

> **[CRITICAL] `.dev.vars` committed to Git with full secret keys**
> - File: `.dev.vars` (committed in `3d48301`)
> - Contains: `CLERK_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
> - **Impact:** Anyone with repo access can read the service role key, which bypasses ALL Row Level Security on Supabase. This is a full database takeover risk.
> - **Fix:** 
>   1. Add `.dev.vars` to `.gitignore` immediately.
>   2. Remove the file from Git history (`git filter-branch` or BFG Repo Cleaner).
>   3. **Rotate all secrets** (Supabase service role key, Clerk secret key) from their respective dashboards.

> **[CRITICAL] Secret keys hardcoded as fallback in source code**
> - File: `src/lib/supabase.ts` (Lines 17-22)
> - The `supabaseUrl` and `supabaseAnonKey` have hardcoded JWT fallback values directly in source.
> - File: `wrangler.json` (Lines 12-14) — Contains `PUBLIC_SUPABASE_ANON_KEY` and `PUBLIC_CLERK_PUBLISHABLE_KEY` in plaintext.
> - **Impact:** While anon keys are "public" by design, embedding them in source with hardcoded fallbacks creates a maintenance and rotation liability. More critically, if anyone ever mistakenly adds the service role key as a fallback here, it would be catastrophic.
> - **Fix:** Remove all hardcoded key fallbacks. Fail fast with a clear error if env vars are missing.

### 1.2 Admin Client Fallback is Dangerous

> **[WARNING] `supabaseAdmin` silently falls back to anon client when service key is missing**
> - File: `src/lib/supabase.ts` (Line 37)
> - When `SUPABASE_SERVICE_ROLE_KEY` is not found, the admin client returns the **public anon client**, meaning write operations will silently execute as the `anon` role — which may be blocked by RLS, causing confusing errors, or worse, may succeed if RLS policies are too permissive.
> - **Fix:** Throw a fatal error instead of falling back. Admin operations without a service key must never proceed.

### 1.3 Route Protection Timing Issue

> **[WARNING] Middleware protects routes AFTER `next()` executes**
> - File: `src/middleware.ts` (Lines 24-33)
> - `const response = await next()` is called BEFORE checking `userId` for private paths. This means the full page render (including all Supabase queries in the page frontmatter) executes even for unauthenticated users — the response is just discarded and replaced with a redirect.
> - **Impact:** Unnecessary database load, potential data leakage in server logs, and wasted CPU cycles.
> - **Fix:** Move the auth check BEFORE calling `next()` for protected paths.

### 1.4 `/api/views` Has No Authentication

> **[WARNING] View increment API endpoint is completely unauthenticated**
> - File: `src/pages/api/views.ts` (Line 4)
> - The `POST` handler calls `supabaseAdmin.rpc('increment_views')` without any auth check.
> - **Impact:** Anyone can send arbitrary POST requests to inflate view counts. Bot spam could corrupt analytics data.
> - **Fix:** At minimum, validate the request via middleware rate limiting (which is already partially in place). Consider adding a fingerprint/nonce or requiring a session token.

### 1.5 `set:html` Without Sanitization

> **[WARNING] Raw HTML injection via `set:html` on user-generated content**
> - File: `src/pages/read/[id].astro` (Line 289)
> - Chapter content is rendered with `set:html={chapter.content}`. While this content comes from admin/author-uploaded data (not arbitrary public users), if an author account is compromised, this is a direct XSS vector.
> - **Fix:** Implement DOMPurify server-side sanitization before storing chapter content, or sanitize on render.

### 1.6 `innerHTML` Usage in Client Scripts

> **[WARNING] Extensive `innerHTML` usage across 14+ files**
> - Files: `BatchChapterStudio.astro`, `CommentSection.astro`, `TocModal.astro`, `series/[slug].astro`, `search.astro`, and others.
> - Most instances build HTML from trusted sources (API responses, hardcoded strings), but `CommentSection.astro` processes user-supplied comment data that is fetched and inserted via `innerHTML`.
> - **Fix:** Use `textContent` for data display, or use a sanitization library (DOMPurify) before `innerHTML` assignment for any user-generated content.

### 1.7 `checkOrigin: false` in Astro Config

> **[WARNING] CSRF protection disabled**
> - File: `astro.config.mjs` (Line 35)
> - `security: { checkOrigin: false }` disables Astro's built-in CSRF origin checking.
> - **Impact:** Cross-origin POST requests (e.g., from malicious sites) to API endpoints will not be rejected.
> - **Fix:** Set `checkOrigin: true` (default) unless there's a documented reason for disabling it.

---

## 2. Performance Optimization

### 2.1 Image Optimization

> **[WARNING] Zero usage of Astro's `<Image>` component — all images are raw `<img>` tags**
> - **14+ instances** of `<img src=...>` across the codebase rendering novel covers, banners, and avatars.
> - No `astro:assets` import found anywhere.
> - **Impact:** No automatic format conversion (WebP/AVIF), no responsive `srcset`, no width/height attributes causing CLS, no build-time optimization.
> - **Fix:** For dynamically-sourced URLs (Supabase/R2 CDN), Astro `<Image>` won't optimize remote images out of the box. However:
>   1. Add explicit `width` and `height` attributes to prevent CLS.
>   2. Use Cloudflare Image Resizing or R2 image transformations on CDN-served images.
>   3. Add `loading="lazy"` consistently (already partial — some images missing it).
>   4. Add `decoding="async"` for non-critical images.

### 2.2 Database Query Patterns

> **[WARNING] Homepage fetches 30 novels but renders them in 4 separate sections from the same dataset**
> - File: `src/pages/index.astro` (Lines 40-64)
> - One query fetches 30 novels with a join to `novel_tags(tags(name, slug))`. This is then sliced into `heroNovels`, `recentlyUpdated`, `recommendedNovels`, `updateNovels`, and `popularNovels` — but `recommendedNovels`, `updateNovels`, and the base `novels` all point to the exact same array.
> - **Impact:** Renders the same 30 novels across 3 sections, creating a repetitive user experience. Not a query issue per se, but a logic/UX issue.
> - **Fix:** Implement distinct queries or pagination strategies per section (e.g., `popular` sorted by views, `latest` sorted by update time, `recommended` via a recommendation engine or random sampling).

> **[SUGGESTION] `syncNovelStats()` fetches ALL published chapters to compute count**
> - File: `src/pages/api/chapters.ts` (Lines 22-45)
> - `syncNovelStats` does `select('chapter_number')` on all published chapters of a novel, then uses `chapters?.length` for the count.
> - **Fix:** Use `count: 'exact', head: true` mode instead of fetching all rows.

> **[SUGGESTION] Chapter TOC API uses `supabaseAdmin` for a purely public read**
> - File: `src/pages/api/chapters.ts` (Lines 57-62)
> - The `GET` handler for chapter listing uses `supabaseAdmin` (bypasses RLS) but doesn't validate auth. This should use the public `supabase` client which naturally filters by RLS status.
> - **Fix:** Use `supabase` (anon) for the GET endpoint. Only use `supabaseAdmin` for authenticated write operations.

### 2.3 Caching Strategy

> **[SUGGESTION] Caching headers are well-implemented but could be more granular**
> - `src/middleware.ts` correctly sets:
>   - `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` for public pages.
>   - `Cache-Control: private, no-cache, no-store, must-revalidate` for authenticated users and API routes.
> - `src/pages/api/chapters.ts` GET endpoint sets `Cache-Control: public, max-age=3600, s-maxage=86400` — good.
> - **Minor issue:** The middleware sets page-level cache AND individual pages also set their own cache headers (e.g., `index.astro` line 15, `series/[slug].astro` line 16). This duplication is harmless but messy — the last header wins.
> - **Fix:** Consolidate caching logic in middleware only, removing per-page cache header setting.

### 2.4 Lucide Icons Loaded via CDN `<script>` Tag

> **[WARNING] `lucide.js` is loaded as a render-blocking external script from unpkg CDN**
> - File: `src/layouts/AdminLayout.astro` (Line 27)
> - `<script is:inline src="https://unpkg.com/lucide@latest"></script>` 
> - **Impact:** This is a render-blocking external request to a third-party CDN. `@latest` means no version pinning — a supply-chain attack risk. Also adds ~50KB+ to every admin page load.
> - **Fix:** 
>   1. Pin the version: `lucide@0.460.0` (or whatever version you're using).
>   2. Better: self-host the script or import only needed icons via tree-shaking with the npm package.
>   3. Add `defer` or `async` if the inline approach is kept.

### 2.5 Large Monolithic Files

> **[SUGGESTION] Several files exceed 500 lines, mixing template, styles, and JS**

| File | Lines |
|------|-------|
| `BatchChapterStudio.astro` | 863 |
| `read/[id].astro` | 733 |
| `series/[slug].astro` | 581 |
| `search.astro` | 549 |
| `MainLayout.astro` | 520 |
| `WritingStudio.astro` | 497 |

> - **Fix:** Extract inline `<script>` blocks into separate `.ts` files. Break large page components into smaller Astro sub-components.

---

## 3. Architecture & Code Quality

### 3.1 Astro Islands / Hydration

> **[SUGGESTION] Minimal hydration — only 1 interactive island in the entire app**
> - Only `CommandPalette` uses `client:only="react"` in `AdminLayout.astro`.
> - All other interactivity is handled via `<script>` tags with vanilla JS DOM manipulation.
> - This is actually a **positive** finding for this Astro MPA architecture — minimal JavaScript shipped to the client. However, the vanilla JS approach leads to the monolithic file issue above.

### 3.2 Client Segregation Compliance

> **[SUGGESTION] Client segregation is compliant but could be documented better in code**
> - All API endpoints (`/api/*`) correctly import `supabaseAdmin` only.
> - Public pages (`index.astro`, `search.astro`, `read/[id].astro`) correctly use the public `supabase` client.
> - `series/[slug].astro` correctly uses `supabase` for public data and `supabaseAdmin` for authenticated bookmark/history queries. ✅
> - **One exception noted in §2.3:** The `GET /api/chapters` endpoint uses `supabaseAdmin` for a public read — should use `supabase`.

### 3.3 Inconsistent Tailwind Patterns

> **[SUGGESTION] Mix of Tailwind arbitrary values, custom properties, and raw inline styles**
> - Some components use `bg-[#0a0a0a]`, `bg-[#14141a]`, `text-[10px]`, `aspect-3/4.5` — these are not from a shared design token system.
> - `HeroCarousel.astro` uses inline `style` attributes with CSS mask-image alongside Tailwind utilities.
> - **Fix:** Define a consistent color palette in `tailwind.config` and use semantic class names.

---

## 4. SEO & Discoverability

### 4.1 Meta Tags

> **[SUGGESTION] `MainLayout.astro` has solid meta tag infrastructure**
> - ✅ Dynamic `<title>`, `<meta name="description">`, `<link rel="canonical">`
> - ✅ OpenGraph tags (`og:type`, `og:url`, `og:title`, `og:description`, `og:image`)
> - ✅ Twitter Card tags (`twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`)
> - ✅ `series/[slug].astro` passes dynamic `title`, `description`, `ogImage`, and `canonical` to MainLayout.
> - ✅ `read/[id].astro` passes dynamic `title`, `description`, and `canonical`.

### 4.2 Missing SEO Assets

> **[WARNING] No `robots.txt` file exists**
> - Not found in `public/` directory.
> - **Impact:** Search engine crawlers have no guidance on what to index or exclude. Admin pages and API routes may be indexed.
> - **Fix:** Create `public/robots.txt`:
>   ```
>   User-agent: *
>   Allow: /
>   Disallow: /admin/
>   Disallow: /author/
>   Disallow: /api/
>   Disallow: /library/
>   Sitemap: https://celeslib.cloud/sitemap.xml
>   ```

> **[WARNING] No `sitemap.xml` configured**
> - No `@astrojs/sitemap` integration in `astro.config.mjs`.
> - No static `sitemap.xml` in `public/`.
> - **Impact:** Search engines have no map of the site's pages. For a content-heavy site with dynamic novel/chapter URLs, this significantly hurts discoverability.
> - **Fix:** Add `@astrojs/sitemap` to the Astro integrations. For SSR mode, consider generating a dynamic sitemap route.

### 4.3 No Structured Data (Schema.org JSON-LD)

> **[WARNING] Zero `application/ld+json` structured data across all pages**
> - No JSON-LD found in any page.
> - **Impact:** Missing rich snippets in Google search results. For a novel/book platform, this is a significant missed opportunity.
> - **Fix:** Add `Book` or `CreativeWork` JSON-LD to `series/[slug].astro`, and `Article` or `Chapter` JSON-LD to `read/[id].astro`. Example:
>   ```json
>   {
>     "@context": "https://schema.org",
>     "@type": "Book",
>     "name": "Novel Title",
>     "author": { "@type": "Person", "name": "Author Name" },
>     "image": "cover_url",
>     "url": "canonical_url",
>     "genre": ["Fantasy", "Adventure"],
>     "numberOfPages": chapter_count
>   }
>   ```

### 4.4 `AdminLayout.astro` Missing SEO Tags

> **[SUGGESTION] Admin layout has no meta description or OG tags**
> - File: `src/layouts/AdminLayout.astro` — The `<head>` only has a `<title>`. No `<meta name="description">`, no OG/Twitter tags.
> - **Impact:** Low priority since admin pages should be `noindex`, but good practice.
> - **Fix:** Add `<meta name="robots" content="noindex, nofollow">` to the admin layout head.

---

## 5. Findings Summary

| Severity | Count | Category |
|----------|-------|----------|
| 🔴 CRITICAL | 2 | Secret key exposure (Git history + hardcoded fallbacks) |
| 🟡 WARNING | 12 | Security (6), Performance (3), SEO (3) |
| 🔵 SUGGESTION | 9 | Architecture (4), Performance (2), SEO (3) |

### Priority Action Items (Ordered)

1. **🔴 IMMEDIATE:** Add `.dev.vars` to `.gitignore`, purge from Git history, and **rotate ALL secret keys**.
2. **🔴 IMMEDIATE:** Remove hardcoded Supabase keys from `src/lib/supabase.ts`. Fail-fast if env vars are missing.
3. **🟡 HIGH:** Fix middleware to check auth BEFORE calling `next()` for protected routes.
4. **🟡 HIGH:** Set `checkOrigin: true` in Astro config to enable CSRF protection.
5. **🟡 HIGH:** Add `robots.txt` and `@astrojs/sitemap` for SEO discoverability.
6. **🟡 MEDIUM:** Pin Lucide CDN version and consider self-hosting.
7. **🟡 MEDIUM:** Add width/height to all `<img>` tags to prevent CLS.
8. **🟡 MEDIUM:** Add Schema.org JSON-LD structured data to public pages.
9. **🔵 LOW:** Remove the `supabaseAdmin` silent fallback to anon client.
10. **🔵 LOW:** Refactor large monolithic files into smaller components.

---

*End of Audit Report*
