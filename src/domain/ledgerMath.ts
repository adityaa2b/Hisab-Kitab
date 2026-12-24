import { CURRENCIES, CurrencyCode, InterestBasis, Party, RepaymentFrequency, Transaction } from './types';

export interface InterestBreakdown {
  perDay: number;
  perMonth: number;
  perYear: number;
}

export function calculateInterestBreakdown(
  principal: number,
  rate: number,
  basis: InterestBasis = 'monthly'
): InterestBreakdown {
  if (!principal || principal <= 0 || !rate || rate <= 0) {
    return { perDay: 0, perMonth: 0, perYear: 0 };
  }
  const rateFactor = rate / 100;
  let perDay = 0;
  let perMonth = 0;
  let perYear = 0;

  if (basis === 'daily') {
    perDay = principal * rateFactor;
    perMonth = perDay * 30;
    perYear = perDay * 365;
  } else if (basis === 'monthly') {
    perMonth = principal * rateFactor;
    perDay = perMonth / 30;
    perYear = perMonth * 12;
  } else {
    perYear = principal * rateFactor;
    perMonth = perYear / 12;
    perDay = perYear / 365;
  }

  return {
    perDay: Number(perDay.toFixed(2)),
    perMonth: Number(perMonth.toFixed(2)),
    perYear: Number(perYear.toFixed(2)),
  };
}

export function calculateAccruedInterest(
  principal: number,
  rate: number,
  basis: InterestBasis,
  startDateISO: string,
  endDateISO: string = getTodayISO()
): { daysElapsed: number; accruedInterest: number; perDay: number; perMonth: number } {
  const { perDay, perMonth } = calculateInterestBreakdown(principal, rate, basis);
  const startMs = new Date(`${startDateISO}T00:00:00`).getTime();
  const endMs = new Date(`${endDateISO}T00:00:00`).getTime();
  const daysElapsed = Math.max(0, Math.floor((endMs - startMs) / (1000 * 60 * 60 * 24)));
  const accruedInterest = Number((perDay * daysElapsed).toFixed(2));
  return { daysElapsed, accruedInterest, perDay, perMonth };
}

export interface PartyBalance {
  party: Party;
  totalGave: number;
  totalGot: number;
  /** Positive = You will get (receivable); Negative = You will give (payable) */
  netBalance: number;
  perDayInterest: number;
  perMonthInterest: number;
  accruedInterest: number;
  repaymentFrequency?: RepaymentFrequency;
  nextDueDate?: string;
  isOverdue: boolean;
  lastActivityAt: number;
}

