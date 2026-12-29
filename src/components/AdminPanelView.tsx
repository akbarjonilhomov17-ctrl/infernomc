import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Eye,
  X,
  Copy,
  Check,
  Search,
  Save,
  ShieldAlert,
  Edit3,
  Trash2,
  Mail,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDate, formatNum, formatUZS, OFFICIAL_TELEGRAM_URL } from '../lib/catalog';
import { rankPriority, toUsernameKey } from '../lib/imageUtils';
import {
  ADMIN_EMAILS,
  OrderReceipt,
  OrderStatus,
  PlayerProfile,
  PrivateUserDoc,
  RankType,
  ServerSettings,
  StoreOrder,
  SupportMessage,
} from '../types';
import { AdminCasesTab } from './AdminCasesTab';
import { AdminTelegramTab } from './AdminTelegramTab';

type AdminTab = 'orders' | 'cases' | 'users' | 'support' | 'telegram' | 'settings';

function buildMcCommands(order: StoreOrder): string[] {
  const cmds: string[] = [];
  for (const item of order.items) {
    if (item.grantType === 'rank' && item.rankValue) {
      cmds.push(`/lp user ${order.nickname} parent set ${item.rankValue.toLowerCase().replace('+', 'plus')}`);
      if (item.bonusShards > 0) {
        cmds.push(`/shards give ${order.nickname} ${item.bonusShards * item.qty}`);
      }
    } else if (item.grantType === 'key' && item.keyType) {
      cmds.push(`/crate key give ${order.nickname} ${item.keyType} ${item.grantAmount * item.qty}`);
    } else if (item.grantType === 'shards') {
      cmds.push(`/shards give ${order.nickname} ${item.grantAmount * item.qty}`);
    }
  }
  return cmds;
}

