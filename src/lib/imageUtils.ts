/**
 * Compresses an uploaded image file in-browser via HTML5 Canvas so it fits
 * comfortably under Firestore document size limits while staying sharp.
 */
export async function compressImageFile(
  file: File,
  options: { maxWidth: number; maxHeight: number; quality: number; maxChars?: number }
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Faqat rasm faylini tanlang (JPG, PNG, WEBP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Rasm hajmi 15 MB dan oshmasligi kerak.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Rasmni o\'qib bo\'lmadi.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Rasm formatini ochib bo\'lmadi.'));
    el.src = dataUrl;
  });

  let { width, height } = img;
  const ratio = Math.min(options.maxWidth / width, options.maxHeight / height, 1);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Brauzer rasmni siqishni qo\'llab-quvvatlamaydi.');

  ctx.drawImage(img, 0, 0, width, height);

  let q = options.quality;
  let output = canvas.toDataURL('image/jpeg', q);
  const maxChars = options.maxChars ?? 500000;

  // Step down quality if still larger than budget
  while (output.length > maxChars && q > 0.35) {
    q -= 0.1;
    output = canvas.toDataURL('image/jpeg', q);
  }

  if (output.length > maxChars) {
    // Shrink dimensions slightly as last resort
    const shrink = 0.7;
    canvas.width = Math.max(1, Math.round(width * shrink));
    canvas.height = Math.max(1, Math.round(height * shrink));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    output = canvas.toDataURL('image/jpeg', 0.6);
  }

  if (output.length > maxChars) {
    throw new Error('Rasm juda katta. Iltimos, kichikroq rasm tanlang.');
  }

  return output;
}

export function makeSafeOrderId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `ord_${ts}_${rand}`;
}

export function sanitizeNickname(raw: string): string {
  return raw.trim().slice(0, 32);
}

export function isValidUsernameFormat(raw: string): boolean {
  const s = raw.trim();
  return /^[a-zA-Z0-9_-]{2,32}$/.test(s);
}

export function toUsernameKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
}

export function rankPriority(rank: string): number {
  if (rank === 'ADMIN') return 10;
  if (rank === 'ACE+') return 3;
  if (rank === 'ACE') return 2;
  return 1;
}
