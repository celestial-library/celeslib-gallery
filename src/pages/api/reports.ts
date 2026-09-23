import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../lib/supabase';

const DISCORD_WEBHOOK_URL = 'https://discord.com/api/webhooks/1552008172313776149/VSul5COW8MOY--jZHLqz0_7StawqAtpYBaioJ4GRPyUxbfq7VWP18bwHF3gAW7h5YRmj';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    // 1. Validasi Autentikasi (Strict Client Segregation)
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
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

    // 3. Insert ke Supabase menggunakan supabaseAdmin (Server-Side Bypassing RLS for robust inserting if needed, though user_id should be logged)
    // Walaupun RLS biasanya memungkinkan user untuk insert, pemakaian supabaseAdmin di API memastikan proses stabil dan tervalidasi.
    const { data: reportData, error: dbError } = await supabaseAdmin
      .from('reports')
      .insert([
        {
          user_id: userId,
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
                name: 'Pelapor (User ID)',
                value: userId,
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

      const webhookResponse = await fetch(DISCORD_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(discordPayload),
      });

      if (!webhookResponse.ok) {
        console.warn('Discord Webhook gagal dikirim:', await webhookResponse.text());
        // Kita tidak mereturn error 500 jika discord gagal, karena data sudah tersimpan di DB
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
