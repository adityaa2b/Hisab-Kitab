import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { Language } from '../domain/types';
import { t } from '../i18n/translations';
import { hashPin } from '../security/crypto';

interface Props {
  language: Language;
  expectedPinHash: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<Props> = ({ language, expectedPinHash, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hashed = await hashPin(pin);
    if (hashed === expectedPinHash) {
      onUnlock();
    } else {
      setError(true);
      setPin('');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 text-white">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-3xl bg-slate-800 p-8 text-center shadow-2xl"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600/20 text-teal-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold">{t(language, 'unlockApp')}</h1>
        <p className="mt-1 text-xs text-slate-400">{t(language, 'enterPin')}</p>

        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={pin}
          onChange={(e) => {
            setError(false);
            setPin(e.target.value);
          }}
          className="mt-6 w-full rounded-xl border border-slate-700 bg-slate-900 py-3 text-center text-2xl tracking-[0.6em] text-white focus:border-teal-500 focus:outline-none"
          placeholder="••••"
        />

        {error && <p className="mt-2 text-xs text-rose-400">Incorrect PIN. Try again.</p>}

        <button
          type="submit"
          className="mt-5 w-full rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white hover:bg-teal-700"
        >
          Unlock
        </button>
      </form>
    </div>
  );
};
