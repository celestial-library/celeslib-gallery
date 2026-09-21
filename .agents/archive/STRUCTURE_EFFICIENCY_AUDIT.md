# Celeslib Webnovel — Structure, Efficiency & Best Practices Audit

**Date:** September 21, 2026  
**Auditor:** Principal Software Engineer (automated deep-dive)  
**Baseline Rules:** `.agents/rules/typescriptStrictModeSafety.md`, `.agents/rules/celeslibDatabaseArchitecture.md`, `.agents/rules/performanceOptimizationAgent.md`

---

## Executive Summary

The codebase is fundamentally sound: client segregation (`supabase` vs `supabaseAdmin`) is respected, the Supabase Proxy pattern prevents Worker boot-time crashes, most API endpoints use `supabaseAdmin` correctly behind auth guards, and critical pages use `Promise.all` for parallelism. However, **five God Components** (files > 300 LOC that mix DB queries, UI, and vanilla JS state machines) represent the most significant architectural debt. These bloat SSR HTML payloads, make testing impossible, and create growing maintenance surface. TypeScript safety is only partially enforced—`any` types and `@ts-ignore` comments are scattered in critical paths. Several inline script patterns that belong in isolated Client Islands further compound the problem.

---

## Dimension 1: Project Structure & Modularity

### Finding 1.1 — `BatchChapterStudio.astro` is a God Component [CRITICAL]

**File:** `src/components/admin/BatchChapterStudio.astro` — **864 lines**

**Problem:** This single `.astro` file contains:
1. Full HTML UI layout (header, progress bar, tab UI, staging table, modal)
2. A complete client-side state machine (`stagedChapters` array, CRUD, sort/filter)
3. All parsing logic (Markdown frontmatter parser, YAML key-value parser, regex delimiter splitting, JSON import, word count calculator, HTML formatter)
4. A `fetch`-based batch uploader with chunking and progress tracking

This is not a component — it is an entire mini-application embedded in an `.astro` file. The `<script define:vars>` block alone is ~580 lines. There is no way to unit-test any of this parsing logic.

**Architectural Solution:**
```
src/
├── components/admin/
│   ├── BatchChapterStudio.astro          # Thin shell: renders layout + passes data-attrs
│   └── BatchChapterDrop.astro            # Dropzone UI (static HTML only)
├── islands/admin/
│   └── BatchChapterManager.tsx           # React Island (client:load)
│       ├── hooks/useStagedChapters.ts    # stagedChapters state + CRUD logic
│       ├── hooks/useBatchUploader.ts     # chunked fetch + progress state
│       └── utils/chapterParsers.ts       # parseMarkdownFile, formatContentToHtml, calcWordCount (unit-testable)
```

The React Island receives `novelId`, `existingLatestChapter`, `backUrl` as typed props. All DOM manipulation, state, and fetch logic move into hooks. The `.astro` parent becomes ~30 lines.

---

### Finding 1.2 — `MainLayout.astro` is a God Component [CRITICAL]

**File:** `src/layouts/MainLayout.astro` — **521 lines**

**Problem:** `MainLayout.astro` violates the single-responsibility principle by embedding:
1. An SSR DB query on **every single page** (L51–56): fetches `profile.role` from `supabaseAdmin` even for public pages where `auth?.userId` is null. Every non-authenticated page hit triggers a `supabaseAdmin` instantiation and awaits a DB round-trip for zero purpose.
2. A full global settings modal (theme selector, font selector, font-size stepper) — ~140 lines of HTML
3. A `200-line` `<script is:inline>` containing: theme engine, font settings, modal open/close logic, `applyFontSettings`, `highlightActiveButtons`, `updateFontSizeLabel`, scroll-hide header — an entire UI framework
4. A second `<script>` with mobile search morph logic and a third with scroll-hide header logic

**Architectural Solution:**

**a) DB Query Guard (Performance-Critical):**
The user/role lookup (L50–57) is already guarded by `if (auth?.userId)`, which is correct. However, `Astro.locals.currentUser()` (L46) is called unconditionally. This should be deferred inside the `if (auth?.userId)` block.

