import { useEffect, useState } from 'react';
import { Gift, RefreshCw, Database, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CASE_TIERS } from '../lib/catalog';
import { CaseMetaDoc, CaseTier, UserPromoDoc } from '../types';

const TIERS: CaseTier[] = ['ace', 'legend', 'duke'];

export function AdminCasesTab() {
  const [metas, setMetas] = useState<Partial<Record<CaseTier, CaseMetaDoc>>>({});
  const [claimedPromos, setClaimedPromos] = useState<UserPromoDoc[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubMeta = onSnapshot(
      collection(db, 'case_meta'),
      (snap) => {
        const next: Partial<Record<CaseTier, CaseMetaDoc>> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as CaseMetaDoc;
          next[data.tier] = data;
        });
        setMetas(next);
      },
      (err) => console.warn('case_meta listener warning:', err)
    );

    const unsubPromos = onSnapshot(
      query(collection(db, 'user_promos'), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserPromoDoc)
          .sort((a, b) => (b.expiresAtMs || 0) - (a.expiresAtMs || 0));
        setClaimedPromos(list);
      },
      (err) => console.warn('admin user_promos warning:', err)
    );

    return () => {
      unsubMeta();
      unsubPromos();
    };
  }, []);

  const totalSeeded = TIERS.reduce((sum, t) => sum + (metas[t]?.total || 0), 0);
  const totalUsed = TIERS.reduce((sum, t) => sum + (metas[t]?.nextIndex || 0), 0);
  const allMissing = totalSeeded === 0;

  const handleSeedAll = async (forceReset = false) => {
    setSeeding(true);
    setStatus(null);
    try {
      const { buildShuffledTierPool } = await import('../lib/caseSeed');

      // Check existing meta so we don't accidentally reset an active pool
      const existingMeta = await getDocs(collection(db, 'case_meta'));
      if (!forceReset && existingMeta.size >= 3) {
        setStatus({
          type: 'ok',
          text: '150 ta promocode bazada allaqachon yuklangan!',
        });
        setSeeding(false);
        return;
      }

      for (const tier of TIERS) {
        const pool = buildShuffledTierPool(tier);
        const batch = writeBatch(db);
        pool.forEach((entry, idx) => {
          const slotId = `${tier}_${idx}`;
          batch.set(doc(db, 'case_promos', slotId), {
            slotId,
            tier: entry.tier,
            group: entry.group,
            rewardAmount: entry.rewardAmount,
            rewardLabel: entry.rewardLabel,
            code: entry.code,
            status: 'available',
            claimedBy: '',
            claimedAt: null,
            expiresAtMs: 0,
          });
        });
        batch.set(doc(db, 'case_meta', tier), {
          tier,
          nextIndex: 0,
          total: pool.length,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }

      setStatus({
        type: 'ok',
        text: '150 ta promocode (50 ACE, 50 LEGEND, 50 DUKE) tasodifiy aralashtirilgan holda bazaga yuklandi!',
      });
    } catch (err) {
      setStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Promocodelarni yuklashda xatolik yuz berdi.',
      });
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-xl font-bold text-white">Promocode bazasi (150 ta)</h2>
              <p className="text-xs text-white/60 mt-0.5">
                Har bir promocode faqat 1 marta ishlatiladi. Caseni sotib olgan o'yinchi Kabinetda
                spin qilganda tasodifiy 1 ta kod ajratiladi.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedAll(false)}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {seeding ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <>
                <Gift className="w-3.5 h-3.5" />
                <span>{allMissing ? '150 ta kodni bazaga yuklash' : 'Baza holatini tekshirish'}</span>
              </>
            )}
          </button>
        </div>

        {status && (
          <div
            className={`p-3.5 rounded-xl text-xs sm:text-sm border flex items-start gap-2.5 ${
              status.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
            }`}
          >
            {status.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            )}
            <span>{status.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TIERS.map((tier) => {
            const meta = CASE_TIERS[tier];
            const m = metas[tier];
            const total = m?.total || 0;
            const used = m?.nextIndex || 0;
            const remaining = Math.max(0, total - used);
            return (
              <div
                key={tier}
                className="rounded-xl p-4 bg-black/35 border border-white/12 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-white">{meta.name}</p>
                  <span
                    className="font-mono text-xs font-bold"
                    style={{ color: meta.accent }}
                  >
                    {meta.rangeLabel}
                  </span>
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-xs text-white/55">Qolgan kodlar</span>
                  <span className="font-mono text-2xl font-extrabold text-white tabular-nums">
                    {total === 0 ? '—' : `${remaining} / ${total}`}
                  </span>
                </div>
                <p className="text-[11px] text-white/50">Ishlatilgan: {used} ta</p>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-white/45">
          Jami bazada: {totalSeeded} ta kod · Ishlatilgan: {totalUsed} ta. Oddiy foydalanuvchilar
          boshqa kodlarni ko'ra olmaydi — faqat o'zi yutgan 1 ta kodni ko'radi.
        </p>
      </div>

      {/* Claimed promo history for admins */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-white/10">
          <h3 className="text-lg font-bold text-white">
            Ochilgan caselar va berilgan promocodelar ({claimedPromos.length})
          </h3>
        </div>
        {claimedPromos.length === 0 ? (
          <div className="p-8 text-center text-sm text-white/55">
            Hali hech kim case ochmagan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-black/35 text-white/55 uppercase text-[11px]">
                <tr>
                  <th className="px-5 py-3">Case</th>
                  <th className="px-5 py-3">Promocode</th>
                  <th className="px-5 py-3">Sovg'a</th>
                  <th className="px-5 py-3">UID</th>
                  <th className="px-5 py-3">Holat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {claimedPromos.map((p) => {
                  const expired = (p.expiresAtMs || 0) <= Date.now();
                  return (
                    <tr key={p.promoId} className="hover:bg-white/[0.03]">
                      <td className="px-5 py-3 font-semibold text-white">{p.caseName}</td>
                      <td className="px-5 py-3 font-mono font-bold text-amber-300">{p.code}</td>
                      <td className="px-5 py-3 text-white/85">{p.rewardLabel}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-white/50">
                        {p.userId.slice(0, 10)}…
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`text-xs font-semibold ${
                            expired ? 'text-white/45' : 'text-emerald-300'
                          }`}
                        >
                          {expired ? '24 soat o\'tgan' : 'Faol'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
