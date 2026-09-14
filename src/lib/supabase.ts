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

const supabaseUrl = 
  getEnvVar('PUBLIC_SUPABASE_URL') || 
  "https://khsbekxfvsloxrhwsjrv.supabase.co";

const supabaseAnonKey = 
  getEnvVar('PUBLIC_SUPABASE_ANON_KEY') || 
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtoc2Jla3hmdnNsb3hyaHdzanJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQzMzU1NzksImV4cCI6MjA4OTkxMTU3OX0.FWHIiadF5L0lIMe1gwskV-rf7SlXwr-HSx95k2y5G6U";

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
      console.warn('⚠️ [Supabase] SUPABASE_SERVICE_ROLE_KEY tidak ditemukan di environment. Menggunakan anon client sebagai fallback darurat.');
      return supabase;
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