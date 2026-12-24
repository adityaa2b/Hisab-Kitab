import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Lock, Phone, ShieldCheck, Sparkles } from 'lucide-react';
import { Language } from '../domain/types';
import { t } from '../i18n/translations';

interface Props {
  language: Language;
  onToggleLanguage: () => void;
  onVerified: (fullPhone: string) => Promise<void>;
}

const COUNTRY_CODES = [
  { code: '+91', label: '+91 (IN)' },
  { code: '+1', label: '+1 (US)' },
  { code: '+44', label: '+44 (UK)' },
  { code: '+971', label: '+971 (UAE)' },
  { code: '+65', label: '+65 (SG)' },
];

export const MobileOtpLogin: React.FC<Props> = ({
  language,
  onToggleLanguage,
  onVerified,
}) => {
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const sendOtp = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8) {
      setError('Please enter a valid mobile number.');
      return;
    }
    setError('');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setOtpInput('');
    setStep('otp');
    setResendIn(30);
  };

  const handlePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendOtp();
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpInput.trim() !== generatedOtp) {
      setError('Invalid OTP. Please check and try again.');
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const digits = phone.replace(/\D/g, '');
      await onVerified(`${countryCode} ${digits}`);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-950 p-4">
      {/* Subtle ambient glows */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-emerald-500/20 blur-3xl" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-white/95 p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-600/25">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                {t(language, 'appTitle')}
              </span>
              <div className="text-[11px] font-medium text-teal-700">Smart Khata &amp; Ledger</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleLanguage}
            className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-50"
          >
            {language === 'en' ? 'हिन्दी' : 'English'}
          </button>
        </div>

        <div className="mt-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {t(language, 'loginTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{t(language, 'loginSubtitle')}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
            <Lock className="h-3 w-3" /> Private &amp; Offline-First
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
            <Sparkles className="h-3 w-3" /> Voice &amp; Interest Ready
          </span>
        </div>

        {step === 'phone' ? (
          <form onSubmit={handlePhoneSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mobile Number
              </label>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3.5 text-sm font-semibold text-slate-800 focus:border-teal-600 focus:bg-white focus:outline-none"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1">
                  <Phone className="absolute left-3.5 top-4 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    autoFocus
                    value={phone}
                    onChange={(e) => {
                      setError('');
                      setPhone(e.target.value);
                    }}
                    placeholder="98765 43210"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pl-10 pr-3 text-base font-semibold text-slate-900 transition focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

            <button
              type="submit"
              className="w-full rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-600/25 transition hover:brightness-105 active:scale-[0.99]"
            >
              {t(language, 'sendOtp')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="mt-6 space-y-4">
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-700">
              <span>
                OTP sent to <strong>{countryCode} {phone}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setError('');
                }}
                className="font-bold text-teal-700 hover:underline"
              >
                Change
              </button>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-900">
              Verification OTP: <strong className="ml-1 text-sm tracking-widest">{generatedOtp}</strong>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Enter 6-digit OTP
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                value={otpInput}
                onChange={(e) => {
                  setError('');
                  setOtpInput(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="••••••"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 text-center text-2xl font-bold tracking-[0.45em] text-slate-900 transition focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

            <button
              type="submit"
              disabled={verifying || otpInput.length < 6}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-teal-600/25 transition hover:brightness-105 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {verifying ? 'Verifying...' : t(language, 'verifyOtp')}
            </button>

            <div className="text-center text-xs text-slate-500">
              {resendIn > 0 ? (
                <span>Resend OTP in {resendIn}s</span>
              ) : (
                <button
                  type="button"
                  onClick={sendOtp}
                  className="font-bold text-teal-700 hover:underline"
                >
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
          <span>Your ledger data stays private on your device</span>
        </div>
      </div>
    </div>
  );
};
