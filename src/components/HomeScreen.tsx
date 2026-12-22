import React, {useEffect, useMemo, useState} from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  MapPin,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import {
  describeWeatherCode,
  PAKISTAN_CITIES,
} from '../hooks/useWeather';
import type {
  CachedWeather,
  Payment,
  PaymentDirection,
  PaymentType,
  WeatherLocation,
} from '../types/expense';
import {formatPKR, roundMoney} from '../utils/currency';
import {formatEnglishDate, formatKarachiClock, getHijriDate} from '../utils/dates';
import {PaymentCard} from './PaymentCard';

interface HomeScreenProps {
  now: Date;
  todayStr: string;
  hijriOffset: number;
  payments: Payment[];
  paymentTypes: PaymentType[];
  paymentTypeBalances: Map<string, number>;
  totalBalance: number;
  weather: CachedWeather | null;
  weatherLoading: boolean;
  weatherError: string | null;
  weatherLocation: WeatherLocation;
  onRefreshWeather: () => void;
  onChangeWeatherLocation: (loc: WeatherLocation) => Promise<void>;
  resolveNames: (p: Payment) => {ptName: string; catName: string};
  onAddPayment: (direction: PaymentDirection) => void;
  onEditPayment: (payment: Payment) => void;
  onNotify: (msg: string) => void;
}

