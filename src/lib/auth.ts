import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from './supabase';

export interface ClerkUser {
  id: string;
  username?: string | null;
  firstName?: string | null;
  imageUrl?: string;
  role?: string | null;
}

export function isUserPremium(profile: { is_premium?: boolean | null; premium_until?: string | null } | null | undefined): boolean {
  if (!profile || !profile.is_premium) return false;
  if (!profile.premium_until) return false;
  return new Date(profile.premium_until).getTime() > Date.now();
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
      username: clerkUser.username || clerkUser.firstName || `reader_${clerkUser.id.slice(-6)}`,
      avatar_url: clerkUser.imageUrl,
      role: clerkUser.role || 'reader'
    }, { onConflict: 'id' });

  if (error) {
    if (error.code === '23505') {
      const fallbackUsername = `reader_${clerkUser.id.slice(-8)}`;
      const { data: retryData, error: retryError } = await client
        .from('profiles')
        .upsert({
          id: clerkUser.id,
          username: fallbackUsername,
          avatar_url: clerkUser.imageUrl,
          role: clerkUser.role || 'reader'
        }, { onConflict: 'id' });

      if (retryError) {
        console.error('Fallback sync error:', retryError.message);
        throw new Error(retryError.message);
      }
      return retryData;
    }
    console.error('Sync Error:', error.message);
    throw new Error(error.message);
  }
  return data;
}