import { describe, expect, it } from 'vitest';
import {
  calculateInterestBreakdown,
  computeBookSummary,
  computeForecastMetrics,
  computePartyBalances,
} from './ledgerMath';
import { Party, Transaction } from './types';

describe('ledgerMath', () => {
  const parties: Party[] = [
    { id: 'p1', bookId: 'b1', name: 'Ramesh', createdAt: 1, updatedAt: 1 },
    { id: 'p2', bookId: 'b1', name: 'Suresh', createdAt: 1, updatedAt: 1 },
  ];

  const txs: Transaction[] = [
    {
      id: 't1',
      bookId: 'b1',
      partyId: 'p1',
      type: 'gave',
      amount: 5000,
      date: '2026-12-01',
      dueDate: '2026-12-10',
      paymentMode: 'upi',
      createdAt: 10,
      updatedAt: 10,
    },
    {
      id: 't2',
      bookId: 'b1',
      partyId: 'p1',
      type: 'got',
      amount: 2000,
      date: '2026-12-12',
      paymentMode: 'cash',
      createdAt: 20,
      updatedAt: 20,
    },
    {
      id: 't3',
      bookId: 'b1',
      type: 'expense',
      amount: 450,
      date: '2026-12-15',
      category: 'office_supplies',
      paymentMode: 'upi',
      createdAt: 30,
      updatedAt: 30,
    },
  ];

  it('computes net party balance after partial repayment', () => {
    const balances = computePartyBalances(parties, txs, '2026-12-21');
    const ramesh = balances.find((b) => b.party.id === 'p1');
    expect(ramesh?.netBalance).toBe(3000);
    expect(ramesh?.isOverdue).toBe(true);
  });

  it('computes book summary totals accurately', () => {
    const summary = computeBookSummary(parties, txs, '2026-12-21');
    expect(summary.totalReceivable).toBe(3000);
    expect(summary.totalPayable).toBe(0);
    expect(summary.monthlyExpenses).toBe(450);
    expect(summary.overdueCount).toBe(1);
  });

  it('calculates per day and per month interest for monthly and daily bases', () => {
    // 10,000 at 3% per month -> 300/month, 10/day
    const monthly = calculateInterestBreakdown(10000, 3, 'monthly');
    expect(monthly.perMonth).toBe(300);
    expect(monthly.perDay).toBe(10);

    // 10,000 at 0.5% per day -> 50/day, 1500/month
    const daily = calculateInterestBreakdown(10000, 0.5, 'daily');
    expect(daily.perDay).toBe(50);
    expect(daily.perMonth).toBe(1500);
  });

  it('computes active per-day and per-month interest on remaining party balance', () => {
    const interestTxs: Transaction[] = [
      {
        id: 'it1',
        bookId: 'b1',
        partyId: 'p2',
        type: 'gave',
        amount: 10000,
        date: '2026-12-01',
        interestRate: 3,
        interestBasis: 'monthly',
        repaymentFrequency: 'daily',
        paymentMode: 'cash',
        createdAt: 10,
        updatedAt: 10,
      },
      {
        id: 'it2',
        bookId: 'b1',
        partyId: 'p2',
        type: 'got',
        amount: 4000,
        date: '2026-12-11',
        paymentMode: 'upi',
        createdAt: 20,
        updatedAt: 20,
      },
    ];
    const balances = computePartyBalances(parties, interestTxs, '2026-12-21');
    const suresh = balances.find((b) => b.party.id === 'p2');
    // Remaining principal = 6000 at 3%/month -> 180/month, 6/day
    expect(suresh?.netBalance).toBe(6000);
    expect(suresh?.perMonthInterest).toBe(180);
    expect(suresh?.perDayInterest).toBe(6);
    expect(suresh?.repaymentFrequency).toBe('daily');
  });

  it('computes 6-month cashflow timeline and category breakdown for forecasting', () => {
    const forecast = computeForecastMetrics(parties, txs, '2026-12-21');
    expect(forecast.timeline).toHaveLength(6);
    expect(forecast.timeline.filter((m) => !m.isForecast)).toHaveLength(3);
    expect(forecast.timeline.filter((m) => m.isForecast)).toHaveLength(3);
    expect(forecast.categoryBreakdown[0]?.category).toBe('office_supplies');
    expect(forecast.categoryBreakdown[0]?.percent).toBe(100);
  });
});