**b) Extract settings modal to component:**
```
src/components/ui/GlobalSettingsModal.astro  # Static HTML + modal
src/islands/GlobalSettingsController.tsx     # client:idle — theme/font state
```

**c) Move inline scripts to a scoped component:**
```
src/components/ui/ThemeScript.astro   # Only the FOUC-prevention snippet (is:inline)
```

---

### Finding 1.3 — `WritingStudio.astro` is a God Component [CRITICAL]

**File:** `src/components/editor/WritingStudio.astro` — **497 lines**

**Problem:** This is a rich text editor component implemented entirely in vanilla JS inside a `<script>` tag. It manages: draft auto-save (localStorage + debounce), Quill.js dynamic import, form submit with fetch, word-count counter, image paste handling, and split-button publish dropdown. All of this is untestable, untyped, and fragile.

**Architectural Solution:** Convert to a React Island:
```
src/islands/editor/
└── WritingStudio.tsx   # client:load — wraps react-quill or Tiptap
    ├── useDraftAutosave.ts  # localStorage debounce hook
    └── useChapterSubmit.ts  # fetch to /api/chapters with status control
```

The `.astro` parent passes `novel`, `initialData`, `isEdit`, `backUrl` as serialized JSON props (already typed).

---

### Finding 1.4 — `read/[id].astro` violates Island Architecture (contains SPA state) [WARNING]

**File:** `src/pages/read/[id].astro` — **740 lines**

**Problem:** The reader page has **three separate `<script>` blocks** totalling ~270 lines:
1. **Script 1 (L374–451):** Tippy.js tooltip initialization with dynamic import
2. **Script 2 (L556–690):** Floating navbar visibility state machine (IntersectionObserver, classList toggle cascade across 4 elements, scroll bookmark persistence with `window._celeslibScrollHandler` pollution)
3. **Script 3 (L692–739):** `is:inline` — localStorage chapter history + background API call

The scroll state machine mutates global `window._celeslibScrollHandler` — a namespace collision risk. The `@ts-ignore` at lines 402, 411, 667, 669, 682 hide real type errors.

**Architectural Solution:**
```
src/islands/reader/
├── ReaderController.tsx   # client:load — floating navbar + IntersectionObserver
└── TippyTooltips.tsx      # client:visible — loads tippy.js, no SSR penalty
```
The `is:inline` history tracking script is acceptable as-is, but should be extracted to `src/components/reader/HistoryTracker.astro` for clarity.

---

### Finding 1.5 — `series/[slug].astro` embeds client-side chapter list rendering [WARNING]

**File:** `src/pages/series/[slug].astro` — **589 lines**

**Problem:** The chapter list is rendered entirely client-side via `fetch('/api/chapters?novelId=...')` then `innerHTML` string injection (L302). This introduces:
1. A waterfall: the browser must first load HTML, then parse JS, then fetch the API
2. XSS surface area (`htmlItem` is built with string interpolation — `${c.chapter_number}`, `${volTitle}`)
3. ~150 lines of inline rendering logic that duplicates what `ChapterItem.astro` could do at SSR

Additionally, the `renderChapters` function at L235 uses `any[]` throughout (13 occurrences of `: any`).

**Architectural Solution:**
```
src/islands/series/
└── ChapterList.tsx   # client:visible — receives initial SSR chapters as prop, handles sort/filter locally
```
Chapters can be **SSR-rendered** via the existing `supabase` client for the first 50, then client-side filter/sort applied without a second network hop.

---

### Finding 1.6 — `search.astro` contains 155 lines of inline script for UI state [WARNING]

**File:** `src/pages/search.astro` — **549 lines**

**Problem:** Filter dropdown open/close, genre multi-state toggle (neutral → include → exclude → neutral), hidden input injection on form submit, and sort label sync are all handled via inline scripts. Every genre button's class string is rebuilt from scratch on state change (L432–436).

**Architectural Solution:**
```
src/islands/
└── SearchFilters.tsx   # client:idle — receives initialState as props, manages filter state in React
```
The initial search results remain SSR-rendered. Only the filter panel needs to be an Island.

