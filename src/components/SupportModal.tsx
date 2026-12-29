import React, { useState } from 'react';
import { X, Mail, Send, Copy, Check, CheckCircle2, AlertCircle, Bot } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../lib/firebase';
import { OFFICIAL_TELEGRAM_BOT_HANDLE, OFFICIAL_TELEGRAM_BOT_URL } from '../lib/catalog';
import { ADMIN_EMAILS } from '../types';

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
}

export function SupportModal({ open, onClose }: SupportModalProps) {
  const { user } = useAuth();
  const [selectedAdmin, setSelectedAdmin] = useState<string>(ADMIN_EMAILS[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCopy = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      window.setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      setCopiedEmail(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanSubject = subject.trim() || 'INFERNO MC yordam / shikoyat';
    const cleanMessage = message.trim();

    if (!cleanMessage) {
      setError('Iltimos, xabar yoki shikoyat matnini yozing.');
      return;
    }

    setBusy(true);
    try {
      // Save ticket to Firestore if signed in so admins also see it inside Admin Panel
      if (user) {
        const msgId = `sup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        try {
          await setDoc(doc(db, 'support_messages', msgId), {
            msgId,
            userId: user.uid,
            senderEmail: (user.email || 'no-email').slice(0, 160),
            targetAdmin: selectedAdmin,
            subject: cleanSubject.slice(0, 120),
            message: cleanMessage.slice(0, 2000),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Support DB save skipped:', err);
        }
      }

      // Launch direct Gmail / Mail compose link
      const mailto = `mailto:${encodeURIComponent(selectedAdmin)}?subject=${encodeURIComponent(
        cleanSubject
      )}&body=${encodeURIComponent(cleanMessage)}`;
      const a = document.createElement('a');
      a.href = mailto;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();

      setSent(true);
    } catch {
      setError('Xabarni yuborishda xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  };

  const resetAndClose = () => {
    setSent(false);
    setSubject('');
    setMessage('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Qo'llab-quvvatlash"
      onClick={resetAndClose}
    >
      <div
        className="glass-panel w-full max-w-lg rounded-2xl p-6 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={resetAndClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Yopish"
        >
          <X className="w-5 h-5" />
        </button>

        {sent ? (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-300 mx-auto" />
            <h2 className="text-2xl font-bold text-white">Xabar tayyorlandi</h2>
            <p className="text-sm text-white/75 leading-relaxed">
              Sizning murojaatingiz <span className="text-white font-semibold">{selectedAdmin}</span>{' '}
              manziliga yuborish uchun ochildi{user ? ' va admin panelga saqlandi' : ''}.
            </p>
            <button
              onClick={resetAndClose}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm cursor-pointer"
            >
              Yopish
            </button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-white pr-8">Support · Yordam</h2>
              <p className="mt-1 text-xs sm:text-sm text-white/65">
                Shikoyat yoki savolingizni yuborish uchun admin Gmail akkauntini tanlang.
              </p>
            </div>

            {/* Two admin Gmail selector buttons */}
            <div className="space-y-2.5">
              {ADMIN_EMAILS.map((email, idx) => {
                const active = selectedAdmin === email;
                return (
                  <div
                    key={email}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'bg-white/12 border-amber-400/70'
                        : 'bg-black/35 border-white/12 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedAdmin(email)}
                      className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <Mail className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-white/55'}`} />
                      <div className="min-w-0">
                        <p className="text-xs text-white/55">Admin #{idx + 1}</p>
                        <p className="text-sm font-semibold text-white truncate">{email}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy(email)}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/18 text-white/75 hover:text-white shrink-0 cursor-pointer"
                      title="Gmailni nusxalash"
                      aria-label="Gmailni nusxalash"
                    >
                      {copiedEmail === email ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Mavzu</span>
              <input
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Masalan: To'lov muammosi yoki shikoyat"
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/35"
              />
            </label>

            <label className="block">
              <span className="block text-xs text-white/70 mb-1.5">Xabar / Shikoyat</span>
              <textarea
                rows={4}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Muammo yoki taklifingizni batafsil yozing..."
                className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/35 resize-none"
              />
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
              className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{busy ? 'Yuborilmoqda...' : 'Gmail orqali yuborish'}</span>
            </button>

            <a
              href={OFFICIAL_TELEGRAM_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 hover:text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Bot className="w-4 h-4 text-sky-300" />
              <span>Tezkor yordam: {OFFICIAL_TELEGRAM_BOT_HANDLE}</span>
            </a>
          </form>
        )}
      </div>
    </div>
  );
}
