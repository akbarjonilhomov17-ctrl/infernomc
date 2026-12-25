import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  inMemoryPersistence,
  linkWithPopup,
  onAuthStateChanged,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { DEFAULT_SERVER_SETTINGS } from '../lib/catalog';
import { sanitizeNickname } from '../lib/imageUtils';
import {
  BgPreset,
  isAdminEmail,
  isAuthorizedAdmin,
  isReservedAdminUsername,
  PlayerProfile,
  ServerSettings,
} from '../types';

const THEME_STORAGE_KEY = 'inferno_bg_theme_v1';

interface AuthContextValue {
  user: User | null;
  profile: PlayerProfile | null;
  settings: ServerSettings;
  authReady: boolean;
  isAdmin: boolean;
  isAdminEligible: boolean;
  adminUnlocked: boolean;
  adminUnlockToken: string | null;
  setAdminUnlockToken: (token: string | null) => void;
  activeBgPreset: BgPreset;
  setActiveBgPreset: (preset: BgPreset) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, nickname: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  verifyAdminWithGoogle: () => Promise<boolean>;
  reloadAuthUser: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateUserProfile: (patch: {
    nickname?: string;
    avatarUrl?: string;
    bgPreset?: BgPreset;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

function defaultNicknameFromUser(u: User, preferred?: string): string {
  const candidate =
    preferred?.trim() ||
    u.displayName?.trim() ||
    u.email?.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '') ||
    'Player';
  const cleaned = sanitizeNickname(candidate);
  return cleaned.length >= 2 ? cleaned : 'Player';
}

function isValidThemeId(v?: string | null): v is BgPreset {
  return v === 'netherite' || v === 'diamond' || v === 'emerald' || v === 'gold';
}

function readStoredTheme(): BgPreset {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(val)) return val;
  } catch {
    // ignore storage errors
  }
  return 'netherite';
}

