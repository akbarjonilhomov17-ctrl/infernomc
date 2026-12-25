/**
 * Cross-browser Web Crypto PBKDF2-SHA256 secret code hashing & constant-time verification.
 * Works natively in Chrome, Safari (macOS/iOS), Firefox, Edge, Opera, and mobile browsers
 * without requiring Node.js or storing plaintext secrets in client code or Firestore.
 */

export const ADMIN_SECURITY_ITERATIONS = 100_000;
export const ADMIN_SECURITY_ALGO = 'pbkdf2-sha256' as const;

export interface AdminSecurityDoc {
  salt: string;
  hash: string;
  iterations: number;
  algorithm: typeof ADMIN_SECURITY_ALGO;
  updatedAt?: unknown;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashAdminSecret(
  secret: string,
  existingSaltHex?: string,
  iterations: number = ADMIN_SECURITY_ITERATIONS
): Promise<{ salt: string; hash: string; iterations: number; algorithm: typeof ADMIN_SECURITY_ALGO }> {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  if (!saltBytes || saltBytes.length < 8) {
    throw new Error('Salt formati noto\'g\'ri.');
  }

  const saltBuffer = new Uint8Array(saltBytes).buffer;
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    salt: bytesToHex(saltBytes),
    hash: bytesToHex(new Uint8Array(derivedBits)),
    iterations,
    algorithm: ADMIN_SECURITY_ALGO,
  };
}

export async function verifyAdminSecret(
  candidate: string,
  docData: AdminSecurityDoc
): Promise<boolean> {
  if (
    !candidate.trim() ||
    !docData ||
    typeof docData.salt !== 'string' ||
    typeof docData.hash !== 'string' ||
    typeof docData.iterations !== 'number'
  ) {
    return false;
  }
  try {
    const safeIterations = Math.min(Math.max(docData.iterations, 10_000), 500_000);
    const derived = await hashAdminSecret(candidate, docData.salt, safeIterations);
    return timingSafeEqualHex(derived.hash.toLowerCase(), docData.hash.toLowerCase());
  } catch {
    return false;
  }
}
