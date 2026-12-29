import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Webhook,
  Check,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface TelegramStatusResponse {
  configured: boolean;
  ok?: boolean;
  botUsername?: string | null;
  botName?: string | null;
  webhookUrl?: string;
  mode?: 'polling' | 'webhook' | 'idle';
  pendingUpdates?: number;
  lastWebhookError?: string | null;
  adminCount: number;
  adminUsernames?: string[];
  subscribers: number;
  defaultWebhookUrl?: string;
}

export function AdminTelegramTab() {
  const { user } = useAuth();
  const [status, setStatus] = useState<TelegramStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const [webhookInput, setWebhookInput] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/telegram/status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as TelegramStatusResponse & { error?: string };
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || 'Bot holatini yuklab bo\'lmadi.' });
        return;
      }
      setStatus(data);
      setWebhookInput((prev) => prev || data.webhookUrl || data.defaultWebhookUrl || '');
    } catch {
      setNotice({
        type: 'err',
        text: 'Server API bilan bog\'lanib bo\'lmadi (statik previewda API route ishlamaydi).',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSetWebhook = async () => {
    if (!user) return;
    setActivating(true);
    setNotice(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/telegram/set-webhook', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: webhookInput.trim() || undefined }),
      });
      const data = (await res.json()) as { ok?: boolean; webhookUrl?: string; error?: string };
      if (!res.ok || !data.ok) {
        setNotice({ type: 'err', text: data.error || 'Webhook o\'rnatib bo\'lmadi.' });
        return;
      }
      setNotice({ type: 'ok', text: `Webhook muvaffaqiyatli ulandi: ${data.webhookUrl}` });
      await loadStatus();
    } catch {
      setNotice({ type: 'err', text: 'Webhook ulashda tarmoq xatosi yuz berdi.' });
    } finally {
      setActivating(false);
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(id);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      setCopiedCmd(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">INFERNO MC Telegram Bot</h2>
              <p className="text-xs sm:text-sm text-white/60">
                Server holati, do&apos;kon, caselar, chek qabul qilish, YouTube va support xizmati
              </p>
            </div>
          </div>

          <button
            onClick={() => void loadStatus()}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-2 self-start sm:self-auto transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Yangilash</span>
          </button>
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-xl text-xs sm:text-sm border ${
              notice.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
            }`}
          >
            {notice.text}
          </div>
        )}

        {loading && !status ? (
          <div className="h-28 rounded-xl bg-white/5 animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-black/35 border border-white/10">
              <p className="text-xs text-white/55">Token holati</p>
              <p className="mt-1.5 text-sm font-bold flex items-center gap-2">
                {status?.configured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Serverda sozlangan</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300">Secrets ga qo&apos;shilmagan</span>
                  </>
                )}
              </p>
              {status?.botUsername && (
                <a
                  href={`https://t.me/${status.botUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200 font-mono"
                >
                  <span>@{status.botUsername}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="p-4 rounded-xl bg-black/35 border border-white/10">
              <p className="text-xs text-white/55">Ulangan adminlar</p>
              <p className="mt-1.5 text-2xl font-bold text-white tabular-nums">
                {status?.adminCount ?? 0}
              </p>
              <p className="mt-0.5 text-xs text-sky-300/90 font-mono truncate">
                {(status?.adminUsernames?.length
                  ? status.adminUsernames
                  : ['lenzy_dev', 'store_inferno']
                )
                  .map((u) => `@${u}`)
                  .join(', ')}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-black/35 border border-white/10">
              <p className="text-xs text-white/55">Ishlash rejimi</p>
              <p className="mt-1.5 text-sm font-bold text-white truncate">
                {status?.mode === 'polling'
                  ? '🟢 Polling (jonli ishlayapti)'
                  : status?.mode === 'webhook'
                    ? '🟢 Webhook (ulangan)'
                    : 'Kutilmoqda (token yo\'q)'}
              </p>
              <p className="mt-0.5 text-xs text-white/50 tabular-nums">
                Navbatda: {status?.pendingUpdates ?? 0} ta xabar
              </p>
            </div>
          </div>
        )}

        {!loading && status && !status.configured && (
          <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs sm:text-sm text-amber-100 space-y-2">
            <p className="font-bold text-amber-200">
              Bot ishga tushishi uchun bitta qadam qoldi:
            </p>
            <p>
              AI Studio da <strong>Settings → Secrets</strong> bo&apos;limini oching va{' '}
              <code className="px-1.5 py-0.5 rounded bg-black/40 text-amber-200">
                TELEGRAM_BOT_TOKEN
              </code>{' '}
              kalitini qo&apos;shib saqlang. Saqlashingiz bilan bot{' '}
              <strong>avtomatik ravishda</strong> javob berishni boshlaydi!
            </p>
            <p className="text-amber-100/80">
              Chek va shikoyatlarni Telegramda qabul qilish uchun botga <code>/id</code> yozib,
              chiqqan raqamni <code>TELEGRAM_ADMIN_CHAT_IDS</code> ga qo&apos;shing.
            </p>
          </div>
        )}

        {status?.lastWebhookError && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100">
            So&apos;nggi webhook xatosi: {status.lastWebhookError}
          </div>
        )}

        {status?.configured && (
          <div className="pt-4 border-t border-white/10 space-y-3">
            <label className="block text-xs font-semibold text-white/80">
              Webhook URL (https://...)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                value={webhookInput}
                onChange={(e) => setWebhookInput(e.target.value)}
                placeholder="https://sizning-domeningiz/api/telegram/webhook"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 text-sm text-white font-mono placeholder:text-white/35 focus:outline-none focus:border-amber-400/60"
              />
              <button
                onClick={() => void handleSetWebhook()}
                disabled={activating}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Webhook className="w-4 h-4" />
                <span>{activating ? 'Ulanmoqda...' : 'Webhookni ulash'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Security & 24/7 Setup Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white">Xavfsizlik himoyalari</h3>
          </div>
          <ul className="space-y-2.5 text-xs sm:text-sm text-white/75">
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              <span>Bot tokeni kod ichida yozilmaydi — faqat serverdagi <code>Secrets</code> ichida saqlanadi.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              <span>Har bir webhook so&apos;rovi <code>X-Telegram-Bot-Api-Secret-Token</code> orqali tekshiriladi.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              <span>Chekni tasdiqlash, <code>/admin</code> va <code>/broadcast</code> faqat ruxsat berilgan admin Telegram IDlariga ochiq.</span>
            </li>
            <li className="flex gap-2">
              <span className="text-emerald-400">•</span>
              <span>Spamga qarshi daqiqalik cheklov va HTML tozalash faol.</span>
            </li>
          </ul>
        </div>

        <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-white">24/7 onlayn ishga tushirish</h3>
          <ol className="space-y-2.5 text-xs sm:text-sm text-white/75 list-decimal list-inside">
            <li>
              <strong>Secrets</strong> bo&apos;limiga <code className="text-amber-300">TELEGRAM_BOT_TOKEN</code> va{' '}
              <code className="text-amber-300">TELEGRAM_ADMIN_CHAT_IDS</code> ni qo&apos;shing.
            </li>
            <li>
              Botga kirib <code>/id</code> yozing va chiqqan raqamni <code>TELEGRAM_ADMIN_CHAT_IDS</code> ga kiriting.
            </li>
            <li>
              24/7 uzluksiz ishlashi uchun loyihani doimiy ishlaydigan serverda (Railway, Render yoki VPS) quyidagi buyruq bilan ishga tushiring:
            </li>
          </ol>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/12">
            <code className="text-xs font-mono text-amber-200 truncate">npm run bot</code>
            <button
              onClick={() => void handleCopy('npm run bot', 'bot_cmd')}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
              aria-label="Buyruqni nusxalash"
            >
              {copiedCmd === 'bot_cmd' ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          <p className="text-xs text-white/50">
            Qo&apos;shimcha env: <code>TELEGRAM_MODE=polling</code> (alohida 24/7 worker uchun) yoki{' '}
            <code>TELEGRAM_MODE=webhook</code> (sayt serveri bilan birga).
          </p>
        </div>
      </div>
    </section>
  );
}
