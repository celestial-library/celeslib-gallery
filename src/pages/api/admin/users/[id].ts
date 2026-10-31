import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../../lib/supabase';
import { clerkClient } from '@clerk/astro/server';

export const DELETE: APIRoute = async (context) => {
  const { params, locals } = context;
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

  const userId = params.id;
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Bad Request: User ID is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Cegah admin menghapus akunnya sendiri
  if (userId === auth.userId) {
    return new Response(JSON.stringify({ error: 'Admin tidak dapat menghapus akunnya sendiri.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    // Hapus user dari Clerk
    await clerkClient(context).users.deleteUser(userId);
    
    // Hapus user dari database lokal Supabase
    const { error: dbError } = await supabaseAdmin.from('profiles').delete().eq('id', userId);
    
    if (dbError) {
      console.warn('Gagal menghapus user dari Supabase, tetapi berhasil di Clerk:', dbError);
      // Tetap lanjutkan karena sumber kebenaran otentikasi (Clerk) sudah terhapus
    }

    return new Response(JSON.stringify({ success: true, message: 'User berhasil dihapus' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error: any) {
    console.error('Error deleting user:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
