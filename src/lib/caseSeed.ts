import { CaseTier } from '../types';

export interface SeedPromoEntry {
  tier: CaseTier;
  group: number;
  rewardAmount: number;
  rewardLabel: string;
  code: string;
}

export const GROUP_REWARD_MAP: Record<number, number> = {
  1: 100000,
  2: 150000,
  3: 200000,
  4: 250000,
  5: 300000,
  6: 400000,
  7: 500000,
  8: 650000,
  9: 800000,
  10: 1000000,
  11: 1200000,
  12: 1500000,
  13: 1800000,
  14: 2200000,
  15: 3000000,
};

export function formatRewardUsd(amount: number): string {
  return `$${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function formatRewardLabel(amount: number): string {
  return `${formatRewardUsd(amount)} o'yin puli`;
}

const RAW_GROUPS: { tier: CaseTier; group: number; rewardAmount: number; codes: string[] }[] = [
  // ACE Case (1–5 groups, $100,000 – $300,000)
  {
    tier: 'ace',
    group: 1,
    rewardAmount: 100000,
    codes: ['aXVI6m', 'jIx0V3', 'l3DUbF', 'IveWBf', 'FBKYtl', '54Owv3', 'mrHMOe', 'p6nzdC', 'FFnxaz', 'BX6UKe'],
  },
  {
    tier: 'ace',
    group: 2,
    rewardAmount: 150000,
    codes: ['CYmDZB', 'Y0CGVX', 'Nm6yEn', 'DnUA3x', 'j4MUVD', '7yfHvu', 'rzFDPF', 'VOBvUk', 'naiE92', 'ca0wYj'],
  },
  {
    tier: 'ace',
    group: 3,
    rewardAmount: 200000,
    codes: ['KYFF3i', 'VUUASs', 'LNHEYv', 'UU1LVK', 'rZRWDe', 'y6IWdO', 'vEifnF', 'ssJvcw', 'iyrIFm', 'UnqznJ'],
  },
  {
    tier: 'ace',
    group: 4,
    rewardAmount: 250000,
    codes: ['YBpsiA', 'v3tPpJ', 'nNZiFM', 'EzEfU7', '6rKw0g', 'tbgDfE', 'vLj4AA', 'JiIyvr', 'Rs4QgN', 'n2ozsI'],
  },
  {
    tier: 'ace',
    group: 5,
    rewardAmount: 300000,
    codes: ['qPhl51', 'hqbtUE', 't8zOh0', 'Bdgvie', 'lYG9qM', 'aLEgfL', '2mwUpA', 'FDaAMl', 'bphU6Q', '4jUBcd'],
  },

  // LEGEND Case (6–10 groups, $400,000 – $1,000,000)
  {
    tier: 'legend',
    group: 6,
    rewardAmount: 400000,
    codes: ['RU5KXE', '0TQQ9M', '9eytN8', 'S8AXdf', 'na2qih', 'JN9uZ7', '0s7P7D', 'IAhHds', 'qtIGGw', '5TrI8w'],
  },
  {
    tier: 'legend',
    group: 7,
    rewardAmount: 500000,
    codes: ['5zsyJ6', 'BFMKMH', 'nBM8S6', 'USInBU', '3ShbBT', 'kUNoN2', 'DhO8Jo', 'cOUIol', 'b8dbsp', '4bl69W'],
  },
  {
    tier: 'legend',
    group: 8,
    rewardAmount: 650000,
    codes: ['q3mWPN', 'fPxX74', '5pa7UZ', 'S1nzzC', 'hcKYQi', 'iVRLDb', '3EJpm2', 'aafbsP', 'JVVbcS', 'Y7QkNe'],
  },
  {
    tier: 'legend',
    group: 9,
    rewardAmount: 800000,
    codes: ['HXrLj9', 'VFxutT', 'qbagqJ', 'XJ6PzH', 'Wj22IS', 'BG8t9a', 'QIw7ks', 'tb5FIO', 'fuU9PI', 'tpPvWa'],
  },
  {
    tier: 'legend',
    group: 10,
    rewardAmount: 1000000,
    codes: ['the5Py', 'x71W5F', 'GlXegv', 'Q4CTHt', '760akt', 'jPtyMq', '3CYe44', 'abfaNl', 'konCMi', '8MMfF4'],
  },

  // DUKE Case (11–15 groups, $1,200,000 – $3,000,000)
  {
    tier: 'duke',
    group: 11,
    rewardAmount: 1200000,
    codes: ['UcHb6Y', 'Jgs3tP', '7Ivjh1', 'h4GRBm', '6EzmBm', 'MpOjG5', 'p60h4v', 'BogBxp', '4S84rs', 'iqTVV6'],
  },
  {
    tier: 'duke',
    group: 12,
    rewardAmount: 1500000,
    codes: ['NydK9E', '3h5zZS', 'Uog2JF', 'm1pAtu', 'zCiJyB', 'MC0SrK', 'zTuhfT', '0FmNta', 'R3jBO4', 'OptdqA'],
  },
  {
    tier: 'duke',
    group: 13,
    rewardAmount: 1800000,
    codes: ['WkrF0l', 'JorG7W', 'wWNjBA', 'SmBTpp', 'gHIcOJ', 'otLvne', '8lBaPC', '4ANBRr', 'di6LSr', 'tXNToP'],
  },
  {
    tier: 'duke',
    group: 14,
    rewardAmount: 2200000,
    codes: ['WSlJSf', 'uBiTnq', 'LucNch', 'PriMss', 'Y3J5E1', 'XK8tID', 'w6Y6m9', 'KfpSuq', '7o7bUz', 'OrhdwV'],
  },
  {
    tier: 'duke',
    group: 15,
    rewardAmount: 3000000,
    codes: ['BvIduf', 'fwMgVk', '5B4S0q', 'IkxWvk', '1IFrd1', 'Ksherw', 'tCwEG9', 'UihfNs', 'V9rNmp', 'F2HbW1'],
  },
];

export function buildShuffledTierPool(tier: CaseTier): SeedPromoEntry[] {
  const entries: SeedPromoEntry[] = [];
  for (const g of RAW_GROUPS) {
    if (g.tier !== tier) continue;
    const rewardLabel = formatRewardLabel(g.rewardAmount);
    for (const code of g.codes) {
      entries.push({
        tier: g.tier,
        group: g.group,
        rewardAmount: g.rewardAmount,
        rewardLabel,
        code,
      });
    }
  }
  // Fisher-Yates shuffle so slot indices are randomized before writing to Firestore
  for (let i = entries.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [entries[i], entries[j]] = [entries[j], entries[i]];
  }
  return entries;
}
