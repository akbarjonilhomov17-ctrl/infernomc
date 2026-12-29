import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { LifeBuoy } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { db } from './lib/firebase';
import {
  OFFICIAL_TELEGRAM_BOT_HANDLE,
  OFFICIAL_TELEGRAM_BOT_URL,
  OFFICIAL_TELEGRAM_URL,
  resolveBgTheme,
} from './lib/catalog';
import {
  fetchLiveMcStatus,
  LiveMcStatus,
  readCachedLiveMcStatus,
} from './lib/mcStatus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MinecraftLoader } from './components/MinecraftLoader';
import { Header } from './components/Header';
import { AuthModal } from './components/AuthModal';
import { HomeView } from './components/HomeView';
import { StoreView } from './components/StoreView';
import { CheckoutModal } from './components/CheckoutModal';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileView } from './components/ProfileView';
import { AdminPanelView } from './components/AdminPanelView';
import { SupportModal } from './components/SupportModal';
import { SnowOverlay } from './components/SnowOverlay';
import { HolidayLights } from './components/HolidayLights';
import { YouTubeSection } from './components/YouTubeSection';
import { YOUTUBE_CHANNEL } from './lib/youtube';
import { AppPage, CartItem, CatalogItem, PlayerProfile } from './types';

const CART_STORAGE_KEY = 'inferno_cart_v1';

function readStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function AppContent() {
  const { authReady, activeBgPreset, winterEventEnabled, settings, isAdmin, adminUnlocked } = useAuth();
  const [showLoader, setShowLoader] = useState(true);
  const [page, setPage] = useState<AppPage>('home');
  const [authOpen, setAuthOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(readStoredCart);
  const [toast, setToast] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<PlayerProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [pendingAdminCount, setPendingAdminCount] = useState(0);

  const [liveStatus, setLiveStatus] = useState<LiveMcStatus | null>(() =>
    readCachedLiveMcStatus()
  );
  const [liveChecking, setLiveChecking] = useState(false);

  // Persist cart in localStorage so saved items appear in ProfileView across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const refreshLiveStatus = useCallback(async () => {
    setLiveChecking(true);
    try {
      const target =
        settings.serverPort && settings.serverPort !== '25565'
          ? `${settings.serverIp}:${settings.serverPort}`
          : settings.serverIp;
      const result = await fetchLiveMcStatus(target);
      if (result) setLiveStatus(result);
    } finally {
      setLiveChecking(false);
    }
  }, [settings.serverIp, settings.serverPort]);

  useEffect(() => {
    void refreshLiveStatus();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshLiveStatus();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [refreshLiveStatus]);

  useEffect(() => {
    const q = query(collection(db, 'profiles'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setProfiles(snap.docs.map((d) => d.data() as PlayerProfile));
        setProfilesLoading(false);
      },
      (err) => {
        console.warn('Profiles listener warning:', err);
        setProfilesLoading(false);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!isAdmin || !adminUnlocked) {
      setPendingAdminCount(0);
      return;
    }
    const q = query(
      collection(db, 'orders'),
      where('status', '==', 'pending'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setPendingAdminCount(snap.size),
      (err) => console.warn('Pending count warning:', err)
    );
    return unsub;
  }, [isAdmin, adminUnlocked]);

  useEffect(() => {
    if (page === 'admin' && !adminUnlocked && authReady) {
      setPage('home');
    }
  }, [page, adminUnlocked, authReady]);

  const realStats = useMemo(() => {
    const totalUsers = profiles.length;
    const totalShards = profiles.reduce((sum, p) => sum + (p.shards || 0), 0);
    const totalOrders = profiles.reduce((sum, p) => sum + (p.ordersCount || 0), 0);
    return {
      totalUsers,
      totalShards,
      totalOrders,
      loading: profilesLoading,
    };
  }, [profiles, profilesLoading]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  }, []);

  const addToCart = useCallback(
    (item: CatalogItem) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.id === item.id);
        if (existing) {
          if (item.category === 'rank') return prev;
          return prev.map((c) =>
            c.id === item.id ? { ...c, qty: Math.min(99, c.qty + 1) } : c
          );
        }
        return [
          ...prev,
          {
            id: item.id,
            name: item.name,
            category: item.category,
            unitPrice: item.price,
            qty: 1,
            grantType: item.grantType,
            grantAmount: item.grantAmount,
            rankValue: item.rankValue,
            keyType: item.keyType,
            caseTier: item.caseTier,
            bonusShards: item.bonusShards,
          },
        ];
      });
      showToast(`${item.name} savatchaga qo'shildi`);
    },
    [showToast]
  );

  const quickBuy = useCallback((item: CatalogItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) return prev;
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          category: item.category,
          unitPrice: item.price,
          qty: 1,
          grantType: item.grantType,
          grantAmount: item.grantAmount,
          rankValue: item.rankValue,
          keyType: item.keyType,
          caseTier: item.caseTier,
          bonusShards: item.bonusShards,
        },
      ];
    });
    setCartOpen(true);
  }, []);

  const updateCartQty = useCallback((id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, qty: Math.min(99, item.qty + delta) } : item
        )
        .filter((item) => item.qty > 0)
    );
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const activeBg = useMemo(() => resolveBgTheme(activeBgPreset), [activeBgPreset]);
  const handleLoaderFinish = useCallback(() => setShowLoader(false), []);

  const telegramLink = settings.telegramUrl || OFFICIAL_TELEGRAM_URL;

  return (
    <div className="min-h-screen relative isolate flex flex-col">
      {/* FIXED BACKGROUND AT z-0 (never buried under body bg!) */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#08090d]">
        <img
          key={activeBg.id}
          src={activeBg.image}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-[1.02] transition-opacity duration-500"
        />
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{ background: activeBg.scrim }}
        />
        {winterEventEnabled && activeBg.id !== 'winter' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-opacity duration-500 bg-gradient-to-b from-sky-900/22 via-sky-950/10 to-indigo-950/18"
          />
        )}
      </div>

      {winterEventEnabled && <SnowOverlay />}

      {/* FOREGROUND APP SHELL AT z-10 */}
      <div className="relative z-10 min-h-screen flex flex-col">
        {showLoader && (
          <MinecraftLoader ready={authReady} onFinish={handleLoaderFinish} />
        )}

        <Header
          page={page}
          onNavigate={(next) => {
            setPage(next);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenAuth={() => setAuthOpen(true)}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          pendingAdminCount={pendingAdminCount}
        />

        {winterEventEnabled && <HolidayLights />}

        <main className="flex-1">
          {page === 'home' && (
            <HomeView
              settings={settings}
              liveStatus={liveStatus}
              liveChecking={liveChecking}
              onRefreshLive={() => void refreshLiveStatus()}
              realStats={realStats}
              onNavigate={(next) => {
                setPage(next);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickBuy={quickBuy}
              winterEventEnabled={winterEventEnabled}
            />
          )}
          {page === 'store' && (
            <StoreView
              onAddToCart={addToCart}
              onQuickBuy={quickBuy}
              cartCount={cartCount}
              onOpenCart={() => setCartOpen(true)}
            />
          )}
          {page === 'leaderboard' && (
            <LeaderboardView profiles={profiles} loading={profilesLoading} />
          )}
          {page === 'profile' && (
            <ProfileView
              onOpenAuth={() => setAuthOpen(true)}
              cart={cart}
              onUpdateCartQty={updateCartQty}
              onRemoveCartItem={removeFromCart}
              onOpenCheckout={() => setCartOpen(true)}
              onGoToStore={() => {
                setPage('store');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenAdmin={() => {
                setPage('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
          {page === 'admin' && adminUnlocked && <AdminPanelView />}
        </main>

        {page === 'home' && <YouTubeSection />}

        {/* Glassmorphic Footer with YouTube + Telegram + Support button */}
        <footer className="mt-12 border-t border-white/12 bg-[#08090d]/55 backdrop-blur-xl">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/65">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <span className="font-display font-bold text-white">INFERNO MC</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{settings.serverIp}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.serverVersion}</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                onClick={() => setPage('store')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Do'kon
              </button>
              <button
                onClick={() => setPage('leaderboard')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Liderlar
              </button>
              <a
                href={YOUTUBE_CHANNEL.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-red-400 transition-colors"
              >
                YouTube
              </a>
              <a
                href={telegramLink}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-300 transition-colors"
              >
                Telegram
              </a>
              <a
                href={OFFICIAL_TELEGRAM_BOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-sky-300 transition-colors"
              >
                {OFFICIAL_TELEGRAM_BOT_HANDLE}
              </a>
              <button
                onClick={() => setSupportOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-white/12 hover:bg-amber-500 hover:text-[#0b0c10] text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>Support</span>
              </button>
            </div>
          </div>
        </footer>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 glass-panel rounded-xl px-4 py-3 text-xs sm:text-sm font-medium text-white border border-amber-400/35">
          {toast}
        </div>
      )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />

      <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} />

      <CheckoutModal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateCartQty}
        onRemove={removeFromCart}
        onClearCart={clearCart}
        onOpenAuth={() => {
          setCartOpen(false);
          setAuthOpen(true);
        }}
        onViewOrders={() => setPage('profile')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