export function AdminPanelView() {
  const {
    user,
    isAdmin,
    adminUnlocked,
    verifyAdminWithGoogle,
    resendVerificationEmail,
    reloadAuthUser,
    settings,
  } = useAuth();
  const [verifyingDb, setVerifyingDb] = useState(false);
  const [tab, setTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<'pending' | 'approved' | 'rejected_all' | 'all'>('pending');
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [users, setUsers] = useState<(PlayerProfile & { email?: string; provider?: string })[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Receipt modal
  const [receiptModal, setReceiptModal] = useState<{
    order: StoreOrder;
    receipt: OrderReceipt | null;
    loading: boolean;
  } | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Edit user modal
  const [editingUser, setEditingUser] = useState<PlayerProfile | null>(null);
  const [editRank, setEditRank] = useState<RankType>('PLAYER');
  const [editShards, setEditShards] = useState(0);
  const [editGold, setEditGold] = useState(0);
  const [editPrime, setEditPrime] = useState(0);
  const [editCrimson, setEditCrimson] = useState(0);
  const [editAmetis, setEditAmetis] = useState(0);
  const [editCasesAce, setEditCasesAce] = useState(0);
  const [editCasesLegend, setEditCasesLegend] = useState(0);
  const [editCasesDuke, setEditCasesDuke] = useState(0);

  // Delete user confirmation modal
  const [deletingUser, setDeletingUser] = useState<(PlayerProfile & { email?: string }) | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  // Settings form
  const [formSettings, setFormSettings] = useState<ServerSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  // Support messages inbox state
  const [supportMsgs, setSupportMsgs] = useState<SupportMessage[]>([]);
  const [supportLoading, setSupportLoading] = useState(false);

  useEffect(() => {
    setFormSettings(settings);
  }, [settings]);

  // Real-time orders listener for admins only
  useEffect(() => {
    if (!isAdmin) {
      setOrdersLoading(false);
      return;
    }
    setOrdersLoading(true);
    const q = query(collection(db, 'orders'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as StoreOrder);
        list.sort((a, b) => {
          const ta =
            a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          const tb =
            b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          return tb - ta;
        });
        setOrders(list);
        setOrdersLoading(false);
      },
      (err) => {
        setOrdersLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );
    return unsub;
  }, [isAdmin]);

  // Load all real users when users tab is active
  const loadUsers = async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    try {
      const [profSnap, privSnap] = await Promise.all([
        getDocs(query(collection(db, 'profiles'), limit(100))),
        getDocs(query(collection(db, 'user_private'), limit(100))),
      ]);
      const privMap = new Map<string, PrivateUserDoc>();
      privSnap.docs.forEach((d) => privMap.set(d.id, d.data() as PrivateUserDoc));
      const merged = profSnap.docs.map((d) => {
        const p = d.data() as PlayerProfile;
        const priv = privMap.get(d.id);
        return {
          ...p,
          email: priv?.email || '—',
          provider: priv?.authProvider || '—',
        };
      });
      merged.sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));
      setUsers(merged);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'profiles');
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && tab === 'users') {
      void loadUsers();
    }
  }, [isAdmin, tab]);

  // Real-time support inbox listener for admins only
  useEffect(() => {
    if (!isAdmin || tab !== 'support') return;
    setSupportLoading(true);
    const q = query(collection(db, 'support_messages'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SupportMessage);
        list.sort((a, b) => {
          const ta =
            a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
              ? (a.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          const tb =
            b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
              ? (b.createdAt as { toMillis: () => number }).toMillis()
              : 0;
          return tb - ta;
        });
        setSupportMsgs(list);
        setSupportLoading(false);
      },
      (err) => {
        setSupportLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'support_messages');
      }
    );
    return unsub;
  }, [isAdmin, tab]);

  if (!adminUnlocked || !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20">
        <div className="glass-panel rounded-2xl p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-300 mx-auto" />
          <h1 className="text-2xl font-bold text-white">Ruxsat yo'q</h1>
          <p className="text-sm text-white/65">
            Admin panel faqat belgilangan uchta admin akkaunti uchun maxfiy kod orqali ochiladi.
          </p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 space-y-4">
        <div className="glass-panel rounded-2xl p-7 border border-amber-400/35 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Bir martalik tasdiq</h1>
            <p className="text-sm text-white/75 leading-relaxed">
              Maxfiy kod qabul qilindi. Baza himoyasi uchun{' '}
              <span className="font-mono text-amber-200">{user.email}</span> egasi ekanligingizni
              Google orqali bir marta tasdiqlang — email xat kutish shart emas.
            </p>
          </div>
          {notice && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                notice.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
              }`}
            >
              {notice.text}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={verifyingDb}
              onClick={async () => {
                setVerifyingDb(true);
                setNotice(null);
                try {
                  const ok = await verifyAdminWithGoogle();
                  setNotice(
                    ok
                      ? { type: 'ok', text: 'Tasdiqlandi! Admin panel ochilmoqda...' }
                      : {
                          type: 'err',
                          text: `Iltimos, aynan ${user.email} Google akkauntini tanlang.`,
                        }
                  );
                } catch (err) {
                  const code =
                    typeof err === 'object' && err !== null && 'code' in err
                      ? String((err as { code?: string }).code)
                      : '';
                  setNotice({
                    type: 'err',
                    text:
                      code === 'auth/popup-closed-by-user' ||
                      code === 'auth/cancelled-popup-request'
                        ? 'Google oynasi yopildi. Qayta urinib ko\'ring.'
                        : code === 'auth/popup-blocked'
                        ? 'Brauzer oynani blokladi. Chrome/Safari sozlamalaridan pop-up ruxsatini yoqing va qayta bosing.'
                        : code === 'auth/operation-not-supported-in-this-environment'
                        ? 'Bu ichki brauzer (Telegram/Instagram) Google oynasini qo\'llab-quvvatlamaydi. Saytni Chrome yoki Safari da oching.'
                        : code === 'auth/network-request-failed'
                        ? 'Internet aloqasi uzildi. Qayta urinib ko\'ring.'
                        : code === 'auth/account-exists-with-different-credential' ||
                          code === 'auth/credential-already-in-use'
                        ? 'Bu Google akkaunt boshqa profilga ulangan.'
                        : code
                        ? `Google tasdiqlash xatosi (${code}).`
                        : 'Google tasdiqlash amalga oshmadi.',
                  });
                } finally {
                  setVerifyingDb(false);
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
            >
              {verifyingDb ? 'Tasdiqlanmoqda...' : 'Google bilan 1 klikda ochish'}
            </button>
            <button
              type="button"
              disabled={verifyingDb}
              onClick={async () => {
                setVerifyingDb(true);
                setNotice(null);
                try {
                  await resendVerificationEmail();
                  setNotice({
                    type: 'ok',
                    text: `Tasdiqlash xati ${user.email} manziliga yuborildi (Spam papkasini ham tekshiring).`,
                  });
                } catch (err) {
                  const code =
                    typeof err === 'object' && err !== null && 'code' in err
                      ? String((err as { code?: string }).code)
                      : '';
                  setNotice({
                    type: 'err',
                    text:
                      code === 'auth/too-many-requests'
                        ? 'Juda ko\'p marta yuborildi. Biroz kutib qayta urinib ko\'ring.'
                        : 'Xat yuborib bo\'lmadi.',
                  });
                } finally {
                  setVerifyingDb(false);
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-medium text-white/80 cursor-pointer disabled:opacity-60"
            >
              Email orqali
            </button>
            <button
              type="button"
              disabled={verifyingDb}
              onClick={async () => {
                setVerifyingDb(true);
                setNotice(null);
                try {
                  const ok = await reloadAuthUser();
                  if (!ok) {
                    setNotice({
                      type: 'err',
                      text: 'Hali tasdiqlanmagan.',
                    });
                  }
                } finally {
                  setVerifyingDb(false);
                }
              }}
              className="px-3.5 py-2.5 rounded-xl bg-transparent hover:bg-white/8 text-xs font-medium text-white/60 hover:text-white cursor-pointer disabled:opacity-60"
            >
              Yangilash
            </button>
          </div>
        </div>
      </div>
    );
  }

  const openReceipt = async (order: StoreOrder) => {
    setAdminNote(order.adminNote || '');
    setReceiptModal({ order, receipt: null, loading: true });
    try {
      const snap = await getDoc(doc(db, 'order_receipts', order.orderId));
      setReceiptModal({
        order,
        receipt: snap.exists() ? (snap.data() as OrderReceipt) : null,
        loading: false,
      });
    } catch (err) {
      setReceiptModal({ order, receipt: null, loading: false });
      console.error(err);
    }
  };

  const handleReviewOrder = async (
    order: StoreOrder,
    newStatus: OrderStatus,
    noteText?: string
  ) => {
    if (!user?.email) return;
    setNotice(null);
    setBusyId(order.orderId);
    const note = (noteText ?? adminNote).trim().slice(0, 300);

    try {
      if (newStatus === 'approved' && order.status !== 'approved') {
        const profRef = doc(db, 'profiles', order.userId);
        const profSnap = await getDoc(profRef);
        if (!profSnap.exists()) {
          throw new Error('Foydalanuvchi profili topilmadi.');
        }
        const current = profSnap.data() as PlayerProfile;

        let nextRank: RankType = current.rank;
        let addShards = 0;
        let addGold = 0;
        let addPrime = 0;
        let addCrimson = 0;
        let addAmetis = 0;
        let addCasesAce = 0;
        let addCasesLegend = 0;
        let addCasesDuke = 0;

        for (const item of order.items) {
          const qty = Math.max(1, item.qty || 1);
          if (item.grantType === 'rank' && item.rankValue) {
            if (rankPriority(item.rankValue) > rankPriority(nextRank)) {
              nextRank = item.rankValue as RankType;
            }
            if (item.bonusShards > 0) addShards += item.bonusShards * qty;
          } else if (item.grantType === 'shards') {
            addShards += item.grantAmount * qty;
          } else if (item.grantType === 'key') {
            const kQty = item.grantAmount * qty;
            if (item.keyType === 'gold') addGold += kQty;
            if (item.keyType === 'prime') addPrime += kQty;
            if (item.keyType === 'crimson') addCrimson += kQty;
            if (item.keyType === 'ametis') addAmetis += kQty;
          } else if (item.grantType === 'case') {
            const cQty = Math.max(1, item.grantAmount || 1) * qty;
            if (item.caseTier === 'ace' || item.id === 'case_ace') addCasesAce += cQty;
            if (item.caseTier === 'legend' || item.id === 'case_legend') addCasesLegend += cQty;
            if (item.caseTier === 'duke' || item.id === 'case_duke') addCasesDuke += cQty;
          }
        }

        const nextGold = (current.keysGold || 0) + addGold;
        const nextPrime = (current.keysPrime || 0) + addPrime;
        const nextCrimson = (current.keysCrimson || 0) + addCrimson;
        const nextAmetis = (current.keysAmetis || 0) + addAmetis;
        const nextCasesAce = (current.casesAce || 0) + addCasesAce;
        const nextCasesLegend = (current.casesLegend || 0) + addCasesLegend;
        const nextCasesDuke = (current.casesDuke || 0) + addCasesDuke;

        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', order.orderId), {
          status: 'approved',
          adminNote: note || 'Chek tasdiqlandi, tovar profilingizga berildi.',
          reviewedBy: user.email,
          updatedAt: serverTimestamp(),
        });
        batch.update(profRef, {
          rank: nextRank,
          shards: (current.shards || 0) + addShards,
          keysGold: nextGold,
          keysPrime: nextPrime,
          keysCrimson: nextCrimson,
          keysAmetis: nextAmetis,
          totalKeys: nextGold + nextPrime + nextCrimson + nextAmetis,
          casesAce: nextCasesAce,
          casesLegend: nextCasesLegend,
          casesDuke: nextCasesDuke,
          totalSpent: (current.totalSpent || 0) + order.totalPrice,
          ordersCount: (current.ordersCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        setNotice({
          type: 'ok',
          text: `${order.nickname} uchun buyurtma tasdiqlandi va tovar profiliga berildi!`,
        });
      } else {
        await updateDoc(doc(db, 'orders', order.orderId), {
          status: newStatus,
          adminNote:
            note ||
            (newStatus === 'fake'
              ? 'Chek soxta deb belgilandi.'
              : 'Buyurtma rad etildi.'),
          reviewedBy: user.email,
          updatedAt: serverTimestamp(),
        });
        setNotice({
          type: 'ok',
          text:
            newStatus === 'fake'
              ? 'Buyurtma soxta chek sifatida belgilandi.'
              : 'Buyurtma holati yangilandi.',
        });
      }
      setReceiptModal(null);
      setAdminNote('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.orderId}`);
      } catch {
        setNotice({
          type: 'err',
          text: err instanceof Error ? err.message : 'Buyurtmani yangilab bo\'lmadi.',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const openEditUser = (p: PlayerProfile) => {
    setEditingUser(p);
    setEditRank(p.rank);
    setEditShards(p.shards || 0);
    setEditGold(p.keysGold || 0);
    setEditPrime(p.keysPrime || 0);
    setEditCrimson(p.keysCrimson || 0);
    setEditAmetis(p.keysAmetis || 0);
    setEditCasesAce(p.casesAce || 0);
    setEditCasesLegend(p.casesLegend || 0);
    setEditCasesDuke(p.casesDuke || 0);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusyId(editingUser.uid);
    try {
      const gold = Math.max(0, Math.round(editGold));
      const prime = Math.max(0, Math.round(editPrime));
      const crimson = Math.max(0, Math.round(editCrimson));
      const ametis = Math.max(0, Math.round(editAmetis));
      await updateDoc(doc(db, 'profiles', editingUser.uid), {
        rank: editRank,
        shards: Math.max(0, Math.round(editShards)),
        keysGold: gold,
        keysPrime: prime,
        keysCrimson: crimson,
        keysAmetis: ametis,
        totalKeys: gold + prime + crimson + ametis,
        casesAce: Math.max(0, Math.round(editCasesAce)),
        casesLegend: Math.max(0, Math.round(editCasesLegend)),
        casesDuke: Math.max(0, Math.round(editCasesDuke)),
        updatedAt: serverTimestamp(),
      });
      setNotice({ type: 'ok', text: `${editingUser.nickname} ma'lumotlari yangilandi.` });
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    if (deletingUser.uid === user.uid) {
      setNotice({ type: 'err', text: 'O\'zingizning admin akkauntingizni bu yerdan o\'chira olmaysiz.' });
      setDeletingUser(null);
      return;
    }
    setBusyId(deletingUser.uid);
    setNotice(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'profiles', deletingUser.uid));
      batch.delete(doc(db, 'user_private', deletingUser.uid));
      batch.delete(doc(db, 'user_backgrounds', deletingUser.uid));
      const nickKey = toUsernameKey(deletingUser.nickname);
      if (nickKey.length >= 2) {
        batch.delete(doc(db, 'usernames', nickKey));
      }
      await batch.commit();
      setNotice({
        type: 'ok',
        text: `${deletingUser.nickname} bazadan o'chirildi. Agar Gmail loginini ham butunlay o'chirmoqchi bo'lsangiz, Firebase Console → Authentication → Users dan o'chiring.`,
      });
      setDeletingUser(null);
      await loadUsers();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Foydalanuvchini o\'chirib bo\'lmadi.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAllUsers = async () => {
    const targets = users.filter(
      (u) =>
        u.uid !== user.uid &&
        !(u.email && (ADMIN_EMAILS as readonly string[]).includes(u.email.toLowerCase()))
    );
    if (targets.length === 0) {
      setNotice({ type: 'ok', text: 'Tozalash uchun oddiy foydalanuvchilar topilmadi.' });
      setConfirmClearAll(false);
      return;
    }
    setClearingAll(true);
    setNotice(null);
    try {
      const chunkSize = 100;
      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const t of chunk) {
          batch.delete(doc(db, 'profiles', t.uid));
          batch.delete(doc(db, 'user_private', t.uid));
          batch.delete(doc(db, 'user_backgrounds', t.uid));
          const nickKey = toUsernameKey(t.nickname);
          if (nickKey.length >= 2) {
            batch.delete(doc(db, 'usernames', nickKey));
          }
        }
        await batch.commit();
      }
      setNotice({
        type: 'ok',
        text: `${targets.length} ta oddiy foydalanuvchi bazadan tozalandi! Loginlarini ham butunlay o'chirish uchun Firebase Console → Authentication → Users bo'limidan o'chiring.`,
      });
      setConfirmClearAll(false);
      await loadUsers();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Foydalanuvchilarni tozalab bo\'lmadi.',
      });
    } finally {
      setClearingAll(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setNotice(null);
    try {
      await setDoc(doc(db, 'settings', 'server'), {
        serverName: formSettings.serverName.trim().slice(0, 60) || 'INFERNO MC',
        serverIp: formSettings.serverIp.trim().slice(0, 100) || 'inferno.beast.uz',
        serverPort: formSettings.serverPort.trim().slice(0, 16) || '25565',
        serverVersion: formSettings.serverVersion.trim().slice(0, 40) || '1.12 - 26.2',
        onlinePlayers: Math.max(0, Math.round(Number(formSettings.onlinePlayers) || 0)),
        maxPlayers: Math.max(1, Math.round(Number(formSettings.maxPlayers) || 200)),
        serverStatus: formSettings.serverStatus,
        cardNumber: formSettings.cardNumber.trim().slice(0, 32),
        cardHolder: formSettings.cardHolder.trim().slice(0, 80),
        telegramUrl: formSettings.telegramUrl.trim().slice(0, 160),
        discordUrl: formSettings.discordUrl.trim().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      setNotice({ type: 'ok', text: 'Server va to\'lov kartasi sozlamalari saqlandi.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sozlamalarni saqlab bo\'lmadi.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteSupport = async (msgId: string) => {
    setBusyId(msgId);
    setNotice(null);
    try {
      await deleteDoc(doc(db, 'support_messages', msgId));
      setNotice({ type: 'ok', text: 'Xabar o\'chirildi.' });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xabarni o\'chirib bo\'lmadi.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      setCopiedCmd(null);
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const filteredOrders = orders.filter((o) => {
    if (orderFilter === 'pending') return o.status === 'pending';
    if (orderFilter === 'approved') return o.status === 'approved';
    if (orderFilter === 'rejected_all') return o.status === 'fake' || o.status === 'rejected';
    return true;
  });

  const filteredUsers = users.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.nickname.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Admin panel
          </h1>
          <p className="mt-1.5 text-sm text-white/60">
            Cheklarni tekshirish, foydalanuvchilarni boshqarish va server sozlamalari
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/45 border border-white/12 self-start md:self-auto">
          <button
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'orders' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Buyurtmalar ({pendingCount})
          </button>
          <button
            onClick={() => setTab('cases')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'cases' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Caselar (150)
          </button>
          <button
            onClick={() => setTab('users')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'users' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Foydalanuvchilar
          </button>
          <button
            onClick={() => setTab('support')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'support' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Support{supportMsgs.length > 0 ? ` (${supportMsgs.length})` : ''}
          </button>
          <button
            onClick={() => setTab('telegram')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'telegram' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Telegram Bot
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'settings' ? 'bg-amber-500 text-[#0b0c10]' : 'text-white/70 hover:text-white'
            }`}
          >
            Sozlamalar
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl text-sm border ${
            notice.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* CASES / PROMO POOL TAB */}
      {tab === 'cases' && isAdmin && <AdminCasesTab />}

      {/* TELEGRAM BOT TAB */}
      {tab === 'telegram' && isAdmin && <AdminTelegramTab />}

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            {(
              [
                ['pending', `Kutilmoqda (${pendingCount})`],
                ['approved', 'Tasdiqlangan'],
                ['rejected_all', 'Soxta / Rad etilgan'],
                ['all', `Hammasi (${orders.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setOrderFilter(id)}
                className={`px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                  orderFilter === id
                    ? 'bg-white/15 border-white/25 text-white'
                    : 'bg-black/30 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            {ordersLoading ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 rounded-xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-14 px-6 text-center text-sm text-white/55">
                Bu bo'limda hozircha buyurtmalar yo'q.
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {filteredOrders.map((order) => {
                  const cmds = buildMcCommands(order);
                  return (
                    <div key={order.orderId} className="p-5 sm:p-6 space-y-4">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-white">{order.nickname}</span>
                            <span className="text-white/30">·</span>
                            <span className="text-sm text-white/80">{order.itemsSummary}</span>
                          </div>
                          <p className="text-xs text-white/50">
                            {formatDate(order.createdAt)}
                            <span className="mx-2 text-white/25">·</span>
                            <span className="font-mono">{order.orderId}</span>
                            <span className="mx-2 text-white/25">·</span>
                            <span
                              className={
                                order.status === 'pending'
                                  ? 'text-amber-300'
                                  : order.status === 'approved'
                                  ? 'text-emerald-300'
                                  : 'text-rose-300'
                              }
                            >
                              {order.status === 'pending'
                                ? 'Kutilmoqda'
                                : order.status === 'approved'
                                ? 'Tasdiqlangan'
                                : order.status === 'fake'
                                ? 'Soxta chek'
                                : 'Rad etilgan'}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <span className="font-mono text-base font-bold text-amber-300 tabular-nums mr-2">
                            {formatUZS(order.totalPrice)}
                          </span>
                          <button
                            onClick={() => void openReceipt(order)}
                            className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-white/20 border border-white/16 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-300" />
                            <span>Chekni ko'rish</span>
                          </button>

                          {order.status === 'pending' && (
                            <>
                              <button
                                disabled={busyId === order.orderId}
                                onClick={() => void handleReviewOrder(order, 'approved')}
                                className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#08120c] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Tasdiqlash</span>
                              </button>
                              <button
                                disabled={busyId === order.orderId}
                                onClick={() => void handleReviewOrder(order, 'fake')}
                                className="px-3.5 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Soxta</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {cmds.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {cmds.map((cmd) => (
                            <button
                              key={cmd}
                              type="button"
                              onClick={() => void copyCommand(cmd)}
                              className="px-3 py-1.5 rounded-lg bg-black/45 border border-white/10 hover:border-amber-400/40 font-mono text-[11px] text-white/75 flex items-center gap-2 cursor-pointer transition-colors"
                            >
                              <span>{cmd}</span>
                              {copiedCmd === cmd ? (
                                <Check className="w-3 h-3 text-emerald-300" />
                              ) : (
                                <Copy className="w-3 h-3 text-white/40" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Nick yoki Gmail qidirish..."
                className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/40"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-white/55 font-mono tabular-nums">
                Jami foydalanuvchilar: {users.length}
              </p>
              {users.some(
                (u) =>
                  u.uid !== user.uid &&
                  !(u.email && (ADMIN_EMAILS as readonly string[]).includes(u.email.toLowerCase()))
              ) && (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  disabled={clearingAll}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Barcha oddiy userlarni tozalash</span>
                </button>
              )}
            </div>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            {usersLoading ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 rounded-xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-12 text-center text-sm text-white/55">
                Foydalanuvchilar topilmadi.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-white/55">
                      <th className="py-3.5 px-5 font-medium">O'yinchi</th>
                      <th className="py-3.5 px-5 font-medium">Gmail</th>
                      <th className="py-3.5 px-5 font-medium">Rank</th>
                      <th className="py-3.5 px-5 font-medium text-right">Shards</th>
                      <th className="py-3.5 px-5 font-medium text-right">Kalitlar</th>
                      <th className="py-3.5 px-5 font-medium text-right">Jami xarid</th>
                      <th className="py-3.5 px-5 font-medium text-right">Amal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-sm">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-white/[0.03]">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            {u.avatarUrl ? (
                              <img
                                src={u.avatarUrl}
                                alt={u.nickname}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-lg object-cover bg-black/40"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold text-amber-200">
                                {u.nickname.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <span className="font-semibold text-white whitespace-nowrap">
                              {u.nickname}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-xs text-white/65 whitespace-nowrap">
                          {u.email}
                        </td>
                        <td
                          className={`py-3.5 px-5 whitespace-nowrap font-bold ${
                            u.rank === 'ADMIN' ||
                            (u.email && (ADMIN_EMAILS as readonly string[]).includes(u.email.toLowerCase()))
                              ? 'text-rose-300 tracking-wide'
                              : 'text-amber-200 font-medium'
                          }`}
                        >
                          {u.rank === 'ADMIN' ||
                          (u.email && (ADMIN_EMAILS as readonly string[]).includes(u.email.toLowerCase()))
                            ? 'ADMIN'
                            : u.rank === 'PLAYER'
                            ? 'Oddiy'
                            : u.rank}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-white">
                          {formatNum(u.shards)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-white/80">
                          {formatNum(u.totalKeys)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-amber-300">
                          {formatUZS(u.totalSpent)}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            <button
                              onClick={() => openEditUser(u)}
                              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Berish</span>
                            </button>
                            {u.uid !== user.uid && (
                              <button
                                onClick={() => setDeletingUser(u)}
                                disabled={busyId === u.uid}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-semibold text-rose-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Foydalanuvchini o'chirish"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>O'chirish</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SUPPORT INBOX TAB */}
      {tab === 'support' && (
        <section className="space-y-5">
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-300" />
                <h2 className="text-sm font-bold text-white">Support xabarlari va shikoyatlar</h2>
              </div>
              <span className="text-xs text-white/50 font-mono tabular-nums">{supportMsgs.length} ta</span>
            </div>

            {supportLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-20 rounded-xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : supportMsgs.length === 0 ? (
              <div className="py-14 px-6 text-center text-sm text-white/55">
                Hozircha Support xabarlari yo'q.
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {supportMsgs.map((msg) => {
                  const isMine = user.email?.toLowerCase() === msg.targetAdmin.toLowerCase();
                  return (
                    <div key={msg.msgId} className="p-5 sm:p-6 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-white">{msg.subject}</span>
                            {isMine && (
                              <span className="text-[11px] font-semibold text-amber-300">· Sizga yuborilgan</span>
                            )}
                          </div>
                          <p className="text-xs text-white/55 break-all">
                            Kimdan: <span className="text-white/80">{msg.senderEmail || '—'}</span>
                            <span className="mx-2 text-white/25">·</span>
                            Kimga: <span className="text-white/80">{msg.targetAdmin}</span>
                            <span className="mx-2 text-white/25">·</span>
                            {formatDate(msg.createdAt)}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={busyId === msg.msgId}
                          onClick={() => void handleDeleteSupport(msg.msgId)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold flex items-center gap-1.5 self-start cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>O'chirish</span>
                        </button>
                      </div>
                      <p className="text-sm text-white/85 whitespace-pre-wrap break-words leading-relaxed bg-black/30 border border-white/8 rounded-xl p-3.5">
                        {msg.message}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SETTINGS TAB */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6 max-w-3xl">
          <div>
            <h2 className="text-xl font-bold text-white">To'lov kartasi va server sozlamalari</h2>
            <p className="mt-1 text-xs text-white/60">
              Bu ma'lumotlar barcha foydalanuvchilarga bosh sahifa va to'lov oynasida darhol ko'rinadi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">To'lov karta raqami</span>
              <input
                type="text"
                value={formSettings.cardNumber}
                onChange={(e) => setFormSettings({ ...formSettings, cardNumber: e.target.value })}
                placeholder="8600 0000 0000 0000"
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Karta egasi</span>
              <input
                type="text"
                value={formSettings.cardHolder}
                onChange={(e) => setFormSettings({ ...formSettings, cardHolder: e.target.value })}
                placeholder="Ism Familiya"
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Server IP</span>
              <input
                type="text"
                value={formSettings.serverIp}
                onChange={(e) => setFormSettings({ ...formSettings, serverIp: e.target.value })}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Port</span>
              <input
                type="text"
                value={formSettings.serverPort}
                onChange={(e) => setFormSettings({ ...formSettings, serverPort: e.target.value })}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Versiya</span>
              <input
                type="text"
                value={formSettings.serverVersion}
                onChange={(e) => setFormSettings({ ...formSettings, serverVersion: e.target.value })}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Server holati</span>
              <select
                value={formSettings.serverStatus}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    serverStatus: e.target.value as ServerSettings['serverStatus'],
                  })
                }
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              >
                <option value="online" className="bg-[#12141c]">Faol (Onlayn)</option>
                <option value="maintenance" className="bg-[#12141c]">Texnik ishlar</option>
                <option value="offline" className="bg-[#12141c]">O'chirilgan</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Onlayn o'yinchilar</span>
              <input
                type="number"
                min={0}
                value={formSettings.onlinePlayers}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, onlinePlayers: Number(e.target.value) })
                }
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Maksimal slotlar</span>
              <input
                type="number"
                min={1}
                value={formSettings.maxPlayers}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, maxPlayers: Number(e.target.value) })
                }
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm font-mono text-white"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs text-white/70 mb-1.5">Telegram havola</span>
              <input
                type="text"
                value={formSettings.telegramUrl}
                onChange={(e) => setFormSettings({ ...formSettings, telegramUrl: e.target.value })}
                placeholder={OFFICIAL_TELEGRAM_URL}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}</span>
          </button>
        </form>
      )}

      {/* RECEIPT INSPECTION MODAL */}
      {receiptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setReceiptModal(null)}
        >
          <div
            className="glass-panel w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl p-6 space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setReceiptModal(null)}
              className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Yopish"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold text-white pr-8">
                Chekni tekshirish — {receiptModal.order.nickname}
              </h2>
              <p className="text-xs text-white/60 mt-1">
                {receiptModal.order.itemsSummary} · {formatUZS(receiptModal.order.totalPrice)}
              </p>
            </div>

            <div className="rounded-xl bg-black/55 border border-white/12 p-3 flex items-center justify-center min-h-[220px]">
              {receiptModal.loading ? (
                <p className="text-sm text-white/60">Chek yuklanmoqda...</p>
              ) : receiptModal.receipt?.receiptImage ? (
                <img
                  src={receiptModal.receipt.receiptImage}
                  alt="To'lov cheki"
                  className="max-h-[55vh] w-auto rounded-lg object-contain"
                />
              ) : (
                <p className="text-sm text-rose-300">Chek rasmi topilmadi.</p>
              )}
            </div>

            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">
                Admin izohi (foydalanuvchiga ko'rinadi)
              </span>
              <input
                type="text"
                maxLength={300}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Masalan: To'lov tasdiqlandi yoki chek soxta..."
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                disabled={busyId === receiptModal.order.orderId}
                onClick={() => void handleReviewOrder(receiptModal.order, 'approved')}
                className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#08120c] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Haqiqiy · Berish</span>
              </button>
              <button
                disabled={busyId === receiptModal.order.orderId}
                onClick={() => void handleReviewOrder(receiptModal.order, 'fake')}
                className="py-2.5 px-4 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Soxta chek</span>
              </button>
              <button
                disabled={busyId === receiptModal.order.orderId}
                onClick={() => void handleReviewOrder(receiptModal.order, 'rejected')}
                className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                <span>Rad etish</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL USER EDIT MODAL */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveUserEdit}
            className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-4 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white cursor-pointer"
              aria-label="Yopish"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-xl font-bold text-white pr-8">
              {editingUser.nickname} — Inventar
            </h2>

            <label className="block">
              <span className="block text-xs text-white/70 mb-1">Rank</span>
              <select
                value={editRank}
                onChange={(e) => setEditRank(e.target.value as RankType)}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
              >
                <option value="PLAYER" className="bg-[#12141c]">Oddiy</option>
                <option value="ACE" className="bg-[#12141c]">ACE</option>
                <option value="ACE+" className="bg-[#12141c]">ACE+</option>
                <option value="ADMIN" className="bg-[#12141c]">ADMIN</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block col-span-2">
                <span className="block text-xs text-white/70 mb-1">Shards</span>
                <input
                  type="number"
                  min={0}
                  value={editShards}
                  onChange={(e) => setEditShards(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-white/70 mb-1">GOLD kalitlar</span>
                <input
                  type="number"
                  min={0}
                  value={editGold}
                  onChange={(e) => setEditGold(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-white/70 mb-1">PRIME kalitlar</span>
                <input
                  type="number"
                  min={0}
                  value={editPrime}
                  onChange={(e) => setEditPrime(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-white/70 mb-1">CRIMSON kalitlar</span>
                <input
                  type="number"
                  min={0}
                  value={editCrimson}
                  onChange={(e) => setEditCrimson(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-white/70 mb-1">AMETIS kalitlar</span>
                <input
                  type="number"
                  min={0}
                  value={editAmetis}
                  onChange={(e) => setEditAmetis(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-purple-300 mb-1">ACE Case</span>
                <input
                  type="number"
                  min={0}
                  value={editCasesAce}
                  onChange={(e) => setEditCasesAce(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-amber-300 mb-1">LEGEND Case</span>
                <input
                  type="number"
                  min={0}
                  value={editCasesLegend}
                  onChange={(e) => setEditCasesLegend(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
              <label className="block col-span-2">
                <span className="block text-xs text-rose-300 mb-1">DUKE Case</span>
                <input
                  type="number"
                  min={0}
                  value={editCasesDuke}
                  onChange={(e) => setEditCasesDuke(Number(e.target.value))}
                  className="glass-input w-full rounded-xl px-3.5 py-2 text-sm font-mono text-white"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busyId === editingUser.uid}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              Saqlash
            </button>
          </form>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {deletingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeletingUser(null)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDeletingUser(null)}
              className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white cursor-pointer"
              aria-label="Yopish"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-2 pr-6">
              <h2 className="text-xl font-bold text-white">Foydalanuvchini o'chirish</h2>
              <p className="text-sm text-white/70 leading-relaxed">
                <span className="font-semibold text-white">{deletingUser.nickname}</span> (
                <span className="text-white/85">{deletingUser.email || '—'}</span>) profilini
                Firestore bazasidan (`profiles`, `user_private`) o'chirmoqchimisiz?
              </p>
              <p className="text-xs text-amber-200/85 bg-amber-500/10 border border-amber-400/25 rounded-xl p-3">
                Eslatma: Uning Google/Gmail loginini Firebase Authentication'dan butunlay
                o'chirish uchun Firebase Console → Authentication → Users bo'limidan ham
                o'chiring.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold text-white cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={busyId === deletingUser.uid}
                onClick={() => void handleConfirmDeleteUser()}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-[#12080a] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{busyId === deletingUser.uid ? 'O\'chirilmoqda...' : 'Ha, o\'chirish'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* CLEAR ALL NON-ADMIN USERS CONFIRMATION MODAL */}
      {confirmClearAll && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmClearAll(false)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-2xl p-6 space-y-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setConfirmClearAll(false)}
              className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white cursor-pointer"
              aria-label="Yopish"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-2 pr-6">
              <h2 className="text-xl font-bold text-white">Barcha oddiy userlarni tozalash</h2>
              <p className="text-sm text-white/70 leading-relaxed">
                Adminlardan tashqari barcha{' '}
                <span className="font-mono font-bold text-white">
                  {
                    users.filter(
                      (u) =>
                        u.uid !== user.uid &&
                        !(
                          u.email &&
                          (ADMIN_EMAILS as readonly string[]).includes(u.email.toLowerCase())
                        )
                    ).length
                  }
                </span>{' '}
                ta foydalanuvchi profili bazadan butunlay o'chiriladi.
              </p>
              <p className="text-xs text-amber-200/85 bg-amber-500/10 border border-amber-400/25 rounded-xl p-3">
                3 ta rasmiy admin akkaunti saqlanib qoladi. Firebase Authentication dagi eski
                loginlarni tozalash uchun Firebase Console → Authentication → Users dan ham
                o'chiring.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold text-white cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                disabled={clearingAll}
                onClick={() => void handleClearAllUsers()}
                className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-[#12080a] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearingAll ? 'Tozalanmoqda...' : 'Ha, hammasini tozalash'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
