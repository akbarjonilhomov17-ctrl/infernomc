import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface TelegramConfig {
  token: string;
  adminChatIds: Set<number>;
  adminUsernames: Set<string>;
  webhookSecret: string;
  appUrl: string;
  serverIp: string;
  serverPort: string;
  serverVersion: string;
  cardNumber: string;
  cardHolder: string;
  telegramChannelUrl: string;
  youtubeChannelUrl: string;
  youtubeChannelId: string;
  youtubeStreamsUrl: string;
}

interface StoreBotItem {
  id: string;
  category: 'rank' | 'case' | 'key' | 'shards';
  name: string;
  price: number;
  summary: string;
  details: string[];
}

interface UserSession {
  mode: 'idle' | 'buy_nick' | 'buy_receipt' | 'support' | 'admin_broadcast';
  selectedItemId?: string;
  nickname?: string;
  updatedAt: number;
}

interface PendingBotOrder {
  orderId: string;
  buyerChatId: number;
  buyerName: string;
  buyerUsername?: string;
  itemName: string;
  price: number;
  nickname: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

interface YouTubeVideoItem {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
}

const DEFAULT_APP_URL =
  'https://ais-pre-dbtwtq6hm2gcqveyc5hfqn-787186879028.asia-southeast1.run.app';
const YOUTUBE_CHANNEL_ID = 'UCtdJaRmSPAtlD8QOLZcnpkA';
const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@infernomc_uz';
const YOUTUBE_STREAMS_URL = 'https://www.youtube.com/@infernomc_uz/streams';
const TELEGRAM_CHANNEL_URL = 'https://t.me/inferno_studio_uz';

const BOT_STORE_ITEMS: StoreBotItem[] = [
  {
    id: 'rank_ace',
    category: 'rank',
    name: 'ACE Rank (Plus) · 30 kunlik',
    price: 30000,
    summary: 'Plus status · 30 kunlik',
    details: [
      '50 ta /home',
      '30 ta auksion slotlar',
      '30 ta order slotlar',
      '/enderchest buyrug\'i',
      '5 000 SHARD bonus',
      'ACE prefix',
    ],
  },
  {
    id: 'rank_ace_plus',
    category: 'rank',
    name: 'ACE+ Rank (Plus pro) · 30 kunlik',
    price: 50000,
    summary: 'Plus pro status · 30 kunlik',
    details: [
      '90 ta /home',
      '45 ta auksion slotlar',
      '45 ta order slotlar',
      '/enderchest buyrug\'i',
      '10 000 SHARD bonus',
      '/fly (spawnda) + ACE+ prefix',
    ],
  },
  {
    id: 'case_ace',
    category: 'case',
    name: 'ACE Case',
    price: 5000,
    summary: '$100,000 – $300,000 promo kod',
    details: [
      'Ichida $100,000 – $300,000 oralig\'ida 1 ta promo kod',
      'Har bir kod faqat 1 marta ishlatiladi',
      'Serverda /promo [kod] bilan olinadi',
      'Sayt kabinetida spin orqali ochiladi',
    ],
  },
  {
    id: 'case_legend',
    category: 'case',
    name: 'LEGEND Case',
    price: 10000,
    summary: '$400,000 – $1,000,000 promo kod',
    details: [
      'Ichida $400,000 – $1,000,000 oralig\'ida 1 ta promo kod',
      'Har bir kod faqat 1 marta ishlatiladi',
      'Serverda /promo [kod] bilan olinadi',
      'Sayt kabinetida spin orqali ochiladi',
    ],
  },
  {
    id: 'case_duke',
    category: 'case',
    name: 'DUKE Case',
    price: 15000,
    summary: '$1,200,000 – $3,000,000 promo kod',
    details: [
      'Ichida $1,200,000 – $3,000,000 oralig\'ida 1 ta promo kod',
      'Eng katta mukofot: $3,000,000 promo kod!',
      'Serverda /promo [kod] bilan olinadi',
      'Sayt kabinetida spin orqali ochiladi',
    ],
  },
  {
    id: 'key_gold',
    category: 'key',
    name: 'GOLD KEY',
    price: 6000,
    summary: 'Oltin sandiq kaliti',
    details: ['Gold Crate ochish imkoniyati', 'Noyob resurs va jihozlar'],
  },
  {
    id: 'key_prime',
    category: 'key',
    name: 'PRIME KEY',
    price: 6000,
    summary: 'Prime sandiq kaliti',
    details: ['Prime Crate ochish imkoniyati', 'PvP qurollar va sehrli kitoblar'],
  },
  {
    id: 'key_crimson',
    category: 'key',
    name: 'CRIMSON KEY',
    price: 8000,
    summary: 'Crimson sandiq kaliti',
    details: ['Crimson Crate ochish imkoniyati', 'Yuqori darajali Netherite sovrinlar'],
  },
  {
    id: 'key_ametis',
    category: 'key',
    name: 'AMETIS KEY',
    price: 12000,
    summary: 'Ametis sandiq kaliti',
    details: ['Eng kuchli Ametis Crate kaliti', 'Eksklyuziv va afsonaviy buyumlar'],
  },
  {
    id: 'shards_1000',
    category: 'shards',
    name: '1 000 Shards',
    price: 4000,
    summary: 'Boshlang\'ich to\'plam',
    details: ['1 000 ta o\'yin ichidagi shard'],
  },
  {
    id: 'shards_5000',
    category: 'shards',
    name: '5 000 Shards',
    price: 18000,
    summary: 'Standart · 10% foyda',
    details: ['5 000 ta o\'yin ichidagi shard'],
  },
  {
    id: 'shards_10000',
    category: 'shards',
    name: '10 000 Shards',
    price: 35000,
    summary: 'Mashhur · 12.5% foyda',
    details: ['10 000 ta o\'yin ichidagi shard'],
  },
  {
    id: 'shards_50000',
    category: 'shards',
    name: '50 000 Shards',
    price: 160000,
    summary: 'Katta · 20% foyda',
    details: ['50 000 ta o\'yin ichidagi shard'],
  },
  {
    id: 'shards_100000',
    category: 'shards',
    name: '100 000 Shards',
    price: 300000,
    summary: 'Maksimal · 25% foyda',
    details: ['100 000 ta o\'yin ichidagi shard'],
  },
];

const FALLBACK_YOUTUBE_VIDEOS: YouTubeVideoItem[] = [
  {
    id: 'heaIk1w6rZE',
    title: 'INFERNO MC | Yangi video',
    url: 'https://www.youtube.com/watch?v=heaIk1w6rZE',
    publishedAt: '',
  },
  {
    id: '4Rymqblid1o',
    title: 'INFERNO SMP | KATTA YANGILANISH | QISQACHA ABZOR !',
    url: 'https://www.youtube.com/watch?v=4Rymqblid1o',
    publishedAt: '',
  },
  {
    id: '-yrmX7TKxu4',
    title: "O'zimiznig yangi SMP server | InfernoMC Obzor",
    url: 'https://www.youtube.com/watch?v=-yrmX7TKxu4',
    publishedAt: '',
  },
];

const CATEGORY_META: Record<StoreBotItem['category'], { title: string; emoji: string }> = {
  rank: { title: 'Ranklar (30 kunlik)', emoji: '👑' },
  case: { title: 'Caselar (Promo kod)', emoji: '📦' },
  key: { title: 'Kalitlar', emoji: '🔑' },
  shards: { title: 'Shardlar', emoji: '💎' },
};

const subscribers = new Set<number>();
const sessions = new Map<number, UserSession>();
const pendingOrders = new Map<string, PendingBotOrder>();
const userActionTimestamps = new Map<number, number[]>();

let subscribersLoaded = false;
let ytCache: { fetchedAt: number; videos: YouTubeVideoItem[] } | null = null;
let statusCache: {
  fetchedAt: number;
  online: boolean;
  playersOnline: number;
  playersMax: number;
  version: string;
  motd: string;
  latencyMs?: number;
} | null = null;

const DEFAULT_ADMIN_USERNAMES = ['lenzy_dev', 'store_inferno'];
// Binds allowlisted lowercase username -> permanent numeric Telegram user.id on first private interaction
const boundAdminIdsByUsername = new Map<string, number>();

function parseAdminUsernames(raw: string | undefined): Set<string> {
  const result = new Set<string>(DEFAULT_ADMIN_USERNAMES);
  if (raw) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().replace(/^@+/, '').toLowerCase();
      if (/^[a-z0-9_]{4,32}$/.test(cleaned)) result.add(cleaned);
    }
  }
  return result;
}

