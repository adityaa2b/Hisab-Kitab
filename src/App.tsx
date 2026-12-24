import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Home,
  MessageCircle,
  Mic,
  Moon,
  Plus,
  QrCode,
  Receipt,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { DashboardCharts } from './components/DashboardCharts';
import { MobileOtpLogin } from './components/MobileOtpLogin';
import { PinLockScreen } from './components/PinLockScreen';
import { TransactionModal } from './components/TransactionModal';
import { UpiQrModal } from './components/UpiQrModal';
import { VoiceEntryModal } from './components/VoiceEntryModal';
import {
  computeBookSummary,
  computeForecastMetrics,
  computePartyBalances,
  formatMoney,
  getTodayISO,
} from './domain/ledgerMath';
import {
  AppSettings,
  Book,
  ExpenseCategory,
  InterestBasis,
  Party,
  PaymentMode,
  RepaymentFrequency,
  Transaction,
  TransactionType,
} from './domain/types';
import { t } from './i18n/translations';
import { SettingsPage } from './pages/SettingsPage';
import {
  buildWhatsAppReminderUrl,
  collectDueItemsFromTransactions,
  requestNotificationPermission,
  scheduleDueNotifications,
} from './services/notifications/reminderService';
import { exportExpensesExcel, exportPartyStatementPDF } from './services/reports/reportExporter';
import {
  isFirebaseConfigured,
  pushAllLocalToCloud,
  pushPartyToCloud,
  pushTransactionToCloud,
  subscribeToCloudSync,
} from './services/sync/firebaseSync';
import { db, ensureInitialized, logAudit, seedDemoData } from './storage/db';

type TabId = 'dashboard' | 'ledger' | 'expenses' | 'settings';

