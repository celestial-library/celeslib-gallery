import type { APIRoute } from 'astro';
import { Webhook } from 'svix';
import { syncUserToSupabase } from '../../../lib/auth';
import type { ClerkUser } from '../../../lib/auth';
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request }) => {
  // Ambil secret dari environment (prioritas Cloudflare Workers ENV > fallback ke import.meta.env lokal)
  const CLERK_WEBHOOK_SECRET = 
    (typeof env !== 'undefined' && (env as Record<string, string>)?.['CLERK_WEBHOOK_SECRET']) || 
    import.meta.env.CLERK_WEBHOOK_SECRET;

  if (!CLERK_WEBHOOK_SECRET) {
    console.error('CLERK_WEBHOOK_SECRET is not set');
    return new Response('Missing Webhook Secret', { status: 500 });
  }

  // Get the headers
  const svix_id = request.headers.get("svix-id");
  const svix_timestamp = request.headers.get("svix-timestamp");
  const svix_signature = request.headers.get("svix-signature");

  // If there are no headers, error out
  if (!svix_id || !svix_timestamp || !svix_signature) {
    return new Response('Missing svix headers', { status: 400 });
  }

  // Get the body
  const payload = await request.text();

  // Create a new Svix instance with your secret.
  const wh = new Webhook(CLERK_WEBHOOK_SECRET);

  let evt: any;

  // Verify the payload with the headers
  try {
    evt = wh.verify(payload, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    });
  } catch (err) {
    console.error('Error verifying webhook:', err);
    return new Response('Invalid Signature', { status: 400 });
  }

  // Handle the webhook
  const eventType = evt.type;

  if (eventType === 'user.created' || eventType === 'user.updated') {
    // PENTING: data event berbeda dari format respons API biasa
    const { id, first_name, username, image_url } = evt.data;
    
    const clerkUser: ClerkUser = {
      id,
      username: username as string | undefined,
      firstName: first_name,
      imageUrl: image_url
    };

    try {
      await syncUserToSupabase(clerkUser);
      console.log(`User ${id} successfully synced to Supabase`);
    } catch (err) {
      console.error('Error syncing user to Supabase:', err);
      return new Response('Database Error', { status: 500 });
    }
  }

  return new Response(JSON.stringify({ success: true }), { 
    status: 200, 
    headers: { 'Content-Type': 'application/json' } 
  });
}
