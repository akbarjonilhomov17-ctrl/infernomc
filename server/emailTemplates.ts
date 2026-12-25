const SERVER_IP = 'inferno.beast.uz';
const TELEGRAM_URL = 'https://t.me/inferno_studio_uz';
const FIREBASE_SENDER = 'noreply@hardy-balm-wx6pd.firebaseapp.com';

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout(params: {
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
}): string {
  const preheader = escapeHtml(params.preheader);
  const eyebrow = escapeHtml(params.eyebrow);
  const heading = escapeHtml(params.heading);

  return `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#08090d;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f3ef;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#08090d;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:540px;background-color:#11131a;border:1px solid #262936;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#92400e 0%,#f59e0b 50%,#92400e 100%);background-color:#f59e0b;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px 32px 8px 32px;text-align:center;">
              <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;color:#f59e0b;">${eyebrow}</p>
              <h1 style="margin:0;font-size:26px;font-weight:800;letter-spacing:1.2px;color:#ffffff;">INFERNO <span style="color:#fbbf24;">SMP</span></h1>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 28px 32px;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 26px 32px;border-top:1px solid #1f222e;background-color:#0c0e14;text-align:center;">
              <p style="margin:0 0 8px 0;font-size:12px;color:#a1a1aa;">
                Server IP: <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;color:#fbbf24;font-weight:700;">${SERVER_IP}</span>
              </p>
              <p style="margin:0 0 10px 0;font-size:12px;color:#a1a1aa;">
                Rasmiy Telegram: <a href="${TELEGRAM_URL}" style="color:#fbbf24;text-decoration:none;font-weight:600;">t.me/inferno_studio_uz</a>
              </p>
              <p style="margin:0;font-size:11px;color:#71717a;line-height:1.5;">
                Bu avtomatik xavfsizlik xati INFERNO SMP saytidan yuborildi. Iltimos, unga javob bermang.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerificationCodeEmail(params: {
  nickname: string;
  code: string;
  expiresMinutes: number;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.nickname.trim() || "o'yinchi");
  const safeCode = escapeHtml(params.code);
  const mins = Number.isFinite(params.expiresMinutes) ? Math.max(1, Math.round(params.expiresMinutes)) : 10;

  const subject = 'INFERNO SMP — 6 xonali tasdiqlash kodi';
  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#f5f3ef;">
      Salom, <strong style="color:#ffffff;">${safeName}</strong>!
    </p>
    <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      INFERNO SMP hisobingizdagi Gmail manzilini tasdiqlash uchun quyidagi bir martalik <strong style="color:#fbbf24;">6 xonali kodni</strong> saytdagi Kabinet bo'limiga kiriting:
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px 0;">
      <tr>
        <td align="center" style="background-color:#0b0d14;border:1px solid #f59e0b;border-radius:12px;padding:22px 16px;">
          <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#fbbf24;padding-left:10px;display:inline-block;">${safeCode}</span>
        </td>
      </tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px 0;">
      <tr>
        <td style="background-color:#171923;border:1px solid #262936;border-radius:10px;padding:14px 16px;">
          <p style="margin:0;font-size:12px;line-height:1.6;color:#a1a1aa;">
            Kod <strong style="color:#f5f3ef;">${mins} daqiqa</strong> davomida amal qiladi. Xavfsizligingiz uchun bu kodni hech kimga, hatto adminlarga ham bermang.
          </p>
        </td>
      </tr>
    </table>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#71717a;">
      Agar bu so'rovni siz yubormagan bo'lsangiz, ushbu xatni e'tiborsiz qoldiring.
    </p>
  `;

  const html = wrapEmailLayout({
    preheader: `INFERNO SMP tasdiqlash kodingiz ${mins} daqiqa amal qiladi.`,
    eyebrow: 'Xavfsizlik · Tasdiqlash kodi',
    heading: 'INFERNO SMP — Tasdiqlash kodi',
    bodyHtml,
  });

  const text = [
    'INFERNO SMP — 6 xonali tasdiqlash kodi',
    '',
    `Salom, ${params.nickname.trim() || "o'yinchi"}!`,
    '',
    `Tasdiqlash kodingiz: ${params.code}`,
    `Kod ${mins} daqiqa davomida amal qiladi. Uni hech kimga bermang.`,
    '',
    `Server IP: ${SERVER_IP}`,
    `Telegram: ${TELEGRAM_URL}`,
  ].join('\n');

  return { subject, html, text };
}

