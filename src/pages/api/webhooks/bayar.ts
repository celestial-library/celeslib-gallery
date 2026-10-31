import type { APIRoute } from 'astro';
import { supabaseAdmin } from '../../../lib/supabase';
import crypto from 'crypto';
// @ts-ignore
import { env } from 'cloudflare:workers';

export const POST: APIRoute = async ({ request }) => {
  try {
    const signature = request.headers.get('x-webhook-signature') || '';
    const timestamp = request.headers.get('x-webhook-timestamp') || '';
    const secret = (typeof env !== 'undefined' && (env as Record<string, string>)?.['BAYAR_WEBHOOK_SECRET']) || import.meta.env.BAYAR_WEBHOOK_SECRET;

    if (!secret) {
      console.error("BAYAR_WEBHOOK_SECRET is not set.");
      return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
    }

    if (!signature || !timestamp) {
      return new Response(JSON.stringify({ error: 'Missing required webhook headers' }), { status: 401 });
    }

    // Validasi usia timestamp (mencegah replay attack: tolak jika selisih waktu > 5 menit / 300 detik)
    const tsNum = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    const tsInSec = tsNum > 1e11 ? Math.floor(tsNum / 1000) : tsNum;
    if (isNaN(tsInSec) || Math.abs(nowSec - tsInSec) > 300) {
      return new Response(JSON.stringify({ error: 'Timestamp expired or invalid' }), { status: 401 });
    }

    const bodyText = await request.text();
    let payload: any;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), { status: 400 });
    }

    const signatureData = `${payload.invoice_id}|${payload.status}|${payload.final_amount}|${timestamp}`;
    const expectedSignature = crypto.createHmac('sha256', secret).update(signatureData).digest('hex');

    // Timing-safe signature check
    if (signature.length !== expectedSignature.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 401 });
    }

    if (payload.status === 'paid') {
      // 1. Fetch transaction
      const { data: transaction, error: txError } = await supabaseAdmin
        .from('transactions')
        .select('*')
        .eq('gateway_ref', payload.invoice_id)
        .single();

      if (txError || !transaction) {
        console.error("Webhook Error: Transaction not found", payload.invoice_id);
        return new Response(JSON.stringify({ error: 'Transaction not found' }), { status: 404 });
      }

      // Validasi nominal yang dibayar: pastikan angka valid dan tidak kurang dari nilai transaksi
      const finalAmount = Number(payload.final_amount);
      if (!Number.isFinite(finalAmount) || finalAmount < Number(transaction.amount)) {
        console.error(`Webhook Error: Underpayment or invalid amount detected. Expected >= ${transaction.amount}, got ${payload.final_amount}`);
        return new Response(JSON.stringify({ error: 'Invalid amount paid' }), { status: 400 });
      }

      // 2. Update atomik transaksi: hanya update jika status masih 'pending'
      const { data: updatedTx, error: updateTxError } = await supabaseAdmin
        .from('transactions')
        .update({ status: 'paid' })
        .eq('id', transaction.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();

      if (updateTxError) {
        console.error("Webhook Error: Failed updating transaction status:", updateTxError);
        return new Response(JSON.stringify({ error: 'Failed updating transaction' }), { status: 500 });
      }

      // Jika baris tidak ter-update, transaksi sudah diproses sebelumnya (idempotent)
      if (!updatedTx) {
        return new Response(JSON.stringify({ success: true, message: 'Already processed' }), { status: 200 });
      }

      // 3. Jika paket premium, tambahkan 30 hari ke profiles
      if (transaction.type === 'premium') {
        const { data: profile, error: profFetchError } = await supabaseAdmin
          .from('profiles')
          .select('premium_until')
          .eq('id', transaction.user_id)
          .single();

        if (profFetchError) {
          console.error("Webhook Error: Failed fetching profile for premium update:", profFetchError);
          // Revert status ke 'pending' agar retry webhook dari payment gateway dapat memproses ulang
          await supabaseAdmin
            .from('transactions')
            .update({ status: 'pending' })
            .eq('id', transaction.id);
          return new Response(JSON.stringify({ error: 'Failed fetching profile' }), { status: 500 });
        }

        let newPremiumUntil = new Date();
        if (profile?.premium_until && new Date(profile.premium_until) > newPremiumUntil) {
          newPremiumUntil = new Date(profile.premium_until);
        }
        newPremiumUntil.setDate(newPremiumUntil.getDate() + 30);

        const { error: profUpdateError } = await supabaseAdmin
          .from('profiles')
          .update({
            is_premium: true,
            premium_until: newPremiumUntil.toISOString()
          })
          .eq('id', transaction.user_id);

        if (profUpdateError) {
          console.error("Webhook Error: Failed updating profile premium status:", profUpdateError);
          // Revert status ke 'pending' agar retry webhook dari payment gateway dapat memproses ulang
          await supabaseAdmin
            .from('transactions')
            .update({ status: 'pending' })
            .eq('id', transaction.id);
          return new Response(JSON.stringify({ error: 'Failed updating user premium status' }), { status: 500 });
        }
      }
    } else if (payload.status === 'expired' || payload.status === 'failed' || payload.status === 'cancelled') {
      await supabaseAdmin
        .from('transactions')
        .update({ status: payload.status })
        .eq('gateway_ref', payload.invoice_id)
        .eq('status', 'pending');
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Webhook Bayar.gg Exception:', error);
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
  }
};
