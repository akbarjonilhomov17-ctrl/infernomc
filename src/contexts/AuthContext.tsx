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
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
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
import { isValidUsernameFormat, sanitizeNickname, toUsernameKey } from '../lib/imageUtils';
import {
  BgPreset,
  isAdminEmail,
  isAuthorizedAdmin,
  isReservedAdminUsername,
  PlayerProfile,
  ServerSettings,
} from '../types';

const THEME_STORAGE_KEY = 'inferno_bg_theme_v1';
const WINTER_EVENT_STORAGE_KEY = 'inferno_winter_event_v1';
const WINTER_BG_INTRO_KEY = 'inferno_winter_bg_intro_v1';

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
  winterEventEnabled: boolean;
  setWinterEventEnabled: (enabled: boolean) => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, nickname: string) => Promise<void>;
  isUsernameTaken: (nickname: string, excludeUid?: string) => Promise<boolean>;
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
  return (
    v === 'winter' ||
    v === 'netherite' ||
    v === 'diamond' ||
    v === 'emerald' ||
    v === 'gold'
  );
}

function readStoredWinterEvent(): boolean {
  try {
    const val = window.localStorage.getItem(WINTER_EVENT_STORAGE_KEY);
    if (val === '0' || val === 'false') return false;
    if (val === '1' || val === 'true') return true;
  } catch {
    // ignore storage errors (Safari Private / restricted iframe)
  }
  return true;
}

let justAppliedWinterIntro = false;

function readStoredTheme(): BgPreset {
  try {
    if (readStoredWinterEvent() && !window.localStorage.getItem(WINTER_BG_INTRO_KEY)) {
      window.localStorage.setItem(WINTER_BG_INTRO_KEY, '1');
      window.localStorage.setItem(THEME_STORAGE_KEY, 'winter');
      justAppliedWinterIntro = true;
      return 'winter';
    }
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(val)) return val;
  } catch {
    // ignore storage errors
  }
  return readStoredWinterEvent() ? 'winter' : 'netherite';
}

