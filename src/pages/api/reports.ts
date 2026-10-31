import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  try {
    const { userId } = locals.auth();
    let ipAddress = clientAddress || '';
    if (ipAddress.includes(',')) {
      ipAddress = ipAddress.split(',')[0].trim();
    }
    if (ipAddress === 'unknown') {
      ipAddress = '';
    } else if (ipAddress === '::1') {
      ipAddress = import.meta.env.DEV ? '127.0.0.1' : '';
    }

    if (!userId && !ipAddress) {
      return new Response(JSON.stringify({ error: 'Client identity required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let rateLimitQuery = supabaseAdmin
      .from('reports')
      .select('created_at')
      .order('created_at', { ascending: false })
      .limit(1);

    if (userId) {
      rateLimitQuery = rateLimitQuery.eq('user_id', userId);
    } else {
      rateLimitQuery = rateLimitQuery.eq('ip_address', ipAddress);
    }

    const recentReport = await rateLimitQuery.maybeSingle();

    if (recentReport.data) {
      const elapsed = Date.now() - new Date(recentReport.data.created_at).getTime();
      if (elapsed < 60_000) {
        return new Response(JSON.stringify({ error: 'Terlalu banyak laporan. Tunggu 1 menit.' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // 2. Parsing Body & Input Sanitization/Limiting
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rawTargetId = body.target_id;
    const rawSubject = body.subject;
    const rawDescription = body.description;
    const rawCategory = body.category || 'chapter_error';

    if (!rawTargetId || !rawSubject || !rawDescription) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const target_id = String(rawTargetId).trim().slice(0, 100);
    const subject = String(rawSubject).trim().slice(0, 200);
    const description = String(rawDescription).trim().slice(0, 1000);
    const category = String(rawCategory).trim().slice(0, 50);

    if (!target_id || !subject || !description) {
      return new Response(
        JSON.stringify({ error: 'Fields cannot be empty' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 3. Insert ke Supabase menggunakan supabaseAdmin
    const { data: reportData, error: dbError } = await supabaseAdmin
      .from('reports')
      .insert([
        {
          user_id: userId || null,
          ip_address: ipAddress || null,
          target_id,
          category,
          subject,
          description,
        },
      ])
      .select('id')
      .single();

    if (dbError || !reportData) {
      console.error('Database Insert Error:', dbError);
      return new Response(
        JSON.stringify({ error: 'Gagal menyimpan laporan' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 4. Kirim Notifikasi Webhook ke Discord
    try {
      const discordPayload = {
        username: 'Celeslib Bug Report',
        avatar_url: 'https://cdn.discordapp.com/embed/avatars/0.png',
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: `🚩 Laporan Baru: ${subject.slice(0, 250)}`,
            color: 16711680, // Merah
            fields: [
              {
                name: 'Kategori',
                value: category.slice(0, 1024),
                inline: true,
              },
              {
                name: 'Pelapor (User ID / IP)',
                value: (userId || ipAddress || 'Anonim').slice(0, 1024),
                inline: true,
              },
              {
                name: 'Target ID (Chapter)',
                value: target_id.slice(0, 1024),
                inline: false,
              },
              {
                name: 'Deskripsi',
                value: description.slice(0, 1024),
                inline: false,
              },
            ],
            footer: {
              text: `Report ID: ${reportData.id}`,
            },
            timestamp: new Date().toISOString(),
          },
        ],
      };

      const DISCORD_WEBHOOK_URL = (env as any)?.DISCORD_WEBHOOK_URL || '';
      if (!DISCORD_WEBHOOK_URL) {
        console.error('DISCORD_WEBHOOK_URL not configured');
      } else {
        const webhookResponse = await fetch(DISCORD_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(discordPayload),
        });

        if (!webhookResponse.ok) {
          console.warn('Discord Webhook gagal dikirim:', await webhookResponse.text());
        }
      }
    } catch (discordError) {
      console.error('Discord Webhook Exception:', discordError);
    }

    return new Response(JSON.stringify({ success: true, id: reportData.id }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Report API Exception:', error);
    return new Response(
      JSON.stringify({ error: 'Terjadi kesalahan pada server' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
