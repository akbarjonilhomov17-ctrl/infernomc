import React, { useState } from 'react';
import { X, Mail, Lock, User as UserIcon, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ASSETS } from '../lib/catalog';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  if (code) {
    console.error('Firebase Auth error:', code, err);
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google oynasi yopildi. Qaytadan urinib ko\'ring.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Brauzer Google oynasini blokladi. Pop-up ruxsatini yoqing yoki Gmail va parol bilan kiring.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `Ushbu domen (${host}) Firebase ruxsatlar ro'yxatida emas. Firebase Console > Authentication > Settings > Authorized domains bo'limiga qo'shing.`;
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Bu Gmail boshqa usul bilan ro\'yxatdan o\'tgan. Gmail va parol orqali kirib ko\'ring.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Brauzer cookie/storage funksiyasi o\'chirilgan. Uni yoqing yoki boshqa brauzerda urinib ko\'ring.';
  }
  if (code === 'auth/internal-error') {
    return 'Google bilan kirishda ichki xatolik. Saytni alohida brauzer oynasida ochib qayta urinib ko\'ring.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Gmail yoki parol noto\'g\'ri.';
  }
  if (code === 'auth/user-not-found') return 'Bunday Gmail akkaunt topilmadi.';
  if (code === 'auth/email-already-in-use') {
    return 'Bu Gmail manzil allaqachon ro\'yxatdan o\'tgan. "Kirish" bo\'limidan kiring.';
  }
  if (code === 'auth/weak-password') return 'Parol kamida 6 ta belgidan iborat bo\'lishi kerak.';
  if (code === 'auth/invalid-email') return 'Gmail manzil formati noto\'g\'ri.';
  if (code === 'auth/network-request-failed') {
    return 'Internet aloqasini tekshiring va qaytadan urinib ko\'ring.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Ushbu kirish usuli Firebase Console > Authentication > Sign-in method bo\'limida yoqilmagan.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Juda ko\'p urinish qilindi. Biroz kutib qaytadan urinib ko\'ring.';
  }

  const msg = err instanceof Error ? err.message : '';
  // Never dump raw JSON Firestore diagnostics into the user-facing modal
  if (!msg || msg.trim().startsWith('{')) {
    return code
      ? `Kirishda xatolik (${code}). Iltimos, sahifani yangilab qaytadan urinib ko'ring.`
      : 'Kirishda xatolik yuz berdi. Iltimos, sahifani yangilab qaytadan urinib ko\'ring.';
  }
  return msg;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('To\'g\'ri Gmail manzil kiriting.');
      return;
    }
    if (password.length < 6) {
      setError('Parol kamida 6 ta belgidan iborat bo\'lsin.');
      return;
    }
    if (mode === 'register' && nickname.trim().length < 2) {
      setError('Minecraft nick kamida 2 ta belgidan iborat bo\'lsin.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password);
      } else {
        await registerWithEmail(trimmedEmail, password, nickname);
      }
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Tizimga kirish"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-2xl p-6 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Yopish"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center mb-6">
          <img
            src={ASSETS.logo}
            alt="INFERNO SMP"
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-2xl mb-4 object-cover shadow-lg border border-amber-400/35"
          />
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {mode === 'login' ? 'Hisobga kirish' : 'Yangi hisob yaratish'}
          </h2>
          <p className="mt-1.5 text-sm text-white/65">
            Bir marta kirsangiz, akkauntingiz avtomatik saqlanadi.
          </p>
        </div>

        {/* Google Sign-in */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full py-3 px-4 rounded-xl bg-white text-[#111318] font-semibold text-sm flex items-center justify-center gap-3 hover:bg-amber-50 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          <span>Google akkaunt bilan kirish</span>
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-white/40">
          <div className="h-px flex-1 bg-white/12" />
          <span>yoki Gmail va parol</span>
          <div className="h-px flex-1 bg-white/12" />
        </div>

        {/* Mode switch */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/40 border border-white/10 mb-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-white/14 text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            Kirish
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-white/14 text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            Ro'yxatdan o'tish
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'register' && (
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Minecraft Nick</span>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Masalan: Steve_UZ"
                  className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/35"
                />
              </div>
            </label>
          )}

          <label className="block">
            <span className="block text-xs text-white/70 mb-1.5">Gmail manzil</span>
            <div className="relative">
              <Mail className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-white/35"
              />
            </div>
          </label>

          <label className="block">
            <span className="block text-xs text-white/70 mb-1.5">Parol</span>
            <div className="relative">
              <Lock className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kamida 6 ta belgi"
                className="glass-input w-full rounded-xl pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-white/35"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/45 hover:text-white transition-colors cursor-pointer"
                aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko\'rsatish'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-100">
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0c0d10] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{busy ? 'Kutilmoqda...' : mode === 'login' ? 'Kirish' : 'Hisob ochish'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
