# Celeslib API Reference — Strix Security Documentation

**Platform**: Webnovel publishing (read, write, manage novels & chapters)  
**Base URL**: https://celeslib.cloud  
**Auth**: Clerk JWT (all protected endpoints check `locals.auth().userId`)  
**Database**: Supabase PostgreSQL  
**Runtime**: Cloudflare Workers (Astro 6 SSR)

---

## Authentication Model

```
Public (no auth):      GET /api/chapters, POST /api/views
Clerk User required:   POST /api/novels, POST /api/chapters, POST /api/upload,
                       POST /api/history, POST/DELETE /api/bookmarks, POST /api/comments
Author or Admin only:  PUT /api/chapters, DELETE /api/chapters
Admin only:            /api/admin/* (all routes)
```

Admin role check — stored in Supabase profiles table, NOT Clerk:
```typescript
const { data: profile } = await supabaseAdmin.from('profiles').select('role').eq('id', userId).single();
// role must be "admin"
```

---

## Supabase Client Rules

| Client | Key Type | Bypasses RLS | Used For |
|--------|----------|--------------|----------|
| supabase | anon | No | Public reads only |
| supabaseAdmin | service_role | YES | All auth-gated writes + admin queries |

supabaseAdmin must NEVER be used in public/unauthenticated contexts.

---

## API Endpoints

### POST /api/novels — Create novel (Clerk auth required)
Body (form-data): title*, description, cover_url, tags (comma-separated)
Sets: author_id = auth.userId, status = "ongoing"

### GET /api/chapters — Get chapter list (PUBLIC, no auth)
Query: ?novelId=uuid
Uses anon Supabase client — RLS must filter non-published chapters

### POST /api/chapters — Create chapter (Clerk + author/admin)
Body (JSON): { novelId, title, content, chapterNumber, status }
Auth check: verifyAccess(userId, novelId) → owner OR admin

### PUT /api/chapters — Update chapter (Clerk + author/admin)
### DELETE /api/chapters — Delete chapter (Clerk + author/admin)

### POST /api/upload — Upload image to R2 (Clerk required)
Body (form-data): file (image only), type (cover|banner|illustration|avatar)
Validation: MIME whitelist (jpeg/png/webp/gif), max 5MB
Returns: { url: "https://cdn.celeslib.cloud/covers/uuid.jpg" }

### POST /api/views — Increment views (NO AUTH — intentional)
Body (JSON): { novel_id }
Rate limit: 30 req/60s per IP (production only, Cloudflare binding)

### POST /api/history — Save reading progress (Clerk required)
Body (JSON): { novel_id, chapter_id }

### POST /api/bookmarks — Add bookmark (Clerk required)
### DELETE /api/bookmarks — Remove bookmark (Clerk required)

### POST /api/comments — Add comment (Clerk required)
### GET /api/comments/list — Get comments (PUBLIC)

### POST /api/auth/signout — Sign out

---

## Admin-Only Endpoints (profiles.role = "admin" required)

- POST /api/admin/chapters/status — Approve/reject chapter
- POST /api/admin/chapters/batch — Bulk status update
- DELETE /api/admin/chapters/delete — Hard delete chapter
- DELETE /api/admin/novels/delete — Hard delete novel + all chapters
- GET /api/admin/search — Search users/novels

---

## Database Schema (Key Tables)

novels: id(uuid), author_id(text/clerk-id), title, slug, status(pending|ongoing|completed|hiatus|rejected), cover_url
chapters: id(uuid), novel_id(uuid), author_id(text), chapter_number(int), status(published|draft|rejected)
profiles: id(text/clerk-id), email, role(reader|author|admin), username
reading_history: user_id(text), novel_id(uuid), last_chapter_id(uuid) — UNIQUE(user_id, novel_id)
bookmarks: user_id(text), novel_id(uuid) — UNIQUE(user_id, novel_id)

---

## Middleware (src/middleware.ts)

Rate limiting: all non-GET /api/* → 30 req/60s per IP (Cloudflare Workers only, NOT in dev)
Route protection: /admin/*, /author/*, /library/* → Clerk userId required
Note: /api/* has NO blanket auth — each handler checks individually

Known quirks:
1. No rate limiting on GET requests (chapters, comments, history)
2. Admin role in Supabase NOT Clerk — JWT manipulation won't bypass admin checks
3. R2 CDN URLs are public — no auth to view uploaded images
4. /api/views has no auth BY DESIGN (anonymous view tracking)