export function buildPasswordResetEmail(params: {
  email: string;
  nickname?: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml((params.nickname || '').trim() || "o'yinchi");
  const safeEmail = escapeHtml(params.email);

  const subject = "INFERNO SMP — Parolni tiklash bo'yicha xat";
  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#f5f3ef;">
      Salom, <strong style="color:#ffffff;">${safeName}</strong>!
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
      <strong style="color:#fbbf24;">${safeEmail}</strong> akkaunti uchun parolni tiklash so'rovi qabul qilindi. Parolni xavfsiz almashtirish uchun quyidagi bosqichlarni bajaring:
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;">
      <tr>
        <td style="background-color:#0b0d14;border:1px solid #f59e0b;border-radius:12px;padding:18px 20px;">
          <p style="margin:0 0 10px 0;font-size:13px;line-height:1.6;color:#f5f3ef;">
            <strong style="color:#fbbf24;">1.</strong> Pochtaning <strong>Kiruvchi (Inbox)</strong> yoki <strong>Spam / Reklama</strong> bo'limini oching.
          </p>
          <p style="margin:0 0 10px 0;font-size:13px;line-height:1.6;color:#f5f3ef;">
            <strong style="color:#fbbf24;">2.</strong> <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;color:#fbbf24;">${FIREBASE_SENDER}</span> manzilidan kelgan rasmiy parolni tiklash xatini toping.
          </p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#f5f3ef;">
            <strong style="color:#fbbf24;">3.</strong> Xatdagi havola orqali kamida <strong>6 ta belgili</strong> yangi parol o'rnating.
          </p>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 10px 0;font-size:12px;line-height:1.6;color:#a1a1aa;">
      Xavfsizlik eslatmasi: Tiklash havolasini hech kimga yubormang. Agar siz tizimga kirgan bo'lsangiz, parolni bevosita saytdagi <strong>Kabinet → Parolni almashtirish</strong> bo'limidan ham o'zgartirishingiz mumkin.
    </p>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#71717a;">
      Agar bu so'rovni siz yubormagan bo'lsangiz, hech qanday amal bajarmang — parolingiz o'zgarmaydi.
    </p>
  `;

  const html = wrapEmailLayout({
    preheader: "INFERNO SMP parolni tiklash bo'yicha yo'riqnoma.",
    eyebrow: 'Xavfsizlik · Parolni tiklash',
    heading: 'INFERNO SMP — Parolni tiklash',
    bodyHtml,
  });

  const text = [
    "INFERNO SMP — Parolni tiklash bo'yicha xat",
    '',
    `Salom, ${(params.nickname || '').trim() || "o'yinchi"}!`,
    '',
    `${params.email} akkaunti uchun parolni tiklash so'rovi qabul qilindi.`,
    `1. Inbox yoki Spam / Reklama bo'limini oching.`,
    `2. ${FIREBASE_SENDER} manzilidan kelgan rasmiy havolali xatni toping.`,
    `3. Havola orqali yangi parol o'rnating.`,
    '',
    `Agar bu so'rovni siz yubormagan bo'lsangiz, bu xatni e'tiborsiz qoldiring.`,
    '',
    `Server IP: ${SERVER_IP}`,
    `Telegram: ${TELEGRAM_URL}`,
  ].join('\n');

  return { subject, html, text };
}
