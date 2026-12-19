import nodemailer from 'nodemailer';

/**
 * SMTP Email Mailer for Khana Khajana OTP & transactional notifications.
 * Uses SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, and APP_EMAIL_SUPPORT from backend/.env.
 */

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_PORT &&
      process.env.SMTP_USERNAME &&
      process.env.SMTP_PASSWORD
  );
}

function createTransporter() {
  const port = Number(process.env.SMTP_PORT ?? 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USERNAME,
      pass: process.env.SMTP_PASSWORD,
    },
  });
}

export async function verifySmtpConnection(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isSmtpConfigured()) {
    return { ok: false, message: 'SMTP environment variables are not configured.' };
  }
  try {
    const transporter = createTransporter();
    await transporter.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: (err as Error).message };
  }
}

export async function sendOtpEmail(params: {
  to: string;
  code: string;
  expiresMinutes?: number;
}): Promise<{ sent: boolean; messageId?: string; mode: 'smtp' | 'test_skip' | 'unconfigured' }> {
  if (process.env.NODE_ENV === 'test') {
    return { sent: true, mode: 'test_skip', messageId: 'test-mode-skipped' };
  }
  if (!isSmtpConfigured()) {
    return { sent: false, mode: 'unconfigured' };
  }

  const fromEmail = process.env.APP_EMAIL_SUPPORT || process.env.SMTP_USERNAME!;
  const expires = params.expiresMinutes ?? 5;
  const transporter = createTransporter();

  const info = await transporter.sendMail({
    from: `"Khana Khajana" <${fromEmail}>`,
    to: params.to,
    subject: `${params.code} is your Khana Khajana verification code`,
    text: `Your Khana Khajana one-time verification code is: ${params.code}\n\nThis code expires in ${expires} minutes. If you did not request this code, please ignore this email.\n\nSupport: ${fromEmail}`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FBF8F1;border-radius:16px;border:1px solid #E7E1DA;">
        <div style="background:#502B57;color:#F4B54B;font-weight:900;font-size:18px;padding:12px 16px;border-radius:10px;display:inline-block;">KHANA KHAJANA</div>
        <h2 style="color:#231D25;margin:18px 0 8px;">Your Verification Code</h2>
        <p style="color:#625B63;font-size:14px;line-height:1.5;">Use the 6-digit OTP below to sign in to your Khana Khajana account. This code expires in <strong>${expires} minutes</strong>.</p>
        <div style="background:#FFFFFF;border:2px dashed #502B57;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
          <span style="font-size:32px;font-weight:900;letter-spacing:8px;color:#502B57;">${params.code}</span>
        </div>
        <p style="color:#8D858D;font-size:12px;">If you did not request this code, you can safely ignore this email. Need help? Contact <a href="mailto:${fromEmail}" style="color:#502B57;">${fromEmail}</a>.</p>
      </div>
    `,
  });

  return { sent: true, messageId: info.messageId, mode: 'smtp' };
}
