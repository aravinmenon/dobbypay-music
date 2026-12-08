/**
 * WhatsApp notifications (silent server send — no compose UI).
 *
 * Free dual stack (both can be configured; order is fixed):
 * 1) Green API FIRST — any user phone (OTP / approvals)
 *    GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE
 *    https://green-api.com/en/docs/before-start/
 * 2) CallMeBot FALLBACK — only the phone that activated the bot
 *    CALLMEBOT_APIKEY (+ optional CALLMEBOT_PHONE / ADMIN_WHATSAPP)
 *    Activate: save +34 644 59 77 18 → WhatsApp “I allow callmebot to send me messages”
 *
 * Optional paid/trial providers after that:
 * 3) UltraMsg  4) Meta Cloud  5) Twilio
 */

/** Send priority — Green API is always attempted before CallMeBot. */
export const WHATSAPP_PROVIDER_PRIORITY = [
  'green_api',
  'callmebot',
  'ultramsg',
  'meta_cloud',
  'twilio',
];

/** True when at least one silent WhatsApp API provider is configured. */
export function isAutoWhatsAppConfigured() {
  return Boolean(getConfiguredProviders().length);
}

export function getConfiguredProviders() {
  const available = new Set();
  if (process.env.GREEN_API_ID_INSTANCE && process.env.GREEN_API_TOKEN_INSTANCE) {
    available.add('green_api');
  }
  if (process.env.CALLMEBOT_APIKEY) {
    available.add('callmebot');
  }
  if (process.env.ULTRAMSG_INSTANCE_ID && process.env.ULTRAMSG_TOKEN) {
    available.add('ultramsg');
  }
  if (
    (process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_CLOUD_TOKEN) &&
    process.env.WHATSAPP_PHONE_NUMBER_ID
  ) {
    available.add('meta_cloud');
  }
  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_WHATSAPP_FROM
  ) {
    available.add('twilio');
  }
  return WHATSAPP_PROVIDER_PRIORITY.filter((name) => available.has(name));
}

/** Phone that CallMeBot is allowed to message (activation phone). */
export function getCallMeBotPhone() {
  return normalizeWhatsAppPhone(
    process.env.CALLMEBOT_PHONE ||
      process.env.ADMIN_WHATSAPP ||
      process.env.SUPER_ADMIN_WHATSAPP ||
      '+919597072006'
  );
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
    `🆕 *Dobby Music — New Registration*\n\n` +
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
      `✅ *Dobby Music*\n\n` +
      `Hi ${name}, Admin (${approvedBy}) approved your registration.\n` +
      `Waiting for Super Admin final activation before you can log in.`
    );
  }
  if (stage === 'admin_reject' || stage === 'super_reject') {
    return (
      `🚫 *Dobby Music*\n\n` +
      `Hi ${name}, your registration was not approved (${approvedBy}).\n` +
      `Contact support on WhatsApp if you need help.`
    );
  }
  if (stage === 'reactivate' || stage === 'super_approve' || stage === 'super_fast_approve') {
    return (
      `🎉 *Dobby Music — Account Approved*\n\n` +
      `Hi ${name}, your account is now *active*.\n` +
      `You can log in here:\nhttps://dobbypay-music.onrender.com/\n\n` +
      `Approved by: ${approvedBy}`
    );
  }
  return (
    `📢 *Dobby Music*\n\nHi ${name}, your account status was updated by ${approvedBy}.`
  );
}

/** Free multi-recipient WhatsApp via Green API developer instance. */
async function sendViaGreenApi(toPhone, message) {
  const idInstance = process.env.GREEN_API_ID_INSTANCE;
  const apiToken = process.env.GREEN_API_TOKEN_INSTANCE;
  // Prefer console apiUrl (e.g. https://7107.api.greenapi.com). Fallback derives host from instance id.
  const configuredUrl = (process.env.GREEN_API_URL || '').trim().replace(/\/$/, '');
  const derivedUrl = idInstance
    ? `https://${String(idInstance).slice(0, 4)}.api.greenapi.com`
    : '';
  const apiUrl = configuredUrl || derivedUrl || 'https://api.green-api.com';
  if (!idInstance || !apiToken) return null;

  // Each OTP/approval goes to THAT user's WhatsApp number (chatId), not only admin.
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
    'WhatsApp auto-send (Green API first, then CallMeBot): ' +
    '1) Green API — set GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE (https://green-api.com, scan QR). ' +
    '2) CallMeBot fallback — set CALLMEBOT_APIKEY (and CALLMEBOT_PHONE / ADMIN_WHATSAPP=+919597072006). ' +
    'Activate CallMeBot: WhatsApp +34 644 59 77 18 → “I allow callmebot to send me messages”.'
  );
}

function canUseCallMeBotForPhone(toPhone) {
  if (!process.env.CALLMEBOT_APIKEY) return false;
  const allowed = getCallMeBotPhone();
  const target = normalizeWhatsAppPhone(toPhone);
  // If no allow-list phone resolved, still try (CallMeBot will reject mismatches).
  if (!allowed) return true;
  return target === allowed || target.endsWith(allowed.slice(-10));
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
    // 1) Green API first (any recipient)
    const green = await trySend(sendViaGreenApi, 'green_api');
    if (green) {
      console.log(`📱 WhatsApp [${label}] sent via Green API → ${phone}`);
      return okResult(green, message);
    }

    // 2) CallMeBot fallback (activation phone only — e.g. 9597072006)
    if (canUseCallMeBotForPhone(phone)) {
      const bot = await trySend(sendViaCallMeBot, 'callmebot');
      if (bot) {
        console.log(`📱 WhatsApp [${label}] sent via CallMeBot → ${phone}`);
        return okResult(bot, message);
      }
    } else if (process.env.CALLMEBOT_APIKEY) {
      errors.push('callmebot: skipped (recipient is not CALLMEBOT_PHONE / ADMIN_WHATSAPP)');
    }

    // Optional providers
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
