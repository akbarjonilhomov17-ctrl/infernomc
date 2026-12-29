import { BgPreset, CaseTier, CatalogItem, ServerSettings } from '../types';

export const ASSETS = {
  logo: '/assets/aistudio/image_949f3f09.png',
  bannerLogo: '/assets/aistudio/image_42acbc49.png',
  bgNetherite: '/src/assets/images/bg_netherite_mc_1798132134693.jpg',
  bgDiamond: '/src/assets/images/bg_diamond_mc_1798132134283.jpg',
  bgEmerald: '/src/assets/images/bg_emerald_mc_1798132136119.jpg',
  bgGold: '/src/assets/images/bg_gold_mc_1798132136100.jpg',
  bgWinter: '/src/assets/images/bg_winter_santa_mc_1798299735461.jpg',
  aceCrest: '/src/assets/images/rank_ace_crest_1798130235440.jpg',
  acePlusCrest: '/src/assets/images/rank_ace_plus_crest_1798130235557.jpg',
  keyGold: '/src/assets/images/key_gold_mc_1798131385664.jpg',
  keyPrime: '/src/assets/images/key_prime_mc_1798131384751.jpg',
  keyCrimson: '/src/assets/images/key_crimson_mc_1798131384918.jpg',
  keyAmetis: '/src/assets/images/key_ametis_mc_1798131384943.jpg',
  shardsSmall: '/src/assets/images/shards_small_mc_1798131385512.jpg',
  shardsMedium: '/src/assets/images/shards_crystal_pack_1798130234815.jpg',
  shardsMega: '/src/assets/images/shards_mega_mc_1798131384718.jpg',
  caseAce: '/src/assets/images/case_ace_mc_1798304883772.jpg',
  caseLegend: '/src/assets/images/case_legend_mc_1798304883975.jpg',
  caseDuke: '/src/assets/images/case_duke_mc_1798304883613.jpg',
};

export interface CaseTierMeta {
  tier: CaseTier;
  name: string;
  price: number;
  rangeLabel: string;
  accent: string;
  image: string;
  rewards: string[];
  field: 'casesAce' | 'casesLegend' | 'casesDuke';
}

export const CASE_TIERS: Record<CaseTier, CaseTierMeta> = {
  ace: {
    tier: 'ace',
    name: 'ACE Case',
    price: 5000,
    rangeLabel: '$100,000 – $300,000',
    accent: '#a855f7',
    image: ASSETS.caseAce,
    rewards: ['$100,000', '$150,000', '$200,000', '$250,000', '$300,000'],
    field: 'casesAce',
  },
  legend: {
    tier: 'legend',
    name: 'LEGEND Case',
    price: 10000,
    rangeLabel: '$400,000 – $1,000,000',
    accent: '#f59e0b',
    image: ASSETS.caseLegend,
    rewards: ['$400,000', '$500,000', '$650,000', '$800,000', '$1,000,000'],
    field: 'casesLegend',
  },
  duke: {
    tier: 'duke',
    name: 'DUKE Case',
    price: 15000,
    rangeLabel: '$1,200,000 – $3,000,000',
    accent: '#f43f5e',
    image: ASSETS.caseDuke,
    rewards: ['$1,200,000', '$1,500,000', '$1,800,000', '$2,200,000', '$3,000,000'],
    field: 'casesDuke',
  },
};

export const OFFICIAL_TELEGRAM_URL = 'https://t.me/inferno_studio_uz';
export const OFFICIAL_TELEGRAM_BOT_URL = 'https://t.me/InfernoMC_bot';
export const OFFICIAL_TELEGRAM_BOT_HANDLE = '@InfernoMC_bot';

