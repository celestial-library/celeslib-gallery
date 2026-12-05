/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

import type { SessionUser } from './lib/types';

declare global {
  interface Window {
    Clerk?: any;
    galleryToast?: (message: string, tone?: 'ok' | 'error') => void;
  }

  interface Env {
    DB: D1Database;
    ASSETS_BUCKET: R2Bucket;
    RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
    PUBLIC_SITE_URL?: string;
    PUBLIC_CLERK_PUBLISHABLE_KEY?: string;
    CLERK_SECRET_KEY?: string;
    LOCAL_DEV_MODE?: string;
    [key: string]: unknown;
  }

  namespace App {
    interface Locals {
      user: SessionUser | null;
      runtime?: { env: Env };
    }
  }
}

export {};
