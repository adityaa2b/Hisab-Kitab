import Dexie, { Table } from 'dexie';
import { AppSettings, AuditLog, Book, Party, Transaction } from '../domain/types';

export class HisabKitabDB extends Dexie {
  books!: Table<Book, string>;
  parties!: Table<Party, string>;
  transactions!: Table<Transaction, string>;
  auditLogs!: Table<AuditLog, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('HisabKitabDB');
    this.version(1).stores({
      books: 'id, type, updatedAt',
      parties: 'id, bookId, name, updatedAt',
      transactions: 'id, bookId, partyId, type, date, dueDate, isDeleted, updatedAt',
      auditLogs: 'id, bookId, entityId, timestamp',
      settings: 'id',
    });
  }
}

export const db = new HisabKitabDB();

export const DEFAULT_BOOK_ID = 'book-personal-default';

export async function ensureInitialized(): Promise<AppSettings> {
  const existingSettings = await db.settings.get('default');
  const bookCount = await db.books.count();

  if (bookCount === 0) {
    const now = Date.now();
    await db.books.bulkAdd([
      {
        id: DEFAULT_BOOK_ID,
        name: 'Personal & Lendings',
        type: 'personal',
        currency: 'INR',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'book-office-default',
        name: 'Office Expenses',
        type: 'office',
        currency: 'INR',
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  if (existingSettings) {
    return existingSettings;
  }

  const defaults: AppSettings = {
    id: 'default',
    language: 'en',
    defaultCurrency: 'INR',
    theme: 'light',
    simpleMode: false,
    biometricEnabled: false,
    autoBackupEnabled: true,
    backupFrequencyHours: 24,
    tier: 'free',
    activeBookId: DEFAULT_BOOK_ID,
  };

  await db.settings.put(defaults);
  return defaults;
}

export async function seedDemoData(bookId: string): Promise<void> {
  const now = Date.now();
  const d = (daysAgo: number) => {
    const dt = new Date(now - daysAgo * 86400000);
    return dt.toISOString().slice(0, 10);
  };
  const future = (daysAhead: number) => {
    const dt = new Date(now + daysAhead * 86400000);
    return dt.toISOString().slice(0, 10);
  };

  const p1 = `pty-demo-1-${now}`;
  const p2 = `pty-demo-2-${now}`;
  const p3 = `pty-demo-3-${now}`;

  await db.parties.bulkAdd([
    { id: p1, bookId, name: 'Ramesh Sharma', phone: '9876543210', createdAt: now, updatedAt: now },
    { id: p2, bookId, name: 'Suresh Traders', phone: '9811223344', createdAt: now, updatedAt: now - 1000 },
    { id: p3, bookId, name: 'Priya Verma', phone: '9988776655', createdAt: now, updatedAt: now - 2000 },
  ]);

  await db.transactions.bulkAdd([
    // Lendings with interest
    {
      id: `tx-d1-${now}`,
      bookId,
      partyId: p1,
      type: 'gave',
      amount: 25000,
      date: d(28),
      dueDate: future(5),
      interestRate: 2,
      interestBasis: 'monthly',
      repaymentFrequency: 'monthly',
      paymentMode: 'upi',
      note: 'Shop inventory advance',
      createdAt: now - 9000,
      updatedAt: now - 9000,
    },
    {
      id: `tx-d2-${now}`,
      bookId,
      partyId: p1,
      type: 'got',
      amount: 5000,
      date: d(10),
      paymentMode: 'upi',
      note: 'First part repayment',
      createdAt: now - 8000,
      updatedAt: now - 8000,
    },
    {
      id: `tx-d3-${now}`,
      bookId,
      partyId: p2,
      type: 'gave',
      amount: 15000,
      date: d(20),
      dueDate: d(2), // Overdue
      interestRate: 0.1,
      interestBasis: 'daily',
      repaymentFrequency: 'daily',
      paymentMode: 'bank',
      note: 'Working capital loan',
      createdAt: now - 7000,
      updatedAt: now - 7000,
    },
    {
      id: `tx-d4-${now}`,
      bookId,
      partyId: p3,
      type: 'got',
      amount: 4500,
      date: d(45),
      paymentMode: 'cash',
      note: 'Advance received',
      createdAt: now - 6000,
      updatedAt: now - 6000,
    },
    // Multi-month expenses for rich charts
    {
      id: `tx-e1-${now}`,
      bookId,
      type: 'expense',
      amount: 4200,
      date: d(65),
      category: 'rent',
      paymentMode: 'bank',
      note: 'Desk space rent',
      createdAt: now - 5000,
      updatedAt: now - 5000,
    },
    {
      id: `tx-e2-${now}`,
      bookId,
      type: 'expense',
      amount: 3100,
      date: d(35),
      category: 'travel',
      paymentMode: 'card',
      note: 'Client visit cab & fuel',
      createdAt: now - 4000,
      updatedAt: now - 4000,
    },
    {
      id: `tx-e3-${now}`,
      bookId,
      type: 'expense',
      amount: 1850,
      date: d(6),
      category: 'office_supplies',
      paymentMode: 'upi',
      note: 'Printer ink & stationery',
      createdAt: now - 3000,
      updatedAt: now - 3000,
    },
    {
      id: `tx-e4-${now}`,
      bookId,
      type: 'expense',
      amount: 1200,
      date: d(3),
      category: 'utilities',
      paymentMode: 'upi',
      note: 'Broadband & electricity',
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
    {
      id: `tx-e5-${now}`,
      bookId,
      type: 'expense',
      amount: 650,
      date: d(1),
      category: 'food',
      paymentMode: 'cash',
      note: 'Team tea & snacks',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
  ]);
}

export async function logAudit(
  bookId: string,
  entityType: AuditLog['entityType'],
  entityId: string,
  action: AuditLog['action'],
  summary: string
): Promise<void> {
  await db.auditLogs.add({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    bookId,
    entityType,
    entityId,
    action,
    summary,
    timestamp: Date.now(),
  });
}
