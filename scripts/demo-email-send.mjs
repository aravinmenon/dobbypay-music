import nodemailer from 'nodemailer';

const to = process.argv[2] || 'aravinmenon000@gmail.com';
const otp = String(Math.floor(100000 + Math.random() * 900000));

const testAccount = await nodemailer.createTestAccount();
const transporter = nodemailer.createTransport({
  host: testAccount.smtp.host,
  port: testAccount.smtp.port,
  secure: testAccount.smtp.secure,
  auth: { user: testAccount.user, pass: testAccount.pass },
});

const info = await transporter.sendMail({
  from: 'DobbyPay Music <demo@dobbypay.music>',
  to,
  subject: 'DobbyPay Music — OTP email demo',
  text: `Demo OTP code: ${otp}\n\nThis is a DobbyPay Music email pipeline demo.`,
  html: `
    <div style="font-family:Segoe UI,Arial,sans-serif;padding:20px;background:#0b0b0d;color:#fff">
      <h2 style="color:#FF6B00;margin:0 0 12px">DobbyPay Music</h2>
      <p>Demo OTP email for <strong>${to}</strong></p>
      <p>Your demo one-time code is:</p>
      <p style="font-size:28px;font-weight:800;letter-spacing:4px">${otp}</p>
      <p style="color:#a1a1aa">Email pipeline demo (Ethereal capture inbox).</p>
    </div>
  `,
});

const previewUrl = nodemailer.getTestMessageUrl(info);
console.log(
  JSON.stringify(
    {
      success: true,
      to,
      otp,
      messageId: info.messageId,
      previewUrl,
      etherealUser: testAccount.user,
    },
    null,
    2
  )
);