---

### Finding 1.7 — `CommentSection.astro` performs full HTML swap via `fetch(window.location.href)` [WARNING]

**File:** `src/components/comments/CommentSection.astro` — **371 lines**

**Problem:** After submitting a comment or deleting one, the component fetches the **entire current page** (L329) to extract the `#comments` div and swap it in. This is an anti-pattern that:
1. Re-executes all SSR data fetching (novel query, chapter query, etc.) just to refresh comments
2. Forces a full-page re-render worth of bandwidth on every comment action
3. Breaks if the page requires auth (the re-fetched page will use the CDN-cached unauthenticated version)

**Architectural Solution:** After a successful POST, call a dedicated `/api/comments/list?chapter_id=...` endpoint returning only comment JSON, then re-render the comment list client-side. Convert `CommentSection` to a React Island `client:visible`.

---

## Dimension 2: Code Efficiency & Data Fetching

### Finding 2.1 — `syncNovelStats()` is duplicated across two API files [WARNING]

**Files:**
- `src/pages/api/chapters.ts` — L22–46
- `src/pages/api/admin/chapters/batch.ts` — L13–36

**Problem:** The `syncNovelStats` function is copy-pasted identically into both API files. The implementations differ subtly:
- In `chapters.ts` (L24–29): uses `{ count: 'exact' }` which gives the exact DB count in a single query ✓
- In `batch.ts` (L15–22): fetches **all** `chapter_number` rows and counts them in application code (`chapters?.length`) ✗

The `batch.ts` version is less efficient — for large novels it loads every chapter number into memory unnecessarily.

**Solution:** Extract to `src/lib/db/novels.ts`:
```typescript
export async function syncNovelStats(novelId: string): Promise<void> {
  const { data, count } = await supabaseAdmin
    .from('chapters')
    .select('chapter_number', { count: 'exact' })
    .eq('novel_id', novelId)
    .eq('status', 'published')
    .order('chapter_number', { ascending: false })
    .limit(1);

  await supabaseAdmin.from('novels').update({
    chapter_count: count ?? 0,
    latest_chapter_number: data?.[0]?.chapter_number ?? 0,
    updated_at: new Date().toISOString(),
  }).eq('id', novelId);
}
```

---

### Finding 2.2 — `verifyAccess()` causes a 2-roundtrip sequential query pattern [WARNING]

**File:** `src/pages/api/chapters.ts` — L4–20

**Problem:** `verifyAccess(userId, novelId)` makes **two sequential DB queries**:
1. `SELECT role FROM profiles WHERE id = userId`
2. `SELECT author_id FROM novels WHERE id = novelId`

These can be parallelized. For the common case of an admin user, the second query is wasted.

**Solution:**
```typescript
async function verifyAccess(userId: string, novelId: string): Promise<boolean> {
  const [profileResult, novelResult] = await Promise.all([
    supabaseAdmin.from('profiles').select('role').eq('id', userId).single(),
    supabaseAdmin.from('novels').select('author_id').eq('id', novelId).single(),
  ]);
  if (profileResult.data?.role === 'admin') return true;
  return novelResult.data?.author_id === userId;
}
```

---

### Finding 2.3 — `novels.ts` PUT endpoint performs 4 sequential DB roundtrips [WARNING]

**File:** `src/pages/api/novels.ts` — L82–144

**Problem:** The `PUT` handler executes sequentially:
1. `SELECT role FROM profiles` (L82–86)
2. `SELECT id, author_id FROM novels` (L108–112)
3. `UPDATE novels` (L122–133)
4. `RPC set_novel_tags` (L140–143)

Steps 1 and 2 can be parallelized:
```typescript
const [{ data: profile }, { data: existingNovel }] = await Promise.all([
  supabaseAdmin.from('profiles').select('role').eq('id', auth.userId).single(),
  supabaseAdmin.from('novels').select('id, author_id').eq('id', novelId).single(),
]);
```

---

### Finding 2.4 — `select('*')` with `head: true` is semantically inconsistent [SUGGESTION]