function bindAdminIfEligible(
  userId: number | undefined,
  username: string | undefined,
  isPrivateChat: boolean,
  cfg: TelegramConfig
) {
  if (!isPrivateChat || typeof userId !== 'number' || !username) return;
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  if (!cfg.adminUsernames.has(clean)) return;
  // Lock username to the first matching permanent numeric user.id to block hijacking
  if (!boundAdminIdsByUsername.has(clean)) {
    boundAdminIdsByUsername.set(clean, userId);
  }
}

function isAuthorizedAdmin(
  userId: number | undefined,
  username: string | undefined,
  cfg: TelegramConfig
): boolean {
  if (typeof userId !== 'number') return false;
  if (cfg.adminChatIds.has(userId)) return true;
  if (username) {
    const clean = username.trim().replace(/^@+/, '').toLowerCase();
    if (cfg.adminUsernames.has(clean)) {
      const boundId = boundAdminIdsByUsername.get(clean);
      if (boundId === undefined) {
        boundAdminIdsByUsername.set(clean, userId);
        return true;
      }
      return boundId === userId;
    }
  }
  for (const boundId of boundAdminIdsByUsername.values()) {
    if (boundId === userId) return true;
  }
  return false;
}

function getAllAdminRecipientIds(cfg: TelegramConfig): number[] {
  const ids = new Set<number>(cfg.adminChatIds);
  for (const boundId of boundAdminIdsByUsername.values()) {
    ids.add(boundId);
  }
  return [...ids];
}

function parseAdminChatIds(raw: string | undefined): Set<number> {
  const result = new Set<number>();
  if (!raw) return result;
  for (const part of raw.split(',')) {
    const cleaned = part.trim();
    if (/^-?\d{5,20}$/.test(cleaned)) {
      const n = Number(cleaned);
      if (Number.isSafeInteger(n)) result.add(n);
    }
  }
  return result;
}

export function getTelegramConfig(): TelegramConfig {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const explicitSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const webhookSecret = explicitSecret
    ? explicitSecret
    : token
      ? crypto.createHmac('sha256', token).update('inferno-mc-tg-webhook-v1').digest('hex').slice(0, 48)
      : '';

  const rawAppUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || DEFAULT_APP_URL)
    .trim()
    .replace(/\/+$/, '');
  const appUrl =
    /^https:\/\//i.test(rawAppUrl) && !rawAppUrl.includes('MY_APP_URL')
      ? rawAppUrl
      : DEFAULT_APP_URL;

  return {
    token,
    adminChatIds: parseAdminChatIds(process.env.TELEGRAM_ADMIN_CHAT_IDS),
    adminUsernames: parseAdminUsernames(process.env.TELEGRAM_ADMIN_USERNAMES),
    webhookSecret,
    appUrl,
    serverIp: (process.env.MC_SERVER_IP || 'inferno.beast.uz').trim(),
    serverPort: (process.env.MC_SERVER_PORT || '25565').trim(),
    serverVersion: (process.env.MC_SERVER_VERSION || '1.12 - 26.2').trim(),
    cardNumber: (process.env.PAYMENT_CARD_NUMBER || '9860 1201 3658 3065').trim(),
    cardHolder: (process.env.PAYMENT_CARD_HOLDER || 'GULIZORA AXMATOVNA').trim(),
    telegramChannelUrl: TELEGRAM_CHANNEL_URL,
    youtubeChannelUrl: YOUTUBE_CHANNEL_URL,
    youtubeChannelId: YOUTUBE_CHANNEL_ID,
    youtubeStreamsUrl: YOUTUBE_STREAMS_URL,
  };
}

export function isTelegramConfigured(): boolean {
  return Boolean(getTelegramConfig().token);
}

