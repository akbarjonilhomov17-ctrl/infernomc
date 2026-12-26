import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Upload,
  Trash2,
  Minus,
  Plus,
  Clock,
  AlertCircle,
  CreditCard,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatUZS } from '../lib/catalog';
import { compressImageFile, makeSafeOrderId, sanitizeNickname } from '../lib/imageUtils';
import { CartItem, OrderItemPayload } from '../types';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClearCart: () => void;
  onOpenAuth: () => void;
  onViewOrders: () => void;
}

export function CheckoutModal({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemove,
  onClearCart,
  onOpenAuth,
  onViewOrders,
}: CheckoutModalProps) {
  const { user, profile, settings } = useAuth();
  const [nickname, setNickname] = useState('');
  const [receiptData, setReceiptData] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState('');
  const [copiedCard, setCopiedCard] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNickname(profile?.nickname || '');
      setError(null);
      setSubmittedOrderId(null);
    }
  }, [open, profile?.nickname]);

  if (!open) return null;

  const totalPrice = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

  const handleCopyCard = async () => {
    const clean = settings.cardNumber.replace(/\s+/g, '');
    if (!clean || settings.cardNumber.toLowerCase().includes('kiriting')) return;
    try {
      await navigator.clipboard.writeText(settings.cardNumber);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      setCopiedCard(false);
    }
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImg(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 960,
        maxHeight: 1280,
        quality: 0.72,
        maxChars: 580000,
      });
      setReceiptData(compressed);
      setReceiptName(file.name.slice(0, 120) || 'chek.jpg');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chek rasmini yuklab bo\'lmadi.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      onOpenAuth();
      return;
    }
    if (cart.length === 0) {
      setError('Savatcha bo\'sh.');
      return;
    }
    const cleanNick = sanitizeNickname(nickname);
    if (cleanNick.length < 2) {
      setError('Minecraft nick kamida 2 ta belgidan iborat bo\'lishi kerak.');
      return;
    }
    if (!receiptData) {
      setError('Iltimos, to\'lov cheki rasmini yuklang.');
      return;
    }

    setSubmitting(true);
    const orderId = makeSafeOrderId();

    const itemsPayload: OrderItemPayload[] = cart.slice(0, 15).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      unitPrice: item.unitPrice,
      qty: item.qty,
      grantType: item.grantType,
      grantAmount: item.grantAmount,
      rankValue: item.rankValue || '',
      keyType: item.keyType || '',
      caseTier: item.caseTier || '',
      bonusShards: item.bonusShards || 0,
    }));

    const categories = Array.from(new Set(cart.map((c) => c.category)));
    const itemType = categories.length === 1 ? categories[0] : 'mixed';
    const itemsSummary = cart
      .map((c) => (c.qty > 1 ? `${c.name} ×${c.qty}` : c.name))
      .join(', ')
      .slice(0, 300);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), {
        orderId,
        userId: user.uid,
        nickname: cleanNick,
        itemsSummary,
        itemType,
        items: itemsPayload,
        totalPrice,
        status: 'pending',
        adminNote: '',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'order_receipts', orderId), {
        orderId,
        userId: user.uid,
        receiptImage: receiptData,
        fileName: receiptName || 'chek.jpg',
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      setSubmittedOrderId(orderId);
      setReceiptData(null);
      setReceiptName('');
      onClearCart();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
      } catch {
        setError('Buyurtmani yuborishda xatolik yuz berdi. Qaytadan urinib ko\'ring.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="To'lov va buyurtma"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl p-6 sm:p-7 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Yopish"
        >
          <X className="w-5 h-5" />
        </button>

        {submittedOrderId ? (
          <div className="py-10 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/35 flex items-center justify-center">
              <Clock className="w-8 h-8 text-amber-300" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">
                Admin tekshiryapti, kuting!
              </h2>
              <p className="mt-2.5 text-sm text-white/75 max-w-md mx-auto leading-relaxed">
                Buyurtmangiz va to'lov chekingiz adminga yuborildi. Admin chek haqiqiyligini
                tekshirib tasdiqlagach, tovar profilingizga va serverga beriladi.
              </p>
              <p className="mt-3 font-mono text-xs text-white/50">
                Buyurtma ID: {submittedOrderId}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  onClose();
                  onViewOrders();
                }}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm transition-colors cursor-pointer"
              >
                Buyurtmalarni ko'rish
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Yopish
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h2 className="text-2xl font-bold text-white pr-8">
              Savatcha va to'lov
            </h2>
            <p className="mt-1 text-sm text-white/65">
              Kartaga to'lov qiling va chek rasmini yuklab buyurtmani yuboring.
            </p>

            {cart.length === 0 ? (
              <div className="py-12 text-center text-white/60 text-sm">
                Savatchangiz bo'sh. Do'kondan kerakli rank, kalit yoki shardni tanlang.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-6">
                {/* Item List */}
                <div className="divide-y divide-white/10 border-y border-white/10">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                        <p className="text-xs text-white/55 font-mono tabular-nums">
                          {formatUZS(item.unitPrice)} / dona
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.category !== 'rank' && (
                          <div className="flex items-center gap-1 bg-black/40 border border-white/12 rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.id, -1)}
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
                              onClick={() => onUpdateQty(item.id, 1)}
                              className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                              aria-label="Oshirish"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <span className="font-mono text-sm font-semibold text-amber-300 tabular-nums w-28 text-right">
                          {formatUZS(item.unitPrice * item.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          className="p-1.5 text-white/45 hover:text-rose-300 transition-colors cursor-pointer"
                          aria-label="O'chirish"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between text-base">
                  <span className="text-white/75 font-medium">Jami to'lov summasi</span>
                  <span className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                    {formatUZS(totalPrice)}
                  </span>
                </div>

                {/* Card Payment Details */}
                <div className="rounded-xl bg-black/45 border border-amber-400/25 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-amber-200/90 font-semibold">
                    <CreditCard className="w-4 h-4" />
                    <span>To'lov kartasi ma'lumotlari</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-lg sm:text-xl font-bold text-white tracking-wider tabular-nums">
                        {settings.cardNumber}
                      </p>
                      <p className="text-xs text-white/60 mt-0.5">
                        Karta egasi: {settings.cardHolder}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCard}
                      className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {copiedCard ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>Nusxalandi</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Nusxalash</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {!user && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm text-amber-100">
                      Buyurtma yuborish uchun avval akkauntingizga kiring.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-[#0b0c10] text-xs font-bold cursor-pointer"
                    >
                      Kirish
                    </button>
                  </div>
                )}

                {/* Player Nickname */}
                <label className="block">
                  <span className="block text-xs text-white/75 mb-1.5">
                    Serverdagi Minecraft nickingiz
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Masalan: Steve_UZ"
                    className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-white/35"
                  />
                </label>

                {/* Receipt Upload */}
                <div>
                  <span className="block text-xs text-white/75 mb-1.5">
                    To'lov cheki rasmi (skrinshot yoki rasm)
                  </span>
                  <label className="flex flex-col items-center justify-center w-full min-h-[140px] rounded-xl border border-dashed border-white/25 hover:border-amber-400/60 bg-black/35 cursor-pointer transition-colors overflow-hidden p-4">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleReceiptChange}
                      className="hidden"
                    />
                    {receiptData ? (
                      <div className="w-full space-y-2.5 text-center">
                        <img
                          src={receiptData}
                          alt="Yuklangan chek"
                          className="max-h-56 mx-auto rounded-lg object-contain border border-white/15"
                        />
                        <p className="text-xs text-emerald-300 truncate">
                          Yuklandi: {receiptName} · Boshqa rasm tanlash uchun bosing
                        </p>
                      </div>
                    ) : (
                      <div className="text-center space-y-1.5">
                        <Upload className="w-6 h-6 text-amber-300 mx-auto" />
                        <p className="text-sm font-medium text-white">
                          {uploadingImg
                            ? 'Rasm qayta ishlanmoqda...'
                            : 'Chek rasmini shu yerga yuklang'}
                        </p>
                        <p className="text-xs text-white/50">
                          JPG, PNG yoki WEBP · Avtomatik siqiladi
                        </p>
                      </div>
                    )}
                  </label>
                </div>

                {error && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-100">
                    <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || uploadingImg || !user}
                  className="w-full py-3.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] font-bold text-sm transition-colors disabled:opacity-55 cursor-pointer"
                >
                  {submitting
                    ? 'Buyurtma yuborilmoqda...'
                    : `To'lovni yuborish (${formatUZS(totalPrice)})`}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
