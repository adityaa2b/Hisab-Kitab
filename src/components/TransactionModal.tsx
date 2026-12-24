import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, X } from 'lucide-react';
import { calculateInterestBreakdown, formatMoney, getTodayISO } from '../domain/ledgerMath';
import {
  CurrencyCode,
  ExpenseCategory,
  InterestBasis,
  Language,
  Party,
  PaymentMode,
  RepaymentFrequency,
  TransactionType,
} from '../domain/types';
import { t } from '../i18n/translations';
import { compressReceiptImage } from '../utils/imageCompress';

interface Props {
  language: Language;
  currency: CurrencyCode;
  parties: Party[];
  initialType?: TransactionType;
  initialPartyId?: string;
  onClose: () => void;
  onSave: (data: {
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
  }) => Promise<void>;
}

const CATEGORIES: ExpenseCategory[] = [
  'office_supplies',
  'travel',
  'utilities',
  'food',
  'salaries',
  'rent',
  'maintenance',
  'misc',
];

export const TransactionModal: React.FC<Props> = ({
  language,
  currency,
  parties,
  initialType = 'gave',
  initialPartyId = '',
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState('');
  const [partyId, setPartyId] = useState(initialPartyId);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [dueDate, setDueDate] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [interestBasis, setInterestBasis] = useState<InterestBasis>('monthly');
  const [repaymentFrequency, setRepaymentFrequency] = useState<RepaymentFrequency>('monthly');
  const [category, setCategory] = useState<ExpenseCategory>('office_supplies');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [note, setNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>();
  const [receiptHash, setReceiptHash] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const parsedPrincipal = parseFloat(amount) || 0;
  const parsedRate = parseFloat(interestRate) || 0;
  const interestPreview = calculateInterestBreakdown(parsedPrincipal, parsedRate, interestBasis);

  const handleReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressReceiptImage(file);
    setReceiptDataUrl(compressed.dataUrl);
    setReceiptHash(compressed.hash);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!num || num <= 0) return;
    if ((type === 'gave' || type === 'got') && !partyId && !newPartyName.trim()) return;

    setSaving(true);
    try {
      await onSave({
        type,
        amount: num,
        partyId: partyId && partyId !== '__new__' ? partyId : undefined,
        newPartyName: partyId === '__new__' || (!partyId && newPartyName.trim()) ? newPartyName.trim() : undefined,
        newPartyPhone: newPartyPhone.trim() || undefined,
        date,
        dueDate: type === 'gave' && dueDate ? dueDate : undefined,
        interestRate: type === 'gave' && parsedRate > 0 ? parsedRate : undefined,
        interestBasis: type === 'gave' && parsedRate > 0 ? interestBasis : undefined,
        repaymentFrequency: type === 'gave' ? repaymentFrequency : undefined,
        category: type === 'expense' ? category : undefined,
        paymentMode,
        note: note.trim() || undefined,
        receiptDataUrl,
        receiptHash,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4">
      <motion.div
        initial={{ y: 48, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 48, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 320 }}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{t(language, 'quickAdd')}</h2>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              { id: 'gave', label: t(language, 'youGave'), active: 'bg-rose-600 text-white' },
              { id: 'got', label: t(language, 'youGot'), active: 'bg-emerald-600 text-white' },
              { id: 'expense', label: t(language, 'addExpense'), active: 'bg-amber-600 text-white' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setType(tab.id)}
              className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                type === tab.id ? tab.active : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t(language, 'amount')} *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-xl font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          {(type === 'gave' || type === 'got') && (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {t(language, 'partyName')} *
                </label>
                <select
                  value={partyId || (parties.length === 0 ? '__new__' : '')}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">Select person / party...</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  <option value="__new__">+ {t(language, 'addParty')}</option>
                </select>
              </div>

              {(partyId === '__new__' || parties.length === 0) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={newPartyName}
                    onChange={(e) => setNewPartyName(e.target.value)}
                    placeholder="e.g. Name"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={newPartyPhone}
                    onChange={(e) => setNewPartyPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {type === 'expense' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {t(language, 'category')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm capitalize focus:border-teal-600 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {t(language, 'date')}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            {type === 'gave' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {t(language, 'dueDate')}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {t(language, 'paymentMode')}
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase focus:border-teal-600 focus:outline-none"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
              </div>
            )}
          </div>

          {type === 'gave' && (
            <>
              <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50/60 p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {t(language, 'interestRate')}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={interestRate}
                      onChange={(e) => setInterestRate(e.target.value)}
                      placeholder="e.g. 2"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {t(language, 'interestBasis')}
                    </label>
                    <select
                      value={interestBasis}
                      onChange={(e) => setInterestBasis(e.target.value as InterestBasis)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    >
                      <option value="monthly">{t(language, 'monthly')}</option>
                      <option value="daily">{t(language, 'daily')}</option>
                      <option value="yearly">{t(language, 'perYearInterest')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {t(language, 'repaymentFreq')}
                    </label>
                    <select
                      value={repaymentFrequency}
                      onChange={(e) =>
                        setRepaymentFrequency(e.target.value as RepaymentFrequency)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    >
                      <option value="monthly">{t(language, 'monthly')}</option>
                      <option value="daily">{t(language, 'daily')}</option>
                      <option value="one_time">{t(language, 'oneTime')}</option>
                    </select>
                  </div>
                </div>

                {parsedPrincipal > 0 && parsedRate > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-teal-900 shadow-xs">
                    <span>
                      {t(language, 'perDayInterest')}:{' '}
                      <strong className="text-teal-700">
                        {formatMoney(interestPreview.perDay, currency)}
                      </strong>
                    </span>
                    <span>
                      {t(language, 'perMonthInterest')}:{' '}
                      <strong className="text-teal-700">
                        {formatMoney(interestPreview.perMonth, currency)}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {t(language, 'paymentMode')}
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase focus:border-teal-600 focus:outline-none"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t(language, 'note')}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional description..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-300 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <Camera className="h-4 w-4 text-teal-600" />
              <span>{receiptDataUrl ? 'Receipt attached (compressed)' : 'Attach receipt photo (optional)'}</span>
              <input type="file" accept="image/*" onChange={handleReceipt} className="hidden" />
            </label>
            {receiptDataUrl && (
              <img src={receiptDataUrl} alt="Receipt" className="h-10 w-10 rounded-lg object-cover" />
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : t(language, 'saveEntry')}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
