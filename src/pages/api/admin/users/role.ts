import type { APIRoute } from 'astro';
import { clerkClient } from '@clerk/astro/server';
import { supabaseAdmin } from '../../../../lib/supabase';

const ALLOWED_ROLES = ['admin', 'author', 'moderator', 'reader'] as const;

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

    if (!ALLOWED_ROLES.includes(newRole as any)) {
      return new Response(JSON.stringify({ error: 'Role tidak valid' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Cegah admin menurunkan role dirinya sendiri
    if (targetUserId === auth.userId) {
      return new Response(JSON.stringify({ error: 'Admin tidak dapat mengubah role akunnya sendiri.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 1. Update role di Clerk sebagai Single Source of Truth
    await clerkClient(context).users.updateUserMetadata(targetUserId, {
      publicMetadata: { role: newRole }
    });

    // 2. Sinkronkan role ke Supabase profiles
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ role: newRole })
      .eq('id', targetUserId);

    if (profileError) {
      console.error('Failed syncing role to Supabase profile:', profileError);
    }

    const referer = request.headers.get('referer');
    let redirectUrl = '/admin/users';
    if (referer) {
      try {
        const refUrl = new URL(referer);
        const reqUrl = new URL(request.url);
        if (
          refUrl.origin === reqUrl.origin &&
          refUrl.pathname.startsWith('/') &&
          !refUrl.pathname.startsWith('//') &&
          !refUrl.pathname.startsWith('/\\')
        ) {
          redirectUrl = `${refUrl.pathname}${refUrl.search}${refUrl.hash}`;
        }
      } catch {}
    }

    return context.redirect(redirectUrl);
  } catch (error) {
    console.error('Error in role update:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
