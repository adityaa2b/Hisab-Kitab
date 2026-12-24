import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RePieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import { ForecastSummary, formatMoney } from '../domain/ledgerMath';
import { CurrencyCode } from '../domain/types';

interface Props {
  forecast: ForecastSummary;
  currency: CurrencyCode;
}

const DONUT_COLORS = ['#0d9488', '#f59e0b', '#0ea5e9', '#f43f5e', '#6366f1', '#10b981'];

export const DashboardCharts: React.FC<Props> = ({ forecast, currency }) => {
  const topCats = forecast.categoryBreakdown.slice(0, 5);
  const chartData = forecast.timeline.map((pt) => ({
    name: pt.isForecast ? `${pt.label}*` : pt.label,
    inflow: pt.inflow,
    expenses: pt.expenses,
    isForecast: pt.isForecast,
  }));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {/* Animated Recharts Cashflow & Forecast Spline Area Chart */}
      <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_2px_20px_-4px_rgba(15,23,42,0.05)] dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-teal-400 shadow-sm dark:bg-teal-500/15">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Cashflow &amp; 3-Month Forecast
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Actuals vs. projected collections &amp; expenses (* = forecast)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-full border border-slate-200/80 bg-slate-50/80 px-3.5 py-1.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-800">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Inflow
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Expenses
            </span>
          </div>
        </div>

        <div className="mt-5 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="inflowGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.5} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: 'none',
                  borderRadius: '14px',
                  color: '#f8fafc',
                  fontSize: '12px',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Number(value ?? 0), currency),
                  name === 'inflow' ? 'Inflow / Due' : 'Expenses',
                ]}
              />
              <Area
                type="monotone"
                dataKey="inflow"
                stroke="#10b981"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#inflowGrad)"
                animationDuration={700}
              />
              <Area
                type="monotone"
                dataKey="expenses"
                stroke="#f59e0b"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#expenseGrad)"
                animationDuration={700}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* 30-Day Forecast Bento Pills */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 px-4 py-2.5 dark:border-emerald-900/40 dark:bg-emerald-950/30">
            <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              Due Next 30 Days
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
              {formatMoney(forecast.dueNext30Days, currency)}
            </div>
          </div>
          <div className="rounded-2xl border border-teal-100 bg-teal-50/50 px-4 py-2.5 dark:border-teal-900/40 dark:bg-teal-950/30">
            <div className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
              Monthly Interest
            </div>
            <div className="tabular-nums mt-0.5 text-sm font-extrabold text-teal-700 dark:text-teal-400">
              {formatMoney(forecast.expectedMonthlyInterest, currency)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <TrendingUp className="h-3 w-3" />
              30-Day Projected Net
            </div>
            <div
              className={`tabular-nums mt-0.5 text-sm font-extrabold ${
                forecast.projectedNet30Days >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {forecast.projectedNet30Days >= 0 ? '+' : ''}
              {formatMoney(forecast.projectedNet30Days, currency)}
            </div>
          </div>
        </div>
      </div>

      {/* Animated Recharts Expense Breakdown Donut */}
      <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_2px_20px_-4px_rgba(15,23,42,0.05)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <PieChart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Expense Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">This month by category</p>
          </div>
        </div>

        {topCats.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 dark:border-slate-700">
            Add expenses this month to see your category ring.
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RePieChart>
                  <Pie
                    data={topCats}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={68}
                    paddingAngle={4}
                    animationDuration={700}
                  >
                    {topCats.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        stroke="none"
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '12px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => formatMoney(Number(value ?? 0), currency)}
                  />
                </RePieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 w-full space-y-2">
              {topCats.map((item, idx) => (
                <div key={item.category} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                    />
                    <span className="font-semibold capitalize text-slate-700 dark:text-slate-300">
                      {item.category.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatMoney(item.amount, currency)}{' '}
                    <span className="font-medium text-slate-400">({item.percent}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