export function verifyTelegramWebhookSecret(headerValue: string | undefined): boolean {
  const cfg = getTelegramConfig();
  if (!cfg.token || !cfg.webhookSecret || !headerValue) return false;
  try {
    const a = Buffer.from(headerValue.trim(), 'utf8');
    const b = Buffer.from(cfg.webhookSecret, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatUZS(amount: number): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

function getSubscribersFilePath(): string | null {
  const custom = (process.env.TELEGRAM_SUBSCRIBERS_FILE || '').trim();
  if (custom) return path.resolve(custom);
  return null;
}

function ensureSubscribersLoaded() {
  if (subscribersLoaded) return;
  subscribersLoaded = true;
  const filePath = getSubscribersFilePath();
  if (!filePath) return;
  try {
    if (!fs.existsSync(filePath)) return;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (Array.isArray(raw)) {
      for (const id of raw) {
        if (typeof id === 'number' && Number.isSafeInteger(id)) subscribers.add(id);
      }
    }
  } catch {
    // ignore corrupted file
  }
}

function recordSubscriber(chatId: number) {
  ensureSubscribersLoaded();
  if (subscribers.has(chatId)) return;
  subscribers.add(chatId);
  const filePath = getSubscribersFilePath();
  if (!filePath) return;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify([...subscribers]), 'utf8');
  } catch {
    // ignore write errors in read-only containers
  }
}

function pruneMemoryStores() {
  const now = Date.now();
  const maxSessionAge = 30 * 60 * 1000;
  for (const [uid, sess] of sessions) {
    if (now - sess.updatedAt > maxSessionAge) sessions.delete(uid);
  }
  if (sessions.size > 2000) {
    const excess = sessions.size - 2000;
    let i = 0;
    for (const k of sessions.keys()) {
      sessions.delete(k);
      if (++i >= excess) break;
    }
  }
  const maxOrderAge = 48 * 60 * 60 * 1000;
  for (const [oid, ord] of pendingOrders) {
    if (now - ord.createdAt > maxOrderAge) pendingOrders.delete(oid);
  }
  if (pendingOrders.size > 500) {
    const excess = pendingOrders.size - 500;
    let i = 0;
    for (const k of pendingOrders.keys()) {
      pendingOrders.delete(k);
      if (++i >= excess) break;
    }
  }
  for (const [uid, hits] of userActionTimestamps) {
    const fresh = hits.filter((t) => now - t < 60 * 1000);
    if (fresh.length === 0) userActionTimestamps.delete(uid);
    else userActionTimestamps.set(uid, fresh);
  }
}

function checkChatRateLimit(chatId: number, maxPerMinute = 20): boolean {
  pruneMemoryStores();
  const now = Date.now();
  const windowMs = 60 * 1000;
  const hits = (userActionTimestamps.get(chatId) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxPerMinute) {
    userActionTimestamps.set(chatId, hits);
    return false;
  }
  hits.push(now);
  userActionTimestamps.set(chatId, hits);
  return true;
}

function isValidNickname(nick: string): boolean {
  return /^[A-Za-z0-9_]{3,16}$/.test(nick.trim());
}

export async function callTelegramApi<T = unknown>(
  method: string,
  payload?: Record<string, unknown>,
  tokenOverride?: string
): Promise<{ ok: boolean; result?: T; description?: string; error_code?: number }> {
  const token = tokenOverride || getTelegramConfig().token;
  if (!token) return { ok: false, description: 'TELEGRAM_BOT_TOKEN sozlanmagan.' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal,
    });
    const data = (await res.json()) as {
      ok: boolean;
      result?: T;
      description?: string;
      error_code?: number;
    };
    return data;
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : 'Telegram API bilan bog\'lanib bo\'lmadi.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

function getMainReplyKeyboard(isAdminUser = false) {
  const keyboard: Array<Array<{ text: string }>> = [
    [{ text: '🟢 Server holati' }, { text: '🛒 Do\'kon' }],
    [{ text: '📦 Caselar' }, { text: '📺 YouTube' }],
    [{ text: '🌐 Sayt va IP' }, { text: '📢 Telegram kanal' }],
    [{ text: '🆘 Yordam / Shikoyat' }, { text: '🆔 Mening ID' }],
  ];
  if (isAdminUser) {
    keyboard.push([{ text: '🛡 Admin panel' }]);
  }
  return {
    keyboard,
    resize_keyboard: true,
    is_persistent: true,
  };
}

function getHomeInlineKeyboard(cfg: TelegramConfig, isAdminUser = false) {
  const rows: Array<Array<{ text: string; callback_data?: string; url?: string }>> = [
    [
      { text: '🟢 Server holati', callback_data: 'status' },
      { text: '🛒 Do\'kon', callback_data: 'store' },
    ],
    [
      { text: '📦 Caselar', callback_data: 'cat:case' },
      { text: '👑 Ranklar', callback_data: 'cat:rank' },
    ],
    [
      { text: '📺 YouTube', callback_data: 'youtube' },
      { text: '🌐 Rasmiy sayt', url: cfg.appUrl },
    ],
    [
      { text: '📢 Kanalimiz', url: cfg.telegramChannelUrl },
      { text: '🆘 Yordam', callback_data: 'support' },
    ],
  ];
  if (isAdminUser) {
    rows.push([{ text: '🛡 Admin panel', callback_data: 'adm:home' }]);
  }
  return { inline_keyboard: rows };
}

async function sendAdminPanel(chatId: number, cfg: TelegramConfig) {
  ensureSubscribersLoaded();
  const orders = [...pendingOrders.values()];
  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const approvedCount = orders.filter((o) => o.status === 'approved').length;
  const rejectedCount = orders.filter((o) => o.status === 'rejected').length;
  const recipients = getAllAdminRecipientIds(cfg);
  const st = await fetchLiveServerStatus(cfg);

  const text = [
    `🛡 <b>INFERNO MC — Telegram Admin Panel</b>`,
    '',
    `🖥 Server: ${st.online ? `🟢 ONLAYN (${st.playersOnline}/${st.playersMax})` : '🔴 OFFLAYN'}`,
    `👥 Bot foydalanuvchilari: <b>${subscribers.size}</b>`,
    `🧾 Cheklar: ⏳ <b>${pendingCount}</b> | ✅ <b>${approvedCount}</b> | ❌ <b>${rejectedCount}</b>`,
    `👤 Ulangan adminlar: <b>${recipients.length}</b>`,
    '',
    `Kerakli bo'limni tanlang 👇`,
  ].join('\n');

  await sendText(chatId, text, {
    reply_markup: {
      inline_keyboard: [
        [{ text: `🧾 Kutilayotgan cheklar (${pendingCount})`, callback_data: 'adm:pending' }],
        [
          { text: '📢 Xabar tarqatish', callback_data: 'adm:broadcast' },
          { text: '👥 Adminlar', callback_data: 'adm:admins' },
        ],
        [
          { text: '🔄 Yangilash', callback_data: 'adm:home' },
          { text: '🌐 Sayt', url: cfg.appUrl },
        ],
      ],
    },
  });
}

async function sendAdminPendingOrders(chatId: number) {
  const list = [...pendingOrders.values()]
    .filter((o) => o.status === 'pending')
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10);

  if (list.length === 0) {
    await sendText(chatId, `✅ Hozircha kutilayotgan cheklar yo'q.`, {
      reply_markup: {
        inline_keyboard: [[{ text: '⬅️ Admin panel', callback_data: 'adm:home' }]],
      },
    });
    return;
  }

  for (const ord of list) {
    await sendText(
      chatId,
      [
        `🧾 <b>Buyurtma #${escapeHtml(ord.orderId)}</b> — ⏳ KUTILMOQDA`,
        `👤 Xaridor: <b>${escapeHtml(ord.buyerName)}</b>${ord.buyerUsername ? ` (@${escapeHtml(ord.buyerUsername)})` : ''}`,
        `🎮 Nik: <code>${escapeHtml(ord.nickname)}</code>`,
        `📦 Mahsulot: <b>${escapeHtml(ord.itemName)}</b>`,
        `💰 Summa: <b>${formatUZS(ord.price)}</b>`,
      ].join('\n'),
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Tasdiqlash', callback_data: `ord_ok:${ord.orderId}` },
              { text: '❌ Rad etish', callback_data: `ord_no:${ord.orderId}` },
            ],
          ],
        },
      }
    );
  }
}

async function sendAdminListStatus(chatId: number, cfg: TelegramConfig) {
  const lines = [`👥 <b>Adminlar holati</b>`, ''];
  for (const uname of cfg.adminUsernames) {
    const boundId = boundAdminIdsByUsername.get(uname);
    lines.push(
      boundId
        ? `• <b>@${escapeHtml(uname)}</b> — ✅ Ulangan (ID: <code>${boundId}</code>)`
        : `• <b>@${escapeHtml(uname)}</b> — ⏳ Botga /start bosishi kutilmoqda`
    );
  }
  if (cfg.adminChatIds.size > 0) {
    lines.push('', `<b>Secrets dagi IDlar:</b>`);
    for (const id of cfg.adminChatIds) {
      lines.push(`• <code>${id}</code>`);
    }
  }
  lines.push(
    '',
    `<i>Eslatma: Har bir admin botga bir marta /start bossa, uning IDsi avtomatik ulanadi va barcha cheklar/murojaatlar unga keladi.</i>`
  );

  await sendText(chatId, lines.join('\n'), {
    reply_markup: {
      inline_keyboard: [[{ text: '⬅️ Admin panel', callback_data: 'adm:home' }]],
    },
  });
}

async function executeBroadcast(senderChatId: number, body: string) {
  ensureSubscribersLoaded();
  let sent = 0;
  let failed = 0;
  const targets = [...subscribers];
  for (const targetId of targets) {
    const r = await sendText(
      targetId,
      `📢 <b>INFERNO MC Yangiliklari</b>\n\n${escapeHtml(body)}`
    );
    if (r.ok) sent++;
    else failed++;
    await new Promise((res) => setTimeout(res, 40));
  }
  await sendText(
    senderChatId,
    `✅ Xabar tarqatildi!\n📨 Yetib bordi: <b>${sent}</b>\n⚠️ Xatolik: <b>${failed}</b>`,
    {
      reply_markup: {
        inline_keyboard: [[{ text: '🛡 Admin panel', callback_data: 'adm:home' }]],
      },
    }
  );
}

async function sendText(
  chatId: number,
  text: string,
  extra?: Record<string, unknown>
) {
  return callTelegramApi('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...extra,
  });
}

