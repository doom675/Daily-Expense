import React, {useMemo, useState} from 'react';
import {Download, FileSpreadsheet, Search, X} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppSettings,
  Category,
  DateRange,
  Payment,
  PaymentType,
  ReportPeriod,
} from '../types/expense';
import {formatCompactPKR, formatPKR, roundMoney} from '../utils/currency';
import {formatEnglishDate, getMonthRange, getWeekRange} from '../utils/dates';
import {exportToExcel, exportToPDF} from '../utils/exportBackup';
import {PaymentCard} from './PaymentCard';

interface ReportsScreenProps {
  todayStr: string;
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  settings: AppSettings;
  totalBalance: number;
  resolveNames: (p: Payment) => {ptName: string; catName: string};
  onEditPayment: (payment: Payment) => void;
  onNotify: (msg: string) => void;
}

const CHART_COLORS = [
  '#0F5C45',
  '#B3362B',
  '#C79A2B',
  '#1E7A5D',
  '#56635D',
  '#8C4A32',
  '#2E6F7E',
  '#7D6B5D',
];

const PERIODS: Array<{id: ReportPeriod; label: string}> = [
  {id: 'daily', label: 'Daily'},
  {id: 'weekly', label: 'Weekly'},
  {id: 'monthly', label: 'Monthly'},
  {id: 'custom', label: 'Custom'},
];

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  todayStr,
  payments,
  paymentTypes,
  categories,
  settings,
  totalBalance,
  resolveNames,
  onEditPayment,
  onNotify,
}) => {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [customStart, setCustomStart] = useState(() => getMonthRange(todayStr).start);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const [chartFlow, setChartFlow] = useState<'out' | 'in'>('out');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'in' | 'out'>('all');

  const activeRange: DateRange = useMemo(() => {
    if (period === 'daily') return {start: todayStr, end: todayStr};
    if (period === 'weekly') return getWeekRange(todayStr);
    if (period === 'monthly') return getMonthRange(todayStr);
    const start = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    return {start, end};
  }, [period, todayStr, customStart, customEnd]);

  // All payments inside date range
  const rangePayments = useMemo(
    () =>
      payments
        .filter((p) => p.date >= activeRange.start && p.date <= activeRange.end)
        .sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt),
    [payments, activeRange]
  );

  // Build filter option lists including archived ones referenced by existing payments
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      if (!c.archived) map.set(c.id, c.name);
    }
    for (const p of payments) {
      if (p.categoryId && !map.has(p.categoryId)) {
        const archived = categories.find((c) => c.id === p.categoryId);
        map.set(p.categoryId, `${archived?.name ?? p.categoryName} (removed)`);
      } else if (!p.categoryId && ![...map.values()].some((v) => v.toLowerCase() === 'other')) {
        map.set('__other__', 'Other');
      }
    }
    return [...map.entries()].map(([id, name]) => ({id, name}));
  }, [categories, payments]);

  const paymentTypeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const pt of paymentTypes) {
      if (!pt.archived) map.set(pt.id, pt.name);
    }
    for (const p of payments) {
      if (!map.has(p.paymentTypeId)) {
        const archived = paymentTypes.find((pt) => pt.id === p.paymentTypeId);
        map.set(p.paymentTypeId, `${archived?.name ?? p.paymentTypeName} (removed)`);
      }
    }
    return [...map.entries()].map(([id, name]) => ({id, name}));
  }, [paymentTypes, payments]);

  const effectiveCategoryFilter = useMemo(() => {
    if (categoryFilter === 'all') return 'all';
    return categoryOptions.some((o) => o.id === categoryFilter) ? categoryFilter : 'all';
  }, [categoryFilter, categoryOptions]);

  const effectivePaymentTypeFilter = useMemo(() => {
    if (paymentTypeFilter === 'all') return 'all';
    return paymentTypeOptions.some((o) => o.id === paymentTypeFilter) ? paymentTypeFilter : 'all';
  }, [paymentTypeFilter, paymentTypeOptions]);

  // Filtered payments for search & filters
  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rangePayments.filter((p) => {
      if (directionFilter !== 'all' && p.type !== directionFilter) return false;
      if (effectiveCategoryFilter !== 'all') {
        const selectedOpt = categoryOptions.find((o) => o.id === effectiveCategoryFilter);
        const matchesDirect = (p.categoryId ?? '__other__') === effectiveCategoryFilter;
        const matchesNullOther =
          !p.categoryId &&
          selectedOpt?.name.trim().toLowerCase() === 'other';
        if (!matchesDirect && !matchesNullOther) return false;
      }
      if (effectivePaymentTypeFilter !== 'all' && p.paymentTypeId !== effectivePaymentTypeFilter) {
        return false;
      }
      if (q) {
        const {ptName, catName} = resolveNames(p);
        const hay = `${p.note} ${catName} ${ptName} ${p.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    rangePayments,
    directionFilter,
    effectiveCategoryFilter,
    effectivePaymentTypeFilter,
    categoryOptions,
    searchQuery,
    resolveNames,
  ]);

  const summary = useMemo(() => {
    const totalIn = roundMoney(
      filteredPayments.filter((p) => p.type === 'in').reduce((s, p) => s + p.amount, 0)
    );
    const totalOut = roundMoney(
      filteredPayments.filter((p) => p.type === 'out').reduce((s, p) => s + p.amount, 0)
    );
    return {totalIn, totalOut, net: roundMoney(totalIn - totalOut), count: filteredPayments.length};
  }, [filteredPayments]);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rangePayments) {
      if (p.type !== chartFlow) continue;
      const {catName} = resolveNames(p);
      map.set(catName, roundMoney((map.get(catName) ?? 0) + p.amount));
    }
    return [...map.entries()]
      .map(([name, total]) => ({name, total}))
      .sort((a, b) => b.total - a.total);
  }, [rangePayments, chartFlow, resolveNames]);

  const paymentTypeChartData = useMemo(() => {
    const map = new Map<string, {name: string; inTotal: number; outTotal: number}>();
    for (const pt of paymentTypes) {
      if (!pt.archived) {
        map.set(pt.name, {name: pt.name, inTotal: 0, outTotal: 0});
      }
    }
    for (const p of rangePayments) {
      const {ptName} = resolveNames(p);
      const entry = map.get(ptName) ?? {name: ptName, inTotal: 0, outTotal: 0};
      if (p.type === 'in') entry.inTotal = roundMoney(entry.inTotal + p.amount);
      else entry.outTotal = roundMoney(entry.outTotal + p.amount);
      map.set(ptName, entry);
    }
    return [...map.values()].filter(
      (item) => item.inTotal > 0 || item.outTotal > 0 || map.size <= 6
    );
  }, [rangePayments, paymentTypes, resolveNames]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    effectiveCategoryFilter !== 'all' ||
    effectivePaymentTypeFilter !== 'all' ||
    directionFilter !== 'all';

  const handleExportPDF = () => {
    exportToPDF({
      payments,
      paymentTypes,
      categories,
      range: activeRange,
      totalBalance,
    });
    onNotify('PDF report downloaded.');
  };

  const handleExportExcel = () => {
    exportToExcel({
      payments,
      paymentTypes,
      categories,
      settings,
      range: activeRange,
      fullBackup: false,
    });
    onNotify('Excel report downloaded.');
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#17241F] leading-tight">
            Reports
          </h1>
          <p className="text-[13px] font-medium text-[#56635D] mt-0.5 tabular-nums">
            {activeRange.start === activeRange.end
              ? formatEnglishDate(activeRange.start, true)
              : `${formatEnglishDate(activeRange.start)} – ${formatEnglishDate(activeRange.end)}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="min-h-[40px] px-3.5 rounded-[12px] bg-white border border-[#E6E3D8] text-[13px] font-semibold text-[#17241F] flex items-center gap-1.5 hover:border-[#0F5C45]/40 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#0F5C45]" />
            PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="min-h-[40px] px-3.5 rounded-[12px] bg-white border border-[#E6E3D8] text-[13px] font-semibold text-[#17241F] flex items-center gap-1.5 hover:border-[#0F5C45]/40 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12704A]" />
            Excel
          </button>
        </div>
      </header>

      {/* Period selector */}
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1 p-1 bg-white rounded-[16px] border border-[#E6E3D8]/90">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`min-h-[42px] rounded-[12px] text-[13px] font-semibold transition-all whitespace-nowrap ${
                period === p.id
                  ? 'bg-[#0F5C45] text-white shadow-sm'
                  : 'text-[#56635D] hover:text-[#17241F]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-3 bg-white rounded-[18px] p-3.5 border border-[#E6E3D8]/90">
            <div>
              <label htmlFor="rep-start" className="block text-[11.5px] font-semibold text-[#56635D] mb-1">
                From date
              </label>
              <input
                id="rep-start"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-[10px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45]"
              />
            </div>
            <div>
              <label htmlFor="rep-end" className="block text-[11.5px] font-semibold text-[#56635D] mb-1">
                To date
              </label>
              <input
                id="rep-end"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-[10px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-medium text-[#17241F] tabular-nums focus:outline-none focus:border-[#0F5C45]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Summary metrics card */}
      <section className="bg-[#0F5C45] rounded-[24px] p-5 text-white shadow-[0_8px_24px_rgba(15,92,69,0.16)]">
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <div>
            <p className="text-[12px] font-medium text-white/75">Total in</p>
            <p className="mt-1 text-[18px] sm:text-[22px] font-extrabold text-white tabular-nums break-words">
              {formatPKR(summary.totalIn)}
            </p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-white/75">Total out</p>
            <p className="mt-1 text-[18px] sm:text-[22px] font-extrabold text-white tabular-nums break-words">
              {formatPKR(summary.totalOut)}
            </p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-white/75">Net flow</p>
            <p className="mt-1 text-[18px] sm:text-[22px] font-extrabold text-[#E9C46A] tabular-nums break-words">
              {formatPKR(summary.net, {showSign: summary.net !== 0})}
            </p>
          </div>
        </div>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Category breakdown */}
        <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-[15.5px] font-bold text-[#17241F]">By category</h2>
            <div className="flex items-center gap-1 p-0.5 bg-[#F6F5EF] rounded-[10px]">
              <button
                type="button"
                onClick={() => setChartFlow('out')}
                className={`px-3 min-h-[34px] rounded-[8px] text-[12px] font-semibold transition-colors ${
                  chartFlow === 'out'
                    ? 'bg-[#B3362B] text-white'
                    : 'text-[#56635D] hover:text-[#17241F]'
                }`}
              >
                Out
              </button>
              <button
                type="button"
                onClick={() => setChartFlow('in')}
                className={`px-3 min-h-[34px] rounded-[8px] text-[12px] font-semibold transition-colors ${
                  chartFlow === 'in'
                    ? 'bg-[#12704A] text-white'
                    : 'text-[#56635D] hover:text-[#17241F]'
                }`}
              >
                In
              </button>
            </div>
          </div>

          {categoryChartData.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-sm text-[#56635D] text-center px-4">
              No {chartFlow === 'out' ? 'expense' : 'income'} entries in this period.
            </div>
          ) : (
            <>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryChartData}
                    layout="vertical"
                    margin={{top: 4, right: 16, left: 4, bottom: 4}}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6E3D8" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{fontSize: 11, fill: '#56635D'}}
                      tickFormatter={(v) => formatCompactPKR(Number(v)) || '0'}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={86}
                      tick={{fontSize: 12, fill: '#17241F', fontWeight: 500}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [formatPKR(Number(value ?? 0)), chartFlow === 'out' ? 'Out' : 'In']}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E6E3D8',
                        borderRadius: '12px',
                        fontSize: '12.5px',
                        color: '#17241F',
                      }}
                    />
                    <Bar dataKey="total" radius={[0, 8, 8, 0]} maxBarSize={24}>
                      {categoryChartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={
                            chartFlow === 'in'
                              ? idx === 0
                                ? '#12704A'
                                : '#1E7A5D'
                              : CHART_COLORS[idx % CHART_COLORS.length]
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E6E3D8]/70 space-y-1.5">
                {categoryChartData.slice(0, 5).map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-[13px]">
                    <span className="text-[#56635D] truncate pr-2">{item.name}</span>
                    <span className="font-bold text-[#17241F] tabular-nums">{formatPKR(item.total)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Payment type breakdown */}
        <section className="bg-white rounded-[24px] p-5 border border-[#E6E3D8]/90">
          <h2 className="text-[15.5px] font-bold text-[#17241F] mb-4">By payment type</h2>
          {rangePayments.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-sm text-[#56635D] text-center px-4">
              No entries recorded in this period yet.
            </div>
          ) : (
            <>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={paymentTypeChartData}
                    margin={{top: 4, right: 8, left: 0, bottom: 4}}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6E3D8" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{fontSize: 11.5, fill: '#17241F', fontWeight: 500}}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={52}
                      tick={{fontSize: 11, fill: '#56635D'}}
                      tickFormatter={(v) => formatCompactPKR(Number(v)) || '0'}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        formatPKR(Number(value ?? 0)),
                        name === 'inTotal' ? 'In' : 'Out',
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E6E3D8',
                        borderRadius: '12px',
                        fontSize: '12.5px',
                        color: '#17241F',
                      }}
                    />
                    <Bar dataKey="inTotal" name="inTotal" fill="#12704A" radius={[6, 6, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="outTotal" name="outTotal" fill="#B3362B" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-[#E6E3D8]/70 space-y-1.5">
                {paymentTypeChartData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-[13px] gap-2">
                    <span className="text-[#17241F] font-medium truncate">{item.name}</span>
                    <span className="tabular-nums whitespace-nowrap text-[12.5px]">
                      <span className="text-[#12704A] font-semibold">+{formatPKR(item.inTotal)}</span>
                      <span className="text-[#56635D] mx-1.5">·</span>
                      <span className="text-[#B3362B] font-semibold">-{formatPKR(item.outTotal)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Search & filters */}
      <section className="space-y-3" aria-label="Search and filter payments">
        <div className="bg-white rounded-[20px] p-4 border border-[#E6E3D8]/90 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-bold text-[#17241F]">Search and filter</h2>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setPaymentTypeFilter('all');
                  setDirectionFilter('all');
                }}
                className="text-[12.5px] font-semibold text-[#0F5C45] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#56635D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="search"
              placeholder="Search note, category, or payment type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[46px] pl-10 pr-10 rounded-[14px] bg-[#F6F5EF] border border-[#E6E3D8] text-[14px] text-[#17241F] placeholder:text-[#56635D]/70 focus:outline-none focus:border-[#0F5C45] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#56635D]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Filter by category"
              value={effectiveCategoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-medium text-[#17241F] focus:outline-none focus:border-[#0F5C45]"
            >
              <option value="all">All categories</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by payment type"
              value={effectivePaymentTypeFilter}
              onChange={(e) => setPaymentTypeFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-medium text-[#17241F] focus:outline-none focus:border-[#0F5C45]"
            >
              <option value="all">All payment types</option>
              {paymentTypeOptions.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by direction"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'in' | 'out')}
              className="w-full min-h-[44px] px-3 rounded-[12px] bg-[#F6F5EF] border border-[#E6E3D8] text-[13.5px] font-medium text-[#17241F] focus:outline-none focus:border-[#0F5C45]"
            >
              <option value="all">All (In &amp; Out)</option>
              <option value="in">Payment in only</option>
              <option value="out">Payment out only</option>
            </select>
          </div>
        </div>

        <div className="flex items-baseline justify-between px-0.5">
          <h3 className="text-[15.5px] font-bold text-[#17241F]">Matching payments</h3>
          <p className="text-[13px] font-medium text-[#56635D] tabular-nums">
            {summary.count === 1 ? '1 payment' : `${summary.count} payments`}
          </p>
        </div>

        {filteredPayments.length === 0 ? (
          <div className="bg-white rounded-[20px] border border-[#E6E3D8]/90 px-4 py-10 text-center">
            <p className="text-sm font-semibold text-[#17241F]">No matching payments</p>
            <p className="text-[13px] text-[#56635D] mt-1">
              Try changing the date range or clearing your filters.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredPayments.map((payment) => {
              const {ptName, catName} = resolveNames(payment);
              return (
                <PaymentCard
                  key={payment.id}
                  payment={payment}
                  paymentTypeName={ptName}
                  categoryName={catName}
                  showDate
                  onClick={onEditPayment}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
