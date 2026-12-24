import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { formatMoney, getTodayISO } from '../../domain/ledgerMath';
import { CurrencyCode, Language, Party, Transaction } from '../../domain/types';

export interface DueReminderItem {
  party: Party;
  dueDate: string;
  amount: number;
  isOverdue: boolean;
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      const perm = await LocalNotifications.requestPermissions();
      return perm.display === 'granted';
    }
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') return true;
      const res = await Notification.requestPermission();
      return res === 'granted';
    }
  } catch {
    return false;
  }
  return false;
}

export async function scheduleDueNotifications(
  items: DueReminderItem[],
  currency: CurrencyCode,
  language: Language
): Promise<number> {
  const today = getTodayISO();
  const upcoming = items.filter((i) => i.amount > 0 && i.dueDate >= today);

  try {
    if (Capacitor.isNativePlatform()) {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }

      const notifications = upcoming.slice(0, 30).map((item, idx) => {
        const triggerDate = new Date(`${item.dueDate}T09:00:00`);
        if (triggerDate.getTime() < Date.now()) {
          triggerDate.setTime(Date.now() + 60_000);
        }
        const formattedAmt = formatMoney(item.amount, currency);
        return {
          id: 1000 + idx,
          title:
            language === 'hi'
              ? `भुगतान देय है: ${item.party.name}`
              : `Payment Due: ${item.party.name}`,
          body:
            language === 'hi'
              ? `${item.party.name} से ${formattedAmt} लेना बाकी है (तारीख: ${item.dueDate})`
              : `${formattedAmt} is due from ${item.party.name} on ${item.dueDate}`,
          schedule: { at: triggerDate },
        };
      });

      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
      }
      return notifications.length;
    }

    // Desktop / Browser fallback: notify immediately for today's due or overdue items
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const dueTodayOrOverdue = items.filter((i) => i.amount > 0 && i.dueDate <= today);
      if (dueTodayOrOverdue.length > 0) {
        const first = dueTodayOrOverdue[0];
        const formattedAmt = formatMoney(first.amount, currency);
        new Notification(`HisabKitab: ${dueTodayOrOverdue.length} Payment(s) Due`, {
          body: `${first.party.name}: ${formattedAmt} (Due ${first.dueDate})`,
        });
      }
      return dueTodayOrOverdue.length;
    }
  } catch {
    return 0;
  }
  return upcoming.length;
}

export function buildWhatsAppReminderUrl(
  party: Party,
  amount: number,
  currency: CurrencyCode,
  dueDate: string | undefined,
  language: Language
): string {
  const formatted = formatMoney(amount, currency);
  const message =
    language === 'hi'
      ? `नमस्ते ${party.name} जी, यह एक विनम्र याद दिलाना है कि आपका ${formatted} बकाया है${dueDate ? ` (देय तिथि: ${dueDate})` : ''}। कृपया सुविधा अनुसार भुगतान करें। धन्यवाद!`
      : `Hi ${party.name}, this is a gentle reminder that ${formatted} is pending${dueDate ? ` (due on ${dueDate})` : ''}. Please settle at your convenience. Thank you!`;

  const phoneDigits = (party.phone ?? '').replace(/\D/g, '');
  const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function collectDueItemsFromTransactions(
  parties: Party[],
  transactions: Transaction[]
): DueReminderItem[] {
  const today = getTodayISO();
  const map = new Map<string, DueReminderItem>();

  for (const party of parties) {
    const pTx = transactions.filter((t) => !t.isDeleted && t.partyId === party.id);
    let gave = 0;
    let got = 0;
    const dueDates: string[] = [];
    for (const tx of pTx) {
      if (tx.type === 'gave') {
        gave += tx.amount;
        if (tx.dueDate) dueDates.push(tx.dueDate);
      } else if (tx.type === 'got') {
        got += tx.amount;
      }
    }
    const net = Number((gave - got).toFixed(2));
    if (net > 0 && dueDates.length > 0) {
      const nextDue = dueDates.sort()[0];
      map.set(party.id, {
        party,
        dueDate: nextDue,
        amount: net,
        isOverdue: nextDue < today,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
