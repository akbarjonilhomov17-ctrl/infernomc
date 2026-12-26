import { collection, doc, getDoc, getDocs, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { CaseTier } from '../types';

const TIERS: CaseTier[] = ['ace', 'legend', 'duke'];
const REWARDS_SYNC_KEY = 'inferno_case_rewards_v2';
let seedInFlight: Promise<boolean> | null = null;

/**
 * Automatically ensures all 3 case tiers (150 unique single-use promo codes)
 * exist in Firestore (`case_meta` + `case_promos`), AND safely updates reward
 * amounts/labels on existing AVAILABLE slots to the latest v2 amounts without
 * touching any already-claimed promo codes.
 */
export async function ensureCasePoolSeeded(forceReset = false): Promise<boolean> {
  if (seedInFlight && !forceReset) {
    return seedInFlight;
  }

  const run = async (): Promise<boolean> => {
    const missingTiers: CaseTier[] = [];
    for (const tier of TIERS) {
      if (forceReset) {
        missingTiers.push(tier);
        continue;
      }
      try {
        const snap = await getDoc(doc(db, 'case_meta', tier));
        if (!snap.exists()) {
          missingTiers.push(tier);
        }
      } catch {
        missingTiers.push(tier);
      }
    }

    const { buildShuffledTierPool, GROUP_REWARD_MAP, formatRewardLabel } = await import(
      './caseSeed'
    );

    if (missingTiers.length > 0) {
      for (const tier of missingTiers) {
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
    }

    // Safely migrate reward amounts on already-seeded AVAILABLE slots (never touches claimed codes)
    let alreadySynced = false;
    try {
      alreadySynced = !forceReset && window.localStorage.getItem(REWARDS_SYNC_KEY) === '1';
    } catch {
      alreadySynced = false;
    }

    if (!alreadySynced) {
      try {
        const snap = await getDocs(collection(db, 'case_promos'));
        const updates: Array<{ ref: ReturnType<typeof doc>; rewardAmount: number; rewardLabel: string }> = [];
        snap.docs.forEach((d) => {
          const data = d.data() as { status?: string; group?: number; rewardAmount?: number };
          if (data.status !== 'available' || typeof data.group !== 'number') return;
          const nextAmount = GROUP_REWARD_MAP[data.group];
          if (!nextAmount || data.rewardAmount === nextAmount) return;
          updates.push({
            ref: d.ref,
            rewardAmount: nextAmount,
            rewardLabel: formatRewardLabel(nextAmount),
          });
        });
        for (let i = 0; i < updates.length; i += 400) {
          const batch = writeBatch(db);
          updates.slice(i, i + 400).forEach((u) => {
            batch.update(u.ref, {
              rewardAmount: u.rewardAmount,
              rewardLabel: u.rewardLabel,
            });
          });
          await batch.commit();
        }
        try {
          window.localStorage.setItem(REWARDS_SYNC_KEY, '1');
        } catch {
          // ignore
        }
      } catch {
        // Non-admin verified or transient error: leave for verified admin pass
      }
    }

    return missingTiers.length > 0;
  };

  if (forceReset) {
    return run();
  }

  seedInFlight = run().finally(() => {
    seedInFlight = null;
  });
  return seedInFlight;
}
