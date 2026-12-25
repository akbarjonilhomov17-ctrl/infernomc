import React, { useState } from 'react';
import { X, Mail, Lock, User as UserIcon, AlertCircle, ArrowRight, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../lib/firebase';
import { ASSETS } from '../lib/catalog';
import { isAdminEmail, isReservedAdminUsername } from '../types';
import { isValidUsernameFormat } from '../lib/imageUtils';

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
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Bu ichki brauzer (Telegram/Instagram) Google oynasini qo\'llab-quvvatlamaydi. Saytni Chrome yoki Safari da oching.';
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
  const [info, setInfo] = useState<string | null>(null);

  if (!open) return null;

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Parolni tiklash uchun avval Gmail manzilingizni kiriting.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfo(
        `Parolni tiklash havolasi ${trimmedEmail} manziliga yuborildi (Spam papkasini ham tekshiring).`
      );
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
    if (mode === 'register' && !isValidUsernameFormat(nickname)) {
      setError('Username 2–32 belgi: faqat harf, raqam, "_" yoki "-" ishlating.');
      return;
    }
    if (mode === 'register' && isReservedAdminUsername(nickname) && !isAdminEmail(trimmedEmail)) {
      setError('Bu username faqat rasmiy adminlar uchun band qilingan.');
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

        {/* Mode switch */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/40 border border-white/10 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setInfo(null);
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
              setInfo(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-white/14 text-white' : 'text-white/55 hover:text-white'
            }`}
          >
            Ro'yxatdan o'tish
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setError(null);
            setInfo(null);
            setBusy(true);
            try {
              await signInWithGoogle();
              onClose();
            } catch (err) {
              setError(mapFirebaseAuthError(err));
            } finally {
              setBusy(false);
            }
          }}
          className="w-full py-2.5 px-4 mb-4 rounded-xl bg-white hover:bg-white/90 text-[#111318] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          <span>Google bilan kirish</span>
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[11px] uppercase tracking-wider text-white/40">yoki</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'register' && (
            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">
                Username (takrorlanmas Minecraft Nick)
              </span>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                  placeholder="Masalan: Steve_UZ"
                  className="glass-input w-full rounded-xl pl-10 pr-4 py-2.5 text-base sm:text-sm text-white placeholder:text-white/35"
                />
              </div>
              <span className="block text-[11px] text-white/45 mt-1">
                2–32 belgi: harf, raqam, "_" yoki "-". Har bir username faqat 1 kishiga tegishli.
              </span>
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

          {info && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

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

          {mode === 'login' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleForgotPassword()}
              className="w-full text-center text-xs text-white/60 hover:text-amber-300 transition-colors pt-1 cursor-pointer disabled:opacity-50"
            >
              Parolni unutdingizmi?
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
