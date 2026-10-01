import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';
import { clerkClient } from '@clerk/astro/server';

export const POST: APIRoute = async (context) => {
  const { request, locals } = context;
  const auth = locals.auth();
  if (!auth?.userId) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const userRole = (auth.sessionClaims?.metadata as any)?.role;
  if (userRole !== 'admin') {
    return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const formData = await request.formData();
    const targetUserId = formData.get("user_id")?.toString();
    const newRole = formData.get("new_role")?.toString();

    if (!targetUserId || !newRole) {
      return new Response(JSON.stringify({ error: 'Bad Request: Missing user_id or new_role' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Update role murni hanya di Clerk sebagai Single Source of Truth
    await clerkClient(context).users.updateUserMetadata(targetUserId, {
      publicMetadata: { role: newRole }
    });

    return context.redirect(request.headers.get('referer') || '/admin/users');
  } catch (error) {
    console.error('Error in role update:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
