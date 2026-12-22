import React, {useMemo, useState} from 'react';
import {CalendarPlus, ChevronLeft, ChevronRight} from 'lucide-react';
import type {CalendarEvent, Payment, PaymentDirection} from '../types/expense';
import {formatCompactPKR, formatPKR, roundMoney} from '../utils/currency';
import {
  formatEnglishDate,
  formatMonthYear,
  formatTime12,
  getHijriDate,
  getHijriMonthSpan,
} from '../utils/dates';
import {PaymentCard} from './PaymentCard';

interface CalendarScreenProps {
  todayStr: string;
  hijriOffset: number;
  payments: Payment[];
  events: CalendarEvent[];
  resolveNames: (p: Payment) => {ptName: string; catName: string};
  onAddPaymentForDate: (direction: PaymentDirection, date: string) => void;
  onEditPayment: (payment: Payment) => void;
  onAddEventForDate: (date: string) => void;
  onEditEvent: (event: CalendarEvent) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export const CalendarScreen: React.FC<CalendarScreenProps> = ({
  todayStr,
  hijriOffset,
  payments,
  events,
  resolveNames,
  onAddPaymentForDate,
  onEditPayment,
  onAddEventForDate,
  onEditEvent,
}) => {
  const [todayY, todayM] = todayStr.split('-').map(Number);
  const [viewYear, setViewYear] = useState(todayY);
  const [viewMonth0, setViewMonth0] = useState(todayM - 1);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const dayTotals = useMemo(() => {
    const map = new Map<string, {inTotal: number; outTotal: number; count: number}>();
    for (const p of payments) {
      const prev = map.get(p.date) ?? {inTotal: 0, outTotal: 0, count: 0};
      if (p.type === 'in') prev.inTotal = roundMoney(prev.inTotal + p.amount);
      else prev.outTotal = roundMoney(prev.outTotal + p.amount);
      prev.count += 1;
      map.set(p.date, prev);
    }
    return map;
  }, [payments]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const evt of events) {
      const list = map.get(evt.date) ?? [];
      list.push(evt);
      map.set(evt.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return a.createdAt - b.createdAt;
      });
    }
    return map;
  }, [events]);

  const monthSummary = useMemo(() => {
    const prefix = `${viewYear}-${pad2(viewMonth0 + 1)}-`;
    let inSum = 0;
    let outSum = 0;
    for (const [date, totals] of dayTotals.entries()) {
      if (date.startsWith(prefix)) {
        inSum += totals.inTotal;
        outSum += totals.outTotal;
      }
    }
    return {inSum: roundMoney(inSum), outSum: roundMoney(outSum)};
  }, [dayTotals, viewYear, viewMonth0]);

  const cells = useMemo(() => {
    const firstUtc = new Date(Date.UTC(viewYear, viewMonth0, 1, 12, 0, 0));
    const firstDay = firstUtc.getUTCDay();
    const leadingBlanks = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth0 + 1, 0, 12, 0, 0)).getUTCDate();

    const result: Array<{dateStr: string; day: number; hijriDay: number} | null> = [];
    for (let i = 0; i < leadingBlanks; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${pad2(viewMonth0 + 1)}-${pad2(d)}`;
      const h = getHijriDate(dateStr, hijriOffset);
      result.push({dateStr, day: d, hijriDay: h.day});
    }
    return result;
  }, [viewYear, viewMonth0, hijriOffset]);

  const hijriSpan = useMemo(
    () => getHijriMonthSpan(viewYear, viewMonth0, hijriOffset),
    [viewYear, viewMonth0, hijriOffset]
  );

  const selectedDayPayments = useMemo(
    () =>
      payments
        .filter((p) => p.date === selectedDate)
        .sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt),
    [payments, selectedDate]
  );

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];
  const selectedDayTotals = dayTotals.get(selectedDate) ?? {inTotal: 0, outTotal: 0, count: 0};
  const selectedHijri = useMemo(
    () => getHijriDate(selectedDate, hijriOffset),
    [selectedDate, hijriOffset]
  );

  const goPrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const goToday = () => {
    const [y, m] = todayStr.split('-').map(Number);
    setViewYear(y);
    setViewMonth0(m - 1);
    setSelectedDate(todayStr);
  };

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#17241F] leading-tight">
            Calendar
          </h1>
          <p className="text-[13px] font-medium text-[#0F5C45] mt-0.5 truncate">{hijriSpan}</p>
        </div>
        <button
          type="button"
          onClick={goToday}
          className="shrink-0 min-h-[40px] px-3.5 rounded-[12px] bg-white border border-[#E6E3D8] text-[13px] font-semibold text-[#17241F] hover:border-[#0F5C45]/40 transition-colors"
        >
          Today
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Monthly grid card */}
        <section className="lg:col-span-7 bg-white rounded-[24px] p-4 sm:p-5 border border-[#E6E3D8]/90 shadow-[0_1px_3px_rgba(23,36,31,0.03)]">
          {/* Month nav */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[#F6F5EF] flex items-center justify-center text-[#17241F] hover:bg-[#ECE9DF] transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center min-w-0">
              <h2 className="text-[16px] font-bold text-[#17241F] truncate">
                {formatMonthYear(viewYear, viewMonth0)}
              </h2>
              <p className="text-[12px] text-[#56635D] mt-0.5 tabular-nums flex items-center justify-center gap-2">
                <span className="text-[#12704A] font-semibold">
                  +{formatPKR(monthSummary.inSum)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#B3362B] font-semibold">
                  -{formatPKR(monthSummary.outSum)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="min-w-[44px] min-h-[44px] rounded-[12px] bg-[#F6F5EF] flex items-center justify-center text-[#17241F] hover:bg-[#ECE9DF] transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {WEEKDAYS.map((day) => (
              <div key={day} className="text-[11px] font-semibold text-[#56635D] py-1">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar days */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-[64px] sm:min-h-[72px]" />;
              }
              const totals = dayTotals.get(cell.dateStr);
              const dayEvents = eventsByDate.get(cell.dateStr);
              const hasEvents = Boolean(dayEvents && dayEvents.length > 0);
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  aria-label={`${formatEnglishDate(cell.dateStr)}${hasEvents ? `, ${dayEvents!.length} event${dayEvents!.length > 1 ? 's' : ''}` : ''}${totals ? `, in ${totals.inTotal}, out ${totals.outTotal}` : ''}`}
                  className={`min-h-[64px] sm:min-h-[72px] rounded-[12px] p-1 flex flex-col justify-between items-center transition-all border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C45]/50 ${
                    isSelected
                      ? 'bg-[#0F5C45] border-[#0F5C45] text-white shadow-sm'
                      : isToday
                        ? 'bg-[#F6F5EF] border-[#0F5C45]/60 text-[#17241F]'
                        : 'bg-white border-[#E6E3D8]/60 text-[#17241F] hover:bg-[#F6F5EF]'
                  }`}
                >
                  <div className="w-full flex items-baseline justify-between px-0.5 leading-none">
                    <span className={`text-[12.5px] font-bold tabular-nums ${isSelected ? 'text-white' : 'text-[#17241F]'}`}>
                      {cell.day}
                    </span>
                    <span className={`text-[9.5px] font-medium tabular-nums ${isSelected ? 'text-[#E9C46A]' : 'text-[#56635D]'}`}>
                      {cell.hijriDay}
                    </span>
                  </div>

                  <div className="w-full flex flex-col items-center leading-[1.15] space-y-0.5 pb-0.5">
                    {totals && totals.inTotal > 0 && (
                      <span
                        className={`text-[9px] sm:text-[9.5px] font-bold tabular-nums truncate max-w-full ${
                          isSelected ? 'text-[#B8F0D2]' : 'text-[#12704A]'
                        }`}
                      >
                        +{formatCompactPKR(totals.inTotal)}
                      </span>
                    )}
                    {totals && totals.outTotal > 0 && (
                      <span
                        className={`text-[9px] sm:text-[9.5px] font-bold tabular-nums truncate max-w-full ${
                          isSelected ? 'text-[#FFD0CB]' : 'text-[#B3362B]'
                        }`}
                      >
                        -{formatCompactPKR(totals.outTotal)}
                      </span>
                    )}
                    {hasEvents && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#E9C46A]' : 'bg-[#C79A2B]'
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11.5px] text-[#56635D] text-center">
            English date (left), Hijri date (right), gold dot marks days with saved events.
          </p>
        </section>

        {/* Selected day detail panel */}
        <section className="lg:col-span-5 space-y-4" aria-label="Selected day details">
          <div className="bg-white rounded-[20px] p-4 border border-[#E6E3D8]/90">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#17241F] leading-snug">
                  {formatEnglishDate(selectedDate, true)}
                </h2>
                <p className="text-[12.5px] font-medium text-[#0F5C45] mt-0.5">
                  {selectedHijri.formatted}
                </p>
              </div>
              <p className="text-[12.5px] font-medium text-[#56635D] shrink-0 tabular-nums">
                {selectedDayTotals.count === 1 ? '1 entry' : `${selectedDayTotals.count} entries`}
              </p>
            </div>

            <div className="mt-3.5 pt-3 border-t border-[#E6E3D8]/70 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11.5px] text-[#56635D]">Total in</p>
                <p className="text-[16px] font-bold text-[#12704A] tabular-nums mt-0.5">
                  {formatPKR(selectedDayTotals.inTotal, {showSign: selectedDayTotals.inTotal > 0})}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-[#56635D]">Total out</p>
                <p className="text-[16px] font-bold text-[#B3362B] tabular-nums mt-0.5">
                  {selectedDayTotals.outTotal > 0 ? `-${formatPKR(selectedDayTotals.outTotal)}` : formatPKR(0)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onAddPaymentForDate('in', selectedDate)}
                className="min-h-[44px] rounded-[12px] bg-[#12704A] text-white text-[13.5px] font-semibold hover:bg-[#0E5A3B] transition-colors whitespace-nowrap"
              >
                + Payment in
              </button>
              <button
                type="button"
                onClick={() => onAddPaymentForDate('out', selectedDate)}
                className="min-h-[44px] rounded-[12px] bg-[#B3362B] text-white text-[13.5px] font-semibold hover:bg-[#9B2C22] transition-colors whitespace-nowrap"
              >
                - Payment out
              </button>
            </div>
          </div>

          {/* Events for selected day */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[15.5px] font-bold text-[#17241F]">Events</h3>
              <button
                type="button"
                onClick={() => onAddEventForDate(selectedDate)}
                className="min-h-[38px] px-3 rounded-[11px] bg-white border border-[#E6E3D8] text-[13px] font-semibold text-[#0F5C45] flex items-center gap-1.5 hover:border-[#0F5C45]/45 transition-colors whitespace-nowrap"
              >
                <CalendarPlus className="w-4 h-4" />
                Add event
              </button>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="bg-white rounded-[18px] border border-[#E6E3D8]/90 px-4 py-5 text-center">
                <p className="text-[13.5px] text-[#56635D]">
                  No events saved for this day.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayEvents.map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => onEditEvent(evt)}
                    className="w-full text-left bg-white rounded-[16px] px-4 py-3 border border-[#E9C46A]/65 shadow-[0_1px_2px_rgba(23,36,31,0.03)] hover:border-[#0F5C45]/40 active:scale-[0.99] transition-all"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[14.5px] font-bold text-[#17241F] leading-snug">
                        {evt.title}
                      </p>
                      {evt.time && (
                        <span className="shrink-0 text-[12px] font-semibold text-[#0F5C45] tabular-nums whitespace-nowrap">
                          {formatTime12(evt.time)}
                        </span>
                      )}
                    </div>
                    {evt.note && (
                      <p className="mt-1 text-[13px] text-[#56635D] leading-snug line-clamp-2">
                        {evt.note}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payments for selected day */}
          <div className="space-y-2.5">
            <h3 className="text-[15.5px] font-bold text-[#17241F] px-0.5">Payments</h3>
            {selectedDayPayments.length === 0 ? (
              <div className="bg-white rounded-[18px] border border-[#E6E3D8]/90 px-4 py-7 text-center">
                <p className="text-sm font-semibold text-[#17241F]">No payments on this day</p>
                <p className="text-[13px] text-[#56635D] mt-1">
                  Use the buttons above to add an entry for {formatEnglishDate(selectedDate)}.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayPayments.map((payment) => {
                  const {ptName, catName} = resolveNames(payment);
                  return (
                    <PaymentCard
                      key={payment.id}
                      payment={payment}
                      paymentTypeName={ptName}
                      categoryName={catName}
                      onClick={onEditPayment}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
