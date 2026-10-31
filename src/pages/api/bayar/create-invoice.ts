import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const { userId } = locals.auth();
    if (!userId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    }

    const body = await request.json() as any;
    const { type, amount } = body; // type: 'donation' | 'premium'

    let finalAmount: number;
    if (type === 'premium') {
      finalAmount = 30000; // Harga resmi langganan Premium 30 Hari dikunci mutlak Rp 30.000
    } else if (type === 'donation') {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 5000 || amount > 50000000) {
        return new Response(JSON.stringify({ error: 'Nominal donasi minimal Rp 5.000' }), { status: 400 });
      }
      finalAmount = Math.floor(amount);
    } else {
      return new Response(JSON.stringify({ error: 'Tipe transaksi tidak valid' }), { status: 400 });
    }

    const apiKey = (typeof env !== 'undefined' && (env as Record<string, string>)?.['BAYAR_API_KEY']) || import.meta.env?.BAYAR_API_KEY;
    if (!apiKey) {
      console.error("BAYAR_API_KEY not configured.");
      return new Response(JSON.stringify({ error: 'Gateway pembayaran belum dikonfigurasi di server.' }), { status: 500 });
    }

    const baseUrl = import.meta.env?.DEV
      ? new URL(request.url).origin
      : ((typeof env !== 'undefined' && (env as Record<string, string>)?.['SITE']) || import.meta.env?.SITE || 'https://novel.celeslib.cloud');

    const response = await fetch('https://www.bayar.gg/api/create-payment.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify({
        amount: finalAmount,
        description: type === 'premium' ? 'Langganan Celeslib Premium (30 Hari)' : 'Dukungan Translator / Donasi',
        payment_url: import.meta.env.BAYAR_CHECKOUT_URL || 'https://www.bayar.gg/pay',
        callback_url: baseUrl.startsWith('http://localhost') ? 'https://dummy.com/webhook' : `${baseUrl}/api/webhooks/bayar`,
        redirect_url: `${baseUrl}/`
      })
    });

    const data = await response.json() as any;
    
    if (!data.success) {
      console.error("Bayar.gg API error:", data);
      return new Response(JSON.stringify({ error: data.error || 'Failed to create payment' }), { status: 500 });
    }

    // Save transaction to local DB
    const { error: insertError } = await supabaseAdmin.from('transactions').insert([{
      user_id: userId,
      amount: data.data.amount,
      status: 'pending',
      gateway_ref: data.data.invoice_id,
      type: type === 'premium' ? 'premium' : 'donation'
    }]);

    if (insertError) {
      console.error("Failed saving transaction:", insertError);
      return new Response(JSON.stringify({ error: 'Failed saving transaction' }), { status: 500 });
    }

    return new Response(JSON.stringify({ payment_url: data.data.payment_url }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Create invoice exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};
