# Security Penetration Test Report

**Generated:** 2026-10-03 18:44:04 UTC

# Executive Summary

# Executive Summary

An external security assessment of the Celeslib webnovel platform identified several critical and high-severity vulnerabilities. 

**Overall Risk Posture:** Elevated

**Key Findings:**
1. **Webhook Validation Failure (Fail-Open):** The Bayar.gg payment webhook silently bypassed signature checks when the webhook secret was missing in the environment, allowing an unauthenticated attacker to forge payment events and elevate their account to Premium status.
2. **Access Control (IDOR & RLS Bypass):** Due to a lack of authorization checks during server-side rendering, an attacker could directly access unpublished (draft) chapters by UUID. Furthermore, the Supabase Row-Level Security (RLS) policy on the `novels` table was misconfigured to allow public `SELECT` queries across all novels, including those that are pending or rejected.
3. **Rate Limiting Evasion:** The rate limiter relied on a client-controlled `cf-connecting-ip` HTTP header as a fallback mechanism, allowing attackers to effortlessly bypass API rate limits on endpoints such as the public view counter.
4. **Stored XSS:** The application did not sanitize input when adding comments, enabling attackers to inject malicious JavaScript.

**Business Impact:**
These issues could lead to unauthorized free premium access, the leakage of confidential author drafts, defacement of the platform, and manipulation of novel popularity metrics.

# Methodology

# Methodology

This assessment was conducted using a gray-box methodology encompassing both dynamic testing against the live application and static code review of the available application source code (Astro endpoints, middleware, and integrations). 

**Scope:**
- `http://host.docker.internal:4321`
- Target components included the Clerk authentication middleware, Supabase integration, Webhook handlers, and core novel/chapter management API endpoints.

**Activities:**
- **Reconnaissance & Mapping:** Analyzed the application routing, middleware logic, and database interactions using the exposed Vite development server files.
- **Authorization Testing:** Tested admin and author routes for IDOR, privilege escalation, and RLS misconfigurations.
- **Input Validation:** Tested API inputs for injection and Cross-Site Scripting (XSS).
- **Business Logic & Rate Limiting:** Evaluated webhook signature validation logic and Cloudflare rate limiting fallback implementations.

# Technical Analysis

# Technical Analysis

The application leverages Astro SSR, Clerk for authentication, and Supabase for database operations. Several vulnerabilities arose from a mix of local-development fallbacks, unsanitized inputs, and improperly configured access controls.

**1. Fail Open in Webhook Validation**
The Bayar.gg webhook endpoint (`src/pages/api/webhooks/bayar.ts`) checks if the secret environment variable is present. If it is undefined, the application logs a warning and continues processing the payload rather than rejecting it. This local-development bypass, deployed to production, allows unauthenticated actors to completely forge payment payloads and set `is_premium: true` on their accounts if the environment variable is ever accidentally omitted.

**2. Access Control Flaws (IDOR and RLS Bypass)**
There are two distinct access control failures:
- **IDOR on Chapters:** `src/pages/read/[id].astro` uses `supabaseAdmin` (the service_role key) to fetch chapter content. By doing so, it circumvents Supabase RLS. The component subsequently fails to verify if the chapter's `status` is `published` before rendering it, allowing any user who knows the UUID to read unpublished drafts.
- **RLS Bypass on Novels:** The anonymous Supabase client can be used to directly query the Supabase REST API for the `novels` table. Because the RLS policy does not explicitly restrict `SELECT` operations to `status = 'ongoing'`, pending and rejected novels are leaked to the public.

**3. Rate Limiter Evasion**
In `src/middleware.ts`, the rate limiter relies on `context.clientAddress || context.request.headers.get('cf-connecting-ip')`. If the runtime adapter fails to correctly populate `context.clientAddress`, the application falls back to `cf-connecting-ip`. Because this header is client-controlled, attackers can spoof it by passing a unique IP for every request, completely bypassing the 30 requests / 60 seconds limit on endpoints like `/api/views`.

**4. Stored XSS**
The `/api/comments` endpoint accepts the `content` field and trims it without any HTML sanitization before saving it to the database. When rendered on the frontend, this leads to Stored XSS if the frontend fails to strictly escape HTML entities.

# Recommendations

# Recommendations

**Immediate**
1. **Secure Webhook Validation:** Modify `src/pages/api/webhooks/bayar.ts` to strictly fail closed. If `BAYAR_WEBHOOK_SECRET` is unset, the application must return a `500 Internal Server Error` instead of bypassing the signature check.
2. **Enforce Chapter Status Checks:** In the SSR code for `src/pages/read/[id].astro`, explicitly check that the chapter's `status` is `published` before rendering the content. If unpublished, require the requesting user to be the novel's author or an administrator.
3. **Restrict Supabase RLS:** Update the RLS policy on the `novels` table for `SELECT` operations to `USING (status = 'ongoing');` to prevent the anonymous client from fetching pending or rejected novels.

**Short-term**
4. **Fix Rate Limiting:** Remove the `cf-connecting-ip` fallback in `src/middleware.ts` or explicitly validate that the request originated from a trusted Cloudflare IP address before trusting the header.
5. **Sanitize Comments:** Implement server-side HTML sanitization (e.g., using `DOMPurify` or `xss`) for the `content` field in `src/pages/api/comments.ts` prior to database insertion.

**Retest & Validation:**
After applying the fixes, re-test the payment webhooks with missing secrets, attempt to access known unpublished UUIDs, and attempt a rate-limit bypass to verify closure of these attack vectors.

