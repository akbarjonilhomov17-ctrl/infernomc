export type RankType = 'PLAYER' | 'ACE' | 'ACE+' | 'ADMIN';
export type BgPreset = 'winter' | 'netherite' | 'diamond' | 'emerald' | 'gold';
export type RankingCategory = 'kill' | 'death' | 'money' | 'playtime';
export type OrderStatus = 'pending' | 'approved' | 'fake' | 'rejected';
export type ServerStatus = 'online' | 'maintenance' | 'offline';
export type ItemCategory = 'rank' | 'key' | 'shards' | 'case';
export type CaseTier = 'ace' | 'legend' | 'duke';
export type AppPage = 'home' | 'store' | 'leaderboard' | 'profile' | 'admin';

export interface ServerRankingEntry {
  nickname: string;
  value: number;
  label?: string;
}

export interface ServerRankingDoc {
  category: RankingCategory;
  entries: ServerRankingEntry[];
  updatedAt?: unknown;
}

export interface SupportMessage {
  msgId: string;
  userId: string;
  senderEmail: string;
  targetAdmin: string;
  subject: string;
  message: string;
  createdAt?: unknown;
}

export const ADMIN_EMAILS = [
  'akbarjonilhomov17@gmail.com',
  'jasurbekyusupov2012@gmail.com',
  'rustamovna198214@gmail.com',
] as const;

export const ADMIN_USERNAMES = [
  'inferno_live',
  'inferno_dev',
  'inferno_admin',
] as const;

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.trim().toLowerCase());
}

export function isReservedAdminUsername(nickname?: string | null): boolean {
  if (!nickname) return false;
  return (ADMIN_USERNAMES as readonly string[]).includes(nickname.trim().toLowerCase());
}

export function isAuthorizedAdmin(email?: string | null, emailVerified?: boolean | null): boolean {
  if (!email || emailVerified !== true) return false;
  return isAdminEmail(email);
}

export interface PlayerProfile {
  uid: string;
  nickname: string;
  avatarUrl: string;
  rank: RankType;
  shards: number;
  keysGold: number;
  keysPrime: number;
  keysCrimson: number;
  keysAmetis: number;
  totalKeys: number;
  totalSpent: number;
  ordersCount: number;
  casesAce?: number;
  casesLegend?: number;
  casesDuke?: number;
  bgPreset: BgPreset | 'custom';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUserDoc {
  uid: string;
  email: string;
  authProvider: 'google' | 'password';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogItem {
  id: string;
  name: string;
  subtitle: string;
  category: ItemCategory;
  price: number;
  perks: string[];
  image: string;
  visualKey?: 'shards_5k' | 'shards_50k';
  accent: string;
  grantType: 'rank' | 'key' | 'shards' | 'case';
  grantAmount: number;
  rankValue?: RankType;
  keyType?: 'gold' | 'prime' | 'crimson' | 'ametis';
  caseTier?: CaseTier;
  bonusShards?: number;
  featured?: boolean;
}

export interface CartItem {
  id: string;
  name: string;
  category: ItemCategory;
  unitPrice: number;
  qty: number;
  grantType: 'rank' | 'key' | 'shards' | 'case';
  grantAmount: number;
  rankValue?: RankType;
  keyType?: 'gold' | 'prime' | 'crimson' | 'ametis';
  caseTier?: CaseTier;
  bonusShards?: number;
}

export interface OrderItemPayload {
  id: string;
  name: string;
  category: ItemCategory;
  unitPrice: number;
  qty: number;
  grantType: 'rank' | 'key' | 'shards' | 'case';
  grantAmount: number;
  rankValue: string;
  keyType: string;
  caseTier?: string;
  bonusShards: number;
}

export interface StoreOrder {
  orderId: string;
  userId: string;
  nickname: string;
  itemsSummary: string;
  itemType: 'rank' | 'key' | 'shards' | 'case' | 'mixed';
  items: OrderItemPayload[];
  totalPrice: number;
  status: OrderStatus;
  adminNote: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderReceipt {
  orderId: string;
  userId: string;
  receiptImage: string;
  fileName: string;
  createdAt?: unknown;
}

export interface ServerSettings {
  serverName: string;
  serverIp: string;
  serverPort: string;
  serverVersion: string;
  onlinePlayers: number;
  maxPlayers: number;
  serverStatus: ServerStatus;
  cardNumber: string;
  cardHolder: string;
  telegramUrl: string;
  discordUrl: string;
  updatedAt?: unknown;
}

export interface CaseMetaDoc {
  tier: CaseTier;
  nextIndex: number;
  total: number;
  updatedAt?: unknown;
}

export interface UserPromoDoc {
  promoId: string;
  userId: string;
  tier: CaseTier;
  caseName: string;
  code: string;
  rewardAmount: number;
  rewardLabel: string;
  claimedAt?: unknown;
  expiresAtMs: number;
}