**File:** `src/pages/series/[slug].astro` — L41

```ts
supabase
  .from('user_library')
  .select('*', { count: 'exact', head: true })
  .eq('novel_id', novel.id),
```

**Problem:** `select('*')` is benign with `head: true` (no rows returned, only count), but semantically misleading.

**Solution:** Use `select('id', { count: 'exact', head: true })` to be explicit and document intent.

---

### Finding 2.5 — `read/[id].astro` main chapter fetch uses `select('*')` [WARNING]

**File:** `src/pages/read/[id].astro` — L20–29

**Problem:** `.select('*, novels(id, title, slug)')` fetches all chapter columns. For the reader page this is appropriate (content needed), but it also fetches `novel_id`, `status`, `volume`, and other metadata already available from context. More importantly, `chapter.novels` data gets serialized into the `TocModal` component — verify only necessary fields are passed.

**Concrete check:** `TocModal` receives `novelId` and `novelTitle` as props (L270) — correct. The full `chapter` object should not be passed to client-side islands.

---

### Finding 2.6 — `index.astro` popular novels sorted from 30-recent subset (wrong population) [SUGGESTION]

**File:** `src/pages/index.astro` — L36–60

**Problem:** All 30 novels are fetched ordered by `updated_at`. The popular section is then sorted client-side:
```ts
const popularNovels = [...novels].sort((a, b) => (b.views || 0) - (a.views || 0));
```
This means "popular" is only among the 30 most-recently-updated novels. A novel with 1M views that hasn't updated in a week won't appear.

**Solution:**
```ts
const [recentResult, popularResult] = await Promise.all([
  supabase.from('novels').select(...).order('updated_at', { ascending: false }).limit(15),
  supabase.from('novels').select(...).order('views', { ascending: false }).limit(15),
]);
```

---

### Finding 2.7 — `chapters.ts` GET handler references `supabase` without importing it [CRITICAL]

**File:** `src/pages/api/chapters.ts` — L58

```typescript
import { supabaseAdmin } from '../../lib/supabase';  // Only import at L2

// ...

const { data, error } = await supabase   // ← 'supabase' is NOT imported
  .from('chapters')
```

**Problem:** The anon `supabase` client is referenced at L58 but only `supabaseAdmin` is imported (L2). This is a runtime error — the public GET endpoint (TOC list) will crash. This was likely introduced during a refactor that added the admin client but missed updating the GET handler.

**Solution:** Add the missing import:
```typescript
import { supabase, supabaseAdmin } from '../../lib/supabase';
```
The anon client is correct for this public GET endpoint (respect RLS, only return `published` chapters).

---

### Finding 2.8 — `CommentSection.astro` full-page fetch on comment submit wastes bandwidth [CRITICAL]

**File:** `src/components/comments/CommentSection.astro` — L329

```typescript
const pageRes = await fetch(window.location.href);  // Downloads entire HTML page
const html = await pageRes.text();
const parser = new DOMParser();
```

**Problem:** Downloads the entire novel/chapter page (~100KB+ HTML) just to extract the `#comments` div. Forces a full SSR re-render, bypasses CDN cache for authenticated users, and adds ~1–3s latency on every comment action.

**Solution:** Create a dedicated comments list endpoint:
```
GET /api/comments?chapter_id=...&novel_id=...
→ Returns JSON: { comments: Comment[] }
```
Client re-renders comments from JSON using a template function instead of parsing full HTML.

---

## Dimension 3: Best Practices & Type Safety

### Finding 3.1 — `@ts-ignore` used to suppress real type errors on `window` pollution [CRITICAL]

**File:** `src/pages/read/[id].astro` — Lines 402, 411, 667, 669, 682

```typescript
// @ts-ignore
if (link._tippy) return;              // L402-403 — non-standard DOM property

// @ts-ignore
window._celeslibScrollHandler = ...   // L682-683 — pollutes global window namespace
```

**Problem:** These suppressions hide real design defects:
- `link._tippy` should use a `WeakSet<Element>` to track initialized tooltips
- `window._celeslibScrollHandler` pollutes the global `window` type

