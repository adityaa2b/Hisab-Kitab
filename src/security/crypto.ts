/**
 * Client-side zero-knowledge cryptography helpers using Web Crypto API.
 * Used for PIN hashing and AES-256-GCM encryption of compressed Google Drive backups.
 */

const ITERATIONS = 120_000;

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(pin: string): Promise<string> {
  return sha256Hex(`hisabkitab-pin-v1:${pin}`);
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltCopy.buffer,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts binary data with AES-256-GCM.
 * Output format: [16 bytes salt][12 bytes iv][ciphertext...]
 */
export async function encryptBytes(plain: Uint8Array, passphrase: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);

  const plainCopy = new Uint8Array(plain.byteLength);
  plainCopy.set(plain);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainCopy.buffer
  );

  const cipherBytes = new Uint8Array(encrypted);
  const out = new Uint8Array(16 + 12 + cipherBytes.byteLength);
  out.set(salt, 0);
  out.set(iv, 16);
  out.set(cipherBytes, 28);
  return out;
}

export async function decryptBytes(payload: Uint8Array, passphrase: string): Promise<Uint8Array> {
  if (payload.byteLength < 29) {
    throw new Error('Invalid encrypted backup payload');
  }
  const salt = payload.slice(0, 16);
  const iv = payload.slice(16, 28);
  const cipherBytes = payload.slice(28);
  const key = await deriveKey(passphrase, salt);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipherBytes
  );
  return new Uint8Array(decrypted);
}
