/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface Window {
  _celeslibScrollHandler?: (e: Event) => void;
  Clerk?: any;
}

interface Env {
  RATE_LIMITER: any;
  CLERK_PUBLISHABLE_KEY?: string;
  CLERK_SECRET_KEY?: string;
  PUBLIC_SUPABASE_URL?: string;
  PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  [key: string]: any;
}
