<div align="center">

# Celeslib Gallery

**A community photo gallery — albums of photos, curated by admins, loved by members.**

Astro 6 · React 19 · Tailwind CSS v4 · Cloudflare Workers · D1 · R2 · Clerk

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
| 1 | Local-first runtime: D1 + R2 emulation, seeded catalogue, demo login | done |
| 2 | Cloud wiring via env vars (real D1 database, R2 bucket, Clerk keys) | scripted, awaiting credentials |
| 3 | Gallery polish: album management, lightbox, community surfaces | in progress |

## Stack

| Layer | Technology |
| --- | --- |
| Framework | Astro 6 (SSR) with `@astrojs/cloudflare` |
| Interactivity | React 19 islands |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Data | Cloudflare D1 (SQLite), schema created on first request |
| Media | Cloudflare R2 for uploads, `public/seed/` for demo photos |
| Identity | Clerk (`@clerk/astro`), optional — demo login when unset |

## Getting started

```sh
git clone https://github.com/celestial-library/celeslib-gallery.git
cd celeslib-gallery
npm install
cp .env.example .env      # local mode needs almost nothing
npm run dev               # http://localhost:4321
```

The first request creates the schema and seeds six albums with thirty photos. `npm run dev`
emulates D1 and R2 under `.wrangler/state/` — no Cloudflare account required. Delete that
folder to start from a clean database.

### Environment

`.env.example` lists every variable with empty placeholders. Nothing secret is committed.

| Variable | Purpose |
| --- | --- |
| `LOCAL_DEV_MODE` | `true` keeps the app running without cloud credentials |
| `PUBLIC_SITE_URL` | Canonical origin, used for `Astro.site`, OG tags, sitemap |
| `PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Clerk identity; empty = demo login |
| `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` | Deployment only; not read by `npm run dev` |

### Going cloud (Phase 2)

```sh
npx wrangler login          # once, interactive
./scripts/provision-cloud.sh
```

The script creates the D1 database and the R2 bucket if they are missing, writes the real
`database_id` into `wrangler.json`, and applies `migrations/0001_init.sql` to the remote
database. It is idempotent — re-running it reuses what already exists — and it never deploys
the Worker or touches secrets.

`migrations/0001_init.sql` mirrors the `SCHEMA` constant in `src/lib/db.ts`. That constant is
what lets `npm run dev` bootstrap an empty `.wrangler/state`; the migration is what provisions
a remote database. Both are idempotent, so applying one over the other is a no-op.

### Demo accounts

Local mode ships four profiles. The login modal lists them; `kurator` is the admin.

| Username | Role |
| --- | --- |
| `kurator` | admin — can create albums, upload photos, manage members |
| `ayu`, `bagas`, `citra` | member — favorite, like, comment |

## Data model

| Table | Holds |
| --- | --- |
| `collections` | Albums: title, slug, description, cover, location, status, visibility |
| `photos` | Photos belonging to a collection, ordered by `sort_order` |
| `profiles` | Demo/real members with a `role` (`admin` \| `member`) |
| `likes`, `favorites`, `comments`, `views` | Community interactions per collection |

## Seed photos

`public/seed/` holds thirty 1200×1500 JPEGs, five per album, plus `-thumb` variants.

- `scripts/fetch-seed-photos.py` downloads **public-domain / CC0** photographs from Wikimedia
  Commons and writes `public/seed/CREDITS.md` + `sources.json`.
- `scripts/gen-seed-images.py` renders procedural stand-ins with the same filenames, so the
  build never depends on the network. `--only-missing` backfills gaps.

```sh
python3 scripts/fetch-seed-photos.py --force   # real photos (needs Pillow)
python3 scripts/gen-seed-images.py --only-missing
```

## Architecture

```text
├── public/seed/            # Demo photographs + CREDITS.md
├── scripts/                # Seed image fetch/generate helpers
├── src/
│   ├── components/         # Astro UI: ui/, auth/, Footer
│   ├── islands/            # React islands: PhotoGallery, CollectionActions, CommentSection
│   ├── layouts/            # MainLayout, AdminLayout
│   ├── lib/                # db (D1 + schema), seed, session, storage (R2), api, types
│   ├── middleware.ts       # /sign-in redirect, auth guards, rate limiting
│   ├── pages/              # index, collections, search, library, admin, api, media
│   └── styles/             # global.css (Tailwind v4 entry + theme tokens)
├── astro.config.mjs
├── wrangler.json           # D1, R2, rate limiter bindings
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
