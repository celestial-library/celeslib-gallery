<div align="center">

# Celeslib Gallery

**A community photo gallery — albums of photos, curated by admins, loved by members.**

Astro 6 · React 19 · Tailwind CSS v4 · Cloudflare Workers · Supabase · Clerk · R2

</div>

---

## What this is

Celeslib Gallery is a photo-gallery platform built on the same edge stack that powered the
Celeslib webnovel reader, rebuilt around a different content model.

- **Collection / Album → Photos.** One album holds many photos.
- **Admin-only uploads.** Members do not upload; they browse.
- **Community features.** Login, favorites/bookmarks, likes/votes, comments.
- **No payment, no premium, no reader.** There is no paywall, no chapter reader, and no
  rich-text editor — those modules were removed during the Phase 0 isolation pass.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 0 | Isolate from webnovel production, prune webnovel modules, green build | done |
| 1 | Local-first runtime (`LOCAL_DEV_MODE=true`, no cloud keys required) | next |
| 2 | Cloud wiring via env vars (Supabase, Clerk, R2) | planned |
| 3 | Gallery features: albums, photos, lightbox, community | planned |

## Stack

| Layer | Technology |
| --- | --- |
| Framework | Astro 6 (SSR) with `@astrojs/cloudflare` |
| Interactivity | React 19 islands |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Data | Supabase (Postgres) |
| Identity | Clerk (`@clerk/astro`) |
| Media | Cloudflare R2 |

## Getting started

```sh
git clone https://github.com/celestial-library/celeslib-gallery.git
cd celeslib-gallery
npm install
cp .env.example .env      # fill only what you need; local mode needs almost nothing
npm run dev               # http://localhost:4321
```

### Environment

`.env.example` lists every variable with empty placeholders. Nothing secret is committed.

| Variable | Purpose |
| --- | --- |
| `LOCAL_DEV_MODE` | `true` keeps the app running without cloud bindings |
| `PUBLIC_SITE_URL` | Canonical origin, used for `Astro.site`, OG tags, sitemap |
| `PUBLIC_CDN_URL` | Public media base; empty falls back to relative `/uploads/...` |
| `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_ANON_KEY` | Client-side Supabase access |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only; never exposed to the browser |
| `PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Clerk identity |

## Architecture

```text
├── public/                 # Static assets, robots.txt, manifest
├── src/
│   ├── components/         # UI: ui/, series/, auth/, comments/, home/, navbar/, admin/
│   ├── islands/            # Hydrated React islands (comments)
│   ├── layouts/            # MainLayout, AdminLayout
│   ├── lib/                # supabase, auth, types, utils, date, image-compressor
│   ├── pages/              # Routes: index, search, series/[slug], library, admin, api
│   ├── scripts/            # Client scripts (theme, auth-modal)
│   └── styles/             # global.css (Tailwind v4 entry + theme utilities)
├── astro.config.mjs
├── wrangler.json
└── package.json
```

## Conventions

- **Local-first.** The app must build and run with no cloud credentials. Never hardcode a
  domain, worker name, bucket, or key — read it from env with a local fallback.
- **Derive absolute URLs** from `Astro.site?.origin ?? Astro.url.origin`.
- **Secrets stay out of git.** `.env`, `.env.*`, and `.dev.vars` are gitignored.
- **Verify before push:** `npx astro check` and `npm run build` must both pass with 0 errors.

## For AI agents

Read `AGENTS.md` for project identity, local-first rules, security rules, and git discipline.
This repo is indexed with `graft` — query the graph (`graft ask`, `graft grep`,
`graft skeleton`, `graft callers`) before grepping raw source.