**Solution:** Extend the `Window` interface in `src/env.d.ts`:
```typescript
interface Window {
  _celeslibScrollHandler?: (e: Event) => void;
  Clerk?: import('@clerk/types').ClerkInstance;
}
```
Replace `_tippy` property check with a `WeakSet`:
```typescript
const initializedLinks = new WeakSet<Element>();
if (initializedLinks.has(link)) return;
initializedLinks.add(link);
```

---

### Finding 3.2 — `middleware.ts` uses `@ts-ignore` for Cloudflare Workers binding [WARNING]

**File:** `src/middleware.ts` — L10

```typescript
// @ts-ignore
const rateLimiter = env.RATE_LIMITER;
```

**Solution:** Extend the Workers env type in `worker-configuration.d.ts` (already present in most Cloudflare + Astro setups):
```typescript
interface Env {
  RATE_LIMITER: RateLimit;
  ASSETS_BUCKET: R2Bucket;
  PUBLIC_SUPABASE_URL: string;
  PUBLIC_SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}
```
Then access `(env as Env).RATE_LIMITER` without suppression.

---

### Finding 3.3 — `UserProfileMenu.astro` uses `user: any` prop type [WARNING]

**File:** `src/components/navbar/UserProfileMenu.astro` — L3

```typescript
interface Props {
  user: any;  // ← unacceptable in strict mode
  role?: string;
}
```

**Solution:**
```typescript
import type { User } from '@clerk/astro/server';

interface Props {
  user: User;
  role?: 'admin' | 'reader';
  align?: 'right' | 'left';
}
```

---

### Finding 3.4 — `novel_genres` and `novel_tags` use `(ng: any)` casts [WARNING]

**File:** `src/pages/series/[slug].astro` — Lines 31, 101, 474, 479

```typescript
const dbGenres = (novelData.novel_genres || []).map((ng: any) => ng.genres).filter(Boolean);
{dbGenres.map((genre: any) => ( ...
{novel.novel_tags?.map((nt: any) => ( ...
```

**Root cause:** `novelData as unknown as Novel` erases Supabase inferred join types, forcing `any` casts downstream.

**Solution:** Add to `src/lib/types.ts`:
```typescript
export interface NovelGenre {
  genres: { id: string; name: string; slug: string };
}

// In Novel interface:
novel_genres?: NovelGenre[];
```
Then remove the `as unknown as Novel` escape hatch (see Finding 3.5).

---

### Finding 3.5 — `as unknown as Novel` type escape hatch used in multiple pages [WARNING]

**Files:** `series/[slug].astro` L30, `index.astro` L30+47, `library/index.astro`

```typescript
const novel = novelData as unknown as Novel;  // Force-cast bypasses all type checking
```

**Root cause:** Supabase's inferred return type for complex joins doesn't match hand-written interfaces.

**Solution:** Generate official Supabase TypeScript types:
```bash
npx supabase gen types typescript --project-id <PROJECT_REF> > src/lib/database.types.ts
```
Compose interfaces using `Database['public']['Tables']['novels']['Row']` and `Pick<>` utilities. This eliminates all `as unknown as` casts permanently.

---

### Finding 3.6 — `admin/chapters/batch.ts` uses `as any` for request body [WARNING]

**File:** `src/pages/api/admin/chapters/batch.ts` — L55

```typescript
const body = await request.json().catch(() => null) as any;
```

**Solution:** Use `unknown` with a type guard:
```typescript
const rawBody = await request.json().catch(() => null) as unknown;

function isValidBatchBody(b: unknown): b is { novel_id: string; chapters: ChapterBatchItem[] } {
  return (
    b !== null &&
    typeof b === 'object' &&
    typeof (b as Record<string, unknown>).novel_id === 'string' &&
    Array.isArray((b as Record<string, unknown>).chapters)
  );
}

if (!isValidBatchBody(rawBody)) {
  return new Response(JSON.stringify({ error: 'Payload tidak valid' }), { status: 400 });
}
```

---

