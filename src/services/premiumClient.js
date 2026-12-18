import { apiFetch } from './authService';

const ENTITLEMENT_CACHE_KEY = 'dobbypay_entitlements_cache_v1';

export function readCachedEntitlements() {
  try {
    const raw = localStorage.getItem(ENTITLEMENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.entitlements) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedEntitlements(payload) {
  try {
    localStorage.setItem(
      ENTITLEMENT_CACHE_KEY,
      JSON.stringify({ ...payload, cachedAt: new Date().toISOString() })
    );
  } catch {}
}

export async function fetchPlans() {
  const res = await apiFetch('/premium/plans');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to load plans');
  return data.plans || [];
}

export async function fetchEntitlements() {
  try {
    const res = await apiFetch('/premium/entitlements');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to load entitlements');
    writeCachedEntitlements(data);
    return data;
  } catch (err) {
    const cached = readCachedEntitlements();
    if (cached) return { ...cached, offline: true };
    throw err;
  }
}

export async function validatePromo(code) {
  const res = await apiFetch('/premium/promo/validate', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Invalid promo');
  return data.promo;
}

export async function startTrial(planId) {
  const res = await apiFetch('/premium/trial', {
    method: 'POST',
    body: JSON.stringify({ planId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Trial failed');
  if (data.entitlements) writeCachedEntitlements({ entitlements: data.entitlements, subscription: data.subscription });
  return data;
}

export async function createCheckout(planId, promoCode) {
  const res = await apiFetch('/premium/checkout', {
    method: 'POST',
    body: JSON.stringify({ planId, promoCode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Checkout failed');
  return data;
}

export async function confirmPayment({ orderId, paymentId, signature }) {
  const res = await apiFetch('/premium/confirm', {
    method: 'POST',
    body: JSON.stringify({ orderId, paymentId, signature }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Payment confirm failed');
  if (data.entitlements) writeCachedEntitlements({ entitlements: data.entitlements, subscription: data.subscription });
  return data;
}

export async function mockComplete(orderId) {
  const res = await apiFetch('/premium/mock-complete', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Mock complete failed');
  if (data.entitlements) writeCachedEntitlements({ entitlements: data.entitlements, subscription: data.subscription });
  return data;
}

export async function cancelPremium(immediate = false) {
  const res = await apiFetch('/premium/cancel', {
    method: 'POST',
    body: JSON.stringify({ immediate }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Cancel failed');
  if (data.entitlements) writeCachedEntitlements({ entitlements: data.entitlements, subscription: data.subscription });
  return data;
}

export async function resumePremium() {
  const res = await apiFetch('/premium/resume', { method: 'POST', body: '{}' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Resume failed');
  if (data.entitlements) writeCachedEntitlements({ entitlements: data.entitlements, subscription: data.subscription });
  return data;
}

export async function recordSkipServer() {
  const res = await apiFetch('/premium/skip', { method: 'POST', body: '{}' });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, ...data };
}

export async function fetchRevenueDashboard() {
  const res = await apiFetch('/admin/premium/revenue');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Revenue failed');
  return data.dashboard;
}

export async function adminGrantPremium({ userId, planId, days }) {
  const res = await apiFetch('/admin/premium/grant', {
    method: 'POST',
    body: JSON.stringify({ userId, planId, days }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Grant failed');
  return data;
}

export async function adminRevokePremium(userId) {
  const res = await apiFetch('/admin/premium/revoke', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Revoke failed');
  return data;
}

function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(window.Razorpay);
    s.onerror = () => reject(new Error('Failed to load Razorpay'));
    document.body.appendChild(s);
  });
}

export async function openRazorpayCheckout(checkoutPayload, onSuccess) {
  if (checkoutPayload.freeActivation) {
    onSuccess?.(checkoutPayload);
    return checkoutPayload;
  }
  const { order, client, plan, prefill } = checkoutPayload;
  if (client?.provider === 'mock' || client?.mode === 'mock') {
    const done = await mockComplete(order.id);
    onSuccess?.(done);
    return done;
  }
  const Razorpay = await loadRazorpayScript();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: client.keyId,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Dobby Music',
      description: plan?.name || 'Premium',
      order_id: order.id,
      prefill: prefill || {},
      theme: { color: '#FF6B00' },
      handler: async (response) => {
        try {
          const confirmed = await confirmPayment({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          });
          onSuccess?.(confirmed);
          resolve(confirmed);
        } catch (err) {
          reject(err);
        }
      },
      modal: {
        ondismiss: () => reject(new Error('Payment dismissed')),
      },
    });
    rzp.open();
  });
}
