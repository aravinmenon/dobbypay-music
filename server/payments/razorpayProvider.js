import crypto from 'crypto';
import { PaymentProvider } from './provider.js';

/**
 * Razorpay REST adapter (no npm SDK — uses fetch).
 * Supports UPI, cards, netbanking, wallets via Checkout on the client.
 */
export class RazorpayPaymentProvider extends PaymentProvider {
  constructor({ keyId, keySecret, webhookSecret }) {
    super();
    this.keyId = keyId;
    this.keySecret = keySecret;
    this.webhookSecret = String(webhookSecret || keySecret || '').trim();
  }

  get name() {
    return 'razorpay';
  }

  #authHeader() {
    const token = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    return `Basic ${token}`;
  }

  async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: this.#authHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(Number(amountPaise) || 0),
        currency,
        receipt: String(receipt || '').slice(0, 40),
        notes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.description || data?.error?.reason || 'Razorpay order failed');
    }
    return data;
  }

  async verifyPayment({ orderId, paymentId, signature }) {
    const payload = `${orderId}|${paymentId}`;
    const expected = crypto.createHmac('sha256', this.keySecret).update(payload).digest('hex');
    const ok = expected === String(signature || '');
    return {
      ok,
      orderId,
      paymentId,
      signature,
      error: ok ? null : 'Payment signature mismatch',
    };
  }

  verifyWebhookSignature(rawBody, signature) {
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(typeof rawBody === 'string' ? rawBody : String(rawBody || ''))
      .digest('hex');
    return expected === String(signature || '');
  }

  async refund({ paymentId, amountPaise, reason }) {
    const body = {};
    if (amountPaise) body.amount = Math.round(Number(amountPaise));
    if (reason) body.notes = { reason: String(reason).slice(0, 120) };
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: this.#authHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.description || 'Razorpay refund failed');
    }
    return data;
  }

  getClientConfig() {
    return {
      provider: 'razorpay',
      keyId: this.keyId,
      mode: String(this.keyId).startsWith('rzp_live') ? 'live' : 'test',
    };
  }
}
