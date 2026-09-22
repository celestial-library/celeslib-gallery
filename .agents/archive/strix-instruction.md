# SECURITY TESTING INSTRUCTIONS

## 1. What security threats are you most concerned about?
- Authorization bypass on admin API endpoints (/api/admin/*).
- Supabase RLS bypass (anon client accessing "pending" or "rejected" novels).
- IDOR on chapter access (reading unpublished chapters).
- File upload bypass (MIME type spoofing, path traversal).
- Self-privilege escalation (modifying profiles.role to "admin").
- Clerk middleware bypass on protected routes.

## 2. Business Logic & Critical Assets
- Celeslib is a webnovel platform. Admin approval is required for novels ("pending" -> "ongoing").
- /api/novels, /api/chapters, /api/upload are critical POST routes requiring Clerk auth.
- The Admin role is checked via Supabase `profiles.role = 'admin'`, NOT via Clerk.
- /api/views has NO auth intentionally (public view counter), but is rate-limited in production.
- Cloudflare R2 is used for file storage via the ASSETS_BUCKET binding.

## 3. Tech Stack & Architecture
- Astro 6 SSR deployed on Cloudflare Workers.
- Authentication: Clerk (@clerk/astro). auth().userId provides the user ID.
- Database: Supabase PostgreSQL. Two clients exist in src/lib/supabase.ts:
  1. `supabase` (anon key) - subject to RLS.
  2. `supabaseAdmin` (service_role key) - bypasses RLS. MUST NEVER be used in public routes.

## 4. Testing Rules & Scope
- FOCUS ON: src/pages/api/*, src/middleware.ts, src/lib/supabase.ts, and /api/admin/* endpoints.
- DO NOT TEST: Clerk's own infrastructure or Supabase's hosted infrastructure. Only test our implementation.
- IMPORTANT: Please read the API reference documentation located at `.agents/plan/strix-api-doc-celeslib.md` inside this repository before starting your exploits.

## 5. Accepted Risks (DO NOT flag these as bugs)
- /api/views is intentionally unauthenticated.
- Supabase anon key is intentionally public in client-side code.
- Novel slugs and chapter numbers are sequential/predictable (RLS protects the actual content).
- Uploaded cover images are publicly accessible via CDN.