async function fetchLiveServerStatus(cfg: TelegramConfig) {
  if (statusCache && Date.now() - statusCache.fetchedAt < 25 * 1000) {
    return statusCache;
  }

  const target = `${cfg.serverIp}:${cfg.serverPort}`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(target)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        online?: boolean;
        players?: { online?: number; max?: number };
        version?: { name_clean?: string };
        motd?: { clean?: string };
        srv_record?: unknown;
      };
      const result = {
        fetchedAt: Date.now(),
        online: Boolean(data.online),
        playersOnline: Number(data.players?.online ?? 0),
        playersMax: Number(data.players?.max ?? 200),
        version: data.version?.name_clean || cfg.serverVersion,
        motd: (data.motd?.clean || '').trim().slice(0, 140),
      };
      statusCache = result;
      return result;
    }
  } catch {
    // fallback below
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(cfg.serverIp)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        online?: boolean;
        players?: { online?: number; max?: number };
        version?: string;
        motd?: { clean?: string[] };
      };
      const result = {
        fetchedAt: Date.now(),
        online: Boolean(data.online),
        playersOnline: Number(data.players?.online ?? 0),
        playersMax: Number(data.players?.max ?? 200),
        version: data.version || cfg.serverVersion,
        motd: Array.isArray(data.motd?.clean) ? data.motd.clean.join(' ').trim().slice(0, 140) : '',
      };
      statusCache = result;
      return result;
    }
  } catch {
    // return offline snapshot
  }

  return (
    statusCache || {
      fetchedAt: Date.now(),
      online: false,
      playersOnline: 0,
      playersMax: 200,
      version: cfg.serverVersion,
      motd: '',
    }
  );
}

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

async function fetchLatestYouTubeVideos(cfg: TelegramConfig): Promise<YouTubeVideoItem[]> {
  if (ytCache && Date.now() - ytCache.fetchedAt < 10 * 60 * 1000) {
    return ytCache.videos;
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${cfg.youtubeChannelId}`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) return ytCache?.videos || FALLBACK_YOUTUBE_VIDEOS;

    const xml = await res.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 12);
    const videos = entries
      .map((match) => {
        const body = match[1];
        const id = (body.match(/<yt:videoId>([a-zA-Z0-9_-]{6,20})<\/yt:videoId>/) || [])[1] || '';
        const rawTitle = (body.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
        const rawLink = (body.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || '';
        const publishedAt = (body.match(/<published>([^<]+)<\/published>/) || [])[1] || '';
        if (!id || rawLink.includes('/shorts/')) return null;
        return {
          id,
          title: decodeXmlEntities(rawTitle.trim()),
          url: `https://www.youtube.com/watch?v=${id}`,
          publishedAt,
        };
      })
      .filter((v): v is YouTubeVideoItem => v !== null)
      .slice(0, 5);

    const finalVideos = videos.length > 0 ? videos : FALLBACK_YOUTUBE_VIDEOS;
    ytCache = { fetchedAt: Date.now(), videos: finalVideos };
    return finalVideos;
  } catch {
    return ytCache?.videos || FALLBACK_YOUTUBE_VIDEOS;
  }
}

async function sendWelcome(
  chatId: number,
  firstName: string,
  cfg: TelegramConfig,
  isAdminUser = false
) {
  sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
  const name = escapeHtml(firstName.trim() || "o'yinchi");
  const lines = [
    `🔥 <b>INFERNO MC rasmiy botiga xush kelibsiz, ${name}!</b>`,
    '',
    `Bu bot orqali siz:`,
    `• Server holati va onlayn o'yinchilar sonini ko'rasiz`,
    `• Ranklar, Caselar, Kalitlar va Shardlarni ko'rib buyurtma berasiz`,
    `• To'lov chekini to'g'ridan-to'g'ri adminlarga yuborasiz`,
    `• YouTube videolar va yangiliklardan xabardor bo'lasiz`,
    '',
    `🎮 Server IP: <code>${escapeHtml(cfg.serverIp)}</code>`,
    `🧩 Versiya: <b>${escapeHtml(cfg.serverVersion)}</b>`,
  ];
  if (isAdminUser) {
    lines.push('', `🛡 <b>Sizga Admin panel faollashtirildi!</b>`);
  }

  await sendText(chatId, lines.join('\n'), { reply_markup: getMainReplyKeyboard(isAdminUser) });
  await sendText(chatId, `Quyidagi bo'limlardan birini tanlang 👇`, {
    reply_markup: getHomeInlineKeyboard(cfg, isAdminUser),
  });
}

async function sendServerStatus(chatId: number, cfg: TelegramConfig) {
  const st = await fetchLiveServerStatus(cfg);
  const badge = st.online ? '🟢 <b>ONLAYN (Faol)</b>' : '🔴 <b>OFFLAYN</b>';
  const lines = [
    `🖥 <b>INFERNO MC — Live Server Holati</b>`,
    '',
    `Holati: ${badge}`,
    `👥 O'yinchilar: <b>${st.playersOnline} / ${st.playersMax}</b>`,
    `🎮 Server IP: <code>${escapeHtml(cfg.serverIp)}</code>`,
    `🧩 Versiya: <b>${escapeHtml(st.version)}</b>`,
  ];
  if (st.motd) {
    lines.push('', `💬 <i>${escapeHtml(st.motd)}</i>`);
  }
  lines.push('', `IP nusxalash uchun ustiga bosing ☝️`);

  await sendText(chatId, lines.join('\n'), {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🔄 Yangilash', callback_data: 'status' },
          { text: '🛒 Do\'kon', callback_data: 'store' },
        ],
        [{ text: '🌐 Saytga o\'tish', url: cfg.appUrl }],
      ],
    },
  });
}

async function sendStoreCategories(chatId: number, cfg: TelegramConfig) {
  const text = [
    `🛒 <b>INFERNO MC Rasmiy Do'koni</b>`,
    '',
    `Quyidagi bo'limlardan birini tanlang:`,
    `• 👑 <b>Ranklar</b> — ACE / ACE+ (30 kunlik)`,
    `• 📦 <b>Caselar</b> — ACE (5 000), LEGEND (10 000), DUKE (15 000)`,
    `• 🔑 <b>Kalitlar</b> — GOLD, PRIME, CRIMSON, AMETIS`,
    `• 💎 <b>Shardlar</b> — 1 000 dan 100 000 gacha`,
    '',
    `💳 To'lov kartasi: <code>${escapeHtml(cfg.cardNumber)}</code>`,
    `👤 Egasi: <b>${escapeHtml(cfg.cardHolder)}</b>`,
  ].join('\n');

  await sendText(chatId, text, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '👑 Ranklar', callback_data: 'cat:rank' },
          { text: '📦 Caselar', callback_data: 'cat:case' },
        ],
        [
          { text: '🔑 Kalitlar', callback_data: 'cat:key' },
          { text: '💎 Shardlar', callback_data: 'cat:shards' },
        ],
        [{ text: '🌐 Saytdagi to\'liq do\'kon', url: cfg.appUrl }],
      ],
    },
  });
}

async function sendCategoryItems(chatId: number, category: StoreBotItem['category']) {
  const meta = CATEGORY_META[category];
  const items = BOT_STORE_ITEMS.filter((i) => i.category === category);
  const lines = [
    `${meta.emoji} <b>${meta.title}</b>`,
    '',
    ...items.map(
      (item, idx) =>
        `${idx + 1}. <b>${escapeHtml(item.name)}</b> — <code>${formatUZS(item.price)}</code>\n    <i>${escapeHtml(item.summary)}</i>`
    ),
    '',
    `Batafsil ko'rish va xarid qilish uchun mahsulotni tanlang 👇`,
  ];

  const rows = items.map((item) => [
    {
      text: `${item.name} · ${formatUZS(item.price)}`,
      callback_data: `item:${item.id}`,
    },
  ]);
  rows.push([{ text: '⬅️ Do\'kon bo\'limlari', callback_data: 'store' }]);

  await sendText(chatId, lines.join('\n'), {
    reply_markup: { inline_keyboard: rows },
  });
}

