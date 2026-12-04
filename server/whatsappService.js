/**
 * WhatsApp notifications (silent server send — no compose UI).
 *
 * Free / low-cost providers (first match wins):
 * 1) Green API (free developer instance) — GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE
 *    Sign up: https://green-api.com/en/docs/before-start/
 * 2) UltraMsg (free trial instance) — ULTRAMSG_INSTANCE_ID + ULTRAMSG_TOKEN
 *    Sign up: https://ultramsg.com/
 * 3) Meta WhatsApp Cloud API (1000 free convos/mo) — WHATSAPP_TOKEN + WHATSAPP_PHONE_NUMBER_ID
 * 4) Twilio WhatsApp — TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_WHATSAPP_FROM
 * 5) CallMeBot (admin phone only) — CALLMEBOT_APIKEY
 *    Activate: save +34 644 59 77 18 → WhatsApp “I allow callmebot to send me messages”
 */

/** True when at least one silent WhatsApp API provider is configured. */
export function isAutoWhatsAppConfigured() {
  return Boolean(getConfiguredProviders().length);
}

export function getConfiguredProviders() {
  const list = [];
  if (process.env.GREEN_API_ID_INSTANCE && process.env.GREEN_API_TOKEN_INSTANCE) {
    list.push('green_api');
  }
  if (process.env.ULTRAMSG_INSTANCE_ID && process.env.ULTRAMSG_TOKEN) {
    list.push('ultramsg');
  }
  if (
    (process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_CLOUD_TOKEN) &&
    process.env.WHATSAPP_PHONE_NUMBER_ID
  ) {
    list.push('meta_cloud');
  }
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_WHATSAPP_FROM
  ) {
    list.push('twilio');
  }
  if (process.env.CALLMEBOT_APIKEY) {
    list.push('callmebot');
  }
  return list;
}

function digitsOnly(value) {
  return String(value || '').replace(/[^0-9]/g, '');
}

export function normalizeWhatsAppPhone(value, defaultCountry = '91') {
  let d = digitsOnly(value);
  if (!d) return '';
  if (d.length === 10) d = `${defaultCountry}${d}`;
  return d;
}

export function getAdminWhatsAppPhone() {
  return normalizeWhatsAppPhone(process.env.ADMIN_WHATSAPP || '+919597072006');
}

export function getSuperAdminWhatsAppPhone() {
  return normalizeWhatsAppPhone(
    process.env.SUPER_ADMIN_WHATSAPP || process.env.ADMIN_WHATSAPP || '+919597072006'
  );
}

export function buildWaMeUrl(phone, message) {
  const to = normalizeWhatsAppPhone(phone);
  if (!to) return null;
  return `https://wa.me/${to}?text=${encodeURIComponent(String(message || ''))}`;
}

export function buildRegistrationAdminMessage(user = {}) {
  return (
    `🆕 *DobbyPay Music — New Registration*\n\n` +
    `👤 Name: ${user.name || user.username || 'User'}\n` +
    `📧 Email: ${user.email || 'N/A'}\n` +
    `📱 Phone: ${user.phone || 'N/A'}\n` +
    `🆔 User ID: ${user.id || 'N/A'}\n` +
    `💼 Role: ${user.role || 'client'}\n` +
    `📌 Status: pending approval\n\n` +
    `Please open Admin Panel and approve this account.\n` +
    `Web: https://dobbypay-music.onrender.com/`
  );
}

export function buildApprovalUserMessage(user = {}, stage = 'super_approve', approvedBy = 'Admin') {
  const name = user.name || user.username || 'User';
  if (stage === 'admin_approve') {
    return (
      `✅ *DobbyPay Music*\n\n` +
      `Hi ${name}, Admin (${approvedBy}) approved your registration.\n` +
      `Waiting for Super Admin final activation before you can log in.`
    );
  }
  if (stage === 'admin_reject' || stage === 'super_reject') {
    return (
      `🚫 *DobbyPay Music*\n\n` +
      `Hi ${name}, your registration was not approved (${approvedBy}).\n` +
      `Contact support on WhatsApp if you need help.`
    );
  }
  if (stage === 'reactivate' || stage === 'super_approve' || stage === 'super_fast_approve') {
    return (
      `🎉 *DobbyPay Music — Account Approved*\n\n` +
      `Hi ${name}, your account is now *active*.\n` +
      `You can log in here:\nhttps://dobbypay-music.onrender.com/\n\n` +
      `Approved by: ${approvedBy}`
    );
  }
  return (
    `📢 *DobbyPay Music*\n\nHi ${name}, your account status was updated by ${approvedBy}.`
  );
}