### Finding 3.7 — `let timer: any` for debounce timers (5 occurrences) [SUGGESTION]

**Files:** `read/[id].astro` L673, `series/[slug].astro` L223, `HeroCarousel.astro` L67+205, `WritingStudio.astro` L393

```typescript
let timeoutId: any;  // ← unnecessary any
```

**Solution:**
```typescript
let timeoutId: ReturnType<typeof setTimeout> | null = null;
```

---

### Finding 3.8 — Duplicated prev/next chapter navigation SVGs [SUGGESTION]

**File:** `src/pages/read/[id].astro` — Lines 163–267

The prev/next arrow SVG and its surrounding `<a>`/`<div>` wrapper appear **four times** (two directions × two locations: floating nav + static bottom nav). The class strings and icon paths are identical.

**Solution:** Extract to `src/components/reader/ChapterNavArrow.astro`:
```astro
---
interface Props {
  chapterId?: string;
  direction: 'prev' | 'next';
  variant: 'floating' | 'static';
}
---
```

---

### Finding 3.9 — `status: string` in `Novel` interface is too loose [SUGGESTION]

**File:** `src/lib/types.ts` — L26

```typescript
status: string;  // ← allows any string
```

**Solution:**
```typescript
export type NovelStatus = 'ongoing' | 'completed' | 'hiatus' | 'dropped' | 'pending' | 'rejected';
export type ChapterStatus = 'draft' | 'published' | 'pending';
export type UserRole = 'admin' | 'reader' | 'author';
```

---

### Finding 3.10 — Genre filter `overlaps` in a `forEach` loop creates AND semantics [WARNING]

**File:** `src/pages/search.astro` — L69–78

```typescript
includeGenres.forEach(uiGenre => {
  dbQuery = dbQuery.overlaps('tags', Array.from(variations));  // AND semantics
});
```

**Problem:** Each chained `.overlaps()` adds an `AND` clause — novels must contain **every** selected genre. This is usually unexpected UX for genre include filters (users expect OR: show me any novel with at least one of these genres).

**Solution (if OR semantics intended):**
```typescript
const allVariations = includeGenres.flatMap(g => Array.from(genreMap.get(g) ?? [g]));
dbQuery = dbQuery.overlaps('tags', allVariations);  // OR semantics
```
Verify with product owner before changing.

---

### Finding 3.11 — Inline `onclick` strings generated from server data [WARNING]

**File:** `src/components/comments/CommentSection.astro` — L97, L102, L185

```astro
onclick={userId ? `document.getElementById('reply-form-${comment.id}').classList.toggle('hidden')` ...}
```

**Problem:** Generating JavaScript strings from server data (`comment.id`) inside `onclick` attributes is an XSS footgun. Although UUIDs are safe, this pattern should be replaced with `data-*` attributes and event delegation.

**Solution:**
```astro
<button data-reply-target={comment.id} class="reply-btn ...">Reply</button>
```
```javascript
document.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest('.reply-btn');
  if (!btn) return;
  const targetId = btn.getAttribute('data-reply-target');
  document.getElementById(`reply-form-${targetId}`)?.classList.toggle('hidden');
});
```

---

## Summary Table

