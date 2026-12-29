import { useState } from 'react';
import { Copy, Check, ArrowRight, ShieldCheck, RefreshCw, Bot } from 'lucide-react';
import {
  ASSETS,
  formatNum,
  formatUZS,
  OFFICIAL_TELEGRAM_BOT_HANDLE,
  OFFICIAL_TELEGRAM_BOT_URL,
  STORE_CATALOG,
} from '../lib/catalog';
import { LiveMcStatus } from '../lib/mcStatus';
import { AppPage, CatalogItem, ServerSettings } from '../types';
import { PackageVisual } from './PackageVisual';
import { WinterBanner } from './WinterBanner';

interface HomeViewProps {
  settings: ServerSettings;
  liveStatus: LiveMcStatus | null;
  liveChecking: boolean;
  onRefreshLive: () => void;
  realStats: {
    totalUsers: number;
    totalShards: number;
    totalOrders: number;
    loading: boolean;
  };
  onNavigate: (page: AppPage) => void;
  onQuickBuy: (item: CatalogItem) => void;
  winterEventEnabled?: boolean;
}

export function HomeView({
  settings,
  liveStatus,
  liveChecking,
  onRefreshLive,
  realStats,
  onNavigate,
  onQuickBuy,
  winterEventEnabled = false,
}: HomeViewProps) {
  const [copied, setCopied] = useState(false);

  const serverAddress =
    settings.serverPort && settings.serverPort !== '25565'
      ? `${settings.serverIp}:${settings.serverPort}`
      : settings.serverIp;

  const copyIp = async () => {
    try {
      await navigator.clipboard.writeText(serverAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const featuredItems = [
    STORE_CATALOG.find((i) => i.id === 'rank_ace')!,
    STORE_CATALOG.find((i) => i.id === 'rank_ace_plus')!,
    STORE_CATALOG.find((i) => i.id === 'key_ametis')!,
  ];

  // Prefer live server ping when reachable; fall back gracefully to admin settings
  const isLiveOnline = liveStatus ? liveStatus.online : settings.serverStatus === 'online';
  const onlineCount = liveStatus?.online ? liveStatus.playersOnline : settings.onlinePlayers;
  const maxCount =
    liveStatus?.online && liveStatus.playersMax > 0
      ? liveStatus.playersMax
      : settings.maxPlayers;

  const statusLabel = liveStatus
    ? liveStatus.online
      ? 'Faol (Onlayn)'
      : 'Hozir oflayn'
    : settings.serverStatus === 'online'
    ? 'Faol (Onlayn)'
    : settings.serverStatus === 'maintenance'
    ? 'Texnik ishlar'
    : 'O\'chirilgan';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-12 sm:space-y-16">
      {winterEventEnabled && <WinterBanner />}

      {/* Unified Server Hero Banner */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-6 sm:p-9 lg:p-10 flex flex-col md:flex-row items-center md:items-center gap-6 sm:gap-8 lg:gap-10">
          {/* Left: Logo */}
          <div className="w-28 h-28 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-3xl overflow-hidden shrink-0 shadow-[0_20px_50px_rgba(245,158,11,0.28)] border-2 border-amber-400/45 bg-[#fbbf24]">
            <img
              src={ASSETS.logo}
              alt="INFERNO MC rasmiy logotipi"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Center: Server name & PREMIUM SURVIVAL > LAUNCHED */}
          <div className="flex-1 text-center md:text-left min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-none">
              {settings.serverName || 'INFERNO MC'}
            </h1>
            <p className="mt-3 text-xs sm:text-sm lg:text-base font-mono font-bold tracking-[0.18em] text-amber-300 uppercase">
              PREMIUM SURVIVAL &gt; LAUNCHED
            </p>
            <p className="mt-2 text-xs sm:text-sm text-white/60">
              Versiya {settings.serverVersion}
            </p>
          </div>

          {/* Right action buttons */}
          <div className="shrink-0 flex flex-col sm:flex-row md:flex-col gap-2.5 w-full sm:w-auto">
            <button
              onClick={() => onNavigate('store')}
              className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Do'konga o'tish</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href={OFFICIAL_TELEGRAM_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/35 text-sky-200 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Bot className="w-4 h-4 text-sky-300" />
              <span>{OFFICIAL_TELEGRAM_BOT_HANDLE}</span>
            </a>
          </div>
        </div>

        {/* Bottom strip: Online players · IP address · Server status */}
        <div className="border-t border-white/10 bg-black/25 px-6 sm:px-9 lg:px-10 py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 items-center">
          {/* Online players */}
          <div className="text-center sm:text-left">
            <p className="text-[11px] uppercase tracking-wider text-white/50 font-medium">
              Online o'yinchilar
            </p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-amber-300 tabular-nums">
              {!liveStatus && liveChecking ? (
                <span className="text-white/60 text-base">Yuklanmoqda...</span>
              ) : (
                <>
                  {formatNum(onlineCount)}{' '}
                  <span className="text-white/40 text-sm font-normal">/ {formatNum(maxCount)}</span>
                </>
              )}
            </p>
          </div>

          {/* IP address (click to copy) */}
          <div className="text-center">
            <p className="text-[11px] uppercase tracking-wider text-white/50 font-medium">
              IP manzili
            </p>
            <button
              type="button"
              onClick={copyIp}
              className="mt-1 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-white font-mono text-sm sm:text-base font-semibold transition-colors cursor-pointer"
              title="IP manzilini nusxalash"
            >
              <span>{serverAddress}</span>
              {copied ? (
                <Check className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-white/60 shrink-0" />
              )}
            </button>
            {copied && (
              <p className="mt-1 text-[11px] text-emerald-300">Nusxalandi!</p>
            )}
          </div>

          {/* Server status */}
          <div className="text-center sm:text-right">
            <p className="text-[11px] uppercase tracking-wider text-white/50 font-medium">
              Server holati
            </p>
            <div className="mt-1 inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full ${
                  isLiveOnline
                    ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]'
                    : 'bg-rose-400'
                }`}
              />
              <span
                className={`font-semibold text-sm sm:text-base ${
                  isLiveOnline ? 'text-emerald-300' : 'text-white'
                }`}
              >
                {statusLabel}
              </span>
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={liveChecking}
                className="p-1 rounded-md text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                title="Server holatini yangilash"
                aria-label="Server holatini yangilash"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${liveChecking ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Real Server Statistics Strip (full-width 4 columns) */}
      <section aria-label="Server statistikasi">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <div className="glass-panel-soft rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-white/55">Ro'yxatdan o'tgan o'yinchilar</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {realStats.loading ? '—' : formatNum(realStats.totalUsers)}
            </p>
          </div>
          <div className="glass-panel-soft rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-white/55">Onlayn o'yinchilar</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums">
              {formatNum(onlineCount)}
            </p>
          </div>
          <div className="glass-panel-soft rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-white/55">Tarqatilgan shardlar</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {realStats.loading ? '—' : formatNum(realStats.totalShards)}
            </p>
          </div>
          <div className="glass-panel-soft rounded-2xl p-5 sm:p-6">
            <p className="text-xs text-white/55">Tasdiqlangan xaridlar</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {realStats.loading ? '—' : formatNum(realStats.totalOrders)}
            </p>
          </div>
        </div>
      </section>

      {/* Featured Store Collection */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Mashhur takliflar
            </h2>
            <p className="mt-1.5 text-sm text-white/65">
              Har bir paket uchun alohida Minecraft uslubidagi rasmlar va rasmiy narxlar.
            </p>
          </div>
          <button
            onClick={() => onNavigate('store')}
            className="text-sm font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <span>Barcha tovarlar</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredItems.map((item) => (
            <div
              key={item.id}
              className="glass-panel glass-hover rounded-2xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-black/40 relative">
                <PackageVisual item={item} />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0b0c12]/90 via-transparent to-transparent pointer-events-none" />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <div>
                  <p className="text-xs text-white/55">{item.subtitle}</p>
                  <h3 className="mt-1 text-xl font-bold text-white">{item.name}</h3>
                  <ul className="mt-4 space-y-1.5 text-sm text-white/75">
                    {item.perks.slice(0, 4).map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <span className="text-amber-400 mt-1 text-[10px]">◆</span>
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                  <span className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                    {formatUZS(item.price)}
                  </span>
                  <button
                    onClick={() => onQuickBuy(item)}
                    className="px-4 py-2 rounded-lg bg-white/12 hover:bg-amber-500 hover:text-[#0b0c10] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sotib olish
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How Payment Works */}
      <section className="glass-panel rounded-2xl p-7 sm:p-9">
        <div className="flex items-center gap-3 mb-6">
          <ShieldCheck className="w-6 h-6 text-amber-400 shrink-0" />
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Xavfsiz to'lov va yetkazib berish
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 text-sm">
          <div>
            <p className="font-mono text-amber-300 font-semibold mb-1.5">01. Tovarni tanlang</p>
            <p className="text-white/70 leading-relaxed">
              Do'kondan kerakli rank, sandiq kalitlari yoki shard miqdorini savatchaga qo'shing
              va o'z Minecraft nickingizni tasdiqlang.
            </p>
          </div>
          <div>
            <p className="font-mono text-amber-300 font-semibold mb-1.5">02. Karta orqali to'lang</p>
            <p className="text-white/70 leading-relaxed">
              {settings.cardNumber} ({settings.cardHolder}) kartasiga summani o'tkazing va to'lov
              chekining rasmini buyurtma oynasiga yuklang.
            </p>
          </div>
          <div>
            <p className="font-mono text-amber-300 font-semibold mb-1.5">03. Admin tekshiruvi</p>
            <p className="text-white/70 leading-relaxed">
              Adminlar chekni tekshirib tasdiqlagach, rank, kalit yoki shardlar profilingizga
              va serverga beriladi.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