/** Free multi-recipient WhatsApp via Green API developer instance. */
async function sendViaGreenApi(toPhone, message) {
  const idInstance = process.env.GREEN_API_ID_INSTANCE;
  const apiToken = process.env.GREEN_API_TOKEN_INSTANCE;
  const apiUrl = (process.env.GREEN_API_URL || 'https://api.green-api.com').replace(/\/$/, '');
  if (!idInstance || !apiToken) return null;

  const chatId = `${toPhone}@c.us`;
  const res = await fetch(
    `${apiUrl}/waInstance${idInstance}/sendMessage/${apiToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId,
        message: String(message).slice(0, 4000),
      }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `Green API HTTP ${res.status}`);
  }
  return { provider: 'green_api', data };
}

/** Free trial multi-recipient WhatsApp via UltraMsg. */
async function sendViaUltraMsg(toPhone, message) {
  const instance = process.env.ULTRAMSG_INSTANCE_ID;
  const token = process.env.ULTRAMSG_TOKEN;
  if (!instance || !token) return null;

  const params = new URLSearchParams({
    token,
    to: `+${toPhone}`,
    body: String(message).slice(0, 4000),
  });
  const res = await fetch(`https://api.ultramsg.com/${instance}/messages/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    throw new Error(data?.error || data?.message || `UltraMsg HTTP ${res.status}`);
  }
  return { provider: 'ultramsg', data };
}

async function sendViaMetaCloud(toPhone, message) {
  const token = process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return null;

  const template = process.env.WHATSAPP_TEMPLATE_NAME;
  const body = template
    ? {
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'template',
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: String(message).slice(0, 1000) }],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: toPhone,
        type: 'text',
        text: { preview_url: false, body: String(message).slice(0, 4000) },
      };

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Meta WhatsApp HTTP ${res.status}`);
  }
  return { provider: 'meta_cloud', data };
}

async function sendViaTwilio(toPhone, message) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM; // e.g. whatsapp:+14155238886
  if (!sid || !token || !from) return null;

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const params = new URLSearchParams({
    From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
    To: `whatsapp:+${toPhone}`,
    Body: String(message).slice(0, 1500),
  });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Twilio WhatsApp HTTP ${res.status}`);
  }
  return { provider: 'twilio', data };
}

/**
 * CallMeBot — free, but usually only delivers to the phone that created the API key
 * (admin self-notify). Still tried for that admin number.
 */
