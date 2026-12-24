import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';
import { AppSettings, AuditLog, Book, Party, Transaction } from '../../domain/types';
import { decryptBytes, encryptBytes } from '../../security/crypto';
import { db } from '../../storage/db';

export interface BackupPayloadV1 {
  version: 1;
  createdAt: number;
  books: Book[];
  parties: Party[];
  transactions: Omit<Transaction, 'receiptDataUrl'>[];
  /** Deduplicated receipt media keyed by SHA-256 hash so duplicate images take zero extra space */
  media: Record<string, string>;
  auditLogs: AuditLog[];
  settings?: Partial<AppSettings>;
}

export interface BackupResult {
  bytes: Uint8Array;
  rawJsonBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  encrypted: boolean;
}

/**
 * Exports the entire database into a space-efficient Gzip-compressed
 * (and optionally AES-256-GCM encrypted) binary archive.
 */
export async function createCompactBackup(passphrase?: string): Promise<BackupResult> {
  const [books, parties, transactions, auditLogs, settings] = await Promise.all([
    db.books.toArray(),
    db.parties.toArray(),
    db.transactions.toArray(),
    db.auditLogs.toArray(),
    db.settings.get('default'),
  ]);

  const media: Record<string, string> = {};
  const strippedTx = transactions.map((tx) => {
    const { receiptDataUrl, ...rest } = tx;
    if (receiptDataUrl && tx.receiptHash) {
      media[tx.receiptHash] = receiptDataUrl;
    } else if (receiptDataUrl) {
      const fallbackKey = `inline-${tx.id}`;
      media[fallbackKey] = receiptDataUrl;
      return { ...rest, receiptHash: fallbackKey };
    }
    return rest;
  });

  const payload: BackupPayloadV1 = {
    version: 1,
    createdAt: Date.now(),
    books,
    parties,
    transactions: strippedTx,
    media,
    auditLogs,
    settings: settings
      ? {
          language: settings.language,
          defaultCurrency: settings.defaultCurrency,
          simpleMode: settings.simpleMode,
          activeBookId: settings.activeBookId,
        }
      : undefined,
  };

  const jsonStr = JSON.stringify(payload);
  const rawBytes = strToU8(jsonStr);
  const gzBytes = gzipSync(rawBytes, { level: 9 });

  let finalBytes: Uint8Array = gzBytes;
  let encrypted = false;
  if (passphrase && passphrase.trim().length > 0) {
    finalBytes = await encryptBytes(gzBytes, passphrase.trim());
    encrypted = true;
  }

  const savingsPercent =
    rawBytes.byteLength > 0
      ? Math.max(0, Math.round((1 - gzBytes.byteLength / rawBytes.byteLength) * 100))
      : 0;

  return {
    bytes: finalBytes,
    rawJsonBytes: rawBytes.byteLength,
    compressedBytes: finalBytes.byteLength,
    savingsPercent,
    encrypted,
  };
}

export async function restoreCompactBackup(
  bytes: Uint8Array,
  passphrase?: string
): Promise<{ books: number; parties: number; transactions: number }> {
  let gzBytes = bytes;
  // Gzip magic bytes are 0x1f 0x8b
  const isPlainGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (!isPlainGzip) {
    if (!passphrase || !passphrase.trim()) {
      throw new Error('This backup is encrypted. Please enter your backup passphrase.');
    }
    gzBytes = await decryptBytes(bytes, passphrase.trim());
  }

  const jsonStr = strFromU8(gunzipSync(gzBytes));
  const payload = JSON.parse(jsonStr) as BackupPayloadV1;
  if (payload.version !== 1) {
    throw new Error('Unsupported backup format version.');
  }

  const restoredTx: Transaction[] = payload.transactions.map((t) => ({
    ...t,
    receiptDataUrl: t.receiptHash ? payload.media[t.receiptHash] : undefined,
  }));

  await db.transaction('rw', [db.books, db.parties, db.transactions, db.auditLogs], async () => {
    await db.books.clear();
    await db.parties.clear();
    await db.transactions.clear();
    await db.auditLogs.clear();

    if (payload.books.length) await db.books.bulkPut(payload.books);
    if (payload.parties.length) await db.parties.bulkPut(payload.parties);
    if (restoredTx.length) await db.transactions.bulkPut(restoredTx);
    if (payload.auditLogs.length) await db.auditLogs.bulkPut(payload.auditLogs);
  });

  return {
    books: payload.books.length,
    parties: payload.parties.length,
    transactions: restoredTx.length,
  };
}
