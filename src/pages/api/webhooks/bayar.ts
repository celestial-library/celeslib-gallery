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

    const bodyText = await request.text();
    const payload = JSON.parse(bodyText);

    if (!secret) {
      console.error("BAYAR_WEBHOOK_SECRET is not set.");
      return new Response(JSON.stringify({ error: 'Internal Server Error' }), { status: 500 });
    }

    const signatureData = `${payload.invoice_id}|${payload.status}|${payload.final_amount}|${timestamp}`;
    const expectedSignature = crypto.createHmac('sha256', secret).update(signatureData).digest('hex');
    
    // Simple timing safe equal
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

      if (transaction.status === 'paid') {
        return new Response(JSON.stringify({ success: true, message: 'Already processed' }), { status: 200 });
      }

      // 2. Update transaction status
      await supabaseAdmin
        .from('transactions')
        .update({ status: 'paid' })
        .eq('id', transaction.id);

      // 3. If premium, update profile
      if (transaction.type === 'premium') {
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('premium_until')
          .eq('id', transaction.user_id)
          .single();
        
        let newPremiumUntil = new Date();
        if (profile?.premium_until && new Date(profile.premium_until) > newPremiumUntil) {
          newPremiumUntil = new Date(profile.premium_until);
        }
        
        // Add 30 days
        newPremiumUntil.setDate(newPremiumUntil.getDate() + 30);
        
        await supabaseAdmin
          .from('profiles')
          .update({
            is_premium: true,
            premium_until: newPremiumUntil.toISOString()
          })
          .eq('id', transaction.user_id);
      }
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