export const DEFAULT_SERVER_SETTINGS: ServerSettings = {
  serverName: 'INFERNO MC',
  serverIp: 'inferno.beast.uz',
  serverPort: '25565',
  serverVersion: '1.12 - 26.2',
  onlinePlayers: 0,
  maxPlayers: 200,
  serverStatus: 'online',
  cardNumber: '9860 1201 3658 3065',
  cardHolder: 'GULIZORA AXMATOVNA',
  telegramUrl: OFFICIAL_TELEGRAM_URL,
  discordUrl: '',
};

export const STORE_CATALOG: CatalogItem[] = [
  {
    id: 'rank_ace',
    name: 'ACE Rank (Plus) · 30 kunlik',
    subtitle: 'Plus status · 30 kunlik',
    category: 'rank',
    price: 30000,
    perks: [
      '50 ta /home',
      '30 ta auksion slotlar',
      '30 ta order slotlar',
      '/enderchest',
      '5 000 SHARD bonus',
      'ACE prefix',
    ],
    image: ASSETS.aceCrest,
    accent: '#a855f7',
    grantType: 'rank',
    grantAmount: 1,
    rankValue: 'ACE',
    bonusShards: 5000,
  },
  {
    id: 'rank_ace_plus',
    name: 'ACE+ Rank (Plus pro) · 30 kunlik',
    subtitle: 'Plus pro status · 30 kunlik',
    category: 'rank',
    price: 50000,
    perks: [
      '90 ta /home',
      '45 ta auksion slotlar',
      '45 ta order slotlar',
      '/enderchest',
      '10 000 SHARD bonus',
      '/fly (spawnda)',
      'ACE+ prefix',
    ],
    image: ASSETS.acePlusCrest,
    accent: '#f59e0b',
    grantType: 'rank',
    grantAmount: 1,
    rankValue: 'ACE+',
    bonusShards: 10000,
    featured: true,
  },
  {
    id: 'key_gold',
    name: 'GOLD KEY',
    subtitle: 'Oltin sandiq kaliti',
    category: 'key',
    price: 6000,
    perks: [
      'Gold Crate ochish imkoniyati',
      'Noyob resurs va jihozlar',
      'Admin tasdiqlashi bilan beriladi',
    ],
    image: ASSETS.keyGold,
    accent: '#eab308',
    grantType: 'key',
    grantAmount: 1,
    keyType: 'gold',
  },
  {
    id: 'key_prime',
    name: 'PRIME KEY',
    subtitle: 'Prime sandiq kaliti',
    category: 'key',
    price: 6000,
    perks: [
      'Prime Crate ochish imkoniyati',
      'PvP qurollar va sehrli kitoblar',
      'Admin tasdiqlashi bilan beriladi',
    ],
    image: ASSETS.keyPrime,
    accent: '#38bdf8',
    grantType: 'key',
    grantAmount: 1,
    keyType: 'prime',
  },
  {
    id: 'key_crimson',
    name: 'CRIMSON KEY',
    subtitle: 'Crimson sandiq kaliti',
    category: 'key',
    price: 8000,
    perks: [
      'Crimson Crate ochish imkoniyati',
      'Yuqori darajali Netherite sovrinlar',
      'Admin tasdiqlashi bilan beriladi',
    ],
    image: ASSETS.keyCrimson,
    accent: '#f43f5e',
    grantType: 'key',
    grantAmount: 1,
    keyType: 'crimson',
  },
  {
    id: 'key_ametis',
    name: 'AMETIS KEY',
    subtitle: 'Ametis sandiq kaliti',
    category: 'key',
    price: 12000,
    perks: [
      'Eng kuchli Ametis Crate kaliti',
      'Eksklyuziv va afsonaviy buyumlar',
      'Admin tasdiqlashi bilan beriladi',
    ],
    image: ASSETS.keyAmetis,
    accent: '#c084fc',
    grantType: 'key',
    grantAmount: 1,
    keyType: 'ametis',
    featured: true,
  },
  {
    id: 'shards_1000',
    name: '1 000 Shards',
    subtitle: 'Boshlang\'ich to\'plam',
    category: 'shards',
    price: 4000,
    perks: [
      '1 000 ta o\'yin ichidagi shard',
      'Shaxsiy kabinet va liderlar jadvaliga qo\'shiladi',
    ],
    image: ASSETS.shardsSmall,
    accent: '#cbd5e1',
    grantType: 'shards',
    grantAmount: 1000,
  },
  {
    id: 'shards_5000',
    name: '5 000 Shards',
    subtitle: 'Standart to\'plam · 10% foyda',
    category: 'shards',
    price: 18000,
    perks: [
      '5 000 ta o\'yin ichidagi shard',
      'Shaxsiy kabinet va liderlar jadvaliga qo\'shiladi',
    ],
    image: '',
    visualKey: 'shards_5k',
    accent: '#34d399',
    grantType: 'shards',
    grantAmount: 5000,
  },
  {
    id: 'shards_10000',
    name: '10 000 Shards',
    subtitle: 'Mashhur to\'plam · 12.5% foyda',
    category: 'shards',
    price: 35000,
    perks: [
      '10 000 ta o\'yin ichidagi shard',
      'Shaxsiy kabinet va liderlar jadvaliga qo\'shiladi',
    ],
    image: ASSETS.shardsMedium,
    accent: '#e2e8f0',
    grantType: 'shards',
    grantAmount: 10000,
    featured: true,
  },
  {
    id: 'shards_50000',
    name: '50 000 Shards',
    subtitle: 'Katta to\'plam · 20% foyda',
    category: 'shards',
    price: 160000,
    perks: [
      '50 000 ta o\'yin ichidagi shard',
      'Liderlar jadvalida tez ko\'tarilish',
    ],
    image: '',
    visualKey: 'shards_50k',
    accent: '#f59e0b',
    grantType: 'shards',
    grantAmount: 50000,
  },
  {
    id: 'shards_100000',
    name: '100 000 Shards',
    subtitle: 'Maksimal to\'plam · 25% foyda',
    category: 'shards',
    price: 300000,
    perks: [
      '100 000 ta o\'yin ichidagi shard',
      'Eng yuqori foydali kurs (3 so\'m / shard)',
    ],
    image: ASSETS.shardsMega,
    accent: '#fbbf24',
    grantType: 'shards',
    grantAmount: 100000,
  },
  {
    id: 'case_ace',
    name: 'ACE Case',
    subtitle: 'Boshlang\'ich promo case · $100,000 – $300,000',
    category: 'case',
    price: 5000,
    perks: [
      'Kabinetda spin orqali ochiladi',
      'Ichida $100,000 dan $300,000 gacha 1 ta promo kod',
      'Har bir promo kod faqat 1 marta ishlatiladi',
      'Serverda /promo [kod] bilan sovg\'ani oling',
    ],
    image: ASSETS.caseAce,
    accent: '#a855f7',
    grantType: 'case',
    grantAmount: 1,
    caseTier: 'ace',
  },
  {
    id: 'case_legend',
    name: 'LEGEND Case',
    subtitle: 'O\'rtacha promo case · $400,000 – $1,000,000',
    category: 'case',
    price: 10000,
    perks: [
      'Kabinetda spin orqali ochiladi',
      'Ichida $400,000 dan $1,000,000 gacha 1 ta promo kod',
      'Har bir promo kod faqat 1 marta ishlatiladi',
      'Serverda /promo [kod] bilan sovg\'ani oling',
    ],
    image: ASSETS.caseLegend,
    accent: '#f59e0b',
    grantType: 'case',
    grantAmount: 1,
    caseTier: 'legend',
    featured: true,
  },
  {
    id: 'case_duke',
    name: 'DUKE Case',
    subtitle: 'Eng qimmat promo case · $1,200,000 – $3,000,000',
    category: 'case',
    price: 15000,
    perks: [
      'Kabinetda spin orqali ochiladi',
      'Ichida $1,200,000 dan $3,000,000 gacha 1 ta promo kod',
      'Eng katta mukofot: $3,000,000 promo kod!',
      'Serverda /promo [kod] bilan sovg\'ani oling',
    ],
    image: ASSETS.caseDuke,
    accent: '#f43f5e',
    grantType: 'case',
    grantAmount: 1,
    caseTier: 'duke',
    featured: true,
  },
];