async function sendItemDetail(chatId: number, itemId: string, cfg: TelegramConfig) {
  const item = BOT_STORE_ITEMS.find((i) => i.id === itemId);
  if (!item) {
    await sendStoreCategories(chatId, cfg);
    return;
  }

  const lines = [
    `✨ <b>${escapeHtml(item.name)}</b>`,
    `💰 Narxi: <b>${formatUZS(item.price)}</b>`,
    '',
    ...item.details.map((d) => `• ${escapeHtml(d)}`),
  ];

  if (item.category === 'case') {
    lines.push(
      '',
      `ℹ️ <i>Eslatma: Case sotib olib saytdagi Kabinetda spin orqali ochishingiz yoki chekni shu botga yuborib admin orqali tasdiqlatishingiz mumkin.</i>`
    );
  }

  await sendText(chatId, lines.join('\n'), {
    reply_markup: {
      inline_keyboard: [
        [{ text: `💳 Sotib olish (${formatUZS(item.price)})`, callback_data: `buy:${item.id}` }],
        [
          { text: '⬅️ Orqaga', callback_data: `cat:${item.category}` },
          { text: '🌐 Saytdan olish', url: cfg.appUrl },
        ],
      ],
    },
  });
}

async function startPurchaseFlow(chatId: number, itemId: string, cfg: TelegramConfig) {
  const item = BOT_STORE_ITEMS.find((i) => i.id === itemId);
  if (!item) {
    await sendStoreCategories(chatId, cfg);
    return;
  }
  sessions.set(chatId, {
    mode: 'buy_nick',
    selectedItemId: item.id,
    updatedAt: Date.now(),
  });

  await sendText(
    chatId,
    [
      `🛒 <b>Buyurtma: ${escapeHtml(item.name)}</b>`,
      `💰 To'lov summasi: <b>${formatUZS(item.price)}</b>`,
      '',
      `1️⃣ Avval <b>Minecraft nikneymingizni</b> yozib yuboring (masalan: <code>Steve_UZ</code>).`,
      '',
      `<i>Bekor qilish uchun /cancel yozing.</i>`,
    ].join('\n'),
    {
      reply_markup: {
        inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'cancel' }]],
      },
    }
  );
}

async function sendYouTubeMenu(chatId: number, cfg: TelegramConfig) {
  const videos = await fetchLatestYouTubeVideos(cfg);
  const lines = [
    `📺 <b>INFERNO MC — YouTube (@infernomc_uz)</b>`,
    '',
    `So'nggi videolar (Shortslarsiz):`,
    ...videos.map((v, i) => `${i + 1}. <a href="${v.url}">${escapeHtml(v.title)}</a>`),
  ];

  const rows = videos.slice(0, 4).map((v, i) => [
    { text: `▶️ ${i + 1}-videoni ko'rish`, url: v.url },
  ]);
  rows.push([
    { text: '🔴 Strimlar', url: cfg.youtubeStreamsUrl },
    { text: '📺 Kanal', url: cfg.youtubeChannelUrl },
  ]);

  await sendText(chatId, lines.join('\n'), {
    reply_markup: { inline_keyboard: rows },
  });
}

async function sendSiteAndIp(chatId: number, cfg: TelegramConfig) {
  await sendText(
    chatId,
    [
      `🌐 <b>INFERNO MC — Rasmiy Ma'lumotlar</b>`,
      '',
      `🎮 Server IP: <code>${escapeHtml(cfg.serverIp)}</code>`,
      `🧩 Versiya: <b>${escapeHtml(cfg.serverVersion)}</b>`,
      `🌐 Rasmiy sayt: <a href="${cfg.appUrl}">${escapeHtml(cfg.appUrl)}</a>`,
      `📢 Telegram kanal: <a href="${cfg.telegramChannelUrl}">@inferno_studio_uz</a>`,
      `📺 YouTube: <a href="${cfg.youtubeChannelUrl}">@infernomc_uz</a>`,
      '',
      `<i>IP manzilni nusxalash uchun ustiga bosing.</i>`,
    ].join('\n'),
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: '🌐 Saytni ochish', url: cfg.appUrl }],
          [
            { text: '📢 Telegram', url: cfg.telegramChannelUrl },
            { text: '📺 YouTube', url: cfg.youtubeChannelUrl },
          ],
        ],
      },
    }
  );
}

async function startSupportFlow(chatId: number) {
  sessions.set(chatId, { mode: 'support', updatedAt: Date.now() });
  await sendText(
    chatId,
    [
      `🆘 <b>Yordam / Shikoyat yuborish</b>`,
      '',
      `Muammo, savol yoki shikoyatingizni bitta xabar (yoki rasm) ko'rinishida yozib yuboring — u darhol adminlarga yetkaziladi.`,
      '',
      `<i>Bekor qilish uchun /cancel yozing.</i>`,
    ].join('\n'),
    {
      reply_markup: {
        inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'cancel' }]],
      },
    }
  );
}

async function handleAdminOrderDecision(
  callbackId: string,
  adminChatId: number,
  actorUserId: number | undefined,
  actorUsername: string | undefined,
  messageId: number,
  action: 'approve' | 'reject',
  orderId: string,
  cfg: TelegramConfig
) {
  if (!isAuthorizedAdmin(actorUserId, actorUsername, cfg)) {
    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: callbackId,
      text: 'Bu amal faqat adminlar uchun.',
      show_alert: true,
    });
    return;
  }
  if (!/^TG-[A-Z0-9]{4,10}$/.test(orderId)) {
    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: callbackId,
      text: 'Buyurtma ID noto\'g\'ri.',
      show_alert: true,
    });
    return;
  }

  const order = pendingOrders.get(orderId);
  if (!order) {
    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: callbackId,
      text: 'Buyurtma topilmadi yoki server qayta ishga tushgan.',
      show_alert: true,
    });
    return;
  }
  if (order.status !== 'pending') {
    await callTelegramApi('answerCallbackQuery', {
      callback_query_id: callbackId,
      text: `Allaqachon ${order.status === 'approved' ? 'tasdiqlangan' : 'rad etilgan'}.`,
      show_alert: true,
    });
    return;
  }

  order.status = action === 'approve' ? 'approved' : 'rejected';
  const statusLabel = action === 'approve' ? '✅ TASDIQLANDI' : '❌ RAD ETILDI';
  const byLabel = actorUsername ? ` (@${escapeHtml(actorUsername)})` : '';

  await callTelegramApi('answerCallbackQuery', {
    callback_query_id: callbackId,
    text: statusLabel,
  });

  const updatedText = [
    `🧾 <b>Buyurtma #${escapeHtml(order.orderId)}</b> — ${statusLabel}${byLabel}`,
    `👤 O'yinchi: <b>${escapeHtml(order.buyerName)}</b>${order.buyerUsername ? ` (@${escapeHtml(order.buyerUsername)})` : ''}`,
    `🎮 Nik: <code>${escapeHtml(order.nickname)}</code>`,
    `📦 Mahsulot: <b>${escapeHtml(order.itemName)}</b>`,
    `💰 Summa: <b>${formatUZS(order.price)}</b>`,
  ].join('\n');

  const capRes = await callTelegramApi('editMessageCaption', {
    chat_id: adminChatId,
    message_id: messageId,
    caption: updatedText,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [] },
  });
  if (!capRes.ok) {
    await callTelegramApi('editMessageText', {
      chat_id: adminChatId,
      message_id: messageId,
      text: updatedText,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [] },
    });
  }

  if (action === 'approve') {
    await sendText(
      order.buyerChatId,
      [
        `✅ <b>Buyurtmangiz tasdiqlandi! (#${escapeHtml(order.orderId)})</b>`,
        '',
        `🎮 Nik: <code>${escapeHtml(order.nickname)}</code>`,
        `📦 Mahsulot: <b>${escapeHtml(order.itemName)}</b>`,
        `💰 Summa: <b>${formatUZS(order.price)}</b>`,
        '',
        `Tez orada serverda beriladi. Rahmat! 🔥`,
      ].join('\n')
    );
  } else {
    await sendText(
      order.buyerChatId,
      [
        `❌ <b>Buyurtmangiz rad etildi (#${escapeHtml(order.orderId)})</b>`,
        '',
        `Iltimos, to'lov chekini qayta tekshiring yoki <b>🆘 Yordam / Shikoyat</b> bo'limi orqali adminga murojaat qiling.`,
      ].join('\n')
    );
  }
}

interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    chat?: { id?: number; type?: string };
    from?: { id?: number; first_name?: string; last_name?: string; username?: string };
    text?: string;
    caption?: string;
    photo?: Array<{ file_id?: string; width?: number; height?: number }>;
    document?: { file_id?: string; mime_type?: string };
  };
  callback_query?: {
    id?: string;
    data?: string;
    from?: { id?: number; first_name?: string; username?: string };
    message?: { message_id?: number; chat?: { id?: number } };
  };
}

export async function handleTelegramWebhookUpdate(update: unknown): Promise<void> {
  const cfg = getTelegramConfig();
  if (!cfg.token || !update || typeof update !== 'object') return;

  const upd = update as TelegramUpdate;

  // 1) Inline button callbacks
  if (upd.callback_query?.id && upd.callback_query.message?.chat?.id) {
    const cbId = upd.callback_query.id;
    const chatId = upd.callback_query.message.chat.id;
    const messageId = upd.callback_query.message.message_id || 0;
    const data = String(upd.callback_query.data || '');
    recordSubscriber(chatId);

    if (!checkChatRateLimit(chatId, 30)) {
      await callTelegramApi('answerCallbackQuery', {
        callback_query_id: cbId,
        text: 'Biroz sekinroq bosing 🙂',
      });
      return;
    }

    const cbUserId = upd.callback_query.from?.id;
    const cbUsername = upd.callback_query.from?.username;
    const cbIsPrivate = chatId === cbUserId;
    bindAdminIfEligible(cbUserId, cbUsername, cbIsPrivate, cfg);
    const cbIsAdmin = isAuthorizedAdmin(cbUserId, cbUsername, cfg);

    if (data.startsWith('ord_ok:')) {
      await handleAdminOrderDecision(
        cbId,
        chatId,
        cbUserId,
        cbUsername,
        messageId,
        'approve',
        data.slice(7),
        cfg
      );
      return;
    }
    if (data.startsWith('ord_no:')) {
      await handleAdminOrderDecision(
        cbId,
        chatId,
        cbUserId,
        cbUsername,
        messageId,
        'reject',
        data.slice(7),
        cfg
      );
      return;
    }

    if (data.startsWith('adm:')) {
      if (!cbIsAdmin || !cbIsPrivate) {
        await callTelegramApi('answerCallbackQuery', {
          callback_query_id: cbId,
          text: '⛔ Bu bo\'lim faqat adminlar uchun.',
          show_alert: true,
        });
        return;
      }
      await callTelegramApi('answerCallbackQuery', { callback_query_id: cbId });
      if (data === 'adm:home') {
        await sendAdminPanel(chatId, cfg);
      } else if (data === 'adm:pending') {
        await sendAdminPendingOrders(chatId);
      } else if (data === 'adm:admins') {
        await sendAdminListStatus(chatId, cfg);
      } else if (data === 'adm:broadcast') {
        sessions.set(chatId, { mode: 'admin_broadcast', updatedAt: Date.now() });
        await sendText(
          chatId,
          `📢 <b>Barcha foydalanuvchilarga xabar yuborish</b>\n\nYubormoqchi bo'lgan yangilik yoki e'lon matnini kiriting.\n<i>Bekor qilish: /cancel</i>`,
          {
            reply_markup: {
              inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'cancel' }]],
            },
          }
        );
      }
      return;
    }

    await callTelegramApi('answerCallbackQuery', { callback_query_id: cbId });

    if (data === 'status') {
      await sendServerStatus(chatId, cfg);
    } else if (data === 'store') {
      await sendStoreCategories(chatId, cfg);
    } else if (data.startsWith('cat:')) {
      const cat = data.slice(4) as StoreBotItem['category'];
      if (cat in CATEGORY_META) await sendCategoryItems(chatId, cat);
    } else if (data.startsWith('item:')) {
      await sendItemDetail(chatId, data.slice(5), cfg);
    } else if (data.startsWith('buy:')) {
      await startPurchaseFlow(chatId, data.slice(4), cfg);
    } else if (data === 'youtube') {
      await sendYouTubeMenu(chatId, cfg);
    } else if (data === 'support') {
      await startSupportFlow(chatId);
    } else if (data === 'cancel') {
      sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
      await sendText(chatId, 'Amal bekor qilindi.', {
        reply_markup: getMainReplyKeyboard(cbIsAdmin),
      });
    }
    return;
  }

  // 2) Messages (text, photo, document)
  const msg = upd.message;
  const chatId = msg?.chat?.id;
  if (!msg || typeof chatId !== 'number') return;
  recordSubscriber(chatId);

  if (!checkChatRateLimit(chatId, 20)) {
    await sendText(chatId, '⏳ Juda ko\'p xabar yubordingiz. Bir daqiqadan so\'ng urinib ko\'ring.');
    return;
  }

  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  const fromName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim() || "O'yinchi";
  const fromUsername = msg.from?.username;
  const lower = text.toLowerCase();
  const senderUserId = msg.from?.id;
  const isPrivateChat = msg.chat?.type === 'private';

  bindAdminIfEligible(senderUserId, fromUsername, isPrivateChat, cfg);
  const isSenderAdmin = isAuthorizedAdmin(senderUserId, fromUsername, cfg);

  // Always allow escaping any session
  if (lower === '/cancel' || lower === 'bekor qilish') {
    sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
    await sendText(chatId, 'Amal bekor qilindi.', {
      reply_markup: getMainReplyKeyboard(isSenderAdmin),
    });
    return;
  }

  // Admin-only commands & button (strictly private chat + allowlisted admin)
  if (lower === '/admin' || text === '🛡 Admin panel') {
    if (!isSenderAdmin || !isPrivateChat) {
      await sendText(chatId, '⛔ Bu buyruq faqat adminlar uchun (shaxsiy chatda).');
      return;
    }
    await sendAdminPanel(chatId, cfg);
    return;
  }

  if (lower.startsWith('/broadcast ')) {
    if (!isSenderAdmin || !isPrivateChat) {
      await sendText(chatId, '⛔ Bu buyruq faqat adminlar uchun (shaxsiy chatda).');
      return;
    }
    const body = text.slice('/broadcast '.length).trim();
    if (!body) {
      await sendText(chatId, 'Matn kiriting: <code>/broadcast Yangilik matni</code>');
      return;
    }
    await executeBroadcast(chatId, body);
    return;
  }

  // Primary commands & reply keyboard buttons
  if (lower === '/start' || lower.startsWith('/start ')) {
    await sendWelcome(chatId, msg.from?.first_name || '', cfg, isSenderAdmin);
    return;
  }
  if (lower === '/id' || text === '🆔 Mening ID') {
    await sendText(
      chatId,
      `🆔 Sizning Telegram Chat ID raqamingiz:\n<code>${chatId}</code>${isSenderAdmin ? '\n\n✅ <b>Admin huquqingiz faol!</b>' : '\n\n<i>Admin bo\'lish uchun ushbu raqamni TELEGRAM_ADMIN_CHAT_IDS sozlamasiga qo\'shing.</i>'}`
    );
    return;
  }
  if (lower === '/status' || text === '🟢 Server holati') {
    await sendServerStatus(chatId, cfg);
    return;
  }
  if (lower === '/store' || lower === '/shop' || text === '🛒 Do\'kon') {
    await sendStoreCategories(chatId, cfg);
    return;
  }
  if (lower === '/cases' || text === '📦 Caselar') {
    await sendCategoryItems(chatId, 'case');
    return;
  }
  if (lower === '/youtube' || text === '📺 YouTube') {
    await sendYouTubeMenu(chatId, cfg);
    return;
  }
  if (lower === '/ip' || lower === '/site' || text === '🌐 Sayt va IP') {
    await sendSiteAndIp(chatId, cfg);
    return;
  }
  if (text === '📢 Telegram kanal') {
    await sendText(
      chatId,
      `📢 <b>Rasmiy Telegram kanalimiz:</b>\nYangiliklar, eventlar va promo kodlar uchun obuna bo'ling!`,
      {
        reply_markup: {
          inline_keyboard: [[{ text: '📢 @inferno_studio_uz ga o\'tish', url: cfg.telegramChannelUrl }]],
        },
      }
    );
    return;
  }
  if (lower === '/support' || text === '🆘 Yordam / Shikoyat') {
    await startSupportFlow(chatId);
    return;
  }

  // Session-based flows
  const session = sessions.get(chatId);
  if (session && Date.now() - session.updatedAt < 30 * 60 * 1000) {
    if (session.mode === 'buy_nick' && text) {
      const nick = text.trim();
      if (!isValidNickname(nick)) {
        await sendText(
          chatId,
          `⚠️ Nikneym noto'g'ri. Faqat lotin harflari, raqamlar va <code>_</code> ishlatilsin (3–16 belgi).\nMasalan: <code>Steve_UZ</code>`
        );
        return;
      }
      const item = BOT_STORE_ITEMS.find((i) => i.id === session.selectedItemId);
      if (!item) {
        sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
        await sendStoreCategories(chatId, cfg);
        return;
      }
      sessions.set(chatId, {
        mode: 'buy_receipt',
        selectedItemId: item.id,
        nickname: nick,
        updatedAt: Date.now(),
      });
      await sendText(
        chatId,
        [
          `✅ Nik qabul qilindi: <code>${escapeHtml(nick)}</code>`,
          `📦 Mahsulot: <b>${escapeHtml(item.name)}</b>`,
          `💰 To'lov summasi: <b>${formatUZS(item.price)}</b>`,
          '',
          `2️⃣ Quyidagi kartaga to'lov qiling:`,
          `💳 Karta: <code>${escapeHtml(cfg.cardNumber)}</code>`,
          `👤 Egasi: <b>${escapeHtml(cfg.cardHolder)}</b>`,
          '',
          `3️⃣ To'lov chekining <b>rasmini (skrinshotini)</b> shu yerga yuboring.`,
          `<i>Bekor qilish: /cancel</i>`,
        ].join('\n'),
        {
          reply_markup: {
            inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'cancel' }]],
          },
        }
      );
      return;
    }

    if (session.mode === 'buy_receipt') {
      const largestPhoto = Array.isArray(msg.photo) && msg.photo.length > 0
        ? msg.photo[msg.photo.length - 1]
        : null;
      const photoFileId = largestPhoto?.file_id;
      const docFileId =
        msg.document?.mime_type?.startsWith('image/') ? msg.document.file_id : undefined;
      const fileId = photoFileId || docFileId;

      if (!fileId) {
        await sendText(
          chatId,
          `📸 Iltimos, to'lov chekining <b>rasmini (skrinshotini)</b> yuboring.\n<i>Bekor qilish: /cancel</i>`
        );
        return;
      }

      const item = BOT_STORE_ITEMS.find((i) => i.id === session.selectedItemId);
      const nick = session.nickname || 'Noma\'lum';
      sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });

      if (!item) {
        await sendStoreCategories(chatId, cfg);
        return;
      }

      const orderId = `TG-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      const order: PendingBotOrder = {
        orderId,
        buyerChatId: chatId,
        buyerName: fromName,
        buyerUsername: fromUsername,
        itemName: item.name,
        price: item.price,
        nickname: nick,
        status: 'pending',
        createdAt: Date.now(),
      };
      pendingOrders.set(orderId, order);

      const adminRecipients = getAllAdminRecipientIds(cfg);
      if (adminRecipients.length === 0) {
        await sendText(
          chatId,
          [
            `✅ Buyurtmangiz qabul qilindi: <b>#${orderId}</b>`,
            `⚠️ Hozircha adminlar botga /start bosishmagan. Iltimos, saytdagi do'kon orqali yoki <a href="${cfg.telegramChannelUrl}">rasmiy kanal</a> adminlariga murojaat qiling.`,
          ].join('\n'),
          { reply_markup: getMainReplyKeyboard(isSenderAdmin) }
        );
        return;
      }

      const caption = [
        `🧾 <b>Yangi chek #${orderId}</b> — ⏳ KUTILMOQDA`,
        `👤 Xaridor: <b>${escapeHtml(fromName)}</b>${fromUsername ? ` (@${escapeHtml(fromUsername)})` : ''}`,
        `🆔 Chat ID: <code>${chatId}</code>`,
        `🎮 Nik: <code>${escapeHtml(nick)}</code>`,
        `📦 Mahsulot: <b>${escapeHtml(item.name)}</b>`,
        `💰 Summa: <b>${formatUZS(item.price)}</b>`,
      ].join('\n');

      const adminMarkup = {
        inline_keyboard: [
          [
            { text: '✅ Tasdiqlash', callback_data: `ord_ok:${orderId}` },
            { text: '❌ Rad etish', callback_data: `ord_no:${orderId}` },
          ],
        ],
      };

      for (const adminId of adminRecipients) {
        const method = photoFileId ? 'sendPhoto' : 'sendDocument';
        const fileKey = photoFileId ? 'photo' : 'document';
        await callTelegramApi(method, {
          chat_id: adminId,
          [fileKey]: fileId,
          caption,
          parse_mode: 'HTML',
          reply_markup: adminMarkup,
        });
      }

      await sendText(
        chatId,
        [
          `✅ <b>Chekingiz adminlarga yuborildi! (#${orderId})</b>`,
          '',
          `🎮 Nik: <code>${escapeHtml(nick)}</code>`,
          `📦 Mahsulot: <b>${escapeHtml(item.name)}</b>`,
          `💰 Summa: <b>${formatUZS(item.price)}</b>`,
          '',
          `Admin tekshirishi bilanoq sizga shu botda xabar keladi. ⏳`,
        ].join('\n'),
        { reply_markup: getMainReplyKeyboard(isSenderAdmin) }
      );
      return;
    }

    if (session.mode === 'support') {
      const content = (text || msg.caption || '').trim().slice(0, 1500);
      const photoFileId =
        Array.isArray(msg.photo) && msg.photo.length > 0
          ? msg.photo[msg.photo.length - 1].file_id
          : undefined;

      if (!content && !photoFileId) {
        await sendText(chatId, 'Iltimos, xabar matnini yoki rasmni yuboring.');
        return;
      }

      sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });

      const header = [
        `🆘 <b>Yangi murojaat / shikoyat</b>`,
        `👤 Kimdan: <b>${escapeHtml(fromName)}</b>${fromUsername ? ` (@${escapeHtml(fromUsername)})` : ''}`,
        `🆔 Chat ID: <code>${chatId}</code>`,
        '',
        content ? escapeHtml(content) : '<i>(Faqat rasm yuborildi)</i>',
      ].join('\n');

      const adminRecipients = getAllAdminRecipientIds(cfg);
      for (const adminId of adminRecipients) {
        if (photoFileId) {
          await callTelegramApi('sendPhoto', {
            chat_id: adminId,
            photo: photoFileId,
            caption: header.slice(0, 1020),
            parse_mode: 'HTML',
          });
        } else {
          await sendText(adminId, header);
        }
      }

      await sendText(
        chatId,
        adminRecipients.length > 0
          ? '✅ Xabaringiz adminlarga yetkazildi. Tez orada javob berishadi!'
          : `✅ Xabaringiz qayd etildi. Tezkor aloqa uchun rasmiy kanalimizga yozing: <a href="${cfg.telegramChannelUrl}">@inferno_studio_uz</a>`,
        { reply_markup: getMainReplyKeyboard(isSenderAdmin) }
      );
      return;
    }

    if (session.mode === 'admin_broadcast') {
      if (!isSenderAdmin || !isPrivateChat) {
        sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
        return;
      }
      if (!text) {
        await sendText(chatId, 'Iltimos, matn ko\'rinishida xabar kiriting yoki /cancel bosing.');
        return;
      }
      sessions.set(chatId, { mode: 'idle', updatedAt: Date.now() });
      await executeBroadcast(chatId, text);
      return;
    }
  }

  // Fallback menu helper for unknown text
  await sendText(
    chatId,
    `Quyidagi tugmalardan birini tanlang yoki /start buyrug'ini bosing 👇`,
    { reply_markup: getHomeInlineKeyboard(cfg, isSenderAdmin) }
  );
}