function WeatherIcon({code, className}: {code: number; className?: string}) {
  if (code === 0) return <Sun className={className} />;
  if (code === 1 || code === 2) return <CloudSun className={className} />;
  if (code === 3) return <Cloud className={className} />;
  if (code === 45 || code === 48) return <CloudFog className={className} />;
  if (code >= 71 && code <= 86) return <CloudSnow className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if (code >= 51 && code <= 82) return <CloudRain className={className} />;
  return <CloudSun className={className} />;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  now,
  todayStr,
  hijriOffset,
  payments,
  paymentTypes,
  paymentTypeBalances,
  totalBalance,
  weather,
  weatherLoading,
  weatherError,
  weatherLocation,
  onRefreshWeather,
  onChangeWeatherLocation,
  resolveNames,
  onAddPayment,
  onEditPayment,
  onNotify,
}) => {
  const [selectedWallet, setSelectedWallet] = useState<PaymentType | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!selectedWallet && !cityPickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedWallet(null);
        setCityPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedWallet, cityPickerOpen]);

  const hijriToday = useMemo(
    () => getHijriDate(todayStr, hijriOffset),
    [todayStr, hijriOffset]
  );

  const activePaymentTypes = useMemo(
    () => paymentTypes.filter((pt) => !pt.archived),
    [paymentTypes]
  );

  const todayPayments = useMemo(
    () =>
      payments
        .filter((p) => p.date === todayStr)
        .sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt),
    [payments, todayStr]
  );

  const todayIn = useMemo(
    () => roundMoney(todayPayments.filter((p) => p.type === 'in').reduce((s, p) => s + p.amount, 0)),
    [todayPayments]
  );

  const todayOut = useMemo(
    () => roundMoney(todayPayments.filter((p) => p.type === 'out').reduce((s, p) => s + p.amount, 0)),
    [todayPayments]
  );

  const walletStats = useMemo(() => {
    if (!selectedWallet) return null;
    const related = payments
      .filter((p) => p.paymentTypeId === selectedWallet.id)
      .sort((a, b) => b.timestamp - a.timestamp);
    const totalIn = roundMoney(related.filter((p) => p.type === 'in').reduce((s, p) => s + p.amount, 0));
    const totalOut = roundMoney(related.filter((p) => p.type === 'out').reduce((s, p) => s + p.amount, 0));
    return {
      balance: paymentTypeBalances.get(selectedWallet.id) ?? selectedWallet.openingBalance,
      totalIn,
      totalOut,
      recent: related.slice(0, 6),
    };
  }, [selectedWallet, payments, paymentTypeBalances]);

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onNotify('Location is not available on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next: WeatherLocation = {
          name: 'Current location',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          isGPS: true,
        };
        await onChangeWeatherLocation(next);
        setLocating(false);
        setCityPickerOpen(false);
        onNotify('Updated weather location.');
      },
      () => {
        setLocating(false);
        onNotify('Could not get location. Please pick a city.');
      },
      {timeout: 10000}
    );
  };

  const countLabel =
    todayPayments.length === 1 ? '1 payment' : `${todayPayments.length} payments`;

  return (
    <div className="space-y-4">
      {/* Upper Home header: Left title/dates, Right live Karachi clock */}
      <header className="flex items-start justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#17241F] leading-tight">
            Daily Expense
          </h1>
          <p className="text-[13px] font-medium text-[#56635D] mt-1 leading-snug">
            {formatEnglishDate(todayStr, true)}
          </p>
          <p className="text-[13px] font-medium text-[#0F5C45] mt-0.5 leading-snug">
            {hijriToday.formatted}
          </p>
        </div>

        <div className="shrink-0 bg-white rounded-[16px] px-3.5 py-2.5 border border-[#E6E3D8]/90 shadow-[0_1px_2px_rgba(23,36,31,0.04)] text-right">
          <p className="text-[14px] font-bold text-[#17241F] tabular-nums whitespace-nowrap">
            {formatKarachiClock(now)}
          </p>
          <p className="text-[11px] font-medium text-[#56635D] mt-0.5 whitespace-nowrap">
            Pakistan Time
          </p>
        </div>
      </header>

      {/* Temperature strip in Upper Home section above Total balance */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-[16px] px-3.5 py-2.5 border border-[#E6E3D8]/90 shadow-[0_1px_2px_rgba(23,36,31,0.03)]">
        <button
          type="button"
          onClick={() => setCityPickerOpen(true)}
          className="min-w-0 flex-1 flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C45]/40 rounded-[10px]"
        >
          <div className="shrink-0 w-9 h-9 rounded-[11px] bg-[#F6F5EF] flex items-center justify-center text-[#0F5C45]">
            <WeatherIcon code={weather?.weatherCode ?? 0} className="w-[19px] h-[19px]" />
          </div>
          <div className="min-w-0 flex-1 flex items-baseline flex-wrap gap-x-2">
            <span className="text-[16px] font-bold text-[#17241F] tabular-nums whitespace-nowrap">
              {weather ? `${weather.temperatureC}°C` : weatherLoading ? 'Loading...' : '--°C'}
            </span>
            <span className="text-[13px] font-medium text-[#56635D] truncate">
              {weather?.locationName ?? weatherLocation.name}
              {weather ? ` · ${describeWeatherCode(weather.weatherCode)}` : ''}
            </span>
          </div>
        </button>
        <button
          type="button"
          onClick={onRefreshWeather}
          aria-label="Refresh temperature"
          className="shrink-0 min-w-[38px] min-h-[38px] rounded-[10px] flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF] hover:text-[#0F5C45] transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${weatherLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Primary balance, action buttons & accounts column */}
        <div className="lg:col-span-5 space-y-3.5">
          {/* Dark green balance card (24px corners) */}
          <section
            aria-label="Total balance summary"
            className="bg-[#0F5C45] rounded-[24px] p-6 text-white shadow-[0_10px_28px_rgba(15,92,69,0.18)]"
          >
            <p className="text-[13.5px] font-medium text-white/80">Total balance</p>
            <p className="mt-1.5 text-[34px] sm:text-[38px] font-extrabold tracking-tight text-[#E9C46A] tabular-nums leading-none break-words">
              {formatPKR(totalBalance)}
            </p>

            <div className="mt-6 pt-4 border-t border-white/15 grid grid-cols-2 gap-4">
              <div>
                <p className="text-[12px] font-medium text-white/75">In today</p>
                <p className="mt-1 text-[17px] font-bold text-white tabular-nums">
                  {formatPKR(todayIn, {showSign: todayIn > 0})}
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium text-white/75">Out today</p>
                <p className="mt-1 text-[17px] font-bold text-white tabular-nums">
                  {todayOut > 0 ? `-${formatPKR(todayOut)}` : formatPKR(0)}
                </p>
              </div>
            </div>
          </section>

          {/* Two large buttons directly under Total balance (both mobile & desktop) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onAddPayment('in')}
              className="min-h-[54px] rounded-[16px] bg-[#12704A] text-white text-[15px] font-bold shadow-[0_6px_16px_rgba(18,112,74,0.2)] hover:bg-[#0E5A3B] active:scale-[0.98] transition-all whitespace-nowrap px-3"
            >
              + Payment in
            </button>
            <button
              type="button"
              onClick={() => onAddPayment('out')}
              className="min-h-[54px] rounded-[16px] bg-[#B3362B] text-white text-[15px] font-bold shadow-[0_6px_16px_rgba(179,54,43,0.2)] hover:bg-[#9B2C22] active:scale-[0.98] transition-all whitespace-nowrap px-3"
            >
              - Payment out
            </button>
          </div>

          {/* Four small white boxes in one row; extra payment types scroll sideways */}
          <section aria-label="Account balances">
            {activePaymentTypes.length <= 4 ? (
              <div
                className="grid gap-2.5"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(activePaymentTypes.length, 1)}, minmax(0, 1fr))`,
                }}
              >
                {activePaymentTypes.map((pt) => {
                  const bal = paymentTypeBalances.get(pt.id) ?? pt.openingBalance;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setSelectedWallet(pt)}
                      className="bg-white rounded-[16px] px-2.5 py-3 border border-[#E6E3D8]/90 shadow-[0_1px_2px_rgba(23,36,31,0.03)] text-left hover:border-[#0F5C45]/35 active:scale-[0.98] transition-all min-w-0"
                    >
                      <p className="text-[11.5px] font-medium text-[#56635D] truncate">
                        {pt.name}
                      </p>
                      <p
                        className={`mt-1 text-[13px] font-bold tabular-nums truncate ${
                          bal < 0 ? 'text-[#B3362B]' : 'text-[#17241F]'
                        }`}
                      >
                        {formatPKR(bal)}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 scroll-pl-4 lg:mx-0 lg:px-0 lg:scroll-pl-0 snap-x">
                {activePaymentTypes.map((pt) => {
                  const bal = paymentTypeBalances.get(pt.id) ?? pt.openingBalance;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setSelectedWallet(pt)}
                      className="snap-start shrink-0 w-[calc((100%-30px)/4)] min-w-[82px] bg-white rounded-[16px] px-2.5 py-3 border border-[#E6E3D8]/90 shadow-[0_1px_2px_rgba(23,36,31,0.03)] text-left hover:border-[#0F5C45]/35 active:scale-[0.98] transition-all"
                    >
                      <p className="text-[11.5px] font-medium text-[#56635D] truncate">
                        {pt.name}
                      </p>
                      <p
                        className={`mt-1 text-[13px] font-bold tabular-nums truncate ${
                          bal < 0 ? 'text-[#B3362B]' : 'text-[#17241F]'
                        }`}
                      >
                        {formatPKR(bal)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Today's payments list column */}
        <section className="lg:col-span-7 space-y-3" aria-label="Today's payments">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-[17px] font-bold text-[#17241F]">Today</h2>
            <p className="text-[13px] font-medium text-[#56635D] tabular-nums">{countLabel}</p>
          </div>

          {todayPayments.length === 0 ? (
            <div className="bg-white rounded-[20px] border border-[#E6E3D8]/90 px-5 py-10 text-center">
              <p className="text-[15px] font-semibold text-[#17241F]">No payments yet today</p>
              <p className="text-[13.5px] text-[#56635D] mt-1">
                Tap + Payment in or - Payment out above to record your first entry.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayPayments.map((payment) => {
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
        </section>
      </div>

      {/* Weather city picker modal */}
      {cityPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17241F]/45 backdrop-blur-[2px] sm:p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setCityPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm max-h-[85vh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] p-5 shadow-2xl border border-[#E6E3D8] animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E3D8]/70">
              <h3 className="text-lg font-bold text-[#17241F]">Temperature city</h3>
              <button
                type="button"
                onClick={() => setCityPickerOpen(false)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {weatherError && (
              <p className="mt-3 text-[12.5px] font-medium text-[#B3362B]">{weatherError}</p>
            )}

            <button
              type="button"
              disabled={locating}
              onClick={handleUseCurrentLocation}
              className="mt-3 w-full min-h-[46px] rounded-[14px] bg-[#0F5C45] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#0B4634] transition-colors disabled:opacity-60"
            >
              <MapPin className="w-4 h-4" />
              {locating ? 'Finding location...' : 'Use my current location'}
            </button>

            <div className="mt-3 grid grid-cols-2 gap-2 pb-safe">
              {PAKISTAN_CITIES.map((city) => {
                const active = !weatherLocation.isGPS && weatherLocation.name === city.name;
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={async () => {
                      await onChangeWeatherLocation(city);
                      setCityPickerOpen(false);
                      onNotify(`Weather set to ${city.name}.`);
                    }}
                    className={`min-h-[44px] px-3 rounded-[12px] text-sm font-semibold border transition-colors ${
                      active
                        ? 'bg-[#0F5C45] border-[#0F5C45] text-white'
                        : 'bg-[#F6F5EF] border-[#E6E3D8] text-[#17241F] hover:border-[#0F5C45]/40'
                    }`}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Wallet quick-view sheet */}
      {selectedWallet && walletStats && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#17241F]/45 backdrop-blur-[2px] sm:p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedWallet(null)}
        >
          <div
            className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-t-[24px] sm:rounded-[24px] p-5 shadow-2xl border border-[#E6E3D8] animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12.5px] font-medium text-[#56635D]">Account balance</p>
                <h3 className="text-xl font-bold text-[#17241F] mt-0.5">{selectedWallet.name}</h3>
                <p
                  className={`text-2xl font-extrabold tabular-nums mt-1 ${
                    walletStats.balance < 0 ? 'text-[#B3362B]' : 'text-[#0F5C45]'
                  }`}
                >
                  {formatPKR(walletStats.balance)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWallet(null)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-[#56635D] hover:bg-[#F6F5EF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 bg-[#F6F5EF] rounded-[16px] p-3.5 text-center">
              <div>
                <p className="text-[11px] font-medium text-[#56635D]">Opening</p>
                <p className="text-[13px] font-bold text-[#17241F] tabular-nums mt-0.5">
                  {formatPKR(selectedWallet.openingBalance)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#56635D]">Total In</p>
                <p className="text-[13px] font-bold text-[#12704A] tabular-nums mt-0.5">
                  {formatPKR(walletStats.totalIn)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#56635D]">Total Out</p>
                <p className="text-[13px] font-bold text-[#B3362B] tabular-nums mt-0.5">
                  {formatPKR(walletStats.totalOut)}
                </p>
              </div>
            </div>

            <h4 className="text-[13.5px] font-bold text-[#17241F] mt-5 mb-2.5">Recent payments</h4>
            {walletStats.recent.length === 0 ? (
              <p className="text-sm text-[#56635D] py-4 text-center">
                No payments recorded for {selectedWallet.name} yet.
              </p>
            ) : (
              <div className="space-y-2 pb-safe">
                {walletStats.recent.map((p) => {
                  const {ptName, catName} = resolveNames(p);
                  return (
                    <PaymentCard
                      key={p.id}
                      payment={p}
                      paymentTypeName={ptName}
                      categoryName={catName}
                      showDate
                      onClick={(item) => {
                        setSelectedWallet(null);
                        onEditPayment(item);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