export function formatUZS(amount: number): string {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

export function formatNum(amount: number): string {
  return Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatDate(value: unknown): string {
  if (!value) return 'Hozirgina';
  try {
    if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof (value as { toDate: () => Date }).toDate === 'function'
    ) {
      const d = (value as { toDate: () => Date }).toDate();
      return d.toLocaleString('uz-UZ', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof value === 'string' || typeof value === 'number') {
      return new Date(value).toLocaleString('uz-UZ', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    return '—';
  }
  return '—';
}

export const AVATAR_PRESETS = [
  { id: 'skull_logo', label: 'Inferno Logo', url: ASSETS.logo },
  { id: 'ace_crest', label: 'ACE Qalqon', url: ASSETS.aceCrest },
  { id: 'ace_plus_crest', label: 'ACE+ Toj', url: ASSETS.acePlusCrest },
  { id: 'ametis_key', label: 'Ametis Kalit', url: ASSETS.keyAmetis },
];

export interface BgPresetItem {
  id: BgPreset;
  label: string;
  desc: string;
  image: string;
  accentHex: string;
  scrim: string;
  swatch: string;
}

// Switchable Minecraft themes including Qishki Yangi Yil (Santa & Christmas tree)
export const BG_PRESETS: BgPresetItem[] = [
  {
    id: 'winter',
    label: 'Qishki Yangi Yil',
    desc: 'Qorli o\'rmon, Qorbobo va yangi yil archasi',
    image: ASSETS.bgWinter,
    accentHex: '#7dd3fc',
    scrim: 'linear-gradient(180deg, rgba(6,14,28,0.22) 0%, rgba(7,15,30,0.34) 50%, rgba(5,10,20,0.62) 100%)',
    swatch: '#38bdf8',
  },
  {
    id: 'netherite',
    label: 'Netherite',
    desc: 'Qorong\'u metall va olov',
    image: ASSETS.bgNetherite,
    accentHex: '#f97316',
    scrim: 'linear-gradient(180deg, rgba(14,9,10,0.46) 0%, rgba(12,9,10,0.58) 50%, rgba(8,6,8,0.78) 100%)',
    swatch: '#ea580c',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    desc: 'Moviy olmos g\'ori',
    image: ASSETS.bgDiamond,
    accentHex: '#38bdf8',
    scrim: 'linear-gradient(180deg, rgba(6,16,26,0.42) 0%, rgba(6,14,24,0.56) 50%, rgba(4,9,16,0.78) 100%)',
    swatch: '#0ea5e9',
  },
  {
    id: 'emerald',
    label: 'Zumrad',
    desc: 'Yashil zumrad qo\'riqxona',
    image: ASSETS.bgEmerald,
    accentHex: '#34d399',
    scrim: 'linear-gradient(180deg, rgba(5,18,14,0.42) 0%, rgba(6,16,12,0.56) 50%, rgba(4,10,8,0.78) 100%)',
    swatch: '#10b981',
  },
  {
    id: 'gold',
    label: 'Oltin',
    desc: 'Sariq bastion xazinasi',
    image: ASSETS.bgGold,
    accentHex: '#fbbf24',
    scrim: 'linear-gradient(180deg, rgba(20,14,5,0.42) 0%, rgba(16,11,5,0.56) 50%, rgba(10,7,4,0.78) 100%)',
    swatch: '#f59e0b',
  },
];

export function resolveBgTheme(raw?: string | null): BgPresetItem {
  const found = BG_PRESETS.find((b) => b.id === raw);
  return found || BG_PRESETS[0];
}
