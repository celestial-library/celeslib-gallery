import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  try {
    const { userId } = locals.auth();
    let ipAddress = clientAddress || '127.0.0.1';
    if (ipAddress.includes(',')) {
      ipAddress = ipAddress.split(',')[0].trim();
    }
    if (ipAddress === 'unknown' || ipAddress === '::1' || !ipAddress) {
      ipAddress = '127.0.0.1';
    }

    const recentReport = await supabaseAdmin
      .from('reports')
      .select('created_at')
      .eq('ip_address', ipAddress)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentReport.data) {
      const elapsed = Date.now() - new Date(recentReport.data.created_at).getTime();
      if (elapsed < 60_000) {
        return new Response(JSON.stringify({ error: 'Terlalu banyak laporan. Tunggu 1 menit.' }), { status: 429, headers: { 'Content-Type': 'application/json' } });
      }
    }

    // 2. Parsing Body
    const body = await request.json() as any;
    const { target_id, category = 'chapter_error', subject, description } = body;

    if (!target_id || !subject || !description) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 3. Insert ke Supabase menggunakan supabaseAdmin
    const { data: reportData, error: dbError } = await supabaseAdmin
      .from('reports')
      .insert([
        {
          user_id: userId || null,
          ip_address: ipAddress,
          target_id,
          category,
          subject,
          description,
        },
      ])
      .select()
      .single();

    if (dbError) {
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
        embeds: [
          {
            title: `🚩 Laporan Baru: ${subject}`,
            color: 16711680, // Merah
            fields: [
              {
                name: 'Kategori',
                value: category,
                inline: true,
              },
              {
                name: 'Pelapor (User ID / IP)',
                value: userId || ipAddress,
                inline: true,
              },
              {
                name: 'Target ID (Chapter)',
                value: target_id,
                inline: false,
              },
              {
                name: 'Deskripsi',
                value: description,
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

    return new Response(JSON.stringify({ success: true, data: reportData }), {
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
