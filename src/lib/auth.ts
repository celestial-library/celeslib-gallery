import { supabaseAdmin } from './supabase';

export interface ClerkUser {
  id: string;
  username?: string | null;
  firstName?: string | null;
  imageUrl?: string;
}

export async function syncUserToSupabase(clerkUser: ClerkUser | null) {
  if (!clerkUser) return;

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: clerkUser.id,
      username: clerkUser.username || clerkUser.firstName || 'Reader',
      avatar_url: clerkUser.imageUrl,
      updated_at: new Date(),
    }, { onConflict: 'id' });

  if (error) console.error('Sync Error:', error.message);
  return data;
}