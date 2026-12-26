import { useEffect, useState } from 'react';
import { Check, Clock, Copy, Gift, Ticket } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CASE_TIERS, formatNum } from '../lib/catalog';
import { CaseTier, PlayerProfile, UserPromoDoc } from '../types';
import { CaseSpinModal } from './CaseSpinModal';

interface CasesAndPromosSectionProps {
  userId: string;
  profile: PlayerProfile | null;
  onGoToStore: () => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Muddati tugagan';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hours).padStart(2, '0')}s ${String(mins).padStart(2, '0')}d ${String(secs).padStart(2, '0')}son`;
}

const ORDERED_TIERS: CaseTier[] = ['ace', 'legend', 'duke'];

export function CasesAndPromosSection({
  userId,
  profile,
  onGoToStore,
}: CasesAndPromosSectionProps) {
  const [promos, setPromos] = useState<UserPromoDoc[]>([]);
  const [promosLoading, setPromosLoading] = useState(true);
  const [spinTier, setSpinTier] = useState<CaseTier | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!userId) return;
    setPromosLoading(true);
    const q = query(
      collection(db, 'user_promos'),
      where('userId', '==', userId),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserPromoDoc)
          .sort((a, b) => (b.expiresAtMs || 0) - (a.expiresAtMs || 0));
        setPromos(list);
        setPromosLoading(false);
      },
      (err) => {
        console.warn('user_promos listener warning:', err);
        setPromosLoading(false);
      }
    );
    return unsub;
  }, [userId]);

  // Automatically hide expired promo codes after 24 hours
  const activePromos = promos.filter((p) => (p.expiresAtMs || 0) > nowMs);

  const handleCopy = async (promo: UserPromoDoc) => {
    try {
      await navigator.clipboard.writeText(`/promo ${promo.code}`);
      setCopiedId(promo.promoId);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const totalCases =
    (profile?.casesAce || 0) + (profile?.casesLegend || 0) + (profile?.casesDuke || 0);

  return (
    <div className="space-y-6">
      {/* CASELAR section */}
      <section className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Gift className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-white">Caselar</h2>
              <p className="text-xs text-white/60">
                Xarid qilgan caselaringizni shu yerda spin orqali ochib, bir martalik promo kod oling.
              </p>
            </div>
          </div>

          <span className="font-mono text-xs text-amber-200 self-start sm:self-auto">
            Jami: {formatNum(totalCases)} dona
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ORDERED_TIERS.map((tier) => {
            const meta = CASE_TIERS[tier];
            const count = Number(profile?.[meta.field] || 0);
            return (
              <div
                key={tier}
                className="rounded-2xl overflow-hidden border border-white/12 bg-black/35 flex flex-col"
              >
                <div className="aspect-[16/10] w-full relative overflow-hidden bg-black/50">
                  <img
                    src={meta.image}
                    alt={meta.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-white drop-shadow">{meta.name}</p>
                      <p className="text-[11px] text-white/75 font-mono">{meta.rangeLabel}</p>
                    </div>
                    <span
                      className="font-mono text-lg font-extrabold px-2.5 py-0.5 rounded-lg bg-black/65 border border-white/15 tabular-nums"
                      style={{ color: meta.accent }}
                    >
                      ×{count}
                    </span>
                  </div>
                </div>

                <div className="p-4 mt-auto">
                  {count > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSpinTier(tier)}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Ochish</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onGoToStore}
                      className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Do'kondan olish
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* PROMOCODELAR section (24-hour auto-expiry) */}
      <section className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Ticket className="w-5 h-5 text-emerald-300 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-white">Promocodelar</h2>
              <p className="text-xs text-white/60">
                Serverga kirib <span className="font-mono text-amber-200">/promo [kod]</span>{' '}
                kiriting. Har bir kod faqat 1 marta ishlaydi va 24 soatdan keyin o'chadi.
              </p>
            </div>
          </div>

          <span className="font-mono text-xs text-emerald-300 self-start sm:self-auto">
            Faol: {activePromos.length} ta
          </span>
        </div>

        {promosLoading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-16 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : activePromos.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-black/25 border border-white/8 text-sm text-white/60">
            Hozircha faol promocodingiz yo'q. Caseni ochib bir martalik sovg'a kodini yutib oling!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activePromos.map((promo) => {
              const tierMeta = CASE_TIERS[promo.tier] || CASE_TIERS.ace;
              const remainingMs = (promo.expiresAtMs || 0) - nowMs;
              const isCopied = copiedId === promo.promoId;
              return (
                <div
                  key={promo.promoId}
                  className="rounded-xl p-4 bg-black/40 border border-white/12 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className="text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: tierMeta.accent }}
                      >
                        {promo.caseName}
                      </p>
                      <p className="mt-1 font-mono text-lg font-extrabold text-amber-300 tracking-wider select-all">
                        /promo {promo.code}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-white/85">
                        Sovg'a: {promo.rewardLabel}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopy(promo)}
                      className="px-3 py-2 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-[#0b0c10] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Nusxalandi</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Nusxa</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-2.5 border-t border-white/8 flex items-center justify-between text-[11px] text-white/55">
                    <span className="inline-flex items-center gap-1.5 text-emerald-300/90 font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      {formatRemaining(remainingMs)} qoldi
                    </span>
                    <span>1 martalik</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CaseSpinModal
        tier={spinTier}
        userId={userId}
        onClose={() => setSpinTier(null)}
      />
    </div>
  );
}
