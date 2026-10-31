import type { APIRoute } from 'astro';
import { Webhook } from 'svix';
import { syncUserToSupabase } from '../../../lib/auth';
import type { ClerkUser } from '../../../lib/auth';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request }) => {
  const CLERK_WEBHOOK_SECRET = 
    (typeof env !== 'undefined' && (env as Record<string, string>)?.['CLERK_WEBHOOK_SECRET']) ||
    import.meta.env?.CLERK_WEBHOOK_SECRET;

  if (!CLERK_WEBHOOK_SECRET) {
    return new Response('Missing Webhook Secret', { status: 500 });
  }

  const svix_id = request.headers.get("svix-id");
  const svix_timestamp = request.headers.get("svix-timestamp");
  const svix_signature = request.headers.get("svix-signature");

  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response('Missing svix headers', { status: 400 });
  }

  const payload = await request.text();
  const wh = new Webhook(CLERK_WEBHOOK_SECRET);
  let evt: any;

  try {
    wh.verify(payload, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    });
    // svix Webhook.verify returns undefined in newer versions, so we MUST parse it ourselves!
    evt = JSON.parse(payload);
  } catch (err) {
    console.error('Error verifying webhook:', err);
    return new Response('Invalid Signature', { status: 400 });
  }

  const eventType = evt.type;

  if (eventType === 'user.created' || eventType === 'user.updated') {
    const { id, first_name, username, image_url } = evt.data;
    const ALLOWED_ROLES = ['admin', 'author', 'moderator', 'reader'] as const;
    const rawRole = (evt.data.public_metadata as { role?: string } | undefined)?.role;
    const role = (rawRole && (ALLOWED_ROLES as readonly string[]).includes(rawRole)) ? rawRole : 'reader';
    
    const clerkUser: ClerkUser = {
      id,
      username: username as string | undefined,
      firstName: first_name,
      imageUrl: image_url,
      role
    };

    try {
      const SUPABASE_URL = 
        (typeof env !== 'undefined' && (env as Record<string, string>)?.['PUBLIC_SUPABASE_URL']) ||
        import.meta.env?.PUBLIC_SUPABASE_URL;
        
      const SUPABASE_SERVICE_ROLE_KEY = 
        (typeof env !== 'undefined' && (env as Record<string, string>)?.['SUPABASE_SERVICE_ROLE_KEY']) ||
        import.meta.env?.SUPABASE_SERVICE_ROLE_KEY;

      await syncUserToSupabase(clerkUser, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL);
      console.log(`User ${id} successfully synced to Supabase with role ${role}`);
    } catch (err) {
      console.error('Error syncing user to Supabase:', err);
      return new Response('Database Error', { status: 500 });
    }
  } else if (eventType === 'user.deleted') {
    const { id } = evt.data;
    if (id) {
      try {
        const SUPABASE_URL = 
          (typeof env !== 'undefined' && (env as Record<string, string>)?.['PUBLIC_SUPABASE_URL']) ||
          import.meta.env?.PUBLIC_SUPABASE_URL;
          
        const SUPABASE_SERVICE_ROLE_KEY = 
          (typeof env !== 'undefined' && (env as Record<string, string>)?.['SUPABASE_SERVICE_ROLE_KEY']) ||
          import.meta.env?.SUPABASE_SERVICE_ROLE_KEY;

        const { createClient } = await import('@supabase/supabase-js');
        const { supabaseAdmin } = await import('../../../lib/supabase');

        const client = (SUPABASE_SERVICE_ROLE_KEY && SUPABASE_URL)
          ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
          : supabaseAdmin;

        const { error } = await client.from('profiles').delete().eq('id', id);
        if (error) {
          console.error('Error deleting profile from Supabase:', error.message);
          return new Response('Database Error', { status: 500 });
        }
        console.log(`User ${id} successfully deleted from Supabase profiles`);
      } catch (err) {
        console.error('Error handling user.deleted in Supabase:', err);
        return new Response('Database Error', { status: 500 });
      }
    }
  }

  return new Response(JSON.stringify({ success: true }), { 
    status: 200, 
    headers: { 'Content-Type': 'application/json' } 
  });
}
