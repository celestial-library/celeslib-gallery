import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from 'cloudflare:workers';

function getEnvVar(key: string): string {
  try {
    if (typeof env !== 'undefined' && (env as Record<string, string>)?.[key]) {
      return (env as Record<string, string>)[key];
    }
  } catch {}
  if (typeof process !== 'undefined' && process.env?.[key]) {
    return process.env[key] || '';
  }
  return (import.meta.env as Record<string, string>)?.[key] || '';
}

const supabaseUrl = getEnvVar('PUBLIC_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('PUBLIC_SUPABASE_ANON_KEY');

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_ANON_KEY in environment variables.");
}

// Public client — respects RLS (for read-only public data)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client — bypasses RLS (for server-side writes only, NEVER expose to client)
// Menggunakan Proxy agar inisialisasi dijalankan secara dinamis saat runtime request,
// mencegah Worker crash fatal pada module-load jika secret belum terbaca.
let _adminClient: SupabaseClient | null = null;

function getAdminClient(): SupabaseClient {
  if (!_adminClient) {
    const serviceKey = getEnvVar('SUPABASE_SERVICE_ROLE_KEY');
    if (!serviceKey) {
      throw new Error('⚠️ [Supabase] FATAL: SUPABASE_SERVICE_ROLE_KEY tidak ditemukan. Admin operations aborted.');
    }
    _adminClient = createClient(supabaseUrl, serviceKey, {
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