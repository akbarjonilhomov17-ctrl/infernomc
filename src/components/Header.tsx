import { useState } from 'react';
import { Menu, X, ShoppingBag } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppPage } from '../types';

interface HeaderProps {
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
  cartCount: number;
  onOpenCart: () => void;
  pendingAdminCount: number;
}

export function Header({
  page,
  onNavigate,
  onOpenAuth,
  cartCount,
  onOpenCart,
  pendingAdminCount,
}: HeaderProps) {
  const { user, profile, adminUnlocked } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: AppPage; label: string }[] = [
    { id: 'home', label: 'Bosh sahifa' },
    { id: 'store', label: 'Do\'kon' },
    { id: 'leaderboard', label: 'Liderlar' },
    ...(user ? [{ id: 'profile' as AppPage, label: 'Kabinet' }] : []),
    // STRICTLY hidden from everyone except the three admin Gmail accounts after secret code unlock
    ...(adminUnlocked
      ? [
          {
            id: 'admin' as AppPage,
            label: pendingAdminCount > 0 ? `Admin (${pendingAdminCount})` : 'Admin',
          },
        ]
      : []),
  ];

  const handleNav = (id: AppPage) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 glass-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          onClick={() => handleNav('home')}
          className="font-display text-lg font-extrabold tracking-tight text-white hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          INFERNO SMP
        </button>

        {/* Zone 2: Clean single-line typography nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-amber-300' : 'text-white/75 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-amber-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (Account / Login) + compact cart access when store has items */}
        <div className="flex items-center gap-3 shrink-0">
          {cartCount > 0 && (
            <button
              onClick={onOpenCart}
              className="relative px-3 py-2 rounded-lg text-xs font-semibold text-white bg-white/10 hover:bg-white/18 border border-white/15 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Savatcha"
            >
              <ShoppingBag className="w-4 h-4 text-amber-300" />
              <span className="tabular-nums">{cartCount}</span>
            </button>
          )}

          {user ? (
            <button
              onClick={() => handleNav('profile')}
              className="hidden sm:flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 border border-white/15 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.nickname}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-md object-cover bg-black/40"
                />
              ) : (
                <span className="w-6 h-6 rounded-md bg-amber-500/25 text-amber-200 text-xs font-bold flex items-center justify-center">
                  {(profile?.nickname || 'P').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="max-w-[110px] truncate">{profile?.nickname || 'Kabinet'}</span>
            </button>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kirish
            </button>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Menyu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0d0e14]/92 backdrop-blur-2xl px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                page === item.id
                  ? 'bg-amber-500/18 text-amber-300'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          {!user && (
            <button
              onClick={() => {
                setMobileOpen(false);
                onOpenAuth();
              }}
              className="w-full mt-2 px-3 py-2.5 rounded-lg bg-amber-500 text-[#0b0c10] text-sm font-bold text-center cursor-pointer"
            >
              Hisobga kirish
            </button>
          )}
        </div>
      )}
    </header>
  );
}