function mergeWithCurrentDefaults(raw: Partial<ServerSettings>): ServerSettings {
  const merged: ServerSettings = {
    ...DEFAULT_SERVER_SETTINGS,
    ...raw,
  };
  if (!merged.serverName || merged.serverName.trim().toUpperCase() === 'INFERNO SMP') {
    merged.serverName = DEFAULT_SERVER_SETTINGS.serverName;
  }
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
  const [winterEventEnabled, setWinterEventEnabledState] = useState<boolean>(readStoredWinterEvent);
  const [authReady, setAuthReady] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [adminUnlockToken, setAdminUnlockTokenState] = useState<string | null>(null);
  const ensureInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingNicknameRef = useRef<string | null>(null);
  const winterIntroAppliedRef = useRef<boolean>(justAppliedWinterIntro);

  const adminUnlockStorageKey = (uid: string) => `inferno_admin_unlock_v1:${uid}`;

  const readStoredAdminUnlock = useCallback((uid: string, email?: string | null): string | null => {
    if (!uid || !email || !isAdminEmail(email)) return null;
    try {
      const raw = window.localStorage.getItem(adminUnlockStorageKey(uid));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { uid?: string; email?: string; token?: string };
      if (
        parsed.uid === uid &&
        typeof parsed.email === 'string' &&
        parsed.email.toLowerCase() === email.trim().toLowerCase() &&
        typeof parsed.token === 'string' &&
        parsed.token.length > 0
      ) {
        return parsed.token;
      }
      window.localStorage.removeItem(adminUnlockStorageKey(uid));
    } catch {
      // ignore storage errors (Safari Private / restricted iframe)
    }
    return null;
  }, []);

  const setAdminUnlockToken = useCallback(
    (token: string | null) => {
      setAdminUnlockTokenState(token);
      const current = auth.currentUser;
      if (!current?.uid) return;
      try {
        const key = adminUnlockStorageKey(current.uid);
        if (token && current.email && isAdminEmail(current.email)) {
          window.localStorage.setItem(
            key,
            JSON.stringify({
              uid: current.uid,
              email: current.email.trim().toLowerCase(),
              token,
              unlockedAt: Date.now(),
            })
          );
        } else {
          window.localStorage.removeItem(key);
        }
      } catch {
        // ignore storage errors
      }
    },
    []
  );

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
      const hasGoogle = u.providerData.some((p) => p.providerId === 'google.com');
      const providerId: 'google' | 'password' = hasGoogle ? 'google' : 'password';

      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(profileRef);
          if (!snap.exists()) {
            const baseNick = defaultNicknameFromUser(u, chosenNick);
            let finalNick = baseNick;
            let finalKey = toUsernameKey(finalNick);
            if (finalKey.length < 2) {
              finalNick = `Player_${u.uid.slice(0, 6)}`;
              finalKey = toUsernameKey(finalNick);
            }
            const candidateRef = doc(db, 'usernames', finalKey);
            const claimSnap = await tx.get(candidateRef);
            let claimRefToUse = candidateRef;
            if (claimSnap.exists() && claimSnap.data()?.uid !== u.uid) {
              const suffix = u.uid.slice(0, 5).toLowerCase();
              finalNick = `${baseNick.slice(0, 26)}_${suffix}`;
              finalKey = toUsernameKey(finalNick);
              claimRefToUse = doc(db, 'usernames', finalKey);
            }
            const claimAllowed =
              !isReservedAdminUsername(finalNick) || isAdminEmail(u.email);
            const safeNick = claimAllowed ? finalNick : `Player_${u.uid.slice(0, 6)}`;
            const safeKey = toUsernameKey(safeNick);
            const safeClaimRef = claimAllowed ? claimRefToUse : doc(db, 'usernames', safeKey);
            tx.set(profileRef, {
              uid: u.uid,
              nickname: safeNick,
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
            tx.set(safeClaimRef, {
              uid: u.uid,
              usernameKey: safeKey,
              nickname: safeNick,
              updatedAt: serverTimestamp(),
            });
          } else {
            // Backfill username reservation for existing legacy accounts if unclaimed
            const existingNick = String(snap.data()?.nickname || '');
            const existingKey = toUsernameKey(existingNick);
            if (existingKey.length >= 2) {
              const claimRef = doc(db, 'usernames', existingKey);
              const claimSnap = await tx.get(claimRef);
              if (!claimSnap.exists()) {
                tx.set(claimRef, {
                  uid: u.uid,
                  usernameKey: existingKey,
                  nickname: existingNick,
                  updatedAt: serverTimestamp(),
                });
              }
            }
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

  // Subscribe to auth state changes (instant non-blocking restore + background account check)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setAdminUnlockTokenState(readStoredAdminUnlock(currentUser.uid, currentUser.email));
        setAuthReady(true);

        // Verify account status and ensure profile asynchronously so initial load never stalls
        void (async () => {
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
              setAdminUnlockTokenState(null);
              return;
            }
          }
          const freshUser = auth.currentUser ?? currentUser;
          setUser(freshUser);
          setAuthRevision((v) => v + 1);
          try {
            await ensureProfile(freshUser);
          } catch (err) {
            console.error('ensureProfile failed:', err);
          }
        })();
      } else {
        setUser(null);
        setProfile(null);
        setAdminUnlockTokenState(null);
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ensureProfile, readStoredAdminUnlock]);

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
            if (winterIntroAppliedRef.current && p.bgPreset !== 'winter') {
              // Keep freshly introduced Qishki Yangi Yil wallpaper until user switches
              winterIntroAppliedRef.current = false;
            } else {
              setActiveBgPresetState(p.bgPreset);
              try {
                window.localStorage.setItem(THEME_STORAGE_KEY, p.bgPreset);
              } catch {
                // ignore
              }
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

  // Automatically initialize the 150 single-use case promo codes in Firestore if missing
  useEffect(() => {
    if (!authReady || !user?.uid || (!isAdmin && !isAdminEligible)) return;
    void import('../lib/casePool')
      .then((m) => m.ensureCasePoolSeeded(false))
      .catch((err) => {
        console.warn('Case pool auto-seed warning:', err);
      });
  }, [authReady, user?.uid, isAdmin, isAdminEligible]);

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

  const isUsernameTaken = useCallback(async (rawNick: string, excludeUid?: string) => {
    const key = toUsernameKey(rawNick);
    if (key.length < 2) return false;
    try {
      const claimSnap = await getDoc(doc(db, 'usernames', key));
      if (claimSnap.exists() && claimSnap.data()?.uid !== excludeUid) {
        return true;
      }
    } catch {
      // ignore and fall back to profiles scan
    }
    try {
      const profSnap = await getDocs(query(collection(db, 'profiles'), limit(200)));
      return profSnap.docs.some((d) => {
        if (excludeUid && d.id === excludeUid) return false;
        const n = String(d.data()?.nickname || '');
        return toUsernameKey(n) === key || n.trim().toLowerCase() === rawNick.trim().toLowerCase();
      });
    } catch {
      return false;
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
      if (!isValidUsernameFormat(cleanNick)) {
        throw new Error('Username 2–32 belgi: faqat harf, raqam, "_" yoki "-" ishlating.');
      }
      if (isReservedAdminUsername(cleanNick) && !isAdminEmail(trimmedEmail)) {
        throw new Error('Bu username faqat rasmiy adminlar uchun band qilingan.');
      }
      const taken = await isUsernameTaken(cleanNick);
      if (taken) {
        throw new Error('Bu username allaqachon band! Boshqa username tanlang.');
      }
      pendingNicknameRef.current = cleanNick;
      try {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        try {
          await updateProfile(cred.user, { displayName: cleanNick });
        } catch {
          // non-fatal
        }
        await ensureProfile(cred.user, cleanNick);
        setAuthRevision((v) => v + 1);
      } catch (err) {
        pendingNicknameRef.current = null;
        throw err;
      }
    },
    [ensureAuthPersistence, ensureProfile, isUsernameTaken]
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
    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        window.localStorage.removeItem(adminUnlockStorageKey(uid));
      } catch {
        // ignore
      }
    }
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
      if (patch.avatarUrl !== undefined) {
        if (patch.avatarUrl.length > 160000) throw new Error('Avatar rasmi juda katta.');
        payload.avatarUrl = patch.avatarUrl;
      }
      if (patch.bgPreset !== undefined) {
        payload.bgPreset = patch.bgPreset;
      }

      if (patch.nickname !== undefined) {
        const nick = sanitizeNickname(patch.nickname);
        if (!isValidUsernameFormat(nick)) {
          throw new Error('Username 2–32 belgi: faqat harf, raqam, "_" yoki "-" ishlating.');
        }
        if (isReservedAdminUsername(nick) && !isAdminEmail(user.email)) {
          throw new Error('Bu username faqat rasmiy adminlar uchun band qilingan.');
        }
        const newKey = toUsernameKey(nick);
        const takenInProfiles = await isUsernameTaken(nick, user.uid);
        if (takenInProfiles) {
          throw new Error('Bu username allaqachon band! Boshqa username tanlang.');
        }
        payload.nickname = nick;
        const profileRef = doc(db, 'profiles', user.uid);
        const newClaimRef = doc(db, 'usernames', newKey);
        try {
          await runTransaction(db, async (tx) => {
            const profSnap = await tx.get(profileRef);
            if (!profSnap.exists()) {
              throw new Error('Profil topilmadi.');
            }
            const oldNick = String(profSnap.data()?.nickname || '');
            const oldKey = toUsernameKey(oldNick);
            const newClaimSnap = await tx.get(newClaimRef);
            if (newClaimSnap.exists() && newClaimSnap.data()?.uid !== user.uid) {
              throw new Error('Bu username allaqachon band! Boshqa username tanlang.');
            }
            if (oldKey && oldKey !== newKey && oldKey.length >= 2) {
              const oldClaimRef = doc(db, 'usernames', oldKey);
              const oldClaimSnap = await tx.get(oldClaimRef);
              if (oldClaimSnap.exists() && oldClaimSnap.data()?.uid === user.uid) {
                tx.delete(oldClaimRef);
              }
            }
            tx.set(newClaimRef, {
              uid: user.uid,
              usernameKey: newKey,
              nickname: nick,
              updatedAt: serverTimestamp(),
            });
            tx.update(profileRef, payload);
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.message.includes('username')) {
            throw err;
          }
          handleFirestoreError(err, OperationType.UPDATE, `profiles/${user.uid}`);
        }
      }

      try {
        await updateDoc(doc(db, 'profiles', user.uid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${user.uid}`);
      }
    },
    [user, isUsernameTaken]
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

  const setWinterEventEnabled = useCallback(
    (enabled: boolean) => {
      setWinterEventEnabledState(enabled);
      try {
        window.localStorage.setItem(WINTER_EVENT_STORAGE_KEY, enabled ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (enabled) {
        void setActiveBgPreset('winter').catch(() => {});
      } else if (activeBgPreset === 'winter') {
        void setActiveBgPreset('netherite').catch(() => {});
      }
    },
    [activeBgPreset, setActiveBgPreset]
  );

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
        winterEventEnabled,
        setWinterEventEnabled,
        signInWithEmail,
        registerWithEmail,
        isUsernameTaken,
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
