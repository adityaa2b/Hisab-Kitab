export type Language = 'en' | 'hi';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD';

export const CURRENCIES: Record<CurrencyCode, { symbol: string; name: string; locale: string }> = {
  INR: { symbol: '₹', name: 'Indian Rupee (INR)', locale: 'en-IN' },
  USD: { symbol: '$', name: 'US Dollar (USD)', locale: 'en-US' },
  EUR: { symbol: '€', name: 'Euro (EUR)', locale: 'de-DE' },
  GBP: { symbol: '£', name: 'British Pound (GBP)', locale: 'en-GB' },
  AED: { symbol: 'د.إ', name: 'UAE Dirham (AED)', locale: 'en-AE' },
  SGD: { symbol: 'S$', name: 'Singapore Dollar (SGD)', locale: 'en-SG' },
};

export type BookType = 'personal' | 'office' | 'business' | 'other';

export interface Book {
  id: string;
  name: string;
  type: BookType;
  currency: CurrencyCode;
  createdAt: number;
  updatedAt: number;
}

export interface Party {
  id: string;
  bookId: string;
  name: string;
  phone?: string;
  upiId?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type TransactionType = 'gave' | 'got' | 'expense';

export type InterestBasis = 'daily' | 'monthly' | 'yearly';

export type RepaymentFrequency = 'daily' | 'monthly' | 'one_time';

export type PaymentMode = 'cash' | 'upi' | 'bank' | 'card' | 'other';

export type ExpenseCategory =
  | 'travel'
  | 'office_supplies'
  | 'utilities'
  | 'salaries'
  | 'food'
  | 'rent'
  | 'maintenance'
  | 'misc';

export interface Transaction {
  id: string;
  bookId: string;
  partyId?: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD for lendings
  interestRate?: number; // Percentage, e.g. 2 for 2%
  interestBasis?: InterestBasis; // 'daily' | 'monthly' | 'yearly'
  repaymentFrequency?: RepaymentFrequency; // 'daily' | 'monthly' | 'one_time'
  linkedLendingId?: string; // Optional link when recording amount received against a specific lending
  category?: ExpenseCategory;
  paymentMode: PaymentMode;
  note?: string;
  receiptDataUrl?: string; // Compressed WebP/JPEG (~80-120KB)
  receiptHash?: string; // SHA-256 hash for incremental Drive backup deduplication
  isDeleted?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AuditLog {
  id: string;
  bookId: string;
  entityType: 'book' | 'party' | 'transaction';
  entityId: string;
  action: 'create' | 'update' | 'delete' | 'restore';
  summary: string;
  timestamp: number;
}

export type SubscriptionTier = 'free' | 'pro';

export interface AppSettings {
  id: string; // 'default'
  language: Language;
  defaultCurrency: CurrencyCode;
  theme?: 'light' | 'dark';
  simpleMode: boolean;
  pinHash?: string;
  biometricEnabled: boolean;
  autoBackupEnabled: boolean;
  backupFrequencyHours: number;
  lastBackupAt?: number;
  lastBackupSizeBytes?: number;
  googleAccountEmail?: string;
  userPhone?: string;
  userUpiId?: string;
  tier: SubscriptionTier;
  activeBookId: string;
}
