<!-- graft:start -->
## Graft — repo context graph

This repo is indexed in `graft/`: small linked markdown nodes that explain each
system and carry exact file:line spans, kept in sync with the code through git.

For ANY task here — understanding how something works, finding where code lives,
or scoping a change — get context from the graph before grepping or opening
source files. Re-ask freely (it's cheap) and reuse literal identifiers you
already have (symbol, error string, file name) as the query. New to this repo?
Run `graft map` first — a token-budgeted orientation (dir clusters, hubs,
hotspots), no LLM, no key.

- Run `graft ask "<your question>" --source` → ranked nodes with the relevant
  code spans inlined (each hit's ≤8-line crux by default; `--full` for whole
  definitions when the crux isn't enough). Match the tool to the task shape:
  for understanding or editing, the top node IS the answer — cite its
  `covers:` file:line spans and edit straight from `--source`. For
  exhaustive tasks ("every occurrence / every caller of this pattern"), ranked
  results are top-N, not complete — run `graft grep "<literal>"` instead
  (exhaustive over indexed files, grouped by enclosing symbol), falling back
  to raw `grep -rn` only for unindexed files.
- `graft skeleton <file>` → every definition's signature + span, ~10× cheaper
  than reading the file; use it to skim an API surface.
- `graft callers <symbol>` gives precomputed, exact edges — who calls this.
  Add `--direction out` for what it calls, or `--depth N` to walk
  transitively for the full blast radius. For structural questions, skip
  ranking and use this directly.
- Or browse: `graft/INDEX.md` lists every node; follow the links.
- Monorepos and folders of multiple repos rank fairly across sub-projects —
  hits carry `[scope/]` labels naming which one they're from. Narrow with
  `graft ask "<task>" --in <scope>/` once you know where you're working.

If a returned span is truncated ("+N more lines"), open the file at that exact
range before finalizing. Only open source files when a node genuinely lacks a
needed detail, and then at the exact file:line the node points to — never
re-read whole files.

After big code changes, refresh the graph with `graft build` (deterministic,
no API key, $0).
<!-- graft:end -->

---

# AGENTS.md — Celeslib Gallery

## 1. Project identity

**Celeslib Gallery** is a community photo gallery — not a webnovel reader.

- **Model:** Option A — a **Collection/Album** contains many **Photos**. Uploads are **admin-only**; members browse, favorite/bookmark, like/vote, and comment.
- **Stack:** Astro 6 (SSR) + React 19 islands + Tailwind CSS v4 + `@astrojs/cloudflare` adapter + Cloudflare D1 (data) + Cloudflare R2 (media) + Clerk (identity, optional in local mode).
- **No payment, no premium, no reader.** There is no paywall, no chapter reader, no rich-text editor, no donation flow. Those modules were removed in Phase 0 — do not reintroduce them.
- **Phases:** Phase 0 = isolation + prune + green build (done). Phase 1 = local-first runtime, D1/R2 emulation, seeded demo catalogue (done). Phase 2 = cloud wiring via env vars. Phase 3 = gallery features polish (albums, photos, lightbox, community).

## 2. Local-first rule

The project MUST build and run locally **before** any cloud credential exists:

- `npm run dev` / `npm run build` must succeed with an empty `.env` (only `LOCAL_DEV_MODE=true` and `PUBLIC_SITE_URL=http://localhost:4321`).
- Never hardcode a production domain, worker name, bucket name, or key. Read them from `import.meta.env` / `locals.runtime.env` with a local fallback.
- `Astro.site` comes from `PUBLIC_SITE_URL`; absolute URLs (canonical, OG, JSON-LD, sitemap) derive from `Astro.site?.origin ?? Astro.url.origin`.
- Data lives in D1 and media in R2 through wrangler bindings; `npm run dev` emulates both under `.wrangler/state/`, so no cloud project is needed. The schema and the demo catalogue are created on first request (`src/lib/db.ts`, `src/lib/seed.ts`).
- Without `PUBLIC_CLERK_PUBLISHABLE_KEY` the app runs in demo-session mode: `/sign-in` routes to the local login modal instead of Clerk.

## 3. Security rules

- **Bindings:** the browser never talks to D1 or R2 directly — every read/write goes through a server route. `ASSETS_BUCKET` and `DB` are server-only bindings.
- **Authorization:** role checks come from the server-side session (`src/lib/session.ts`) — Clerk JWT claims when Clerk is configured, the local demo profile otherwise. Never trust a client-supplied `role`.
- **Rate limiting:** fail-closed in production. If the `RATE_LIMITER` binding is missing while `LOCAL_DEV_MODE` is off, deny rather than allow.
- **Uploads:** validate MIME allowlist (`image/jpeg|png|webp|gif`), 5 MB cap, and magic bytes before persisting. Filenames are server-generated UUIDs, never client input. Deleting a photo or collection also drops its R2 objects (`src/lib/storage.ts`).
- **Secrets:** zero secrets in git. `.env`, `.env.*`, `.dev.vars` are gitignored; only `.env.example` with empty placeholders is tracked.

## 4. Git discipline

- Remote is **only** `https://github.com/celestial-library/celeslib-gallery`. Never push to the old webnovel repository.
- Push only after `npx astro check` → 0 errors **and** `npm run build` → 0 errors.
- **Never** `git push --force`.
- **Never** commit `.env`, `.env.local`, `.dev.vars`, tokens, or keys.
- Never run `wrangler deploy` or `supabase db push` without explicit instruction.

## 5. Code discovery

Use `graft` before raw grep (see the block above): `graft ask`, `graft grep`, `graft skeleton`, `graft callers`. Run `graft build` after large changes.
