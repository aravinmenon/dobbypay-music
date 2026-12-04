/**
 * Demo: issue a WhatsApp-channel password-reset OTP for a phone.
 * Usage: node scripts/demo-whatsapp-otp.mjs [phone]
 * Default phone: 9597072006
 */
const API = process.env.API_BASE || 'https://dobbypay-music.onrender.com/api';
const phone = String(process.argv[2] || '9597072006').replace(/\D/g, '');

const res = await fetch(`${API}/auth/forgot-password`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ identifier: phone, channel: 'whatsapp' }),
});
const data = await res.json().catch(() => ({}));

const to = phone.length === 10 ? `91${phone}` : phone;
const otp = data.debugCode || '------';
const waMessage =
  `DobbyPay Music password reset code: ${otp}\n` +
  `Valid for 10 minutes. (WhatsApp OTP demo test)`;
const waMe = `https://wa.me/${to}?text=${encodeURIComponent(waMessage)}`;

console.log(JSON.stringify({
  phone,
  httpStatus: res.status,
  success: data.success,
  channel: data.channel,
  resetIdentifier: data.resetIdentifier,
  debugCode: data.debugCode || null,
  error: data.error || null,
  whatsappAutoConfigured: data.whatsappAutoConfigured ?? null,
  waMeDemoLink: waMe,
  hint:
    data.debugCode
      ? 'OTP ready. Auto WhatsApp needs GREEN_API_* or CALLMEBOT_APIKEY on Render. Open waMeDemoLink to send manually.'
      : data.error || 'No OTP issued',
}, null, 2));