export interface BookSummary {
  totalReceivable: number;
  totalPayable: number;
  totalExpenses: number;
  monthlyExpenses: number;
  overdueCount: number;
  dueSoonCount: number;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.INR;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${cfg.symbol}${amount.toLocaleString()}`;
  }
}

export function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const d = new Date(`${baseISO}T00:00:00`);
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computePartyBalances(
  parties: Party[],
  transactions: Transaction[],
  todayISO: string = getTodayISO()
): PartyBalance[] {
  const activeTx = transactions.filter((t) => !t.isDeleted);
  return parties
    .map((party) => {
      const pTx = activeTx.filter((t) => t.partyId === party.id);
      let totalGave = 0;
      let totalGot = 0;
      let lastActivityAt = party.updatedAt;
      const openDueDates: string[] = [];

      for (const tx of pTx) {
        if (tx.type === 'gave') {
          totalGave += tx.amount;
          if (tx.dueDate) openDueDates.push(tx.dueDate);
        } else if (tx.type === 'got') {
          totalGot += tx.amount;
        }
        if (tx.updatedAt > lastActivityAt) lastActivityAt = tx.updatedAt;
      }

      const netBalance = Number((totalGave - totalGot).toFixed(2));
      const sortedDueDates = openDueDates.sort();
      const nextDueDate = netBalance > 0 && sortedDueDates.length > 0 ? sortedDueDates[0] : undefined;
      const isOverdue = Boolean(nextDueDate && nextDueDate < todayISO);

      // Compute active interest on remaining receivable principal
      let perDayInterest = 0;
      let perMonthInterest = 0;
      let accruedInterest = 0;
      let repaymentFrequency: RepaymentFrequency | undefined;

      if (netBalance > 0) {
        const interestTxs = pTx
          .filter((t) => t.type === 'gave' && t.interestRate && t.interestRate > 0)
          .sort((a, b) => b.date.localeCompare(a.date));
        if (interestTxs.length > 0) {
          const latest = interestTxs[0];
          const basis = latest.interestBasis ?? 'monthly';
          repaymentFrequency = latest.repaymentFrequency;
          const acc = calculateAccruedInterest(
            netBalance,
            latest.interestRate!,
            basis,
            latest.date,
            todayISO
          );
          perDayInterest = acc.perDay;
          perMonthInterest = acc.perMonth;
          accruedInterest = acc.accruedInterest;
        }
      }

      return {
        party,
        totalGave,
        totalGot,
        netBalance,
        perDayInterest,
        perMonthInterest,
        accruedInterest,
        repaymentFrequency,
        nextDueDate,
        isOverdue,
        lastActivityAt,
      };
    })
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
}

export function computeBookSummary(
  parties: Party[],
  transactions: Transaction[],
  todayISO: string = getTodayISO()
): BookSummary {
  const balances = computePartyBalances(parties, transactions, todayISO);
  let totalReceivable = 0;
  let totalPayable = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;
  const soonISO = addDaysISO(todayISO, 3);

  for (const b of balances) {
    if (b.netBalance > 0) {
      totalReceivable += b.netBalance;
      if (b.isOverdue) {
        overdueCount += 1;
      } else if (b.nextDueDate && b.nextDueDate <= soonISO) {
        dueSoonCount += 1;
      }
    } else if (b.netBalance < 0) {
      totalPayable += Math.abs(b.netBalance);
    }
  }

  const monthPrefix = todayISO.slice(0, 7);
  let totalExpenses = 0;
  let monthlyExpenses = 0;

  for (const tx of transactions) {
    if (tx.isDeleted || tx.type !== 'expense') continue;
    totalExpenses += tx.amount;
    if (tx.date.startsWith(monthPrefix)) {
      monthlyExpenses += tx.amount;
    }
  }

  return {
    totalReceivable: Number(totalReceivable.toFixed(2)),
    totalPayable: Number(totalPayable.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    monthlyExpenses: Number(monthlyExpenses.toFixed(2)),
    overdueCount,
    dueSoonCount,
  };
}

export interface MonthlyForecastPoint {
  monthKey: string; // YYYY-MM
  label: string;
  expenses: number;
  inflow: number;
  isForecast: boolean;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percent: number;
}

export interface ForecastSummary {
  timeline: MonthlyForecastPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  expectedMonthlyInterest: number;
  dueNext30Days: number;
  projectedNet30Days: number;
}

function shiftMonth(baseISO: string, deltaMonths: number): { monthKey: string; label: string } {
  const d = new Date(`${baseISO.slice(0, 7)}-01T00:00:00`);
  d.setMonth(d.getMonth() + deltaMonths);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const label = d.toLocaleString('en-US', { month: 'short' });
  return { monthKey: `${year}-${month}`, label };
}

export function computeForecastMetrics(
  parties: Party[],
  transactions: Transaction[],
  todayISO: string = getTodayISO()
): ForecastSummary {
  const activeTx = transactions.filter((t) => !t.isDeleted);
  const balances = computePartyBalances(parties, activeTx, todayISO);

  const expectedMonthlyInterest = Number(
    balances.reduce((sum, b) => sum + b.perMonthInterest, 0).toFixed(2)
  );

  const next30ISO = addDaysISO(todayISO, 30);
  const dueNext30Days = Number(
    balances
      .filter((b) => b.netBalance > 0 && b.nextDueDate && b.nextDueDate <= next30ISO)
      .reduce((sum, b) => sum + b.netBalance, 0)
      .toFixed(2)
  );

  // Past 3 months (including current month)
  const historyMonths = [-2, -1, 0].map((offset) => shiftMonth(todayISO, offset));
  const timeline: MonthlyForecastPoint[] = historyMonths.map(({ monthKey, label }) => {
    let expenses = 0;
    let inflow = 0;
    for (const tx of activeTx) {
      if (!tx.date.startsWith(monthKey)) continue;
      if (tx.type === 'expense') expenses += tx.amount;
      if (tx.type === 'got') inflow += tx.amount;
    }
    return {
      monthKey,
      label,
      expenses: Number(expenses.toFixed(2)),
      inflow: Number(inflow.toFixed(2)),
      isForecast: false,
    };
  });

  const activeHistoryCount = Math.max(
    1,
    timeline.filter((m) => m.expenses > 0 || m.inflow > 0).length
  );
  const avgExpense =
    timeline.reduce((sum, m) => sum + m.expenses, 0) / activeHistoryCount;
  const avgInflow =
    timeline.reduce((sum, m) => sum + m.inflow, 0) / activeHistoryCount;

  // Next 3 months forecast
  const futureMonths = [1, 2, 3].map((offset) => shiftMonth(todayISO, offset));
  for (const { monthKey, label } of futureMonths) {
    let scheduledDue = 0;
    for (const b of balances) {
      if (b.netBalance > 0 && b.nextDueDate && b.nextDueDate.startsWith(monthKey)) {
        scheduledDue += b.netBalance;
      }
    }
    const forecastInflow = Number(
      (scheduledDue > 0 ? scheduledDue + expectedMonthlyInterest : avgInflow + expectedMonthlyInterest).toFixed(2)
    );
    timeline.push({
      monthKey,
      label,
      expenses: Number(avgExpense.toFixed(2)),
      inflow: forecastInflow,
      isForecast: true,
    });
  }

  // Current month expense category breakdown
  const currentMonth = todayISO.slice(0, 7);
  const catMap = new Map<string, number>();
  let currentMonthExpTotal = 0;
  for (const tx of activeTx) {
    if (tx.type === 'expense' && tx.date.startsWith(currentMonth)) {
      const cat = tx.category ?? 'misc';
      catMap.set(cat, (catMap.get(cat) ?? 0) + tx.amount);
      currentMonthExpTotal += tx.amount;
    }
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: Number(amount.toFixed(2)),
      percent: currentMonthExpTotal > 0 ? Math.round((amount / currentMonthExpTotal) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const projectedNet30Days = Number(
    (dueNext30Days + expectedMonthlyInterest - avgExpense).toFixed(2)
  );

  return {
    timeline,
    categoryBreakdown,
    expectedMonthlyInterest,
    dueNext30Days,
    projectedNet30Days,
  };
}
