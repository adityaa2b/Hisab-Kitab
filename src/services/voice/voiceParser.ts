import { addDaysISO, getTodayISO } from '../../domain/ledgerMath';
import { ExpenseCategory, PaymentMode, TransactionType } from '../../domain/types';

export interface ParsedVoiceEntry {
  type: TransactionType;
  amount: number | null;
  partyName?: string;
  category?: ExpenseCategory;
  paymentMode: PaymentMode;
  dueDate?: string;
  note: string;
  rawTranscript: string;
  confidence: 'high' | 'medium' | 'low';
}

const CATEGORY_KEYWORDS: Array<{ category: ExpenseCategory; words: string[] }> = [
  { category: 'food', words: ['tea', 'coffee', 'chai', 'lunch', 'dinner', 'snacks', 'food', 'breakfast', 'meal'] },
  { category: 'travel', words: ['travel', 'cab', 'uber', 'ola', 'auto', 'petrol', 'diesel', 'fuel', 'ticket', 'train', 'flight', 'bus'] },
  { category: 'office_supplies', words: ['stationery', 'paper', 'pen', 'printer', 'ink', 'laptop', 'mouse', 'supplies'] },
  { category: 'utilities', words: ['electricity', 'bill', 'internet', 'wifi', 'recharge', 'water', 'gas', 'phone'] },
  { category: 'salaries', words: ['salary', 'wages', 'staff', 'maid', 'driver', 'helper', 'stipend'] },
  { category: 'rent', words: ['rent', 'lease', 'kiraya'] },
  { category: 'maintenance', words: ['repair', 'maintenance', 'service', 'cleaning', 'plumber', 'electrician'] },
];

function detectCategory(text: string): ExpenseCategory {
  const lower = text.toLowerCase();
  for (const item of CATEGORY_KEYWORDS) {
    if (item.words.some((w) => lower.includes(w))) {
      return item.category;
    }
  }
  return 'misc';
}

function detectPaymentMode(text: string): PaymentMode {
  const lower = text.toLowerCase();
  if (lower.includes('upi') || lower.includes('gpay') || lower.includes('phonepe') || lower.includes('paytm')) return 'upi';
  if (lower.includes('card') || lower.includes('credit') || lower.includes('debit')) return 'card';
  if (lower.includes('bank') || lower.includes('neft') || lower.includes('imps') || lower.includes('transfer')) return 'bank';
  return 'cash';
}

function detectDueDate(text: string, todayISO: string): string | undefined {
  const lower = text.toLowerCase();
  if (lower.includes('tomorrow') || lower.includes('kal')) {
    return addDaysISO(todayISO, 1);
  }
  if (lower.includes('next week') || lower.includes('agle hafte')) {
    return addDaysISO(todayISO, 7);
  }
  if (lower.includes('next month') || lower.includes('agle mahine')) {
    return addDaysISO(todayISO, 30);
  }
  const inDaysMatch = lower.match(/(?:in|after)\s+(\d+)\s+days?/);
  if (inDaysMatch) {
    return addDaysISO(todayISO, parseInt(inDaysMatch[1], 10));
  }
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < weekdays.length; i++) {
    if (lower.includes(weekdays[i])) {
      const today = new Date(`${todayISO}T00:00:00`);
      const currentDay = today.getDay();
      let diff = (i - currentDay + 7) % 7;
      if (diff === 0) diff = 7;
      return addDaysISO(todayISO, diff);
    }
  }
  return undefined;
}

export function parseVoiceTranscript(transcript: string, todayISO: string = getTodayISO()): ParsedVoiceEntry {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();

  // Extract first numeric amount (handles commas like 5,000 or 5000.50)
  const amountMatch = clean.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  const amount = amountMatch ? parseFloat(amountMatch[1]) : null;

  // Detect transaction type
  let type: TransactionType = 'expense';
  if (
    /\b(gave|lent|lend|udhar|diya|diye|given)\b/i.test(lower) ||
    /\bto\s+[a-z]/i.test(lower) && !/\b(spent|paid for|expense)\b/i.test(lower)
  ) {
    type = 'gave';
  } else if (/\b(received|got|repaid|returned|jama|mila|mile|from)\b/i.test(lower)) {
    type = 'got';
  } else if (/\b(spent|expense|paid|bought|kharch|bill)\b/i.test(lower)) {
    type = 'expense';
  }

  // Extract party name for gave/got
  let partyName: string | undefined;
  if (type === 'gave' || type === 'got') {
    const toFromMatch = clean.match(/\b(?:to|from)\s+([A-Za-z][A-Za-z\s]{1,25}?)(?=\s+(?:for|on|due|via|by|in|tomorrow|next|today)|$)/i);
    if (toFromMatch) {
      partyName = toFromMatch[1].trim();
    } else {
      const hindiMatch = clean.match(/^([A-Za-z]+)\s+(?:ko|se)\b/i);
      if (hindiMatch) {
        partyName = hindiMatch[1].trim();
      }
    }
  }

  const dueDate = type === 'gave' ? detectDueDate(clean, todayISO) : undefined;
  const category = type === 'expense' ? detectCategory(clean) : undefined;
  const paymentMode = detectPaymentMode(clean);

  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (amount !== null && (type === 'expense' || partyName)) {
    confidence = 'high';
  } else if (amount !== null) {
    confidence = 'medium';
  }

  return {
    type,
    amount,
    partyName,
    category,
    paymentMode,
    dueDate,
    note: clean,
    rawTranscript: clean,
    confidence,
  };
}
