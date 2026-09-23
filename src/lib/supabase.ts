import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// @ts-ignore
import { env } from 'cloudflare:workers';

function getEnvVar(key: string): string {
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).__CF_ENV?.[key]) {
      return (globalThis as any).__CF_ENV[key];
    }
    if (typeof env !== 'undefined' && (env as Record<string, string>)?.[key]) {
      return (env as Record<string, string>)[key];
    }
  } catch {}
  return (import.meta.env as Record<string, string>)?.[key] || '';
}

function getSupabaseConfig() {
  const url = getEnvVar('PUBLIC_SUPABASE_URL');
  const anonKey = getEnvVar('PUBLIC_SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error("Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_ANON_KEY in environment variables.");
  }
  return { url, anonKey };
}

// Public client — respects RLS (for read-only public data)
// Menggunakan Proxy agar inisialisasi dijalankan secara dinamis saat runtime request.
let _publicClient: SupabaseClient | null = null;

function getPublicClient(): SupabaseClient {
  if (!_publicClient) {
    const { url, anonKey } = getSupabaseConfig();
    _publicClient = createClient(url, anonKey);
  }
  return _publicClient;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getPublicClient();
    const value = Reflect.get(client, prop, client);
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
});

// Admin client — bypasses RLS (for server-side writes only, NEVER expose to client)
let _adminClient: SupabaseClient | null = null;

function getAdminClient(): SupabaseClient {
  if (!_adminClient) {
    const serviceKey = getEnvVar('SUPABASE_SERVICE_ROLE_KEY');
    if (!serviceKey) {
      throw new Error('⚠️ [Supabase] FATAL: SUPABASE_SERVICE_ROLE_KEY tidak ditemukan. Admin operations aborted.');
    }
    const { url } = getSupabaseConfig();
    _adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return _adminClient;
}

export const supabaseAdmin = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getAdminClient();
    const value = Reflect.get(client, prop, client);
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
});