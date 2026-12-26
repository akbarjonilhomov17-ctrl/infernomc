import React, { useEffect, useState } from 'react';
import {
  Camera,
  LogOut,
  Check,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Save,
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  Mail,
  Snowflake,
} from 'lucide-react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AVATAR_PRESETS,
  BG_PRESETS,
  formatDate,
  formatNum,
  formatUZS,
} from '../lib/catalog';
import { compressImageFile, isValidUsernameFormat } from '../lib/imageUtils';
import {
  AdminSecurityDoc,
  hashAdminSecret,
  verifyAdminSecret,
} from '../lib/adminSecret';
import { BgPreset, CartItem, PlayerProfile, StoreOrder } from '../types';
import { CasesAndPromosSection } from './CasesAndPromosSection';

interface ProfileViewProps {
  onOpenAuth: () => void;
  cart: CartItem[];
  onUpdateCartQty: (id: string, delta: number) => void;
  onRemoveCartItem: (id: string) => void;
  onOpenCheckout: () => void;
  onGoToStore: () => void;
  onOpenAdmin?: () => void;
}

export function ProfileView({
  onOpenAuth,
  cart,
  onUpdateCartQty,
  onRemoveCartItem,
  onOpenCheckout,
  onGoToStore,
  onOpenAdmin,
}: ProfileViewProps) {
  const {
    user,
    profile,
    authReady,
    isAdmin,
    isAdminEligible,
    adminUnlocked,
    adminUnlockToken,
    setAdminUnlockToken,
    activeBgPreset,
    setActiveBgPreset,
    winterEventEnabled,
    setWinterEventEnabled,
    updateUserProfile,
    logout,
  } = useAuth();

  const [nickname, setNickname] = useState('');
  const [savingNick, setSavingNick] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [adminCodeMode, setAdminCodeMode] = useState<'env' | 'claimed' | 'setup_required' | null>(null);
  const [adminCodeBackend, setAdminCodeBackend] = useState<'api' | 'firestore'>('api');
  const [adminFailCount, setAdminFailCount] = useState(0);
  const [adminLockUntil, setAdminLockUntil] = useState(0);
  const [adminCodeBusy, setAdminCodeBusy] = useState(false);
  const [adminCodeFeedback, setAdminCodeFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [playersList, setPlayersList] = useState<Pick<PlayerProfile, 'uid' | 'nickname' | 'rank'>[]>([]);
  const [playersLoading, setPlayersLoading] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (profile?.nickname) setNickname(profile.nickname);
  }, [profile?.nickname]);

  // Check secret-code unlock mode strictly for the three authorized admin accounts
  useEffect(() => {
    if (!authReady || !user || !isAdminEligible) return;
    let active = true;
    const syncFirestoreStatus = async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'admin_security'));
        if (!active) return;
        setAdminCodeBackend('firestore');
        setAdminCodeMode(snap.exists() ? 'claimed' : 'setup_required');
      } catch {
        // leave mode as-is on network error
      }
    };
    const syncStatus = async () => {
      try {
        const token = await user.getIdToken();
        const isLocalToken = Boolean(adminUnlockToken?.startsWith('fs_unlocked:'));
        const res = await fetch('/api/admin/unlock-status', {
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${token}`,
            'Cache-Control': 'no-cache',
            ...(adminUnlockToken && !isLocalToken
              ? { 'X-Admin-Unlock-Token': adminUnlockToken }
              : {}),
          },
        });
        if (res.status === 404 || res.status === 405) {
          await syncFirestoreStatus();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          mode?: 'env' | 'claimed' | 'setup_required';
          unlocked?: boolean;
        } | null;
        if (!active || !data) {
          await syncFirestoreStatus();
          return;
        }
        setAdminCodeBackend('api');
        if (data.mode) setAdminCodeMode(data.mode);
      } catch {
        await syncFirestoreStatus();
      }
    };
    let lastSyncAt = 0;
    const runSync = () => {
      const now = Date.now();
      if (now - lastSyncAt < 10_000) return;
      lastSyncAt = now;
      void syncStatus();
    };
    runSync();
    const onFocus = () => {
      runSync();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        runSync();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authReady, user?.uid, isAdminEligible, adminUnlockToken, setAdminUnlockToken]);

  // Live orders listener for the signed-in user
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }
    setOrdersLoading(true);
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', user.uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: StoreOrder[] = snap.docs.map((d) => d.data() as StoreOrder);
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
  }, [authReady, user?.uid]);

  // One-time bounded fetch of public usernames (no PII) for Kabinet display
  const loadPlayersList = async () => {
    setPlayersLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'profiles'), limit(100)));
      const rows = snap.docs
        .map((d) => {
          const p = d.data() as PlayerProfile;
          return { uid: p.uid || d.id, nickname: p.nickname, rank: p.rank };
        })
        .filter((r) => Boolean(r.nickname))
        .sort((a, b) => a.nickname.localeCompare(b.nickname, undefined, { sensitivity: 'base' }));
      setPlayersList(rows);
    } catch {
      // non-fatal public read
    } finally {
      setPlayersLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady || !user?.uid) return;
    void loadPlayersList();
  }, [authReady, user?.uid, profile?.nickname]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20">
        <div className="glass-panel rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">Shaxsiy kabinet</h1>
          <p className="text-sm text-white/65">
            Profilingizni boshqarish, savatdagi tovarlar, orqa fon mavzulari va buyurtmalarni
            kuzatish uchun hisobingizga kiring.
          </p>
          <button
            onClick={onOpenAuth}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm cursor-pointer"
          >
            Hisobga kirish
          </button>
        </div>
      </div>
    );
  }

  const cartTotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isValidUsernameFormat(nickname)) {
      setFeedback({
        type: 'err',
        text: 'Username 2–32 belgi: faqat harf, raqam, "_" yoki "-" ishlating.',
      });
      return;
    }
    setSavingNick(true);
    try {
      await updateUserProfile({ nickname });
      setFeedback({ type: 'ok', text: 'Username muvaffaqiyatli saqlandi.' });
      void loadPlayersList();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nickni saqlab bo\'lmadi.',
      });
    } finally {
      setSavingNick(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingAvatar(true);
    try {
      const dataUrl = await compressImageFile(file, {
        maxWidth: 200,
        maxHeight: 200,
        quality: 0.78,
        maxChars: 140000,
      });
      await updateUserProfile({ avatarUrl: dataUrl });
      setFeedback({ type: 'ok', text: 'Profil rasmi yangilandi.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Rasmni yuklab bo\'lmadi.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePresetAvatar = async (url: string) => {
    setFeedback(null);
    try {
      await updateUserProfile({ avatarUrl: url });
      setFeedback({ type: 'ok', text: 'Profil rasmi o\'zgartirildi.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xatolik yuz berdi.',
      });
    }
  };

  const handleBgPreset = async (preset: BgPreset) => {
    setFeedback(null);
    try {
      await setActiveBgPreset(preset);
      const label = BG_PRESETS.find((b) => b.id === preset)?.label || preset;
      setFeedback({ type: 'ok', text: `${label} foni yoqildi!` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Orqa fonni saqlab bo\'lmadi.',
      });
    }
  };

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);

    if (!user.email) {
      setPwFeedback({ type: 'err', text: 'Akkauntingizda Gmail manzili topilmadi.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({ type: 'err', text: 'Yangi parol kamida 6 ta belgidan iborat bo\'lishi kerak.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: 'err', text: 'Yangi parollar bir-biriga mos kelmadi.' });
      return;
    }
    if (hasPasswordProvider && !currentPassword) {
      setPwFeedback({ type: 'err', text: 'Hozirgi parolingizni kiriting.' });
      return;
    }

    setSavingPassword(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, cred);
        await updatePassword(user, newPassword);
        setPwFeedback({ type: 'ok', text: 'Parolingiz muvaffaqiyatli almashtirildi!' });
      } else {
        const cred = EmailAuthProvider.credential(user.email, newPassword);
        await linkWithCredential(user, cred);
        setPwFeedback({
          type: 'ok',
          text: 'Parol o\'rnatildi! Endi Gmail va parol bilan tizimga kirishingiz mumkin.',
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPwFeedback({ type: 'err', text: 'Hozirgi parol noto\'g\'ri.' });
      } else if (code === 'auth/requires-recent-login') {
        setPwFeedback({
          type: 'err',
          text: 'Xavfsizlik uchun hisobdan chiqib qayta kiring, so\'ng parolni almashtiring.',
        });
      } else if (code === 'auth/weak-password') {
        setPwFeedback({ type: 'err', text: 'Parol juda oddiy. Kamida 6 ta belgi ishlating.' });
      } else if (code === 'auth/operation-not-allowed') {
        setPwFeedback({
          type: 'err',
          text: 'Email/Password kirish usuli Firebase Console > Authentication > Sign-in method bo\'limida yoqilmagan.',
        });
      } else if (code === 'auth/provider-already-linked') {
        setPwFeedback({ type: 'err', text: 'Bu akkauntda parol allaqachon mavjud. Sahifani yangilang.' });
      } else {
        setPwFeedback({
          type: 'err',
          text: code ? `Xatolik yuz berdi (${code}).` : 'Parolni almashtirib bo\'lmadi.',
        });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!user.email) return;
    setPwFeedback(null);
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setPwFeedback({
        type: 'ok',
        text: `Parolni tiklash havolasi ${user.email} manziliga yuborildi (Spam papkasini ham tekshiring).`,
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      setPwFeedback({
        type: 'err',
        text:
          code === 'auth/too-many-requests'
            ? 'Juda ko\'p marta yuborildi. Biroz kutib qayta urinib ko\'ring.'
            : code
            ? `Havola yuborib bo'lmadi (${code}).`
            : 'Havola yuborib bo\'lmadi.',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const statusDisplay = (status: StoreOrder['status']) => {
    if (status === 'pending') {
      return { label: 'Admin tekshiryapti, kuting', cls: 'text-amber-300', icon: Clock };
    }
    if (status === 'approved') {
      return { label: 'Tasdiqlangan · Berildi', cls: 'text-emerald-300', icon: CheckCircle2 };
    }
    if (status === 'fake') {
      return { label: 'Soxta chek', cls: 'text-rose-300', icon: AlertTriangle };
    }
    return { label: 'Rad etilgan', cls: 'text-rose-300', icon: XCircle };
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Shaxsiy kabinet
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
            {profile?.nickname && (
              <span className="font-mono font-semibold text-amber-300">
                @{profile.nickname}
              </span>
            )}
            {profile?.nickname && <span className="text-white/25">·</span>}
            <span className="text-white/60 truncate">{user.email}</span>
          </div>
        </div>
        <button
          onClick={() => void logout()}
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/14 hover:border-rose-400/40 text-sm font-semibold text-white flex items-center gap-2 self-start sm:self-auto transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Chiqish</span>
        </button>
      </div>

      {isAdminEligible && !adminUnlocked && (
        <div className="glass-panel rounded-2xl p-5 border border-amber-400/35 space-y-3.5">
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {adminCodeMode === 'setup_required'
                  ? 'Admin maxfiy kodini o\'rnatish'
                  : 'Admin panelga kirish (Maxfiy kod)'}
              </span>
            </p>
            <p className="text-xs text-white/70 leading-relaxed">
              {adminCodeMode === 'setup_required'
                ? 'Hali maxfiy kod o\'rnatilmagan. Kamida 6 ta belgili maxfiy kod belgilang (bu oyna faqat rasmiy admin akkauntlarda ko\'rinadi).'
                : 'Bu oyna faqat rasmiy admin akkauntlariga ko\'rinadi. Admin panelni ochish uchun maxfiy kodni kiriting.'}
            </p>
          </div>

          {adminCodeFeedback && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                adminCodeFeedback.type === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                  : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
              }`}
            >
              {adminCodeFeedback.text}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = adminCodeInput.trim();
              if (!trimmed) {
                setAdminCodeFeedback({ type: 'err', text: 'Maxfiy kodni kiriting.' });
                return;
              }
              setAdminCodeBusy(true);
              setAdminCodeFeedback(null);
              try {
                const unlockViaFirestore = async (codeToCheck: string) => {
                  if (Date.now() < adminLockUntil) {
                    setAdminCodeFeedback({
                      type: 'err',
                      text: 'Juda ko\'p noto\'g\'ri urinish. Biroz kutib qayta urinib ko\'ring.',
                    });
                    return;
                  }
                  const secRef = doc(db, 'settings', 'admin_security');
                  const snap = await getDoc(secRef);
                  if (!snap.exists()) {
                    if (codeToCheck.length < 6 || codeToCheck.length > 64) {
                      setAdminCodeMode('setup_required');
                      setAdminCodeFeedback({
                        type: 'err',
                        text: 'Maxfiy kod kamida 6 ta belgidan iborat bo\'lsin. Uni shu yerda bir marta o\'rnating.',
                      });
                      return;
                    }
                    const hashed = await hashAdminSecret(codeToCheck);
                    await setDoc(secRef, {
                      ...hashed,
                      updatedAt: serverTimestamp(),
                    });
                    setAdminCodeBackend('firestore');
                    setAdminCodeMode('claimed');
                    setAdminFailCount(0);
                    setAdminUnlockToken(`fs_unlocked:${Date.now()}`);
                    setAdminCodeInput('');
                    setFeedback({ type: 'ok', text: 'Admin maxfiy kodi o\'rnatildi va panel ochildi!' });
                    onOpenAdmin?.();
                    return;
                  }
                  const secData = snap.data() as AdminSecurityDoc;
                  const ok = await verifyAdminSecret(codeToCheck, secData);
                  if (!ok) {
                    const nextFails = adminFailCount + 1;
                    setAdminFailCount(nextFails);
                    if (nextFails >= 5) {
                      setAdminLockUntil(Date.now() + 15 * 60 * 1000);
                      setAdminFailCount(0);
                      setAdminCodeFeedback({
                        type: 'err',
                        text: '5 marta noto\'g\'ri kiritildi. 15 daqiqadan so\'ng qayta urinib ko\'ring.',
                      });
                      return;
                    }
                    setAdminCodeFeedback({
                      type: 'err',
                      text: `Maxfiy kod noto'g'ri. Qolgan urinishlar: ${5 - nextFails} ta.`,
                    });
                    return;
                  }
                  setAdminCodeBackend('firestore');
                  setAdminCodeMode('claimed');
                  setAdminFailCount(0);
                  setAdminUnlockToken(`fs_unlocked:${Date.now()}`);
                  setAdminCodeInput('');
                  setFeedback({ type: 'ok', text: 'Admin panel muvaffaqiyatli ochildi!' });
                  onOpenAdmin?.();
                };

                if (adminCodeBackend === 'firestore') {
                  await unlockViaFirestore(trimmed);
                  return;
                }

                const idToken = await user.getIdToken();
                const endpoint =
                  adminCodeMode === 'setup_required'
                    ? '/api/admin/setup-code'
                    : '/api/admin/unlock';
                const postAdmin = async (url: string, tokenToUse: string) =>
                  fetch(url, {
                    method: 'POST',
                    cache: 'no-store',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${tokenToUse}`,
                    },
                    body: JSON.stringify({ code: trimmed }),
                  });

                let res = await postAdmin(endpoint, idToken);
                if (res.status === 404 || res.status === 405) {
                  // Static published hosting (e.g. ais-pre) has no Express /api route — verify via Firestore PBKDF2 hash
                  await unlockViaFirestore(trimmed);
                  return;
                }
                if (res.status === 403) {
                  const freshToken = await user.getIdToken(true);
                  res = await postAdmin(endpoint, freshToken);
                }
                let data = (await res.json().catch(() => ({}))) as {
                  unlocked?: boolean;
                  unlockToken?: string;
                  mode?: 'env' | 'claimed';
                  source?: 'env' | 'claimed';
                  code?: string;
                  error?: string;
                };
                if (
                  endpoint === '/api/admin/setup-code' &&
                  (res.status === 409 || data.code === 'already_configured')
                ) {
                  setAdminCodeMode(data.mode || 'env');
                  const activeToken = await user.getIdToken();
                  res = await postAdmin('/api/admin/unlock', activeToken);
                  if (res.status === 404 || res.status === 405) {
                    await unlockViaFirestore(trimmed);
                    return;
                  }
                  data = (await res.json().catch(() => ({}))) as {
                    unlocked?: boolean;
                    unlockToken?: string;
                    mode?: 'env' | 'claimed';
                    source?: 'env' | 'claimed';
                    code?: string;
                    error?: string;
                  };
                }
                if (!res.ok || !data.unlocked || !data.unlockToken) {
                  if (data.code === 'setup_required') {
                    setAdminCodeMode('setup_required');
                  }
                  let errText = data.error || '';
                  if (res.status === 403 && !errText) {
                    errText = 'Ruxsat rad etildi (403). Chiqib qayta kiring.';
                  } else if (res.status >= 500) {
                    errText = `Server xatosi (${res.status}). Birozdan so'ng qayta urinib ko'ring.`;
                  } else if (res.status === 401 && data.source === 'claimed') {
                    errText =
                      'Maxfiy kod noto\'g\'ri: bu serverda Secrets emas, avvalgi vaqtinchalik kod faol.';
                  } else if (res.status === 401 && data.source === 'env') {
                    errText =
                      'Maxfiy kod noto\'g\'ri. Kodning harf va raqamlarini (0 nol va O harfini) tekshirib qayta kiriting.';
                  } else if (!errText) {
                    errText = `So'rov amalga oshmadi (HTTP ${res.status}). Sahifani yangilab qayta urinib ko'ring.`;
                  }
                  setAdminCodeFeedback({
                    type: 'err',
                    text: errText,
                  });
                  return;
                }
                // Sync salted PBKDF2-SHA256 hash into Firestore once so published static browser links accept the exact same code
                try {
                  const secRef = doc(db, 'settings', 'admin_security');
                  const existingSec = await getDoc(secRef);
                  if (!existingSec.exists()) {
                    const hashed = await hashAdminSecret(trimmed);
                    await setDoc(secRef, {
                      ...hashed,
                      updatedAt: serverTimestamp(),
                    });
                  }
                } catch {
                  // non-fatal sync
                }
                setAdminUnlockToken(data.unlockToken);
                if (data.mode) setAdminCodeMode(data.mode);
                setAdminCodeInput('');
                setFeedback({ type: 'ok', text: 'Admin panel muvaffaqiyatli ochildi!' });
                onOpenAdmin?.();
              } catch {
                setAdminCodeFeedback({
                  type: 'err',
                  text: 'Tizim bilan bog\'lanib bo\'lmadi. Sahifani yangilab qayta urinib ko\'ring.',
                });
              } finally {
                setAdminCodeBusy(false);
              }
            }}
            className="flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <div className="relative flex-1 max-w-xs">
              <input
                type={showAdminCode ? 'text' : 'password'}
                name="admin_secret_code"
                value={adminCodeInput}
                onChange={(e) => setAdminCodeInput(e.target.value)}
                placeholder={
                  adminCodeMode === 'setup_required'
                    ? 'Yangi maxfiy kod (kamida 6 belgi)'
                    : 'Maxfiy kodni kiriting'
                }
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                data-lpignore="true"
                className="glass-input w-full rounded-xl pl-4 pr-10 py-2.5 text-base sm:text-sm font-mono text-white placeholder:text-white/35"
              />
              <button
                type="button"
                onClick={() => setShowAdminCode((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/45 hover:text-white cursor-pointer"
                aria-label={showAdminCode ? 'Kodni yashirish' : 'Kodni ko\'rsatish'}
              >
                {showAdminCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={adminCodeBusy || !adminCodeInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold cursor-pointer disabled:opacity-55 transition-colors self-start sm:self-auto"
            >
              {adminCodeBusy
                ? 'Tekshirilmoqda...'
                : adminCodeMode === 'setup_required'
                ? 'Kodni o\'rnatish'
                : 'Tasdiqlash'}
            </button>
          </form>
        </div>
      )}

      {isAdminEligible && adminUnlocked && (
        <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-emerald-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
            <span className="font-semibold">Admin panel ochiq</span>
          </div>
          <div className="flex items-center gap-2">
            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold cursor-pointer"
              >
                Admin panelga o'tish
              </button>
            )}
            <button
              type="button"
              onClick={() => setAdminUnlockToken(null)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/14 text-xs font-semibold text-white cursor-pointer"
            >
              Qulflash
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-sm border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
              : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Inventory & Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel-soft rounded-2xl p-5">
          <p className="text-xs text-white/55">Joriy Rank</p>
          <p
            className={`mt-1.5 text-2xl font-bold ${
              isAdmin || profile?.rank === 'ADMIN'
                ? 'text-rose-300'
                : profile?.rank === 'ACE+'
                ? 'text-amber-300'
                : profile?.rank === 'ACE'
                ? 'text-purple-300'
                : 'text-white'
            }`}
          >
            {isAdmin || profile?.rank === 'ADMIN'
              ? 'ADMIN'
              : profile?.rank === 'PLAYER'
              ? 'Oddiy'
              : profile?.rank || 'Oddiy'}
          </p>
        </div>
        <div className="glass-panel-soft rounded-2xl p-5">
          <p className="text-xs text-white/55">Shards balansi</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
            {formatNum(profile?.shards || 0)}
          </p>
        </div>
        <div className="glass-panel-soft rounded-2xl p-5">
          <p className="text-xs text-white/55">Jami kalitlar</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
            {formatNum(profile?.totalKeys || 0)}
          </p>
        </div>
        <div className="glass-panel-soft rounded-2xl p-5">
          <p className="text-xs text-white/55">Jami donate</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums">
            {formatUZS(profile?.totalSpent || 0)}
          </p>
        </div>
      </div>

      {/* CASELAR & PROMOCODELAR (Kabinet) */}
      <CasesAndPromosSection
        userId={user.uid}
        profile={profile}
        onGoToStore={onGoToStore}
      />

      {/* SAVAT (Saved Cart Section) */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-xl font-bold text-white">Savat</h2>
              <p className="text-xs text-white/60">
                Do'kondan saqlangan tovarlaringiz shu yerda turadi.
              </p>
            </div>
          </div>

          {cart.length > 0 && (
            <button
              onClick={onOpenCheckout}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs sm:text-sm font-bold transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              To'lovga o'tish ({formatUZS(cartTotal)})
            </button>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <p className="text-sm text-white/60">Savatingizda hozircha tovar yo'q.</p>
            <button
              onClick={onGoToStore}
              className="px-4 py-2 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
            >
              Do'konga o'tish
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {cart.map((item) => (
              <div
                key={item.id}
                className="p-5 sm:px-6 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{item.name}</p>
                  <p className="text-xs text-white/55 font-mono tabular-nums">
                    {formatUZS(item.unitPrice)} / dona
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {item.category !== 'rank' && (
                    <div className="flex items-center gap-1 bg-black/40 border border-white/12 rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(item.id, -1)}
                        className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                        aria-label="Kamaytirish"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-xs text-white w-6 text-center tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(item.id, 1)}
                        className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                        aria-label="Oshirish"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <span className="font-mono text-sm font-bold text-amber-300 tabular-nums w-28 text-right">
                    {formatUZS(item.unitPrice * item.qty)}
                  </span>

                  <button
                    type="button"
                    onClick={() => onRemoveCartItem(item.id)}
                    className="p-1.5 text-white/45 hover:text-rose-300 transition-colors cursor-pointer"
                    aria-label="O'chirish"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Keys Breakdown */}
      <div className="glass-panel rounded-2xl p-6">
        <h2 className="text-lg font-bold text-white mb-4">Sandiq kalitlari</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div className="border-r border-white/10 last:border-r-0 pr-3">
            <p className="text-xs text-yellow-300/85">GOLD KEYS</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums mt-1">
              {formatNum(profile?.keysGold || 0)}
            </p>
          </div>
          <div className="sm:border-r border-white/10 pr-3">
            <p className="text-xs text-sky-300/85">PRIME KEYS</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums mt-1">
              {formatNum(profile?.keysPrime || 0)}
            </p>
          </div>
          <div className="border-r border-white/10 pr-3">
            <p className="text-xs text-rose-300/85">CRIMSON KEYS</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums mt-1">
              {formatNum(profile?.keysCrimson || 0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-purple-300/85">AMETIS KEYS</p>
            <p className="font-mono text-xl font-bold text-white tabular-nums mt-1">
              {formatNum(profile?.keysAmetis || 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Profile Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Identity & Avatar */}
        <section className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-6">
          <h2 className="text-xl font-bold text-white">Profil va avatar</h2>

          <div className="flex flex-wrap items-center gap-5">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.nickname}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover bg-black/40 border border-white/20"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-2xl font-bold text-amber-200">
                {(profile?.nickname || 'P').slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/16 text-xs font-semibold text-white cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <Camera className="w-4 h-4 text-amber-300" />
                <span>
                  {uploadingAvatar ? 'Yuklanmoqda...' : 'Qurilmadan rasm yuklash'}
                </span>
              </label>
              <p className="text-xs text-white/50">
                JPG, PNG yoki WEBP · Avtomatik moslashtiriladi
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs text-white/60 mb-2.5">Yoki tayyor avatarni tanlang</p>
            <div className="grid grid-cols-4 gap-3">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => void handlePresetAvatar(preset.url)}
                  className={`rounded-xl overflow-hidden border transition-colors cursor-pointer aspect-square ${
                    profile?.avatarUrl === preset.url
                      ? 'border-amber-400'
                      : 'border-white/15 hover:border-white/35'
                  }`}
                  title={preset.label}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveNickname} className="space-y-3 pt-2 border-t border-white/10">
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">
                Username (takrorlanmas Minecraft Nick)
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="glass-input w-full rounded-xl px-4 py-2.5 text-base sm:text-sm text-white"
              />
              <span className="block text-[11px] text-white/45 mt-1">
                2–32 belgi: harf, raqam, "_" yoki "-". Har bir username faqat 1 kishiga tegishli.
              </span>
            </label>
            <button
              type="submit"
              disabled={savingNick}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingNick ? 'Saqlanmoqda...' : 'Username saqlash'}</span>
            </button>
          </form>
        </section>

        {/* EXACT 4 Material Backgrounds: Netherite, Diamond, Zumrad, Oltin */}
        <section className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-xl font-bold text-white">Orqa fon</h2>
            <p className="mt-1 text-xs text-white/60">
              Qishki Yangi Yil (Qorbobo va archa) yoki Netherite, Diamond, Zumrad, Oltin mavzusini tanlang — sayt foni darhol o'zgaradi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {BG_PRESETS.map((bg) => {
              const active = activeBgPreset === bg.id;
              const isWinter = bg.id === 'winter';
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => void handleBgPreset(bg.id)}
                  className={`rounded-2xl overflow-hidden border-2 text-left transition-all cursor-pointer ${
                    isWinter ? 'sm:col-span-2' : ''
                  } ${
                    active ? 'border-white shadow-lg' : 'border-white/15 hover:border-white/35'
                  }`}
                >
                  <div
                    className={`${
                      isWinter ? 'aspect-[21/9]' : 'aspect-[16/9]'
                    } w-full relative overflow-hidden bg-[#090a0f]`}
                  >
                    <img
                      src={bg.image}
                      alt={bg.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    {active && (
                      <span
                        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full text-[#090a0d] flex items-center justify-center shadow"
                        style={{ backgroundColor: bg.accentHex }}
                      >
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: bg.accentHex }}
                      />
                      <span className="text-sm font-bold text-white drop-shadow">{bg.label}</span>
                    </div>
                  </div>
                  <p className="px-3.5 py-2.5 text-xs text-white/70 bg-black/40">{bg.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-sky-500/[0.08] border border-sky-300/25 p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-400/15 border border-sky-300/30 flex items-center justify-center shrink-0">
                  <Snowflake className="w-4 h-4 text-sky-200" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">Qishki Event (Yangi Yil)</p>
                  <p className="text-xs text-white/65 mt-0.5">
                    Qor yog'ishi, bayram chiroqlari va Yangi Yil bannerini yoqish yoki o'chirish.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={winterEventEnabled}
                aria-label="Qishki Eventni yoqish yoki o'chirish"
                onClick={() => setWinterEventEnabled(!winterEventEnabled)}
                className="flex items-center gap-2.5 self-start sm:self-center shrink-0 cursor-pointer group"
              >
                <span
                  className={`text-xs font-semibold ${
                    winterEventEnabled ? 'text-sky-200' : 'text-white/55'
                  }`}
                >
                  {winterEventEnabled ? 'Yoqilgan' : "O'chirilgan"}
                </span>
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                    winterEventEnabled
                      ? 'bg-sky-500 border-sky-300/60'
                      : 'bg-white/12 border-white/20'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      winterEventEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Password Management Section */}
      <section className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-white">
                {hasPasswordProvider ? 'Parolni almashtirish' : 'Parol o\'rnatish'}
              </h2>
              <p className="text-xs text-white/60">
                {hasPasswordProvider
                  ? 'Hozirgi parolni tasdiqlab, yangi parol belgilashingiz mumkin.'
                  : 'Akkauntingizga parol o\'rnating — Gmail va parol orqali kirish uchun.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={sendingReset}
            onClick={() => void handleSendResetLink()}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/14 text-xs font-semibold text-white inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer disabled:opacity-60"
          >
            <Mail className="w-3.5 h-3.5 text-amber-300" />
            <span>{sendingReset ? 'Yuborilmoqda...' : 'Gmailga tiklash xati'}</span>
          </button>
        </div>

        {pwFeedback && (
          <div
            className={`p-3.5 rounded-xl text-xs sm:text-sm border ${
              pwFeedback.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : 'bg-rose-500/15 border-rose-400/35 text-rose-100'
            }`}
          >
            {pwFeedback.text}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          {hasPasswordProvider && (
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Hozirgi parol</span>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Hozirgi parol"
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/35"
              />
            </label>
          )}

          <label className="block">
            <span className="block text-xs text-white/70 mb-1.5">Yangi parol</span>
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kamida 6 ta belgi"
              className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/35"
            />
          </label>

          <label className="block">
            <span className="block text-xs text-white/70 mb-1.5">Yangi parolni tasdiqlang</span>
            <div className="relative">
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Qaytadan kiriting"
                className="glass-input w-full rounded-xl pl-4 pr-11 py-2.5 text-sm text-white placeholder:text-white/35"
              />
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/45 hover:text-white cursor-pointer"
                aria-label={showPasswords ? 'Parolni yashirish' : 'Parolni ko\'rsatish'}
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <div className={hasPasswordProvider ? 'md:col-span-3' : 'md:col-span-1'}>
            <button
              type="submit"
              disabled={savingPassword}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {savingPassword
                  ? 'Saqlanmoqda...'
                  : hasPasswordProvider
                  ? 'Parolni almashtirish'
                  : 'Parolni o\'rnatish'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* User Orders History */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-white/10">
          <h2 className="text-xl font-bold text-white">Mening buyurtmalarim</h2>
          <p className="mt-1 text-xs text-white/60">
            Chek tekshiruv holati real vaqtda yangilanadi.
          </p>
        </div>

        {ordersLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center text-sm text-white/55">
            Siz hali buyurtma bermagansiz.
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {orders.map((order) => {
              const st = statusDisplay(order.status);
              const Icon = st.icon;
              return (
                <div
                  key={order.orderId}
                  className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-white">{order.itemsSummary}</p>
                    <p className="text-xs text-white/55">
                      Nick: {order.nickname}
                      <span className="mx-2 text-white/25">·</span>
                      <span>{formatDate(order.createdAt)}</span>
                      <span className="mx-2 text-white/25">·</span>
                      <span className="font-mono">{order.orderId}</span>
                    </p>
                    {order.adminNote && (
                      <p className="text-xs text-white/75 pt-1">
                        Admin izohi: {order.adminNote}
                      </p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {formatUZS(order.totalPrice)}
                    </span>
                    <span className={`text-xs font-semibold flex items-center gap-1.5 ${st.cls}`}>
                      <Icon className="w-3.5 h-3.5" />
                      <span>{st.label}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Public Registered Usernames in Kabinet (strictly no PII/Gmail) */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Saytdagi username&apos;lar</h2>
            <p className="mt-1 text-xs text-white/60">
              Band qilingan o&apos;yinchi nomlari ({playersList.length} ta). Bir username faqat 1 kishiga beriladi.
            </p>
          </div>
          <button
            type="button"
            disabled={playersLoading}
            onClick={() => void loadPlayersList()}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/14 text-xs font-semibold text-white cursor-pointer disabled:opacity-55"
          >
            {playersLoading ? 'Yangilanmoqda...' : 'Yangilash'}
          </button>
        </div>

        {playersLoading && playersList.length === 0 ? (
          <div className="p-8 text-center text-sm text-white/60">Yuklanmoqda...</div>
        ) : playersList.length === 0 ? (
          <div className="p-8 text-center text-sm text-white/60">
            Hozircha ro&apos;yxatdan o&apos;tgan username&apos;lar yo&apos;q.
          </div>
        ) : (
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {playersList.map((p) => {
              const isMe = p.uid === user.uid;
              return (
                <div
                  key={p.uid}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${
                    isMe
                      ? 'bg-amber-500/12 border-amber-400/35'
                      : 'bg-black/30 border-white/10'
                  }`}
                >
                  <span className="font-mono text-sm text-white truncate">
                    @{p.nickname}
                    {isMe && <span className="ml-1.5 text-[11px] font-sans text-amber-300">(Siz)</span>}
                  </span>
                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      p.rank === 'ADMIN'
                        ? 'text-rose-300'
                        : p.rank === 'ACE+'
                        ? 'text-amber-300'
                        : p.rank === 'ACE'
                        ? 'text-purple-300'
                        : 'text-white/50'
                    }`}
                  >
                    {p.rank === 'PLAYER' ? 'Oddiy' : p.rank}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