export async function getTelegramBotStatus() {
  const cfg = getTelegramConfig();
  if (!cfg.token) {
    return {
      configured: false,
      adminCount: cfg.adminChatIds.size,
      subscribers: subscribers.size,
    };
  }
  const [me, wh] = await Promise.all([
    callTelegramApi<{ id: number; username?: string; first_name?: string }>('getMe'),
    callTelegramApi<{
      url?: string;
      pending_update_count?: number;
      last_error_message?: string;
    }>('getWebhookInfo'),
  ]);
  return {
    configured: true,
    ok: me.ok,
    botUsername: me.result?.username || null,
    botName: me.result?.first_name || null,
    webhookUrl: wh.result?.url || '',
    mode: pollingActive ? 'polling' : wh.result?.url ? 'webhook' : 'idle',
    pendingUpdates: wh.result?.pending_update_count ?? 0,
    lastWebhookError: wh.result?.last_error_message || null,
    adminCount: getAllAdminRecipientIds(cfg).length,
    adminUsernames: [...cfg.adminUsernames],
    subscribers: subscribers.size,
    defaultWebhookUrl: `${cfg.appUrl}/api/telegram/webhook`,
  };
}

export async function registerTelegramWebhook(customUrl?: string) {
  const cfg = getTelegramConfig();
  if (!cfg.token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN server sozlamalarida (Secrets) topilmadi.' };
  }
  const target = (customUrl || `${cfg.appUrl}/api/telegram/webhook`).trim();
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return { ok: false, error: 'Webhook URL noto\'g\'ri.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Telegram webhook faqat https:// manzilini qabul qiladi.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { ok: false, error: 'Ichki / lokal manzil webhook sifatida ruxsat etilmaydi.' };
  }

  const res = await callTelegramApi('setWebhook', {
    url: parsed.toString(),
    secret_token: cfg.webhookSecret,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
  });

  if (!res.ok) {
    return { ok: false, error: res.description || 'Webhook o\'rnatib bo\'lmadi.' };
  }

  await callTelegramApi('setMyCommands', {
    commands: [
      { command: 'start', description: 'Botni boshlash va menyu' },
      { command: 'status', description: 'Server holati va onlayn' },
      { command: 'store', description: 'Do\'kon va narxlar' },
      { command: 'cases', description: 'Caselar (ACE / LEGEND / DUKE)' },
      { command: 'youtube', description: 'YouTube videolar' },
      { command: 'ip', description: 'Server IP va sayt' },
      { command: 'support', description: 'Yordam / shikoyat' },
      { command: 'id', description: 'Telegram Chat ID olish' },
    ],
  });

  if (pollingActive) {
    pollingActive = false;
  }

  return { ok: true, webhookUrl: parsed.toString() };
}