function mergeWithCurrentDefaults(raw: Partial<ServerSettings>): ServerSettings {
  const merged: ServerSettings = {
    ...DEFAULT_SERVER_SETTINGS,
    ...raw,
  };
  if (!merged.serverIp || merged.serverIp === 'play.infernosmp.uz') {
    merged.serverIp = DEFAULT_SERVER_SETTINGS.serverIp;
  }
  if (!merged.serverVersion || merged.serverVersion === '1.20.4 - 1.21.x') {
    merged.serverVersion = DEFAULT_SERVER_SETTINGS.serverVersion;
  }
  if (
    !merged.cardNumber ||
    merged.cardNumber.toLowerCase().includes('kiriting')
  ) {
    merged.cardNumber = DEFAULT_SERVER_SETTINGS.cardNumber;
  }
  if (!merged.cardHolder || merged.cardHolder === 'INFERNO SMP') {
    merged.cardHolder = DEFAULT_SERVER_SETTINGS.cardHolder;
  }
  if (!merged.telegramUrl || merged.telegramUrl === 'https://t.me/infernosmp') {
    merged.telegramUrl = DEFAULT_SERVER_SETTINGS.telegramUrl;
  }
  return merged;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [settings, setSettings] = useState<ServerSettings>(DEFAULT_SERVER_SETTINGS);
  const [activeBgPreset, setActiveBgPresetState] = useState<BgPreset>(readStoredTheme);
  const [authReady, setAuthReady] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [adminUnlockToken, setAdminUnlockTokenState] = useState<string | null>(null);
  const ensureInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingNicknameRef = useRef<string | null>(null);

  const setAdminUnlockToken = useCallback((token: string | null) => {
    setAdminUnlockTokenState(token);
  }, []);

  // authRevision ensures emailVerified changes after reload() recompute isAdmin immediately
  const isAdminEligible = Boolean(user && isAdminEmail(user.email));
  const isAdmin = Boolean(authRevision >= 0 && user && isAuthorizedAdmin(user.email, user.emailVerified));
  const adminUnlocked = Boolean(isAdminEligible && adminUnlockToken);

  // Initial Firestore connectivity test + live server settings listener
  useEffect(() => {
    void testFirestoreConnection();

    const settingsRef = doc(db, 'settings', 'server');
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          setSettings(mergeWithCurrentDefaults(snap.data() as Partial<ServerSettings>));
        } else {
          setSettings(DEFAULT_SERVER_SETTINGS);
        }
      },
      (err) => {
        console.warn('Settings listener warning:', err);
      }
    );
    return unsub;
  }, []);

  // Ensure profile + private PII doc exist atomically without race conditions
  const ensureProfile = useCallback(async (u: User, preferredNickname?: string) => {
    const existingPromise = ensureInFlightRef.current.get(u.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const chosenNick = preferredNickname || pendingNicknameRef.current || undefined;

    const work = (async () => {
      try {
        await u.getIdToken();
      } catch {
        // ignore and proceed
      }

      const profileRef = doc(db, 'profiles', u.uid);
      const privRef = doc(db, 'user_private', u.uid);
      const providerId: 'google' | 'password' = 'password';

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(profileRef);
          if (!snap.exists()) {
            const nick = defaultNicknameFromUser(u, chosenNick);
            tx.set(profileRef, {
              uid: u.uid,
              nickname: nick,
              avatarUrl: u.photoURL ? u.photoURL.slice(0, 1000) : '',
              rank: 'PLAYER' as const,
              shards: 0,
              keysGold: 0,
              keysPrime: 0,
              keysCrimson: 0,
              keysAmetis: 0,
              totalKeys: 0,
              totalSpent: 0,
              ordersCount: 0,
              bgPreset: 'netherite' as const,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `profiles/${u.uid}`);
      }

      try {
        const email = (u.email || `${u.uid}@unknown.local`).slice(0, 160);
        await runTransaction(db, async (tx) => {
          const privSnap = await tx.get(privRef);
          if (!privSnap.exists()) {
            tx.set(privRef, {
              uid: u.uid,
              email,
              authProvider: providerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `user_private/${u.uid}`);
      } finally {
        pendingNicknameRef.current = null;
      }
    })();

    ensureInFlightRef.current.set(u.uid, work);
    try {
      await work;
    } finally {
      ensureInFlightRef.current.delete(u.uid);
    }
  }, []);

  // Subscribe to auth state changes (auto-restores valid session and clears deleted accounts)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          await currentUser.reload();
        } catch (reloadErr) {
          const code =
            typeof reloadErr === 'object' && reloadErr !== null && 'code' in reloadErr
              ? String((reloadErr as { code?: string }).code)
              : '';
          if (
            code === 'auth/user-not-found' ||
            code === 'auth/user-disabled' ||
            code === 'auth/user-token-expired' ||
            code === 'auth/invalid-user-token'
          ) {
            await signOut(auth).catch(() => {});
            setUser(null);
            setProfile(null);
            setAuthReady(true);
            return;
          }
        }
        const freshUser = auth.currentUser ?? currentUser;
        setUser(freshUser);
        try {
          await ensureProfile(freshUser);
        } catch (err) {
          console.error('ensureProfile failed:', err);
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureProfile]);

  // Real-time profile sync for logged-in user (reflects admin deliveries immediately!)
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const profileRef = doc(db, 'profiles', user.uid);
    const unsub = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const p = snap.data() as PlayerProfile;
          const userIsAdmin = isAuthorizedAdmin(user.email, user.emailVerified);
          if (userIsAdmin && p.rank !== 'ADMIN') {
            updateDoc(profileRef, {
              rank: 'ADMIN',
              updatedAt: serverTimestamp(),
            }).catch((err) => {
              console.warn('Admin rank sync skipped:', err);
            });
            setProfile({ ...p, rank: 'ADMIN' });
          } else {
            setProfile(p);
          }
          if (isValidThemeId(p.bgPreset)) {
            setActiveBgPresetState(p.bgPreset);
            try {
              window.localStorage.setItem(THEME_STORAGE_KEY, p.bgPreset);
            } catch {
              // ignore
            }
          }
        } else {
          setProfile(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `profiles/${user.uid}`);
      }
    );
    return unsub;
  }, [authReady, user?.uid]);

  // Immediately promote profile.rank to 'ADMIN' once emailVerified flips true via reloadAuthUser()
  useEffect(() => {
    if (!authReady || !user?.uid || !isAdmin || !profile || profile.rank === 'ADMIN') return;
    const profileRef = doc(db, 'profiles', user.uid);
    updateDoc(profileRef, {
      rank: 'ADMIN',
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      console.warn('Admin rank sync skipped:', err);
    });
  }, [authReady, user?.uid, isAdmin, profile]);

  const ensureAuthPersistence = useCallback(async () => {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch {
        try {
          await setPersistence(auth, inMemoryPersistence);
        } catch {
          // continue with Firebase default persistence
        }
      }
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      await ensureAuthPersistence();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await ensureProfile(cred.user);
      setAuthRevision((v) => v + 1);
    },
    [ensureAuthPersistence, ensureProfile]
  );

  const registerWithEmail = useCallback(
    async (email: string, password: string, nickname: string) => {
      await ensureAuthPersistence();
      const trimmedEmail = email.trim();
      const cleanNick = sanitizeNickname(nickname);
      if (isReservedAdminUsername(cleanNick) && !isAdminEmail(trimmedEmail)) {
        throw new Error('Bu username faqat rasmiy adminlar uchun band qilingan.');
      }
      pendingNicknameRef.current = cleanNick.length >= 2 ? cleanNick : null;
      try {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (cleanNick.length >= 2) {
          try {
            await updateProfile(cred.user, { displayName: cleanNick });
          } catch {
            // non-fatal
          }
        }
        await ensureProfile(cred.user, cleanNick);
        setAuthRevision((v) => v + 1);
      } catch (err) {
        pendingNicknameRef.current = null;
        throw err;
      }
    },
    [ensureAuthPersistence, ensureProfile]
  );

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('Tizimga kirmagansiz.');
    await current.reload();
    if (current.emailVerified) {
      setUser(auth.currentUser);
      setAuthRevision((v) => v + 1);
      return;
    }
    await sendEmailVerification(current);
  }, []);

  const verifyAdminWithGoogle = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('Tizimga kirmagansiz.');
    if (!isAdminEmail(current.email)) {
      throw new Error('Faqat rasmiy admin akkauntlari uchun.');
    }
    if (current.emailVerified) {
      setUser(auth.currentUser);
      setAuthRevision((v) => v + 1);
      return true;
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      login_hint: current.email || '',
      prompt: 'select_account',
    });
    try {
      await linkWithPopup(current, provider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      if (code !== 'auth/provider-already-linked') {
        throw err;
      }
    }
    await current.reload();
    await current.getIdToken(true);
    setUser(auth.currentUser);
    setAuthRevision((v) => v + 1);
    return Boolean(auth.currentUser?.emailVerified);
  }, []);

  const reloadAuthUser = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    setUser(auth.currentUser);
    setAuthRevision((v) => v + 1);
    return Boolean(auth.currentUser?.emailVerified);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setAdminUnlockTokenState(null);
  }, []);

  const updateUserProfile = useCallback(
    async (patch: { nickname?: string; avatarUrl?: string; bgPreset?: BgPreset }) => {
      if (!user) throw new Error('Tizimga kirmagansiz.');
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.nickname !== undefined) {
        const nick = sanitizeNickname(patch.nickname);
        if (nick.length < 2) throw new Error('Nick kamida 2 ta belgidan iborat bo\'lishi kerak.');
        if (isReservedAdminUsername(nick) && !isAdminEmail(user.email)) {
          throw new Error('Bu username faqat rasmiy adminlar uchun band qilingan.');
        }
        payload.nickname = nick;
      }
      if (patch.avatarUrl !== undefined) {
        if (patch.avatarUrl.length > 160000) throw new Error('Avatar rasmi juda katta.');
        payload.avatarUrl = patch.avatarUrl;
      }
      if (patch.bgPreset !== undefined) {
        payload.bgPreset = patch.bgPreset;
      }
      try {
        await updateDoc(doc(db, 'profiles', user.uid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${user.uid}`);
      }
    },
    [user]
  );

  const setActiveBgPreset = useCallback(
    async (preset: BgPreset) => {
      // Update immediately in UI and localStorage so background changes instantaneously
      setActiveBgPresetState(preset);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, preset);
      } catch {
        // ignore
      }
      if (user) {
        await updateUserProfile({ bgPreset: preset });
      }
    },
    [user, updateUserProfile]
  );

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'profiles', user.uid));
      if (snap.exists()) setProfile(snap.data() as PlayerProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `profiles/${user.uid}`);
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        settings,
        authReady,
        isAdmin,
        isAdminEligible,
        adminUnlocked,
        adminUnlockToken,
        setAdminUnlockToken,
        activeBgPreset,
        setActiveBgPreset,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        verifyAdminWithGoogle,
        reloadAuthUser,
        logout,
        updateUserProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
