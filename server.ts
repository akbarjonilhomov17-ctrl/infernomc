import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  buildPasswordResetEmail,
  buildVerificationCodeEmail,
} from './server/emailTemplates.ts';
import {
  getTelegramBotStatus,
  handleTelegramWebhookUpdate,
  registerTelegramWebhook,
  startTelegramPolling,
  verifyTelegramWebhookSecret,
} from './server/telegramBot.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 6;

const OTP_SECRET = process.env.OTP_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ADMIN_UNLOCK_ATTEMPTS = 5;
const ADMIN_EMAIL_ALLOWLIST = new Set([
  'akbarjonilhomov17@gmail.com',
  'jasurbekyusupov2012@gmail.com',
  'rustamovna198214@gmail.com',
]);

let claimedAdminCode: { salt: string; hash: string } | null = null;
const adminUnlockFailures = new Map<string, number[]>();

function getConfiguredAdminCode(): string {
  return (process.env.ADMIN_SECRET_CODE || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim();
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashAdminCodeScrypt(code: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(code, Buffer.from(saltHex, 'hex'), 32, (err, derived) => {
      if (err) reject(err);
      else resolve(derived.toString('hex'));
    });
  });
}

function createAdminUnlockToken(uid: string, email: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + ADMIN_UNLOCK_TTL_MS;
  const payloadB64 = Buffer.from(
    JSON.stringify({ uid, email: email.toLowerCase(), exp: expiresAt }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return { token: `${payloadB64}.${sig}`, expiresAt };
}

function verifyAdminUnlockToken(tokenRaw: string, uid: string, email: string): boolean {
  const parts = tokenRaw.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
  try {
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      exp?: number;
    };
    return (
      payload.uid === uid &&
      typeof payload.email === 'string' &&
      payload.email.toLowerCase() === email.toLowerCase() &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function isAdminUnlockLocked(key: string): boolean {
  const now = Date.now();
  const hits = (adminUnlockFailures.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length === 0) adminUnlockFailures.delete(key);
  else adminUnlockFailures.set(key, hits);
  return hits.length >= MAX_ADMIN_UNLOCK_ATTEMPTS;
}

function recordAdminUnlockFailure(key: string) {
  const now = Date.now();
  const hits = (adminUnlockFailures.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  hits.push(now);
  adminUnlockFailures.set(key, hits);
}

interface FirebaseConfigFile {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseConfigFile;
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const projectId = loadFirebaseProjectId();
const adminApp = projectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId })
  : null;
// Only verifyIdToken() is called (requires no IAM role on Starter Tier projects).
const adminAuth = adminApp ? getAuth(adminApp) : null;

function getEmailConfig() {
  const fromName =
    (process.env.SMTP_FROM_NAME || process.env.RESEND_FROM_NAME || 'INFERNO MC')
      .replace(/["<>\r\n]/g, '')
      .trim() || 'INFERNO MC';

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const resendFromEmail =
    (process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev').replace(/[<>\r\n\s]/g, '').trim() ||
    'onboarding@resend.dev';

  if (resendApiKey) {
    return {
      provider: 'resend' as const,
      configured: true,
      fromName,
      resendApiKey,
      resendFromEmail,
    };
  }

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  if (smtpUser && smtpPass) {
    return {
      provider: 'smtp' as const,
      configured: true,
      fromName,
      smtpUser,
      smtpPass,
    };
  }

  return {
    provider: 'none' as const,
    configured: false,
    fromName,
  };
}

interface SendEmailResult {
  ok: true;
}

class EmailProviderError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'email_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function sendBrandedEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SendEmailResult> {
  const cfg = getEmailConfig();
  if (!cfg.configured) {
    throw new EmailProviderError(
      503,
      "Email xizmati sozlanmagan. AI Studio → Settings → Secrets bo'limiga RESEND_API_KEY qo'shing."
    );
  }

  if (cfg.provider === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${cfg.fromName} <${cfg.resendFromEmail}>`,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as {
        message?: string;
        name?: string;
      };
      const rawMsg = String(errBody.message || '').toLowerCase();
      if (
        response.status === 403 &&
        (rawMsg.includes('only send testing emails') || rawMsg.includes('verify a domain'))
      ) {
        console.warn('Resend sandbox restriction: recipient must match account email until domain is verified.');
      } else if (response.status === 429) {
        console.warn('Resend API rate limit reached.');
      } else {
        console.error('Resend API failed:', response.status, errBody.name || '');
      }

      if (response.status === 401 || rawMsg.includes('api key')) {
        throw new EmailProviderError(
          503,
          "RESEND_API_KEY noto'g'ri yoki muddati o'tgan. AI Studio → Settings → Secrets bo'limidan tekshiring.",
          'resend_invalid_key'
        );
      }
      if (rawMsg.includes('only send testing emails') || rawMsg.includes('verify a domain')) {
        throw new EmailProviderError(
          403,
          "Resend sinov rejimida (onboarding@resend.dev) faqat Resend akkauntini ochgan Gmail manziliga xat yubora oladi. Barcha o'yinchilarga yuborish uchun Resend → Domains da domeningizni tasdiqlab, RESEND_FROM_EMAIL ni Secrets ga qo'shing.",
          'resend_sandbox_recipient'
        );
      }
      if (response.status === 429) {
        throw new EmailProviderError(
          429,
          "Resend yuborish limiti to'ldi. Biroz kutib qayta urinib ko'ring.",
          'resend_rate_limit'
        );
      }
      throw new EmailProviderError(
        502,
        "Xat yuborishda vaqtinchalik xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
        'resend_send_failed'
      );
    }

    return { ok: true };
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
    },
  });

  await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.smtpUser}>`,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { ok: true };
}

function hashOtp(uid: string, email: string, code: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${uid}:${email.toLowerCase()}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function isValidEmail(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const email = raw.trim();
  if (email.length < 5 || email.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeDisplayName(raw: unknown, fallbackEmail: string): string {
  if (typeof raw === 'string') {
    const clean = raw.replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 32);
    if (clean.length >= 2) return clean;
  }
  const prefix = fallbackEmail.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24);
  return prefix && prefix.length >= 2 ? prefix : "o'yinchi";
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

interface OtpRecord {
  email: string;
  hash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpRecord>();
const resetCooldowns = new Map<string, number>();
const sendWindowStore = new Map<string, number[]>();

function pruneMaps() {
  const now = Date.now();
  for (const [k, rec] of otpStore.entries()) {
    if (rec.expiresAt + RESEND_COOLDOWN_MS < now) otpStore.delete(k);
  }
  for (const [k, ts] of resetCooldowns.entries()) {
    if (ts + RATE_WINDOW_MS < now) resetCooldowns.delete(k);
  }
  for (const [k, hits] of sendWindowStore.entries()) {
    const fresh = hits.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length === 0) sendWindowStore.delete(k);
    else sendWindowStore.set(k, fresh);
  }
  for (const [k, hits] of adminUnlockFailures.entries()) {
    const fresh = hits.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length === 0) adminUnlockFailures.delete(k);
    else adminUnlockFailures.set(k, fresh);
  }
}

setInterval(pruneMaps, 5 * 60 * 1000).unref();

function checkAndRecordRateLimit(key: string): boolean {
  const now = Date.now();
  const hits = (sendWindowStore.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= MAX_SENDS_PER_WINDOW) {
    sendWindowStore.set(key, hits);
    return false;
  }
  hits.push(now);
  sendWindowStore.set(key, hits);
  return true;
}

async function verifyBearerToken(
  req: Request
): Promise<{ uid: string; email: string } | null> {
  if (!adminAuth) return null;
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid || !decoded.email) return null;
    return { uid: decoded.uid, email: decoded.email.toLowerCase() };
  } catch {
    return null;
  }
}

function mapEmailError(err: unknown): { status: number; message: string; code: string } {
  if (err instanceof EmailProviderError) {
    return { status: err.status, message: err.message, code: err.code };
  }
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const responseCode =
    typeof err === 'object' && err !== null && 'responseCode' in err
      ? Number((err as { responseCode?: number }).responseCode)
      : 0;

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return {
      status: 503,
      code: 'smtp_auth_failed',
      message:
        "Gmail SMTP avtorizatsiyasi rad etildi. SMTP_USER va 16 xonali Gmail App Password (SMTP_PASS) ni tekshiring.",
    };
  }
  return {
    status: 502,
    code: 'email_send_failed',
    message: "Xat yuborishda vaqtinchalik xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));
  app.use((_req: Request, res: Response, next) => {
    // Allow Firebase Auth popups (linkWithPopup / signInWithPopup) to communicate back across Chrome, Edge, Firefox, Safari
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use('/api', (_req: Request, res: Response, next) => {
    // Prevent Safari / Edge / Firefox / proxy caches from serving stale API or admin unlock status
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.get('/api/email/status', (_req: Request, res: Response) => {
    const cfg = getEmailConfig();
    const customDomainConfigured =
      cfg.provider === 'resend'
        ? cfg.resendFromEmail.toLowerCase() !== 'onboarding@resend.dev'
        : cfg.provider === 'smtp';
    res.json({
      configured: cfg.configured,
      provider: cfg.provider,
      customDomainConfigured,
    });
  });

  app.post('/api/email/send-code', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      res.status(401).json({ error: 'Avval tizimga kiring.' });
      return;
    }

    const cfg = getEmailConfig();
    if (!cfg.configured) {
      res.status(503).json({
        code: 'email_not_configured',
        error:
          "Email xizmati sozlanmagan. AI Studio → Settings → Secrets bo'limiga RESEND_API_KEY qo'shing.",
      });
      return;
    }

    const now = Date.now();
    const existing = otpStore.get(caller.uid);
    if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({
        retryAfter: waitSec,
        error: `Qayta yuborish uchun ${waitSec} soniya kuting.`,
      });
      return;
    }

    const ipKey = `otp-ip:${getClientIp(req)}`;
    const uidKey = `otp-uid:${caller.uid}`;
    if (!checkAndRecordRateLimit(ipKey) || !checkAndRecordRateLimit(uidKey)) {
      res.status(429).json({
        error: "Juda ko'p so'rov yuborildi. 15 daqiqadan so'ng qayta urinib ko'ring.",
      });
      return;
    }

    let code = String(crypto.randomInt(100000, 1000000));
    let hash = hashOtp(caller.uid, caller.email, code);
    if (existing && existing.hash === hash) {
      code = String(crypto.randomInt(100000, 1000000));
      hash = hashOtp(caller.uid, caller.email, code);
    }
    const nickname = sanitizeDisplayName(req.body?.nickname, caller.email);
    const { subject, html, text } = buildVerificationCodeEmail({
      nickname,
      code,
      expiresMinutes: OTP_TTL_MS / 60000,
    });

    try {
      await sendBrandedEmail({
        to: caller.email,
        subject,
        text,
        html,
      });

      otpStore.set(caller.uid, {
        email: caller.email,
        hash,
        expiresAt: now + OTP_TTL_MS,
        lastSentAt: now,
        attempts: 0,
      });

      res.json({
        ok: true,
        email: caller.email,
        expiresInSeconds: OTP_TTL_MS / 1000,
        resendAfterSeconds: RESEND_COOLDOWN_MS / 1000,
      });
    } catch (err) {
      const mapped = mapEmailError(err);
      if (mapped.code === 'resend_sandbox_recipient' || mapped.code === 'resend_rate_limit') {
        console.warn('Email send-code blocked:', mapped.code);
      } else {
        console.error('Email send-code failed:', err instanceof Error ? err.message : 'unknown');
      }
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.post('/api/email/verify-code', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      res.status(401).json({ error: 'Avval tizimga kiring.' });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{6}$/.test(rawCode)) {
      res.status(400).json({ error: 'Iltimos, 6 xonali raqamli kodni kiriting.' });
      return;
    }

    const rec = otpStore.get(caller.uid);
    if (!rec || rec.email !== caller.email) {
      res.status(400).json({
        error: "Faol tasdiqlash kodi topilmadi. Avval yangi 6 xonali kod so'rang.",
      });
      return;
    }

    const now = Date.now();
    if (now > rec.expiresAt) {
      otpStore.delete(caller.uid);
      res.status(400).json({
        error: "Kodning amal qilish muddati tugagan. Yangi kod so'rang.",
      });
      return;
    }

    if (rec.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpStore.delete(caller.uid);
      res.status(429).json({
        error: "Juda ko'p noto'g'ri urinish. Yangi tasdiqlash kodi so'rang.",
      });
      return;
    }

    const candidateHash = hashOtp(caller.uid, caller.email, rawCode);
    if (!safeEqualHex(rec.hash, candidateHash)) {
      rec.attempts += 1;
      const left = Math.max(0, MAX_VERIFY_ATTEMPTS - rec.attempts);
      if (left === 0) {
        otpStore.delete(caller.uid);
        res.status(400).json({
          error: "Kod noto'g'ri. Urinishlar tugadi — yangi kod so'rang.",
        });
        return;
      }
      otpStore.set(caller.uid, rec);
      res.status(400).json({
        error: `Kod noto'g'ri. Qolgan urinishlar: ${left} ta.`,
      });
      return;
    }

    otpStore.delete(caller.uid);
    const verifiedAt = now;

    const proofToken = crypto
      .createHmac('sha256', OTP_SECRET)
      .update(`verified:${caller.uid}:${caller.email}:${verifiedAt}`)
      .digest('hex');

    res.json({
      verified: true,
      email: caller.email,
      verifiedAt,
      proofToken,
    });
  });

  app.post('/api/email/send-reset', async (req: Request, res: Response) => {
    const emailRaw = req.body?.email;
    if (!isValidEmail(emailRaw)) {
      res.status(400).json({ error: "To'g'ri Gmail manzilini kiriting." });
      return;
    }
    const email = emailRaw.trim().toLowerCase();

    const cfg = getEmailConfig();
    if (!cfg.configured) {
      res.status(503).json({
        code: 'email_not_configured',
        error: "Email xizmati sozlanmagan.",
      });
      return;
    }

    const now = Date.now();
    const lastSent = resetCooldowns.get(email) || 0;
    if (now - lastSent < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
      res.status(429).json({
        retryAfter: waitSec,
        error: `Qayta yuborish uchun ${waitSec} soniya kuting.`,
      });
      return;
    }

    const ipKey = `reset-ip:${getClientIp(req)}`;
    if (!checkAndRecordRateLimit(ipKey)) {
      res.status(429).json({
        error: "Juda ko'p so'rov yuborildi. Birozdan so'ng qayta urinib ko'ring.",
      });
      return;
    }

    const nickname = sanitizeDisplayName(req.body?.nickname, email);
    const { subject, html, text } = buildPasswordResetEmail({ email, nickname });

    try {
      await sendBrandedEmail({
        to: email,
        subject,
        text,
        html,
      });
      resetCooldowns.set(email, now);
      // Always return a generic success message to avoid account enumeration.
      res.json({ ok: true });
    } catch (err) {
      const mapped = mapEmailError(err);
      if (mapped.code === 'resend_sandbox_recipient' || mapped.code === 'resend_rate_limit') {
        console.warn('Email send-reset blocked:', mapped.code);
      } else {
        console.error('Email send-reset failed:', err instanceof Error ? err.message : 'unknown');
      }
      res.status(mapped.status).json({ code: mapped.code, error: mapped.message });
    }
  });

  app.get('/api/admin/unlock-status', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller || !ADMIN_EMAIL_ALLOWLIST.has(caller.email)) {
      res.status(403).json({ allowed: false, error: 'Ruxsat yo\'q.' });
      return;
    }
    const envCode = getConfiguredAdminCode();
    const mode = envCode ? 'env' : claimedAdminCode ? 'claimed' : 'setup_required';
    const tokenHeader = String(req.headers['x-admin-unlock-token'] || '').trim();
    const unlocked = tokenHeader
      ? verifyAdminUnlockToken(tokenHeader, caller.uid, caller.email)
      : false;
    res.json({ allowed: true, mode, unlocked });
  });

  app.post('/api/admin/setup-code', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller || !ADMIN_EMAIL_ALLOWLIST.has(caller.email)) {
      res.status(403).json({ error: 'Ruxsat yo\'q.' });
      return;
    }
    const existingEnv = getConfiguredAdminCode();
    if (existingEnv || claimedAdminCode) {
      res.status(409).json({
        code: 'already_configured',
        mode: existingEnv ? 'env' : 'claimed',
        error: 'Maxfiy kod allaqachon o\'rnatilgan. Mavjud kod bilan kiring.',
      });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (rawCode.length < 6 || rawCode.length > 64) {
      res.status(400).json({ error: 'Maxfiy kod kamida 6 ta belgidan iborat bo\'lsin.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await hashAdminCodeScrypt(rawCode, salt);
    claimedAdminCode = { salt, hash };
    const { token, expiresAt } = createAdminUnlockToken(caller.uid, caller.email);
    res.json({ unlocked: true, mode: 'claimed', unlockToken: token, expiresAt });
  });

  app.post('/api/admin/unlock', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller || !ADMIN_EMAIL_ALLOWLIST.has(caller.email)) {
      res.status(403).json({ error: 'Ruxsat yo\'q.' });
      return;
    }

    const uidKey = `adm-uid:${caller.uid}`;
    const ipKey = `adm-ip:${getClientIp(req)}`;
    if (isAdminUnlockLocked(uidKey) || isAdminUnlockLocked(ipKey)) {
      res.status(429).json({
        error: 'Juda ko\'p noto\'g\'ri urinish. 15 daqiqadan so\'ng qayta urinib ko\'ring.',
      });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode || rawCode.length > 64) {
      res.status(400).json({ error: 'Maxfiy kodni kiriting.' });
      return;
    }

    const envCode = getConfiguredAdminCode();
    let matches = false;

    if (envCode) {
      matches = safeEqualHex(sha256Hex(rawCode), sha256Hex(envCode));
    } else if (claimedAdminCode) {
      const candidateHash = await hashAdminCodeScrypt(rawCode, claimedAdminCode.salt);
      matches = safeEqualHex(candidateHash, claimedAdminCode.hash);
    } else {
      res.status(409).json({
        code: 'setup_required',
        error: 'Maxfiy kod hali o\'rnatilmagan. Avval yangi maxfiy kod o\'rnating.',
      });
      return;
    }

    if (!matches) {
      recordAdminUnlockFailure(uidKey);
      recordAdminUnlockFailure(ipKey);
      res.status(401).json({
        code: 'wrong_code',
        source: envCode ? 'env' : 'claimed',
        error: 'Maxfiy kod noto\'g\'ri.',
      });
      return;
    }

    adminUnlockFailures.delete(uidKey);
    const { token, expiresAt } = createAdminUnlockToken(caller.uid, caller.email);
    res.json({ unlocked: true, unlockToken: token, expiresAt });
  });

  const YOUTUBE_CHANNEL_ID = 'UCtdJaRmSPAtlD8QOLZcnpkA';
  const YOUTUBE_CACHE_TTL_MS = 10 * 60 * 1000;
  let youtubeCache: { fetchedAt: number; videos: Array<{
    id: string;
    title: string;
    url: string;
    thumbnail: string;
    publishedAt: string;
    views: number;
    isShort: boolean;
  }> } | null = null;

  function decodeXmlEntities(value: string): string {
    return value
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)));
  }

  app.get('/api/youtube/videos', async (_req: Request, res: Response) => {
    try {
      if (youtubeCache && Date.now() - youtubeCache.fetchedAt < YOUTUBE_CACHE_TTL_MS) {
        res.json({ channelId: YOUTUBE_CHANNEL_ID, cached: true, videos: youtubeCache.videos });
        return;
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const rssRes = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);

      if (!rssRes.ok) {
        if (youtubeCache) {
          res.json({ channelId: YOUTUBE_CHANNEL_ID, cached: true, videos: youtubeCache.videos });
          return;
        }
        res.status(502).json({ error: 'YouTube kanalini yuklab bo\'lmadi.' });
        return;
      }

      const xml = await rssRes.text();
      const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 15);
      const videos = entries
        .map((match) => {
          const body = match[1];
          const id = (body.match(/<yt:videoId>([a-zA-Z0-9_-]{6,20})<\/yt:videoId>/) || [])[1] || '';
          const rawTitle = (body.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
          const rawLink = (body.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || '';
          const publishedAt = (body.match(/<published>([^<]+)<\/published>/) || [])[1] || '';
          const viewsRaw = (body.match(/views="(\d+)"/) || [])[1] || '0';
          if (!id || rawLink.includes('/shorts/')) return null;
          return {
            id,
            title: decodeXmlEntities(rawTitle.trim()),
            url: `https://www.youtube.com/watch?v=${id}`,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            publishedAt,
            views: Number.parseInt(viewsRaw, 10) || 0,
            isShort: false,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      youtubeCache = { fetchedAt: Date.now(), videos };
      res.json({ channelId: YOUTUBE_CHANNEL_ID, cached: false, videos });
    } catch {
      if (youtubeCache) {
        res.json({ channelId: YOUTUBE_CHANNEL_ID, cached: true, videos: youtubeCache.videos });
        return;
      }
      res.status(502).json({ error: 'YouTube bilan bog\'lanib bo\'lmadi.' });
    }
  });

  const MC_SERVER_IP = (process.env.MC_SERVER_IP || 'inferno.beast.uz').trim();
  const MC_STATUS_CACHE_TTL_MS = 20 * 1000;
  let mcStatusCache: {
    online: boolean;
    playersOnline: number;
    playersMax: number;
    version: string;
    motd: string;
    icon: string;
    fetchedAt: number;
  } | null = null;

  app.get('/api/server/status', async (_req: Request, res: Response) => {
    if (mcStatusCache && Date.now() - mcStatusCache.fetchedAt < MC_STATUS_CACHE_TTL_MS) {
      res.json(mcStatusCache);
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const r = await fetch(
        `https://api.mcstatus.io/v2/status/java/${encodeURIComponent(MC_SERVER_IP)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (r.ok) {
        const d = (await r.json()) as {
          online?: boolean;
          players?: { online?: number; max?: number };
          version?: { name_clean?: string };
          motd?: { clean?: string };
          icon?: string;
        };
        if (d.online) {
          mcStatusCache = {
            online: true,
            playersOnline: Number(d.players?.online ?? 0),
            playersMax: Number(d.players?.max ?? 100),
            version: typeof d.version?.name_clean === 'string' ? d.version.name_clean : '',
            motd: typeof d.motd?.clean === 'string' ? d.motd.clean.trim() : '',
            icon: typeof d.icon === 'string' ? d.icon : '',
            fetchedAt: Date.now(),
          };
          res.json(mcStatusCache);
          return;
        }
      }
    } catch {
      // fall through to backup
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const r = await fetch(
        `https://api.minetools.eu/ping/${encodeURIComponent(MC_SERVER_IP)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (r.ok) {
        const d = (await r.json()) as {
          error?: string;
          players?: { online?: number; max?: number };
          version?: { name?: string };
          description?: string;
          favicon?: string;
        };
        if (!d.error && d.players) {
          mcStatusCache = {
            online: true,
            playersOnline: Number(d.players.online ?? 0),
            playersMax: Number(d.players.max ?? 100),
            version: typeof d.version?.name === 'string' ? d.version.name : '',
            motd: typeof d.description === 'string' ? d.description.replace(/§[0-9a-fk-or]/gi, '').trim() : '',
            icon: typeof d.favicon === 'string' ? d.favicon : '',
            fetchedAt: Date.now(),
          };
          res.json(mcStatusCache);
          return;
        }
      }
    } catch {
      // fall through to mcsrvstat
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const r = await fetch(
        `https://api.mcsrvstat.us/3/${encodeURIComponent(MC_SERVER_IP)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      if (r.ok) {
        const d = (await r.json()) as {
          online?: boolean;
          players?: { online?: number; max?: number };
          version?: string;
          motd?: { clean?: string[] };
          icon?: string;
        };
        mcStatusCache = {
          online: Boolean(d.online),
          playersOnline: Number(d.players?.online ?? 0),
          playersMax: Number(d.players?.max ?? 100),
          version: typeof d.version === 'string' ? d.version : '',
          motd: Array.isArray(d.motd?.clean) ? d.motd.clean.join(' ').trim() : '',
          icon: typeof d.icon === 'string' ? d.icon : '',
          fetchedAt: Date.now(),
        };
        res.json(mcStatusCache);
        return;
      }
    } catch {
      // ignore
    }

    if (mcStatusCache) {
      res.json(mcStatusCache);
      return;
    }
    res.status(502).json({ error: 'Server holatini tekshirib bo\'lmadi.' });
  });

  // Telegram Bot Webhook (protected via X-Telegram-Bot-Api-Secret-Token)
  app.post('/api/telegram/webhook', (req: Request, res: Response) => {
    const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
    const token = typeof secretHeader === 'string' ? secretHeader : undefined;
    if (!verifyTelegramWebhookSecret(token)) {
      res.status(403).json({ ok: false, error: 'Invalid webhook secret.' });
      return;
    }
    res.json({ ok: true });
    void handleTelegramWebhookUpdate(req.body).catch((err) => {
      console.error(
        '[Telegram Bot] webhook handler error:',
        err instanceof Error ? err.message : 'unknown'
      );
    });
  });

  // Admin-only Telegram Bot status & webhook activation routes
  app.get('/api/telegram/status', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller || !ADMIN_EMAIL_ALLOWLIST.has(caller.email)) {
      res.status(403).json({ error: 'Ruxsat yo\'q.' });
      return;
    }
    try {
      const status = await getTelegramBotStatus();
      res.json(status);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Telegram holatini tekshirib bo\'lmadi.',
      });
    }
  });

  app.post('/api/telegram/set-webhook', async (req: Request, res: Response) => {
    const caller = await verifyBearerToken(req);
    if (!caller || !ADMIN_EMAIL_ALLOWLIST.has(caller.email)) {
      res.status(403).json({ error: 'Ruxsat yo\'q.' });
      return;
    }
    const customUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : undefined;
    const result = await registerTelegramWebhook(customUrl);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API manzil topilmadi.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`INFERNO MC server running on http://0.0.0.0:${PORT}`);
    const tgMode = (process.env.TELEGRAM_MODE || 'auto').trim().toLowerCase();
    const hasTgToken = Boolean((process.env.TELEGRAM_BOT_TOKEN || '').trim());
    if (hasTgToken && tgMode !== 'webhook') {
      void startTelegramPolling();
    } else if (!hasTgToken) {
      console.log(
        '[Telegram Bot] TELEGRAM_BOT_TOKEN hali Secrets ga qo\'shilmagan. Qo\'shilishi bilan bot avtomatik ishga tushadi.'
      );
    }
  });
}

void startServer();
