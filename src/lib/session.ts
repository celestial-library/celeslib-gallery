// @ts-ignore - provided by the Cloudflare adapter at runtime
import { env } from 'cloudflare:workers';
import { getProfile } from './db';
import type { Profile, SessionUser } from './types';

export const SESSION_COOKIE = 'gallery_session';

function runtimeEnv(): Record<string, unknown> {
  return (env ?? {}) as Record<string, unknown>;
}

/**
 * Clerk is only wired up when a publishable key is present. Without it the app
 * runs in local mode: a signed-out visitor is anonymous, and a dev session
 * cookie (set by /api/auth) stands in for a real identity provider.
 */
export function clerkEnabled(): boolean {
  const e = runtimeEnv();
  const key = e.PUBLIC_CLERK_PUBLISHABLE_KEY ?? (import.meta.env.PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);
  return Boolean(key && String(key).trim());
}

export function localMode(): boolean {
  return !clerkEnabled();
}

/**
 * Frontend API host encoded in a Clerk publishable key (`pk_test_<base64(host$)>`).
 * Used to build the hosted sign-in URL without pulling the Clerk client SDK into
 * the bundle — the SDK only ships when the integration is active.
 */
export function clerkFrontendApi(): string | null {
  const e = runtimeEnv();
  const raw = e.PUBLIC_CLERK_PUBLISHABLE_KEY ?? (import.meta.env.PUBLIC_CLERK_PUBLISHABLE_KEY as string | undefined);
  const key = typeof raw === 'string' ? raw.trim() : '';
  if (!key) return null;
  try {
    const decoded = atob(key.replace(/^pk_(test|live)_/, ''));
    const host = decoded.split('$')[0];
    return host || null;
  } catch {
    return null;
  }
}

export function toSessionUser(profile: Profile): SessionUser {
  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.display_name,
    avatarUrl: profile.avatar_url,
    role: profile.role === 'admin' ? 'admin' : 'member',
  };
}

interface RequestContext {
  cookies: { get(name: string): { value: string } | undefined };
  locals: App.Locals;
}

export async function getSessionUser(context: RequestContext): Promise<SessionUser | null> {
  if (localMode()) {
    const cookie = context.cookies.get(SESSION_COOKIE);
    if (!cookie?.value) return null;
    const profile = await getProfile(cookie.value);
    return profile ? toSessionUser(profile) : null;
  }

  const auth = (context.locals as unknown as { auth?: () => Promise<{ userId?: string | null }> }).auth;
  if (typeof auth !== 'function') return null;
  try {
    const { userId } = await auth();
    if (!userId) return null;
    const profile = await getProfile(userId);
    return profile ? toSessionUser(profile) : null;
  } catch {
    return null;
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export async function requireUser(context: RequestContext): Promise<SessionUser> {
  const user = await getSessionUser(context);
  if (!user) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
  return user;
}

export async function requireAdmin(context: RequestContext): Promise<SessionUser> {
  const user = await requireUser(context);
  if (user.role !== 'admin') throw new HttpError(403, 'Hanya admin yang dapat melakukan ini.');
  return user;
}
