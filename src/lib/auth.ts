import { supabaseAdmin } from './supabase';

export async function syncUserToSupabase(clerkUser: any) {
  if (!clerkUser) return;

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: clerkUser.id,
      username: clerkUser.username || clerkUser.firstName,
      avatar_url: clerkUser.imageUrl,
      updated_at: new Date(),
    }, { onConflict: 'id' });

  if (error) console.error('Sync Error:', error.message);
  return data;
}