import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './supabase';

export interface ClerkUser {
  id: string;
  username?: string | null;
  firstName?: string | null;
  imageUrl?: string;
}

export async function syncUserToSupabase(clerkUser: ClerkUser | null, serviceKey?: string, url?: string) {
  if (!clerkUser) return;

  // Use explicitly passed keys (from Cloudflare context) or fallback to global proxy
  const client = (serviceKey && url) 
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : supabaseAdmin;

  const { data, error } = await client
    .from('profiles')
    .upsert({
      id: clerkUser.id,
      username: clerkUser.username || clerkUser.firstName || 'Reader',
      avatar_url: clerkUser.imageUrl
    }, { onConflict: 'id' });

  if (error) {
    console.error('Sync Error:', error.message);
    throw new Error(error.message);
  }
  return data;
}