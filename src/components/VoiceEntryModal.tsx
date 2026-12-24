import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, MicOff, Check, X, Sparkles } from 'lucide-react';
import { getTodayISO } from '../domain/ledgerMath';
import { ExpenseCategory, Language, PaymentMode, TransactionType } from '../domain/types';
import { t } from '../i18n/translations';
import { ParsedVoiceEntry, parseVoiceTranscript } from '../services/voice/voiceParser';

interface Props {
  language: Language;
  onClose: () => void;
  onConfirm: (entry: {
    type: TransactionType;
    amount: number;
    partyName?: string;
    category?: ExpenseCategory;
    paymentMode: PaymentMode;
    dueDate?: string;
    note: string;
  }) => Promise<void>;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceEntryModal: React.FC<Props> = ({ language, onClose, onConfirm }) => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsed, setParsed] = useState<ParsedVoiceEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  useEffect(() => {
    if (transcript.trim()) {
      setParsed(parseVoiceTranscript(transcript, getTodayISO()));
    } else {
      setParsed(null);
    }
  }, [transcript]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (ev) => {
      let text = '';
      for (let i = 0; i < ev.results.length; i++) {
        text += ev.results[i][0].transcript + ' ';
      }
      setTranscript(text.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSave = async () => {
    if (!parsed || !parsed.amount || parsed.amount <= 0) return;
    setSaving(true);
    try {
      await onConfirm({
        type: parsed.type,
        amount: parsed.amount,
        partyName: parsed.partyName,
        category: parsed.category,
        paymentMode: parsed.paymentMode,
        dueDate: parsed.dueDate,
        note: parsed.note,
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
        className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-teal-700">
            <Sparkles className="h-5 w-5" />
            <h2 className="text-lg font-bold">{t(language, 'voiceEntry')}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-500">{t(language, 'voiceHint')}</p>

        <div className="mt-5 flex flex-col items-center">
          <button
            type="button"
            disabled={!speechSupported}
            onClick={toggleMic}
            className={`flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition ${
              listening
                ? 'animate-pulse bg-rose-600 text-white'
                : speechSupported
                ? 'bg-teal-600 text-white hover:bg-teal-700'
                : 'cursor-not-allowed bg-slate-200 text-slate-400'
            }`}
          >
            {listening ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
          </button>
          <span className="mt-2 text-sm font-medium text-slate-700">
            {listening
              ? t(language, 'listening')
              : speechSupported
              ? t(language, 'tapToSpeak')
              : 'Type or paste voice phrase below'}
          </span>
        </div>

        <div className="mt-4">
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={2}
            placeholder='e.g. "Gave 5000 to Ramesh due next Friday"'
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-teal-500 focus:bg-white focus:outline-none"
          />
        </div>

        {parsed && (
          <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/70 p-4 text-sm">
            <div className="flex items-center justify-between font-semibold text-teal-900">
              <span>
                {parsed.type === 'gave'
                  ? t(language, 'youGave')
                  : parsed.type === 'got'
                  ? t(language, 'youGot')
                  : t(language, 'addExpense')}
              </span>
              <span className="text-lg">
                {parsed.amount !== null ? parsed.amount : '—'}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-700">
              {parsed.partyName && (
                <div>
                  <span className="text-slate-500">Party:</span> <strong>{parsed.partyName}</strong>
                </div>
              )}
              {parsed.category && (
                <div>
                  <span className="text-slate-500">Category:</span>{' '}
                  <strong className="capitalize">{parsed.category.replace('_', ' ')}</strong>
                </div>
              )}
              <div>
                <span className="text-slate-500">Mode:</span>{' '}
                <strong className="uppercase">{parsed.paymentMode}</strong>
              </div>
              {parsed.dueDate && (
                <div>
                  <span className="text-slate-500">Due:</span> <strong>{parsed.dueDate}</strong>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!parsed || !parsed.amount || parsed.amount <= 0 || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {t(language, 'saveEntry')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
