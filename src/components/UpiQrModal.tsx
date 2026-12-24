import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { formatMoney } from '../domain/ledgerMath';
import { CurrencyCode, Party } from '../domain/types';

interface Props {
  party: Party;
  amount: number;
  currency: CurrencyCode;
  userUpiId?: string;
  onSaveUpiId: (upiId: string) => Promise<void>;
  onClose: () => void;
}

export const UpiQrModal: React.FC<Props> = ({
  party,
  amount,
  currency,
  userUpiId,
  onSaveUpiId,
  onClose,
}) => {
  const [upiInput, setUpiInput] = useState(userUpiId ?? '');
  const [editing, setEditing] = useState(!userUpiId);

  const activeUpi = userUpiId?.trim() || upiInput.trim();
  const upiUri = activeUpi
    ? `upi://pay?pa=${encodeURIComponent(activeUpi)}&pn=${encodeURIComponent(
        'HisabKitab'
      )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Settlement from ${party.name}`)}`
    : '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiInput.trim()) return;
    await onSaveUpiId(upiInput.trim());
    setEditing(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4">
      <motion.div
        initial={{ y: 48, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 48, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 320 }}
        className="w-full max-w-sm rounded-t-3xl bg-white p-6 shadow-2xl dark:bg-slate-900 dark:text-slate-100 sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400">
            <QrCode className="h-5 w-5" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              UPI Payment QR
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-center dark:bg-slate-800/70">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Collect from <strong>{party.name}</strong>
          </div>
          <div className="tabular-nums mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatMoney(amount, currency)}
          </div>
        </div>

        {editing || !userUpiId ? (
          <form onSubmit={handleSave} className="mt-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Your UPI ID (to receive payment)
            </label>
            <input
              type="text"
              required
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
              placeholder="e.g. yourname@okicici"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full rounded-2xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
            >
              Generate QR Code
            </button>
          </form>
        ) : (
          <div className="mt-5 flex flex-col items-center">
            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <QRCodeSVG value={upiUri} size={184} level="M" />
            </div>
            <div className="mt-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              UPI ID: <span className="text-teal-700 dark:text-teal-400">{userUpiId}</span>
            </div>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-1 text-xs font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              Change UPI ID
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
};
