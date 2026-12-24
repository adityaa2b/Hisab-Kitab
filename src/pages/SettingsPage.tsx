import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  Crown,
  Download,
  Globe,
  Lock,
  LogOut,
  Mail,
  Plus,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppSettings, Book, BookType, CURRENCIES, CurrencyCode, Language } from '../domain/types';
import { t } from '../i18n/translations';
import { hashPin } from '../security/crypto';
import { createCompactBackup, restoreCompactBackup } from '../services/backup/backupEngine';
import {
  clearBookDataEverywhere,
  FirebaseWebConfig,
  getFirebaseConfig,
  isFirebaseConfigured,
  pushAllLocalToCloud,
  saveFirebaseConfig,
} from '../services/sync/firebaseSync';
import { db } from '../storage/db';

interface Props {
  settings: AppSettings;
  books: Book[];
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  onEnableAlerts: () => Promise<void>;
}

export const SettingsPage: React.FC<Props> = ({
  settings,
  books,
  onRefresh,
  onLogout,
  onEnableAlerts,
}) => {
  const [newPin, setNewPin] = useState('');
  const [newBookName, setNewBookName] = useState('');
  const [newBookType, setNewBookType] = useState<BookType>('office');
  const [newBookCurrency, setNewBookCurrency] = useState<CurrencyCode>(settings.defaultCurrency);
  const [editingGoogle, setEditingGoogle] = useState(false);
  const [googleEmailInput, setGoogleEmailInput] = useState(settings.googleAccountEmail ?? '');
  const [backupBusy, setBackupBusy] = useState(false);
  const [fbJsonInput, setFbJsonInput] = useState('');
  const [showFbSetup, setShowFbSetup] = useState(false);
  const [fbConnected, setFbConnected] = useState(() => isFirebaseConfigured());
  const [msg, setMsg] = useState('');

  const updateSettings = async (patch: Partial<AppSettings>) => {
    await db.settings.update('default', patch);
    await onRefresh();
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) return;
    const pinHash = await hashPin(newPin.trim());
    await updateSettings({ pinHash });
    setNewPin('');
    setMsg('App PIN lock enabled.');
  };

  const handleClearPin = async () => {
    await updateSettings({ pinHash: undefined });
    setMsg('App PIN lock removed.');
  };

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBookName.trim()) return;
    const now = Date.now();
    const id = `book-${now}`;
    await db.books.add({
      id,
      name: newBookName.trim(),
      type: newBookType,
      currency: newBookCurrency,
      createdAt: now,
      updatedAt: now,
    });
    await updateSettings({ activeBookId: id });
    setNewBookName('');
    setMsg(`Created & switched to book "${newBookName.trim()}".`);
  };

  const handleSaveGoogleAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = googleEmailInput.trim();
    if (!trimmed || !trimmed.includes('@')) return;
    await updateSettings({ googleAccountEmail: trimmed });
    setEditingGoogle(false);
    setMsg(`Google account "${trimmed}" linked for backups.`);
  };

  const handleBackupNow = async () => {
    setBackupBusy(true);
    setMsg('');
    try {
      // Automatically uses user's phone as internal encryption key if available, keeping UX zero-friction
      const res = await createCompactBackup(settings.userPhone);
      const copy = new Uint8Array(res.bytes.byteLength);
      copy.set(res.bytes);
      const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hisabkitab-backup-${new Date().toISOString().slice(0, 10)}.hkb`;
      a.click();
      URL.revokeObjectURL(url);

      await updateSettings({
        lastBackupAt: Date.now(),
        lastBackupSizeBytes: res.compressedBytes,
      });
      setMsg(
        settings.googleAccountEmail
          ? `Backup saved (${(res.compressedBytes / 1024).toFixed(1)} KB) and queued for ${settings.googleAccountEmail}.`
          : `Backup saved (${(res.compressedBytes / 1024).toFixed(1)} KB).`
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setMsg('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const counts = await restoreCompactBackup(bytes, settings.userPhone);
      await onRefresh();
      setMsg(
        `Restored ${counts.books} book(s), ${counts.parties} party/parties, and ${counts.transactions} entries.`
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Info */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <div className="text-xs font-medium text-slate-500">Signed in Mobile Number</div>
          <div className="mt-0.5 text-base font-bold text-slate-900">
            {settings.userPhone ?? 'Guest'}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
        >
          <LogOut className="h-4 w-4" />
          {t(settings.language, 'logout')}
        </button>
      </div>

      {/* WhatsApp-Style Backup & Sync inside Settings */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-slate-900">
          <Cloud className="h-5 w-5 text-teal-600" />
          <h2 className="text-lg font-bold">Backup &amp; Sync</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Back up your ledger and expenses automatically so you never lose your data.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Last Backup</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">
              {settings.lastBackupAt
                ? new Date(settings.lastBackupAt).toLocaleString()
                : 'Not backed up yet'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Backup Size</div>
            <div className="mt-1 text-sm font-semibold text-teal-700">
              {settings.lastBackupSizeBytes
                ? `${(settings.lastBackupSizeBytes / 1024).toFixed(1)} KB`
                : '—'}
            </div>
          </div>
        </div>

        {/* Google Account Selector (WhatsApp Style) */}
        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sky-600">
                <Mail className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  {t(settings.language, 'googleAccount')}
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  {settings.googleAccountEmail || 'None selected'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setGoogleEmailInput(settings.googleAccountEmail ?? '');
                setEditingGoogle((v) => !v);
              }}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t(settings.language, 'addGoogleAccount')}
            </button>
          </div>

          {editingGoogle && (
            <form onSubmit={handleSaveGoogleAccount} className="mt-3 flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={googleEmailInput}
                onChange={(e) => setGoogleEmailInput(e.target.value)}
                placeholder="e.g. example123@gmail.com"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Save Account
              </button>
            </form>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <span className="text-xs font-semibold text-slate-600">Auto Back up</span>
            <select
              value={settings.autoBackupEnabled ? String(settings.backupFrequencyHours) : '0'}
              onChange={(e) => {
                const hrs = Number(e.target.value);
                void updateSettings({
                  autoBackupEnabled: hrs > 0,
                  backupFrequencyHours: hrs > 0 ? hrs : 24,
                });
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="24">Daily</option>
              <option value="168">Weekly</option>
              <option value="0">Only when I tap Back Up</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={backupBusy}
            onClick={handleBackupNow}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {t(settings.language, 'backupNow')}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            {t(settings.language, 'restoreBackup')}
            <input type="file" accept=".hkb" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>

        {/* Firebase Multi-Device Cloud Sync */}
        <div className="mt-5 rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Firebase Multi-Device Sync
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    fbConnected
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {fbConnected ? 'CONNECTED' : 'NOT CONFIGURED'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Sync your ledgers and expenses in real time across Android, iOS, and Windows.
              </p>
            </div>

            <div className="flex gap-2">
              {fbConnected && settings.userPhone && (
                <button
                  type="button"
                  onClick={async () => {
                    const count = await pushAllLocalToCloud(settings.userPhone!);
                    setMsg(`Synced ${count} records to Firebase cloud.`);
                  }}
                  className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Sync Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFbSetup((v) => !v)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {fbConnected ? 'Update Config' : 'Connect Firebase'}
              </button>
            </div>
          </div>

          {showFbSetup && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const parsed = JSON.parse(fbJsonInput) as FirebaseWebConfig;
                  if (!parsed.apiKey || !parsed.projectId || !parsed.appId) {
                    setMsg('Firebase JSON must include apiKey, projectId, and appId.');
                    return;
                  }
                  saveFirebaseConfig(parsed);
                  setFbConnected(true);
                  setShowFbSetup(false);
                  if (settings.userPhone) {
                    await pushAllLocalToCloud(settings.userPhone);
                  }
                  setMsg(`Connected to Firebase project "${parsed.projectId}".`);
                } catch {
                  setMsg('Invalid JSON. Paste your Firebase Web App config object.');
                }
              }}
              className="mt-3 space-y-2"
            >
              <textarea
                rows={4}
                required
                value={fbJsonInput}
                onChange={(e) => setFbJsonInput(e.target.value)}
                placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
                className="w-full rounded-xl border border-slate-300 p-2.5 font-mono text-xs focus:border-teal-600 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Save &amp; Sync
                </button>
                {getFirebaseConfig() && (
                  <button
                    type="button"
                    onClick={() => {
                      saveFirebaseConfig(null);
                      setFbConnected(false);
                      setShowFbSetup(false);
                      setMsg('Firebase config cleared.');
                    }}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Language, Currency & Accessibility */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-slate-900">
          <Globe className="h-5 w-5 text-teal-600" />
          <h2 className="text-lg font-bold">Language, Currency &amp; Accessibility</h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t(settings.language, 'language')}
            </label>
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as Language })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
            >
              <option value="en">English (Default)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t(settings.language, 'currency')}
            </label>
            <select
              value={settings.defaultCurrency}
              onChange={async (e) => {
                const currency = e.target.value as CurrencyCode;
                await updateSettings({ defaultCurrency: currency });
                await db.books.update(settings.activeBookId, { currency, updatedAt: Date.now() });
                await onRefresh();
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
            >
              {Object.entries(CURRENCIES).map(([code, info]) => (
                <option key={code} value={code}>
                  {info.symbol} — {info.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <Smartphone className="h-5 w-5 text-teal-600" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {t(settings.language, 'simpleMode')}
              </div>
              <div className="text-xs text-slate-500">
                {t(settings.language, 'simpleModeDesc')}
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.simpleMode}
            onChange={(e) => updateSettings({ simpleMode: e.target.checked })}
            className="h-5 w-5 accent-teal-600"
          />
        </label>
      </div>

      {/* Alerts & Reminders */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="h-5 w-5 text-amber-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">Due-Date Alerts &amp; Reminders</h3>
              <p className="text-xs text-slate-500">
                Get notified on mobile or desktop when a lending payment is due.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onEnableAlerts}
            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Enable Mobile / Desktop Alerts
          </button>
        </div>
      </div>

      {/* App PIN Lock */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-teal-600" />
          <h3 className="text-base font-bold text-slate-900">
            {t(settings.language, 'appLock')}
          </h3>
        </div>

        <form onSubmit={handleSetPin} className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="password"
            inputMode="numeric"
            minLength={4}
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="Set 4–6 digit PIN"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            {settings.pinHash ? 'Update PIN' : 'Enable PIN Lock'}
          </button>
          {settings.pinHash && (
            <button
              type="button"
              onClick={handleClearPin}
              className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              Remove PIN
            </button>
          )}
        </form>
      </div>

      {/* Manage Books */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Manage Ledger Books ({books.length})</h3>
        <form onSubmit={handleCreateBook} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={newBookName}
            onChange={(e) => setNewBookName(e.target.value)}
            placeholder="e.g. Shop Khata"
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none sm:col-span-2"
          />
          <select
            value={newBookType}
            onChange={(e) => setNewBookType(e.target.value as BookType)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
          >
            <option value="personal">Personal</option>
            <option value="office">Office</option>
            <option value="business">Business</option>
            <option value="other">Other</option>
          </select>
          <select
            value={newBookCurrency}
            onChange={(e) => setNewBookCurrency(e.target.value as CurrencyCode)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
          >
            {Object.keys(CURRENCIES).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 sm:col-span-4 sm:w-fit"
          >
            <Plus className="h-4 w-4" />
            Create Book
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <div className="text-sm font-semibold text-slate-800">
              Clear Active Book Data (Reset Demo / Entries)
            </div>
            <div className="text-xs text-slate-500">
              Deletes all parties and transactions in the currently selected book (locally &amp; in Firebase).
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (!window.confirm('Delete all parties and entries in the active book?')) return;
              await clearBookDataEverywhere(settings.activeBookId, settings.userPhone);
              await onRefresh();
              setMsg('Active book cleared.');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            Clear Book Data
          </button>
        </div>
      </div>

      {/* Commercial Tier */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-900">
            <Crown className="h-5 w-5 text-amber-600" />
            <h3 className="text-base font-bold">Commercial Tier (Future Monetization Ready)</h3>
          </div>
          <button
            type="button"
            onClick={() => updateSettings({ tier: settings.tier === 'pro' ? 'free' : 'pro' })}
            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            Current: {settings.tier.toUpperCase()} (Switch)
          </button>
        </div>
        <p className="mt-2 text-xs text-amber-800">
          Use this toggle to preview Free vs. Pro entitlements (unlimited books, automated cloud
          sync, PDF/Excel reports).
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl bg-teal-50 p-3 text-xs font-semibold text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
          <span>{msg}</span>
        </div>
      )}
    </div>
  );
};
