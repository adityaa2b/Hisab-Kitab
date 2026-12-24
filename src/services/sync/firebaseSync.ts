import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getFirestore,
  onSnapshot,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { Book, Party, Transaction } from '../../domain/types';
import { db } from '../../storage/db';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const STORAGE_KEY = 'hisabkitab_firebase_config';

export function getFirebaseConfig(): FirebaseWebConfig | null {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;

  if (envApiKey && envProjectId && envAppId) {
    return {
      apiKey: envApiKey,
      authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string) || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
      appId: envAppId,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseWebConfig;
    if (parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function saveFirebaseConfig(config: FirebaseWebConfig | null): void {
  if (!config) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig() !== null;
}

function getFirestoreInstance(): Firestore | null {
  const cfg = getFirebaseConfig();
  if (!cfg) return null;
  let app: FirebaseApp;
  const existing = getApps();
  if (existing.length > 0) {
    app = existing[0];
  } else {
    app = initializeApp(cfg);
  }
  return getFirestore(app);
}

function normalizePhoneKey(userPhone: string): string {
  return userPhone.replace(/\D/g, '') || 'default';
}

export async function pushBookToCloud(userPhone: string, book: Book): Promise<void> {
  const fs = getFirestoreInstance();
  if (!fs) return;
  const key = normalizePhoneKey(userPhone);
  await setDoc(doc(fs, 'hisabkitab_users', key, 'books', book.id), book, { merge: true });
}

export async function pushPartyToCloud(userPhone: string, party: Party): Promise<void> {
  const fs = getFirestoreInstance();
  if (!fs) return;
  const key = normalizePhoneKey(userPhone);
  await setDoc(doc(fs, 'hisabkitab_users', key, 'parties', party.id), party, { merge: true });
}

export async function pushTransactionToCloud(userPhone: string, tx: Transaction): Promise<void> {
  const fs = getFirestoreInstance();
  if (!fs) return;
  const key = normalizePhoneKey(userPhone);
  // Strip undefined fields for Firestore compatibility
  const clean = JSON.parse(JSON.stringify(tx)) as Transaction;
  await setDoc(doc(fs, 'hisabkitab_users', key, 'transactions', tx.id), clean, { merge: true });
}

export async function pushAllLocalToCloud(userPhone: string): Promise<number> {
  const fs = getFirestoreInstance();
  if (!fs) return 0;
  const [books, parties, txs] = await Promise.all([
    db.books.toArray(),
    db.parties.toArray(),
    db.transactions.toArray(),
  ]);
  await Promise.all([
    ...books.map((b) => pushBookToCloud(userPhone, b)),
    ...parties.map((p) => pushPartyToCloud(userPhone, p)),
    ...txs.map((t) => pushTransactionToCloud(userPhone, t)),
  ]);
  return books.length + parties.length + txs.length;
}

export async function clearBookDataEverywhere(bookId: string, userPhone?: string): Promise<void> {
  const [bookParties, bookTxs] = await Promise.all([
    db.parties.where('bookId').equals(bookId).toArray(),
    db.transactions.where('bookId').equals(bookId).toArray(),
  ]);

  await db.transaction('rw', [db.parties, db.transactions, db.auditLogs], async () => {
    await db.parties.where('bookId').equals(bookId).delete();
    await db.transactions.where('bookId').equals(bookId).delete();
    await db.auditLogs.where('bookId').equals(bookId).delete();
  });

  const fs = getFirestoreInstance();
  if (fs && userPhone) {
    const key = normalizePhoneKey(userPhone);
    await Promise.all([
      ...bookParties.map((p) => deleteDoc(doc(fs, 'hisabkitab_users', key, 'parties', p.id))),
      ...bookTxs.map((t) => deleteDoc(doc(fs, 'hisabkitab_users', key, 'transactions', t.id))),
    ]);
  }
}

export function subscribeToCloudSync(
  userPhone: string,
  onMerged: () => Promise<void>
): Unsubscribe {
  const fs = getFirestoreInstance();
  if (!fs) return () => {};
  const key = normalizePhoneKey(userPhone);

  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(collection(fs, 'hisabkitab_users', key, 'books'), async (snap) => {
      let changed = false;
      for (const d of snap.docs) {
        const remote = d.data() as Book;
        const local = await db.books.get(remote.id);
        if (!local || remote.updatedAt > local.updatedAt) {
          await db.books.put(remote);
          changed = true;
        }
      }
      if (changed) await onMerged();
    })
  );

  unsubs.push(
    onSnapshot(collection(fs, 'hisabkitab_users', key, 'parties'), async (snap) => {
      let changed = false;
      for (const d of snap.docs) {
        const remote = d.data() as Party;
        const local = await db.parties.get(remote.id);
        if (!local || remote.updatedAt > local.updatedAt) {
          await db.parties.put(remote);
          changed = true;
        }
      }
      if (changed) await onMerged();
    })
  );

  unsubs.push(
    onSnapshot(collection(fs, 'hisabkitab_users', key, 'transactions'), async (snap) => {
      let changed = false;
      for (const d of snap.docs) {
        const remote = d.data() as Transaction;
        const local = await db.transactions.get(remote.id);
        if (!local || remote.updatedAt > local.updatedAt) {
          await db.transactions.put(remote);
          changed = true;
        }
      }
      if (changed) await onMerged();
    })
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}