export function App() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [unlocked, setUnlocked] = useState(false);

  const [tab, setTab] = useState<TabId>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('all');

  const [txModal, setTxModal] = useState<{
    open: boolean;
    type: TransactionType;
    partyId?: string;
  }>({ open: false, type: 'gave' });
  const [qrTarget, setQrTarget] = useState<{ party: Party; amount: number } | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = useCallback(async () => {
    const s = await ensureInitialized();
    const [allBooks, bookParties, bookTx] = await Promise.all([
      db.books.toArray(),
      db.parties.where('bookId').equals(s.activeBookId).toArray(),
      db.transactions.where('bookId').equals(s.activeBookId).toArray(),
    ]);
    setSettings(s);
    setBooks(allBooks);
    setParties(bookParties);
    setTransactions(bookTx);
    if (!s.pinHash) {
      setUnlocked(true);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const isDark = settings?.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [settings?.theme]);

  // Real-time Firebase Firestore sync across devices
  useEffect(() => {
    if (!settings?.userPhone || !isFirebaseConfigured()) return;
    void pushAllLocalToCloud(settings.userPhone).catch(() => {});
    const unsub = subscribeToCloudSync(settings.userPhone, loadData);
    return () => unsub();
  }, [settings?.userPhone, loadData]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === settings?.activeBookId) ?? books[0],
    [books, settings]
  );

  const currency = activeBook?.currency ?? settings?.defaultCurrency ?? 'INR';
  const lang = settings?.language ?? 'en';

  const partyBalances = useMemo(
    () => computePartyBalances(parties, transactions),
    [parties, transactions]
  );

  const summary = useMemo(
    () => computeBookSummary(parties, transactions),
    [parties, transactions]
  );

  const forecast = useMemo(
    () => computeForecastMetrics(parties, transactions),
    [parties, transactions]
  );

  const dueItems = useMemo(
    () => collectDueItemsFromTransactions(parties, transactions),
    [parties, transactions]
  );

  // Schedule local due-date notifications whenever due items update
  useEffect(() => {
    if (dueItems.length > 0 && settings) {
      void scheduleDueNotifications(dueItems, currency, lang);
    }
  }, [dueItems, currency, lang, settings]);

  const handleSaveTransaction = async (data: {
    type: TransactionType;
    amount: number;
    partyId?: string;
    newPartyName?: string;
    newPartyPhone?: string;
    date: string;
    dueDate?: string;
    interestRate?: number;
    interestBasis?: InterestBasis;
    repaymentFrequency?: RepaymentFrequency;
    category?: ExpenseCategory;
    paymentMode: PaymentMode;
    note?: string;
    receiptDataUrl?: string;
    receiptHash?: string;
  }) => {
    if (!activeBook) return;
    const now = Date.now();
    let resolvedPartyId = data.partyId;

    if (!resolvedPartyId && data.newPartyName) {
      const existing = parties.find(
        (p) => p.name.toLowerCase() === data.newPartyName!.toLowerCase()
      );
      if (existing) {
        resolvedPartyId = existing.id;
      } else {
        resolvedPartyId = `pty-${now}-${Math.random().toString(36).slice(2, 6)}`;
        const newParty: Party = {
          id: resolvedPartyId,
          bookId: activeBook.id,
          name: data.newPartyName,
          phone: data.newPartyPhone,
          createdAt: now,
          updatedAt: now,
        };
        await db.parties.add(newParty);
        if (settings?.userPhone) void pushPartyToCloud(settings.userPhone, newParty).catch(() => {});
        await logAudit(activeBook.id, 'party', resolvedPartyId, 'create', `Added ${data.newPartyName}`);
      }
    }

    const txId = `tx-${now}-${Math.random().toString(36).slice(2, 6)}`;
    const newTx: Transaction = {
      id: txId,
      bookId: activeBook.id,
      partyId: resolvedPartyId,
      type: data.type,
      amount: data.amount,
      date: data.date,
      dueDate: data.dueDate,
      interestRate: data.interestRate,
      interestBasis: data.interestBasis,
      repaymentFrequency: data.repaymentFrequency,
      category: data.category,
      paymentMode: data.paymentMode,
      note: data.note,
      receiptDataUrl: data.receiptDataUrl,
      receiptHash: data.receiptHash,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.transactions.add(newTx);
    if (settings?.userPhone) void pushTransactionToCloud(settings.userPhone, newTx).catch(() => {});
    await logAudit(activeBook.id, 'transaction', txId, 'create', `${data.type}: ${data.amount}`);
    await loadData();
    showToast('Entry saved!');
  };

  const handleVoiceConfirm = async (entry: {
    type: TransactionType;
    amount: number;
    partyName?: string;
    category?: ExpenseCategory;
    paymentMode: PaymentMode;
    dueDate?: string;
    note: string;
  }) => {
    await handleSaveTransaction({
      type: entry.type,
      amount: entry.amount,
      newPartyName: entry.partyName,
      date: getTodayISO(),
      dueDate: entry.dueDate,
      category: entry.category,
      paymentMode: entry.paymentMode,
      note: entry.note,
    });
  };

  const handleDeleteTx = async (tx: Transaction) => {
    if (!activeBook) return;
    const updatedAt = Date.now();
    await db.transactions.update(tx.id, { isDeleted: true, updatedAt });
    if (settings?.userPhone) {
      void pushTransactionToCloud(settings.userPhone, { ...tx, isDeleted: true, updatedAt }).catch(() => {});
    }
    await logAudit(activeBook.id, 'transaction', tx.id, 'delete', `Soft-deleted ${tx.amount}`);
    await loadData();
    showToast('Entry moved to history.');
  };

  const handleEnableNotifications = async () => {
    const ok = await requestNotificationPermission();
    if (ok) {
      const count = await scheduleDueNotifications(dueItems, currency, lang);
      showToast(`Alerts enabled! ${count} due reminder(s) scheduled.`);
    } else {
      showToast('Please allow notifications in your browser/device settings.');
    }
  };

  if (!settings || !activeBook) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading HisabKitab...
      </div>
    );
  }

  if (!settings.userPhone) {
    return (
      <MobileOtpLogin
        language={lang}
        onToggleLanguage={async () => {
          await db.settings.update('default', { language: lang === 'en' ? 'hi' : 'en' });
          await loadData();
        }}
        onVerified={async (fullPhone) => {
          await db.settings.update('default', { userPhone: fullPhone });
          await loadData();
        }}
      />
    );
  }

  if (settings.pinHash && !unlocked) {
    return (
      <PinLockScreen
        language={lang}
        expectedPinHash={settings.pinHash}
        onUnlock={() => setUnlocked(true)}
      />
    );
  }

  const filteredBalances = partyBalances.filter((b) =>
    b.party.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeExpenses = transactions
    .filter((tx) => !tx.isDeleted && tx.type === 'expense')
    .filter((tx) => expenseCategoryFilter === 'all' || tx.category === expenseCategoryFilter)
    .sort((a, b) => b.date.localeCompare(a.date));

  const recentActivity = transactions
    .filter((tx) => !tx.isDeleted)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 8);

  const partyNameMap = new Map(parties.map((p) => [p.id, p.name]));

  const navItems: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t(lang, 'navDashboard'), icon: <Home className="h-5 w-5" /> },
    { id: 'ledger', label: t(lang, 'navLedger'), icon: <Users className="h-5 w-5" /> },
    { id: 'expenses', label: t(lang, 'navExpenses'), icon: <Receipt className="h-5 w-5" /> },
    { id: 'settings', label: t(lang, 'navSettings'), icon: <SettingsIcon className="h-5 w-5" /> },
  ];

  const netPosition = summary.totalReceivable - summary.totalPayable;

  return (
    <div
      className={`min-h-screen bg-[#f1f5f9] pb-28 md:pb-12 ${
        settings.simpleMode ? 'simple-mode' : ''
      }`}
    >
      {/* Frosted Glass Top Header */}
      <header className="glass-panel sticky top-0 z-30 border-b border-slate-200/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-teal-700 text-white shadow-md shadow-teal-900/15">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                {t(lang, 'appTitle')}
              </h1>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                {t(lang, 'appSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label={t(lang, 'bookSwitcher')}
              value={activeBook.id}
              onChange={async (e) => {
                await db.settings.update('default', { activeBookId: e.target.value });
                setSelectedPartyId(null);
                await loadData();
              }}
              className="max-w-[155px] truncate rounded-full border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-teal-400 focus:border-teal-600 focus:outline-none sm:max-w-xs"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currency})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
                await db.settings.update('default', { theme: nextTheme });
                await loadData();
              }}
              className="rounded-full border border-slate-200/90 bg-white p-2 text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
              title="Toggle Dark / Light Mode"
              aria-label="Toggle Dark / Light Mode"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={async () => {
                await db.settings.update('default', { language: lang === 'en' ? 'hi' : 'en' });
                await loadData();
              }}
              className="rounded-full border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-bold text-teal-700 shadow-2xs transition hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300"
              title="Switch Language (English / Hindi)"
            >
              {lang === 'en' ? 'हिं' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 pt-6">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 md:block">
          <nav className="sticky top-24 space-y-1.5 rounded-3xl border border-slate-200/70 bg-white p-3.5 shadow-[0_2px_20px_-4px_rgba(15,23,42,0.05)]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition ${
                  tab === item.id
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/15'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setTxModal({ open: true, type: 'gave' })}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-teal-600/20 transition hover:brightness-105"
              >
                <Plus className="h-4 w-4" />
                {t(lang, 'quickAdd')}
              </button>
              <button
                type="button"
                onClick={() => setVoiceOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-teal-50 hover:text-teal-800"
              >
                <Mic className="h-4 w-4 text-teal-600" />
                {t(lang, 'voiceEntry')}
              </button>
            </div>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
          {tab === 'dashboard' && (
            <>
              {transactions.length === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-teal-200/80 bg-gradient-to-r from-teal-50 to-emerald-50 p-4 dark:border-teal-900/50 dark:from-teal-950/50 dark:to-emerald-950/40">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-teal-600 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Start with Sample Data
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        Load realistic lendings, interest &amp; 3-month expenses to explore forecasts immediately.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await seedDemoData(activeBook.id);
                      await loadData();
                      showToast('Sample ledger & forecast data loaded!');
                    }}
                    className="rounded-full bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700"
                  >
                    Load Demo Data
                  </button>
                </div>
              )}
              {/* Hero Neo-Bank Net Balance & Quick Action Card */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 p-6 text-white shadow-xl shadow-slate-900/15 sm:p-7">
                <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" />

                <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-teal-200 backdrop-blur">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {activeBook.name} • Net Position
                    </div>
                    <div className="tabular-nums mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                      {netPosition >= 0 ? '' : '-'}
                      {formatMoney(Math.abs(netPosition), currency)}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {netPosition >= 0
                        ? 'Net receivable balance across all parties'
                        : 'Net payable balance across all parties'}
                    </p>
                  </div>

                  {/* Hero Quick Action Pills */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setTxModal({ open: true, type: 'gave' })}
                      className="rounded-full bg-rose-500/90 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-500"
                    >
                      + {t(lang, 'youGave')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxModal({ open: true, type: 'got' })}
                      className="rounded-full bg-emerald-500/90 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
                    >
                      + {t(lang, 'youGot')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTxModal({ open: true, type: 'expense' })}
                      className="rounded-full bg-amber-500/90 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-500"
                    >
                      + {t(lang, 'addExpense')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/20"
                    >
                      <Mic className="h-3.5 w-3.5 text-teal-300" />
                      {t(lang, 'voiceEntry')}
                    </button>
                  </div>
                </div>

                {/* Bento Sub-KPI Strip */}
                <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setTab('ledger')}
                    className="group rounded-2xl border border-white/10 bg-white/5 p-4 text-left backdrop-blur transition hover:bg-white/10"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
                      <span>{t(lang, 'youWillGet')}</span>
                      <ArrowDownLeft className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </div>
                    <div className="tabular-nums mt-1.5 text-xl font-extrabold text-white">
                      {formatMoney(summary.totalReceivable, currency)}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('ledger')}
                    className="group rounded-2xl border border-white/10 bg-white/5 p-4 text-left backdrop-blur transition hover:bg-white/10"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-rose-300">
                      <span>{t(lang, 'youWillGive')}</span>
                      <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </div>
                    <div className="tabular-nums mt-1.5 text-xl font-extrabold text-white">
                      {formatMoney(summary.totalPayable, currency)}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('expenses')}
                    className="group rounded-2xl border border-white/10 bg-white/5 p-4 text-left backdrop-blur transition hover:bg-white/10"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300">
                      <span>{t(lang, 'monthlyExpense')}</span>
                      <Receipt className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </div>
                    <div className="tabular-nums mt-1.5 text-xl font-extrabold text-white">
                      {formatMoney(summary.monthlyExpenses, currency)}
                    </div>
                  </button>
                </div>
              </div>

              {/* Cashflow & Forecast Charts */}
              <DashboardCharts forecast={forecast} currency={currency} />

              {/* Due Reminders Card */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Bell className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    Upcoming &amp; Overdue Lendings ({dueItems.length})
                  </h2>
                </div>

                {dueItems.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">
                    No pending due dates. Add a due date when lending to get automatic reminders.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {dueItems.map((item) => (
                      <div
                        key={item.party.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{item.party.name}</span>
                            {item.isOverdue && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                                OVERDUE
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">Due: {item.dueDate}</div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-emerald-700">
                            {formatMoney(item.amount, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setTxModal({ open: true, type: 'got', partyId: item.party.id })
                            }
                            className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            {t(lang, 'recordReceived')}
                          </button>
                          <a
                            href={buildWhatsAppReminderUrl(
                              item.party,
                              item.amount,
                              currency,
                              item.dueDate,
                              lang
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Remind
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Activity */}
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">Recent Activity</h2>
                {recentActivity.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">{t(lang, 'noEntries')}</p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {recentActivity.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                        <div>
                          <div className="font-medium text-slate-800">
                            {tx.partyId
                              ? partyNameMap.get(tx.partyId) ?? 'Party'
                              : tx.category?.replace('_', ' ') ?? 'Expense'}
                            {tx.note ? ` — ${tx.note}` : ''}
                          </div>
                          <div className="text-xs text-slate-400">
                            {tx.date} • {tx.paymentMode.toUpperCase()}
                          </div>
                        </div>
                        <span
                          className={`font-bold ${
                            tx.type === 'got'
                              ? 'text-emerald-600'
                              : tx.type === 'gave'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {tx.type === 'got' ? '+' : '-'}
                          {formatMoney(tx.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'ledger' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search person / party..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTxModal({ open: true, type: 'gave' })}
                  className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
                >
                  + {t(lang, 'youGave')}
                </button>
              </div>

              {filteredBalances.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  {t(lang, 'noEntries')}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredBalances.map((b) => {
                    const isExpanded = selectedPartyId === b.party.id;
                    const partyTx = transactions
                      .filter((tx) => !tx.isDeleted && tx.partyId === b.party.id)
                      .sort((a, c) => c.date.localeCompare(a.date));

                    return (
                      <div
                        key={b.party.id}
                        className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPartyId(isExpanded ? null : b.party.id)
                            }
                            className="flex items-center gap-3.5 text-left"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-100 to-emerald-100 text-sm font-extrabold text-teal-800">
                              {b.party.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-base font-bold text-slate-900">
                                  {b.party.name}
                                </span>
                                {b.isOverdue && (
                                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                    OVERDUE
                                  </span>
                                )}
                              </div>
                            <div className="text-xs text-slate-500">
                              Gave: {formatMoney(b.totalGave, currency)} • Got:{' '}
                              {formatMoney(b.totalGot, currency)}
                              {b.nextDueDate ? ` • Due: ${b.nextDueDate}` : ''}
                            </div>
                            {b.perDayInterest > 0 && (
                              <div className="mt-1 inline-flex flex-wrap gap-2 text-[11px] font-semibold text-teal-700">
                                <span className="rounded-md bg-teal-50 px-2 py-0.5">
                                  {t(lang, 'perDayInterest')}: {formatMoney(b.perDayInterest, currency)}
                                </span>
                                <span className="rounded-md bg-teal-50 px-2 py-0.5">
                                  {t(lang, 'perMonthInterest')}: {formatMoney(b.perMonthInterest, currency)}
                                </span>
                                {b.repaymentFrequency && (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 capitalize text-slate-700">
                                    {b.repaymentFrequency.replace('_', ' ')} repayment
                                  </span>
                                )}
                              </div>
                            )}
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-base font-extrabold ${
                                b.netBalance > 0
                                  ? 'text-emerald-700'
                                  : b.netBalance < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {b.netBalance > 0
                                ? `${formatMoney(b.netBalance, currency)} (Get)`
                                : b.netBalance < 0
                                ? `${formatMoney(Math.abs(b.netBalance), currency)} (Give)`
                                : 'Settled'}
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setTxModal({ open: true, type: 'got', partyId: b.party.id })
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              {t(lang, 'recordReceived')}
                            </button>

                            {b.netBalance > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQrTarget({ party: b.party, amount: b.netBalance })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  UPI QR
                                </button>
                                <a
                                  href={buildWhatsAppReminderUrl(
                                    b.party,
                                    b.netBalance,
                                    currency,
                                    b.nextDueDate,
                                    lang
                                  )}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  {t(lang, 'sendWhatsApp')}
                                </a>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                exportPartyStatementPDF(activeBook, b.party, transactions, currency)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              PDF
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-4 border-t border-slate-100 pt-3 space-y-2">
                            {partyTx.map((tx) => (
                              <div
                                key={tx.id}
                                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                              >
                                <div>
                                  <span className="font-semibold">
                                    {tx.type === 'gave' ? 'You Gave' : 'You Got'}
                                  </span>{' '}
                                  • {tx.date} • {tx.paymentMode.toUpperCase()}
                                  {tx.note ? ` • ${tx.note}` : ''}
                                </div>
                                <div className="flex items-center gap-3">
                                  <span
                                    className={`font-bold ${
                                      tx.type === 'got' ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {formatMoney(tx.amount, currency)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTx(tx)}
                                    className="text-slate-400 hover:text-rose-600"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'expenses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={expenseCategoryFilter}
                  onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium capitalize focus:border-teal-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  <option value="office_supplies">Office Supplies</option>
                  <option value="travel">Travel</option>
                  <option value="utilities">Utilities</option>
                  <option value="food">Food &amp; Tea</option>
                  <option value="salaries">Salaries</option>
                  <option value="rent">Rent</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="misc">Misc</option>
                </select>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportExpensesExcel(activeBook, transactions, parties)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    {t(lang, 'exportExcel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxModal({ open: true, type: 'expense' })}
                    className="rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
                  >
                    + {t(lang, 'addExpense')}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm">
                {activeExpenses.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {t(lang, 'noEntries')}
                  </div>
                ) : (
                  activeExpenses.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-3">
                        {tx.receiptDataUrl && (
                          <img
                            src={tx.receiptDataUrl}
                            alt="Receipt"
                            className="h-11 w-11 rounded-lg object-cover border border-slate-200"
                          />
                        )}
                        <div>
                          <div className="font-semibold capitalize text-slate-900">
                            {(tx.category ?? 'misc').replace('_', ' ')}
                            {tx.note ? ` — ${tx.note}` : ''}
                          </div>
                          <div className="text-xs text-slate-500">
                            {tx.date} • {tx.paymentMode.toUpperCase()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-amber-700">
                          {formatMoney(tx.amount, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteTx(tx)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <SettingsPage
              settings={settings}
              books={books}
              onRefresh={loadData}
              onEnableAlerts={handleEnableNotifications}
              onLogout={async () => {
                await db.settings.update('default', { userPhone: undefined });
                await loadData();
              }}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Floating Action Buttons */}
      <div className="fixed bottom-20 right-4 z-30 flex flex-col gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setVoiceOpen(true)}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-white shadow-lg"
          aria-label={t(lang, 'voiceEntry')}
        >
          <Mic className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setTxModal({ open: true, type: 'gave' })}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white shadow-xl"
          aria-label={t(lang, 'quickAdd')}
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>

      {/* Mobile Floating Glass Bottom Dock */}
      <nav className="glass-panel fixed bottom-3 left-3 right-3 z-30 grid grid-cols-4 rounded-full border border-white/80 p-1.5 shadow-2xl shadow-slate-900/15 md:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex flex-col items-center justify-center rounded-full py-2 text-[10px] font-bold transition ${
              tab === item.id
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {item.icon}
            <span className="mt-0.5 truncate max-w-[64px]">{item.label}</span>
          </button>
        ))}
      </nav>

      {txModal.open && (
        <TransactionModal
          language={lang}
          currency={currency}
          parties={parties}
          initialType={txModal.type}
          initialPartyId={txModal.partyId}
          onClose={() => setTxModal({ open: false, type: 'gave' })}
          onSave={handleSaveTransaction}
        />
      )}

      {voiceOpen && (
        <VoiceEntryModal
          language={lang}
          onClose={() => setVoiceOpen(false)}
          onConfirm={handleVoiceConfirm}
        />
      )}

      {qrTarget && (
        <UpiQrModal
          party={qrTarget.party}
          amount={qrTarget.amount}
          currency={currency}
          userUpiId={settings.userUpiId}
          onSaveUpiId={async (upiId) => {
            await db.settings.update('default', { userUpiId: upiId });
            await loadData();
          }}
          onClose={() => setQrTarget(null)}
        />
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-lg md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
