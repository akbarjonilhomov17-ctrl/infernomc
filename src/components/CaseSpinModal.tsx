import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Gift, Lock, Sparkles, X, AlertCircle } from 'lucide-react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CASE_TIERS } from '../lib/catalog';
import { ensureCasePoolSeeded } from '../lib/casePool';
import { useAuth } from '../contexts/AuthContext';
import { CaseMetaDoc, CaseTier, PlayerProfile, UserPromoDoc } from '../types';

interface CaseSpinModalProps {
  tier: CaseTier | null;
  userId: string;
  onClose: () => void;
}

const CARD_WIDTH = 132;
const CARD_GAP = 12;
const STEP_PX = CARD_WIDTH + CARD_GAP;
const REEL_LENGTH = 38;
const WINNER_INDEX = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function formatUsd(amount: number): string {
  return `$${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function CaseSpinModal({ tier, userId, onClose }: CaseSpinModalProps) {
  const { isAdmin, isAdminEligible } = useAuth();
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'won' | 'error'>('ready');
  const [wonPromo, setWonPromo] = useState<UserPromoDoc | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [reelItems, setReelItems] = useState<string[]>([]);
  const [translateX, setTranslateX] = useState(0);
  const [animating, setAnimating] = useState(false);
  const timerRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const meta = tier ? CASE_TIERS[tier] : null;

  const idleReel = useMemo(() => {
    if (!meta) return [];
    const arr: string[] = [];
    for (let i = 0; i < REEL_LENGTH; i++) {
      arr.push(meta.rewards[i % meta.rewards.length]);
    }
    return arr;
  }, [meta]);

  useEffect(() => {
    if (!tier || !meta) return;
    setPhase('ready');
    setWonPromo(null);
    setErrorMsg(null);
    setCopiedCmd(false);
    setAnimating(false);
    setTranslateX(0);
    setReelItems(idleReel);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [tier, meta, idleReel]);

  if (!tier || !meta) return null;

  const handleOpenCase = async () => {
    if (phase === 'spinning') return;
    setErrorMsg(null);
    setPhase('spinning');
    setAnimating(false);
    setTranslateX(0);

    try {
      // Auto-initialize the 150-code pool if an admin opens before initial seed ran
      if (isAdmin || isAdminEligible) {
        await ensureCasePoolSeeded(false);
      }

      const result = await runTransaction(db, async (tx) => {
        const profRef = doc(db, 'profiles', userId);
        const metaRef = doc(db, 'case_meta', tier);

        const profSnap = await tx.get(profRef);
        if (!profSnap.exists()) {
          throw new Error('Profil topilmadi.');
        }
        const profData = profSnap.data() as PlayerProfile;
        const currentCount = Number(profData[meta.field] || 0);
        if (currentCount < 1) {
          throw new Error(`Sizda ${meta.name} mavjud emas.`);
        }

        const metaSnap = await tx.get(metaRef);
        if (!metaSnap.exists()) {
          throw new Error('Promocodelar bazasi hali tayyor emas. Admin bilan bog\'laning.');
        }
        const caseMeta = metaSnap.data() as CaseMetaDoc;
        if (caseMeta.nextIndex >= caseMeta.total) {
          throw new Error(`${meta.name} promocodelari tugagan.`);
        }

        const slotId = `${tier}_${caseMeta.nextIndex}`;
        const slotRef = doc(db, 'case_promos', slotId);
        const slotSnap = await tx.get(slotRef);
        if (!slotSnap.exists()) {
          throw new Error('Case sloti topilmadi. Admin bazani yangilashi kerak.');
        }
        const slotData = slotSnap.data() as {
          slotId: string;
          tier: CaseTier;
          group: number;
          rewardAmount: number;
          rewardLabel: string;
          code: string;
          status: string;
        };
        if (slotData.status !== 'available') {
          throw new Error('Bu slot band bo\'lib qolgan. Qaytadan urinib ko\'ring.');
        }

        const expiresAtMs = Date.now() + DAY_MS;

        tx.update(profRef, {
          [meta.field]: currentCount - 1,
          updatedAt: serverTimestamp(),
        });
        tx.update(metaRef, {
          tier: caseMeta.tier,
          total: caseMeta.total,
          nextIndex: caseMeta.nextIndex + 1,
          updatedAt: serverTimestamp(),
        });
        tx.update(slotRef, {
          slotId: slotData.slotId,
          tier: slotData.tier,
          group: slotData.group,
          rewardAmount: slotData.rewardAmount,
          rewardLabel: slotData.rewardLabel,
          code: slotData.code,
          status: 'claimed',
          claimedBy: userId,
          claimedAt: serverTimestamp(),
          expiresAtMs,
        });

        const promoDoc: UserPromoDoc = {
          promoId: slotId,
          userId,
          tier,
          caseName: meta.name,
          code: slotData.code,
          rewardAmount: slotData.rewardAmount,
          rewardLabel: slotData.rewardLabel,
          expiresAtMs,
        };
        tx.set(doc(db, 'user_promos', slotId), {
          ...promoDoc,
          claimedAt: serverTimestamp(),
        });

        return promoDoc;
      });

      // Build mystery reward-only reel (NO other promo codes are ever shown!)
      const nextReel: string[] = [];
      for (let i = 0; i < REEL_LENGTH; i++) {
        if (i === WINNER_INDEX) {
          nextReel.push(formatUsd(result.rewardAmount));
        } else {
          nextReel.push(meta.rewards[Math.floor(Math.random() * meta.rewards.length)]);
        }
      }
      setReelItems(nextReel);
      setWonPromo(result);

      const viewportWidth = viewportRef.current?.clientWidth || 520;
      const centerOffset = viewportWidth / 2 - CARD_WIDTH / 2;
      const jitter = Math.round((Math.random() - 0.5) * 44);
      const targetX = -(WINNER_INDEX * STEP_PX - centerOffset + jitter);

      // Start smooth spin on next animation frame
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setAnimating(true);
          setTranslateX(targetX);
        });
      });

      timerRef.current = window.setTimeout(() => {
        setPhase('won');
      }, 4700);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Caseni ochishda xatolik yuz berdi.');
      setPhase('error');
    }
  };

  const handleCopyCommand = async () => {
    if (!wonPromo) return;
    try {
      await navigator.clipboard.writeText(`/promo ${wonPromo.code}`);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      setCopiedCmd(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.name} ochish`}
      onClick={phase === 'spinning' ? undefined : onClose}
    >
      <div
        className="glass-panel w-full max-w-2xl rounded-2xl p-6 sm:p-8 relative space-y-6 overflow-hidden border"
        style={{ borderColor: `${meta.accent}55` }}
        onClick={(e) => e.stopPropagation()}
      >
        {phase !== 'spinning' && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-4 pr-8">
          <img
            src={meta.image}
            alt={meta.name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-white/20 shrink-0"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: meta.accent }}>
              Sirli Promo Case
            </p>
            <h2 className="text-2xl font-extrabold text-white">{meta.name}</h2>
            <p className="text-xs text-white/65">
              Mumkin bo'lgan mukofotlar: {meta.rangeLabel}
            </p>
          </div>
        </div>

        {/* Mystery Reward Roulette Reel (NEVER shows other promo codes!) */}
        <div
          ref={viewportRef}
          className="relative w-full h-36 rounded-2xl bg-black/65 border border-white/15 overflow-hidden select-none"
        >
          {/* Center golden needle */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] z-20 pointer-events-none"
            style={{
              backgroundColor: '#fbbf24',
              boxShadow: '0 0 18px rgba(251,191,36,0.9)',
            }}
          />
          <div
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[10px] border-l-transparent border-r-transparent border-t-amber-400 z-20 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-r-[8px] border-b-[10px] border-l-transparent border-r-transparent border-b-amber-400 z-20 pointer-events-none"
          />

          {/* Side fade vignettes */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-black/85 to-transparent z-10 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-black/85 to-transparent z-10 pointer-events-none"
          />

          <div
            className="flex items-center h-full px-0"
            style={{
              gap: `${CARD_GAP}px`,
              transform: `translate3d(${translateX}px, 0, 0)`,
              transition: animating
                ? 'transform 4.6s cubic-bezier(0.12, 0.85, 0.14, 1)'
                : 'none',
            }}
          >
            {reelItems.map((label, idx) => {
              const isWinnerCard = phase === 'won' && idx === WINNER_INDEX;
              return (
                <div
                  key={`${idx}-${label}`}
                  style={{
                    width: `${CARD_WIDTH}px`,
                    minWidth: `${CARD_WIDTH}px`,
                    borderColor: isWinnerCard ? '#fbbf24' : `${meta.accent}45`,
                  }}
                  className={`h-24 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-colors ${
                    isWinnerCard
                      ? 'bg-amber-500/25 shadow-[0_0_24px_rgba(251,191,36,0.4)]'
                      : 'bg-white/[0.06]'
                  }`}
                >
                  {isWinnerCard ? (
                    <Sparkles className="w-5 h-5 text-amber-300" />
                  ) : (
                    <Lock className="w-4 h-4 text-white/45" />
                  )}
                  <span className="font-mono text-base font-extrabold text-white tabular-nums">
                    {label}
                  </span>
                  <span className="text-[10px] text-white/50">Promo kod</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Phase states */}
        {phase === 'ready' && (
          <div className="space-y-4 text-center">
            <p className="text-xs sm:text-sm text-white/70">
              Spin paytida boshqa promocodelar ko'rinmaydi — faqat sizga tushgan yutuq va
              sizning yagona promocodingiz ochiladi.
            </p>
            <button
              type="button"
              onClick={() => void handleOpenCase()}
              className="px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-extrabold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4" />
              <span>Aylantirish va ochish</span>
            </button>
          </div>
        )}

        {phase === 'spinning' && (
          <p className="text-center text-sm font-semibold text-amber-200 animate-pulse">
            Sovg'a aniqlanmoqda...
          </p>
        )}

        {phase === 'won' && wonPromo && (
          <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/35 p-5 sm:p-6 space-y-4 text-center">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Sparkles className="w-4 h-4" />
              <span>Tabriklaymiz! Siz yutdingiz</span>
            </div>
            <p className="text-3xl font-extrabold text-white font-mono tabular-nums">
              {formatUsd(wonPromo.rewardAmount)}
            </p>
            <p className="text-xs text-white/70">{wonPromo.rewardLabel}</p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <div className="px-5 py-3 rounded-xl bg-black/60 border border-amber-400/45 font-mono text-lg font-extrabold text-amber-300 tracking-wider select-all">
                /promo {wonPromo.code}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCommand()}
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Nusxalandi!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Nusxalash</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-white/60">
              Ushbu promocode <strong>Kabinet → Promocodelar</strong> bo'limida 24 soat
              saqlanadi. Serverga kirib yuqoridagi buyruqni yozing!
            </p>

            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              Yopish
            </button>
          </div>
        )}

        {phase === 'error' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs sm:text-sm text-rose-100 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                Yopish
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
