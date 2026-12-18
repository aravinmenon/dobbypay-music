/**
 * Pluggable payment-provider interface.
 * Implementations: Razorpay (live/sandbox), MockProvider (local/dev).
 */

export class PaymentProvider {
  get name() {
    return 'base';
  }

  async createOrder(_payload) {
    throw new Error('createOrder not implemented');
  }

  async verifyPayment(_payload) {
    throw new Error('verifyPayment not implemented');
  }

  verifyWebhookSignature(_rawBody, _signature) {
    throw new Error('verifyWebhookSignature not implemented');
  }

  async refund(_payload) {
    throw new Error('refund not implemented');
  }

  getClientConfig() {
    return { provider: this.name, keyId: null, mode: 'disabled' };
  }
}

export class MockPaymentProvider extends PaymentProvider {
  get name() {
    return 'mock';
  }

  async createOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
    const id = `order_mock_${Date.now().toString(36)}`;
    return {
      id,
      amount: amountPaise,
      currency,
      receipt,
      notes,
      status: 'created',
      mock: true,
    };
  }

  async verifyPayment({ orderId, paymentId, signature }) {
    if (!orderId || !String(orderId).startsWith('order_mock_')) {
      return { ok: false, error: 'Invalid mock order' };
    }
    return {
      ok: true,
      orderId,
      paymentId: paymentId || `pay_mock_${Date.now().toString(36)}`,
      signature: signature || 'mock_sig',
      method: 'upi',
    };
  }

  verifyWebhookSignature() {
    return true;
  }

  async refund({ paymentId, amountPaise, reason }) {
    return {
      id: `rfnd_mock_${Date.now().toString(36)}`,
      paymentId,
      amount: amountPaise,
      status: 'processed',
      reason: reason || 'admin_refund',
      mock: true,
    };
  }

  getClientConfig() {
    return { provider: 'mock', keyId: 'rzp_test_mock', mode: 'mock' };
  }
}

let activeProvider = null;

export function getPaymentProvider() {
  if (activeProvider) return activeProvider;
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (keyId && keySecret) {
    // Lazy import to keep boot light when keys missing
    return import('./razorpayProvider.js').then((m) => {
      activeProvider = new m.RazorpayPaymentProvider({ keyId, keySecret, webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET });
      return activeProvider;
    });
  }
  activeProvider = new MockPaymentProvider();
  return Promise.resolve(activeProvider);
}

export async function getPaymentProviderSync() {
  return getPaymentProvider();
}