| ID   | Finding | File | Lines | Severity |
|------|---------|------|-------|----------|
| 1.1  | BatchChapterStudio is a God Component | `BatchChapterStudio.astro` | 864 | 🔴 CRITICAL |
| 1.2  | MainLayout is a God Component | `MainLayout.astro` | 521 | 🔴 CRITICAL |
| 1.3  | WritingStudio is a God Component | `WritingStudio.astro` | 497 | 🔴 CRITICAL |
| 1.4  | Reader page has 3 script blocks with window pollution | `read/[id].astro` | 740 | 🟡 WARNING |
| 1.5  | Series page embeds client-side chapter rendering | `series/[slug].astro` | 589 | 🟡 WARNING |
| 1.6  | Search page has 155 lines of inline filter scripts | `search.astro` | 549 | 🟡 WARNING |
| 1.7  | CommentSection full-page re-fetch on comment submit | `CommentSection.astro` | 371 | 🟡 WARNING |
| 2.1  | `syncNovelStats` duplicated; one version is inefficient | `chapters.ts`, `batch.ts` | — | 🟡 WARNING |
| 2.2  | `verifyAccess()` makes 2 sequential DB queries | `chapters.ts` | L4–20 | 🟡 WARNING |
| 2.3  | `novels.ts PUT` has 4 sequential DB roundtrips | `novels.ts` | L82–144 | 🟡 WARNING |
| 2.4  | `select('*')` with `head: true` (semantic inconsistency) | `series/[slug].astro` | L41 | 🔵 SUGGESTION |
| 2.5  | `select('*')` on chapters — verify prop forwarding | `read/[id].astro` | L22 | 🟡 WARNING |
| 2.6  | Popular novels sorted from 30-recent subset only | `index.astro` | L58–60 | 🔵 SUGGESTION |
| 2.7  | `supabase` anon client used but NOT imported in `chapters.ts` | `chapters.ts` | L58 | 🔴 CRITICAL |
| 2.8  | Full page refetch on comment submit (bandwidth anti-pattern) | `CommentSection.astro` | L329 | 🔴 CRITICAL |
| 3.1  | `@ts-ignore` on `window` pollution and Tippy DOM property | `read/[id].astro` | L402, 682 | 🔴 CRITICAL |
| 3.2  | `@ts-ignore` on Cloudflare Workers binding | `middleware.ts` | L10 | 🟡 WARNING |
| 3.3  | `user: any` prop type in UserProfileMenu | `UserProfileMenu.astro` | L3 | 🟡 WARNING |
| 3.4  | `(ng: any)`, `(nt: any)` casts for joined relations | `series/[slug].astro` | L31, 101 | 🟡 WARNING |
| 3.5  | `as unknown as Novel` type escape hatch in multiple pages | Multiple pages | — | 🟡 WARNING |
| 3.6  | `as any` for request body in batch API | `batch.ts` | L55 | 🟡 WARNING |
| 3.7  | `let timer: any` for debounce timers (5 occurrences) | Multiple files | — | 🔵 SUGGESTION |
| 3.8  | Duplicated prev/next nav SVG + class strings | `read/[id].astro` | L163–267 | 🔵 SUGGESTION |
| 3.9  | `status: string` too loose in Novel interface | `types.ts` | L26 | 🔵 SUGGESTION |
| 3.10 | Genre `overlaps` loop creates AND-logic instead of OR | `search.astro` | L69–90 | 🟡 WARNING |
| 3.11 | Inline `onclick` strings generated from server data | `CommentSection.astro` | L97, 102, 185 | 🟡 WARNING |

---

## Recommended Refactoring Priority

**Phase 1 — Critical bugs (ship immediately):**
1. Fix missing `supabase` import in `chapters.ts` (2.7) — silent runtime crash on TOC fetch
2. Verify `syncNovelStats` variant in `batch.ts` fetches all rows unnecessarily (2.1)
3. Extend `Window` interface and remove `@ts-ignore` on scroll handler (3.1)

**Phase 2 — Architecture (next sprint):**
4. Extract `BatchChapterStudio` into React Island + `chapterParsers.ts` (1.1)
5. Convert `CommentSection` mutations to use JSON endpoint instead of full-page fetch (2.8, 1.7)
6. Extract `WritingStudio` into React Island (1.3)

**Phase 3 — Type Safety (ongoing):**
7. Run `supabase gen types` and eliminate all `as unknown as` casts (3.5)
8. Define `NovelStatus`, `ChapterStatus`, `UserRole` union types (3.9)
9. Add `Env` interface for Cloudflare Workers bindings (3.2)
10. Replace all `user: any` prop types with Clerk SDK types (3.3)

**Phase 4 — Performance (measure first):**
11. Parallelize `verifyAccess` DB queries (2.2)
12. Parallelize `novels.ts PUT` roundtrips (2.3)
13. SSR-render chapter list on series page to eliminate loading spinner (1.5)
14. Add separate popular novels DB query instead of JS sort (2.6)