async function sendViaCallMeBot(toPhone, message) {
  const apiKey = process.env.CALLMEBOT_APIKEY;
  if (!apiKey) return null;
  const url =
    `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(toPhone)}` +
    `&text=${encodeURIComponent(String(message).slice(0, 1500))}` +
    `&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  const text = await res.text();
  if (!res.ok) throw new Error(`CallMeBot HTTP ${res.status}: ${text.slice(0, 120)}`);
  // CallMeBot returns HTML/text; treat non-2xx as fail (already handled)
  if (/error|invalid|not authorized|apikey/i.test(text) && !/success|OK|Message queued/i.test(text)) {
    throw new Error(`CallMeBot: ${text.slice(0, 160)}`);
  }
  return { provider: 'callmebot', data: text };
}

function setupHint() {
  return (
    'Free multi-user WhatsApp: create a Green API instance (https://green-api.com) and set ' +
    'GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE on Render. ' +
    'Or UltraMsg: ULTRAMSG_INSTANCE_ID + ULTRAMSG_TOKEN. ' +
    'CallMeBot (CALLMEBOT_APIKEY) only notifies the admin phone that activated the bot.'
  );
}

/**
 * Silent server-side WhatsApp send only (no compose / "send type" UI).
 */
export async function notifyWhatsApp({ toPhone, message, label = 'notify' }) {
  const phone = normalizeWhatsAppPhone(toPhone);
  const whatsappUrl = buildWaMeUrl(phone, message);
  if (!phone) {
    return {
      sent: false,
      mode: 'skipped',
      reason: 'missing_phone',
      autoConfigured: isAutoWhatsAppConfigured(),
      providers: getConfiguredProviders(),
      whatsappUrl: null,
      message,
    };
  }

  if (!isAutoWhatsAppConfigured()) {
    console.warn(`📱 WhatsApp [${label}] not configured — ${setupHint()}`);
    return {
      sent: false,
      mode: 'auto_unavailable',
      reason: 'no_whatsapp_api_configured',
      autoConfigured: false,
      providers: [],
      whatsappUrl: null,
      message,
      hint: setupHint(),
    };
  }

  const errors = [];
  const trySend = async (fn, name) => {
    try {
      const result = await fn(phone, message);
      if (result) return result;
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
      console.warn(`📱 WhatsApp [${label}] ${name} failed:`, err.message);
    }
    return null;
  };

  try {
    const green = await trySend(sendViaGreenApi, 'green_api');
    if (green) {
      console.log(`📱 WhatsApp [${label}] sent via Green API → ${phone}`);
      return okResult(green, message);
    }
    const ultra = await trySend(sendViaUltraMsg, 'ultramsg');
    if (ultra) {
      console.log(`📱 WhatsApp [${label}] sent via UltraMsg → ${phone}`);
      return okResult(ultra, message);
    }
    const meta = await trySend(sendViaMetaCloud, 'meta_cloud');
    if (meta) {
      console.log(`📱 WhatsApp [${label}] sent via Meta Cloud → ${phone}`);
      return okResult(meta, message);
    }
    const twilio = await trySend(sendViaTwilio, 'twilio');
    if (twilio) {
      console.log(`📱 WhatsApp [${label}] sent via Twilio → ${phone}`);
      return okResult(twilio, message);
    }
    const bot = await trySend(sendViaCallMeBot, 'callmebot');
    if (bot) {
      console.log(`📱 WhatsApp [${label}] sent via CallMeBot → ${phone}`);
      return okResult(bot, message);
    }
  } catch (err) {
    console.warn(`📱 WhatsApp [${label}] API send failed:`, err.message);
    return {
      sent: false,
      mode: 'api_error',
      error: err.message,
      errors,
      autoConfigured: true,
      providers: getConfiguredProviders(),
      whatsappUrl: null,
      message,
    };
  }

  return {
    sent: false,
    mode: 'auto_unavailable',
    reason: 'all_providers_failed',
    errors,
    autoConfigured: isAutoWhatsAppConfigured(),
    providers: getConfiguredProviders(),
    whatsappUrl: null,
    message,
    hint: setupHint(),
  };
}

function okResult(providerResult, message) {
  return {
    sent: true,
    mode: 'api',
    provider: providerResult.provider,
    autoConfigured: true,
    providers: getConfiguredProviders(),
    whatsappUrl: null,
    message,
  };
}

export async function notifyAdminNewRegistration(user) {
  const adminPhone = getAdminWhatsAppPhone();
  const message = buildRegistrationAdminMessage(user);
  return notifyWhatsApp({
    toPhone: adminPhone,
    message,
    label: 'register→admin',
  });
}

export async function notifyUserApproval(user, stage, approvedBy) {
  const userPhone = normalizeWhatsAppPhone(user?.phone);
  const message = buildApprovalUserMessage(user, stage, approvedBy);
  const target = userPhone || getAdminWhatsAppPhone();
  return notifyWhatsApp({
    toPhone: target,
    message,
    label: `approve→${stage}`,
  });
}
