import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

export const POST: APIRoute = async ({ request }) => {
  try {
    const rawBody = await request.json();
    if (!rawBody || typeof rawBody !== 'object') {
      throw new Error("Invalid request body");
    }
    const body = rawBody as Record<string, unknown>;
    const novel_id = body.novel_id as string | undefined;

    if (!novel_id) {
      return new Response(JSON.stringify({ error: 'novel_id required' }), { status: 400 });
    }

    // NOTE: Endpoint ini sudah dilindungi dari bot spam oleh:
    // 1. Cloudflare Workers Rate Limiting di src/middleware.ts (30 req / 60s)
    // 2. Astro CSRF Protection (checkOrigin: true) di astro.config.mjs
    // Eksekusi increment_views RPC di background
    const { error } = await supabaseAdmin.rpc('increment_views', { novel_id });

    if (error) {
      console.error('Error incrementing views:', error.message);
      return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
};
