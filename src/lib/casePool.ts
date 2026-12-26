import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { CaseTier } from '../types';

const TIERS: CaseTier[] = ['ace', 'legend', 'duke'];
let seedInFlight: Promise<boolean> | null = null;

/**
 * Automatically ensures all 3 case tiers (150 unique single-use promo codes)
 * exist in Firestore (`case_meta` + `case_promos`). Safe to call repeatedly:
 * skips any tier that already exists so live claimed progress is never reset.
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

    if (missingTiers.length === 0) {
      return false;
    }

    const { buildShuffledTierPool } = await import('./caseSeed');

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

    return true;
  };

  if (forceReset) {
    return run();
  }

  seedInFlight = run().finally(() => {
    seedInFlight = null;
  });
  return seedInFlight;
}