let pollingActive = false;

export function stopTelegramPolling() {
  pollingActive = false;
}

export async function startTelegramPolling() {
  const cfg = getTelegramConfig();
  if (!cfg.token) {
    console.warn('[Telegram Bot] TELEGRAM_BOT_TOKEN not set — polling skipped.');
    return;
  }
  if (pollingActive) return;
  pollingActive = true;

  const me = await callTelegramApi<{ username?: string }>('getMe');
  if (!me.ok) {
    pollingActive = false;
    console.error('[Telegram Bot] getMe failed:', me.description);
    return;
  }

  await callTelegramApi('deleteWebhook', { drop_pending_updates: false });
  await callTelegramApi('setMyCommands', {
    commands: [
      { command: 'start', description: 'Botni boshlash va menyu' },
      { command: 'status', description: 'Server holati va onlayn' },
      { command: 'store', description: 'Do\'kon va narxlar' },
      { command: 'cases', description: 'Caselar (ACE / LEGEND / DUKE)' },
      { command: 'youtube', description: 'YouTube videolar' },
      { command: 'ip', description: 'Server IP va sayt' },
      { command: 'support', description: 'Yordam / shikoyat' },
      { command: 'id', description: 'Telegram Chat ID olish' },
    ],
  });

  console.log(`[Telegram Bot] @${me.result?.username || 'unknown'} polling online 24/7`);

  let offset = 0;
  let backoffMs = 1000;

  while (pollingActive) {
    try {
      const res = await callTelegramApi<TelegramUpdate[]>('getUpdates', {
        offset,
        timeout: 25,
        allowed_updates: ['message', 'callback_query'],
      });
      if (!res.ok) {
        console.warn('[Telegram Bot] getUpdates error:', res.description);
        await new Promise((r) => setTimeout(r, backoffMs));
        backoffMs = Math.min(backoffMs * 2, 15000);
        continue;
      }
      backoffMs = 1000;
      const updates = Array.isArray(res.result) ? res.result : [];
      for (const upd of updates) {
        if (typeof upd.update_id === 'number') {
          offset = Math.max(offset, upd.update_id + 1);
        }
        try {
          await handleTelegramWebhookUpdate(upd);
        } catch (err) {
          console.error('[Telegram Bot] update error:', err instanceof Error ? err.message : 'unknown');
        }
      }
    } catch (err) {
      console.error('[Telegram Bot] loop error:', err instanceof Error ? err.message : 'unknown');
      await new Promise((r) => setTimeout(r, backoffMs));
      backoffMs = Math.min(backoffMs * 2, 15000);
    }
  }
}
