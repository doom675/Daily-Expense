import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BottomNav} from './components/BottomNav';
import {CalendarScreen} from './components/CalendarScreen';
import {EventModal} from './components/EventModal';
import {HadithModal} from './components/HadithModal';
import {HomeScreen} from './components/HomeScreen';
import {PaymentModal} from './components/PaymentModal';
import {ReportsScreen} from './components/ReportsScreen';
import {SettingsScreen} from './components/SettingsScreen';
import {getNextHadith} from './data/hadith';
import {
  bulkPutRestoreData,
  createId,
  DEFAULT_SETTINGS,
  deleteCalendarEventById,
  deletePaymentById,
  loadAllData,
  saveCalendarEvent,
  saveCategory,
  savePayment,
  savePaymentType,
  saveSetting,
} from './db/indexedDb';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {DEFAULT_WEATHER_LOCATION, useWeather} from './hooks/useWeather';
import type {
  AppSettings,
  AppTab,
  CalendarEvent,
  Category,
  ImportResult,
  Payment,
  PaymentDirection,
  PaymentType,
  WeatherLocation,
} from './types/expense';
import {roundMoney} from './utils/currency';
import {getKarachiToday} from './utils/dates';
import {parseExcelBackup} from './utils/exportBackup';

function sortEvents(list: CalendarEvent[]): CalendarEvent[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1;
    if (b.time) return 1;
    return a.createdAt - b.createdAt;
  });
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // Live Asia/Karachi clock
  const [now, setNow] = useState<Date>(() => new Date());
  const todayStr = useMemo(() => getKarachiToday(now), [now]);

  // Weather (free Open-Meteo, cached offline)
  const activeWeatherLocation = settings.weatherLocation ?? DEFAULT_WEATHER_LOCATION;
  const {
    weather,
    loading: weatherLoading,
    error: weatherError,
    refresh: refreshWeather,
  } = useWeather(activeWeatherLocation);

  // Hadith popup — changes and opens every time the app opens
  const [hadithOpen, setHadithOpen] = useState(true);
  const [currentHadith, setCurrentHadith] = useState(() => getNextHadith());
  const hiddenAtRef = useRef<number | null>(null);

  // Add / Edit payment modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirection, setModalDirection] = useState<PaymentDirection>('out');
  const [modalInitialDate, setModalInitialDate] = useState<string | undefined>(undefined);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);

  // Add / Edit calendar event modal
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventInitialDate, setEventInitialDate] = useState<string>(() => getKarachiToday());
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);

  // Subtle toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Clock interval
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Show the next Hadith when returning to the app from background (e.g. mobile PWA/APK)
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible' && hiddenAtRef.current !== null) {
        const awayMs = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (awayMs >= 15_000 && !modalOpen && !eventModalOpen) {
          setCurrentHadith(getNextHadith());
          setHadithOpen(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [modalOpen, eventModalOpen]);

  // Prevent background page scrolling while top-level modals are open
  useEffect(() => {
    if (!modalOpen && !hadithOpen && !eventModalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen, hadithOpen, eventModalOpen]);

  // Hydrate from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadAllData()
      .then((data) => {
        if (!active) return;
        setPayments(data.payments);
        setPaymentTypes(data.paymentTypes);
        setCategories(data.categories);
        setEvents(data.events);
        setSettings(data.settings);
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Could not open local device storage (IndexedDB).');
      });
    return () => {
      active = false;
    };
  }, []);

  // Fast ID maps
  const paymentTypeMap = useMemo(
    () => new Map(paymentTypes.map((pt) => [pt.id, pt])),
    [paymentTypes]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const resolveNames = useCallback(
    (p: Payment) => {
      const ptName = paymentTypeMap.get(p.paymentTypeId)?.name ?? p.paymentTypeName;
      const catName = p.categoryId
        ? categoryMap.get(p.categoryId)?.name ?? p.categoryName
        : p.categoryName;
      return {ptName: ptName || 'Cash', catName: catName || 'Other'};
    },
    [paymentTypeMap, categoryMap]
  );

  // Per-account balances and total balance (includes archived types so removing never changes total balance)
  const {paymentTypeBalances, totalBalance} = useMemo(() => {
    const balances = new Map<string, number>();
    let total = 0;

    for (const pt of paymentTypes) {
      const ob = roundMoney(pt.openingBalance);
      balances.set(pt.id, ob);
      total += ob;
    }

    for (const p of payments) {
      const delta = p.type === 'in' ? p.amount : -p.amount;
      balances.set(p.paymentTypeId, roundMoney((balances.get(p.paymentTypeId) ?? 0) + delta));
      total += delta;
    }

    return {paymentTypeBalances: balances, totalBalance: roundMoney(total)};
  }, [paymentTypes, payments]);

  // Payment modal triggers
  const openAddPayment = useCallback((direction: PaymentDirection, date?: string) => {
    setEditingPayment(null);
    setModalDirection(direction);
    setModalInitialDate(date);
    setModalOpen(true);
  }, []);

  const openEditPayment = useCallback((payment: Payment) => {
    setEditingPayment(payment);
    setModalDirection(payment.type);
    setModalInitialDate(payment.date);
    setModalOpen(true);
  }, []);

  // Event modal triggers
  const openAddEvent = useCallback((date: string) => {
    setEditingEvent(null);
    setEventInitialDate(date);
    setEventModalOpen(true);
  }, []);

  const openEditEvent = useCallback((event: CalendarEvent) => {
    setEditingEvent(event);
    setEventInitialDate(event.date);
    setEventModalOpen(true);
  }, []);

  // Persistence handlers
  const handleSavePayment = useCallback(
    async (data: {
      id?: string;
      type: PaymentDirection;
      amount: number;
      paymentTypeId: string;
      paymentTypeName: string;
      categoryId: string | null;
      categoryName: string;
      note: string;
      date: string;
      time: string;
      timestamp: number;
    }) => {
      const tsNow = Date.now();
      const existing = data.id ? payments.find((p) => p.id === data.id) : undefined;
      const record: Payment = {
        id: data.id ?? createId('pay'),
        type: data.type,
        amount: roundMoney(data.amount),
        paymentTypeId: data.paymentTypeId,
        paymentTypeName: data.paymentTypeName,
        categoryId: data.categoryId,
        categoryName: data.categoryName,
        note: data.note,
        date: data.date,
        time: data.time,
        timestamp: data.timestamp,
        createdAt: existing?.createdAt ?? tsNow,
        updatedAt: tsNow,
      };
      await savePayment(record);
      setPayments((prev) => {
        const next = existing ? prev.map((p) => (p.id === record.id ? record : p)) : [record, ...prev];
        return next.sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt);
      });
      notify(existing ? 'Payment updated.' : 'Payment saved.');
    },
    [payments, notify]
  );

  const handleDeletePayment = useCallback(
    async (id: string) => {
      await deletePaymentById(id);
      setPayments((prev) => prev.filter((p) => p.id !== id));
      notify('Payment deleted.');
    },
    [notify]
  );

  const handleSaveEvent = useCallback(
    async (data: {id?: string; date: string; title: string; time: string; note: string}) => {
      const tsNow = Date.now();
      const existing = data.id ? events.find((e) => e.id === data.id) : undefined;
      const record: CalendarEvent = {
        id: data.id ?? createId('evt'),
        date: data.date,
        title: data.title,
        time: data.time,
        note: data.note,
        createdAt: existing?.createdAt ?? tsNow,
        updatedAt: tsNow,
      };
      await saveCalendarEvent(record);
      setEvents((prev) =>
        sortEvents(existing ? prev.map((e) => (e.id === record.id ? record : e)) : [...prev, record])
      );
      notify(existing ? 'Event updated.' : 'Event saved.');
    },
    [events, notify]
  );

  const handleDeleteEvent = useCallback(
    async (id: string) => {
      await deleteCalendarEventById(id);
      setEvents((prev) => prev.filter((e) => e.id !== id));
      notify('Event deleted.');
    },
    [notify]
  );

  const handleUpdateHijriOffset = useCallback(
    async (offset: AppSettings['hijriOffset']) => {
      await saveSetting('hijriOffset', offset);
      setSettings((prev) => ({...prev, hijriOffset: offset}));
      notify('Hijri date adjustment saved.');
    },
    [notify]
  );

  const handleChangeWeatherLocation = useCallback(async (loc: WeatherLocation) => {
    await saveSetting('weatherLocation', loc);
    setSettings((prev) => ({...prev, weatherLocation: loc}));
  }, []);

  const handleAddPaymentType = useCallback(
    async (name: string) => {
      const nextOrder = paymentTypes.reduce((m, pt) => Math.max(m, pt.order), -1) + 1;
      const newPt: PaymentType = {
        id: createId('pt'),
        name,
        openingBalance: 0,
        order: nextOrder,
        archived: false,
        createdAt: Date.now(),
      };
      await savePaymentType(newPt);
      setPaymentTypes((prev) => [...prev, newPt]);
    },
    [paymentTypes]
  );

  const handleRenamePaymentType = useCallback(
    async (id: string, name: string) => {
      const target = paymentTypes.find((pt) => pt.id === id);
      if (!target) return;
      const updated: PaymentType = {...target, name};
      await savePaymentType(updated);
      setPaymentTypes((prev) => prev.map((pt) => (pt.id === id ? updated : pt)));
    },
    [paymentTypes]
  );

  const handleUpdateOpeningBalance = useCallback(
    async (id: string, amount: number) => {
      const target = paymentTypes.find((pt) => pt.id === id);
      if (!target) return;
      const updated: PaymentType = {...target, openingBalance: roundMoney(amount)};
      await savePaymentType(updated);
      setPaymentTypes((prev) => prev.map((pt) => (pt.id === id ? updated : pt)));
    },
    [paymentTypes]
  );

  const handleRemovePaymentType = useCallback(
    async (id: string) => {
      const target = paymentTypes.find((pt) => pt.id === id);
      if (!target) return;
      const updated: PaymentType = {...target, archived: true};
      await savePaymentType(updated);
      setPaymentTypes((prev) => prev.map((pt) => (pt.id === id ? updated : pt)));
    },
    [paymentTypes]
  );

  const handleAddCategory = useCallback(
    async (name: string) => {
      const nextOrder = categories.reduce((m, c) => Math.max(m, c.order), -1) + 1;
      const newCat: Category = {
        id: createId('cat'),
        name,
        order: nextOrder,
        archived: false,
        createdAt: Date.now(),
      };
      await saveCategory(newCat);
      setCategories((prev) => [...prev, newCat]);
    },
    [categories]
  );

  const handleRenameCategory = useCallback(
    async (id: string, name: string) => {
      const target = categories.find((c) => c.id === id);
      if (!target) return;
      const updated: Category = {...target, name};
      await saveCategory(updated);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
    },
    [categories]
  );

  const handleRemoveCategory = useCallback(
    async (id: string) => {
      const target = categories.find((c) => c.id === id);
      if (!target) return;
      const updated: Category = {...target, archived: true};
      await saveCategory(updated);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
    },
    [categories]
  );

  const handleImportBackup = useCallback(
    async (file: File): Promise<ImportResult> => {
      const parsed = await parseExcelBackup(file, {payments, paymentTypes, categories, events});
      await bulkPutRestoreData({
        payments: parsed.payments,
        paymentTypes: parsed.paymentTypes,
        categories: parsed.categories,
        events: parsed.events,
        settings: parsed.settings,
      });
      setPayments(parsed.payments);
      setPaymentTypes(parsed.paymentTypes);
      setCategories(parsed.categories);
      setEvents(parsed.events);
      if (parsed.settings.hijriOffset !== undefined) {
        setSettings((prev) => ({...prev, hijriOffset: parsed.settings.hijriOffset!}));
      }
      return parsed.result;
    },
    [payments, paymentTypes, categories, events]
  );

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F6F5EF] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white rounded-[24px] p-6 border border-[#E6E3D8] text-center">
          <h1 className="text-lg font-bold text-[#17241F]">Storage unavailable</h1>
          <p className="mt-2 text-sm text-[#56635D] leading-relaxed">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#F6F5EF] flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-[18px] font-bold text-[#0F5C45]">Daily Expense</p>
          <p className="mt-1 text-[13px] text-[#56635D]">Loading your device records...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F5EF] text-[#17241F]">
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-28">
        {!isOnline && (
          <div className="mb-3 rounded-[12px] bg-[#E9C46A]/30 border border-[#E9C46A] px-3.5 py-2 text-[12.5px] font-semibold text-[#17241F]">
            Offline mode — all changes are saved safely on this device.
          </div>
        )}

        {activeTab === 'home' && (
          <HomeScreen
            now={now}
            todayStr={todayStr}
            hijriOffset={settings.hijriOffset}
            payments={payments}
            paymentTypes={paymentTypes}
            paymentTypeBalances={paymentTypeBalances}
            totalBalance={totalBalance}
            weather={weather}
            weatherLoading={weatherLoading}
            weatherError={weatherError}
            weatherLocation={activeWeatherLocation}
            onRefreshWeather={refreshWeather}
            onChangeWeatherLocation={handleChangeWeatherLocation}
            resolveNames={resolveNames}
            onAddPayment={(dir) => openAddPayment(dir, todayStr)}
            onEditPayment={openEditPayment}
            onNotify={notify}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarScreen
            todayStr={todayStr}
            hijriOffset={settings.hijriOffset}
            payments={payments}
            events={events}
            resolveNames={resolveNames}
            onEditPayment={openEditPayment}
            onAddEventForDate={openAddEvent}
            onEditEvent={openEditEvent}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsScreen
            todayStr={todayStr}
            payments={payments}
            paymentTypes={paymentTypes}
            categories={categories}
            settings={settings}
            totalBalance={totalBalance}
            resolveNames={resolveNames}
            onEditPayment={openEditPayment}
            onNotify={notify}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            todayStr={todayStr}
            payments={payments}
            paymentTypes={paymentTypes}
            categories={categories}
            events={events}
            settings={settings}
            totalBalance={totalBalance}
            onUpdateHijriOffset={handleUpdateHijriOffset}
            onAddPaymentType={handleAddPaymentType}
            onRenamePaymentType={handleRenamePaymentType}
            onUpdateOpeningBalance={handleUpdateOpeningBalance}
            onRemovePaymentType={handleRemovePaymentType}
            onAddCategory={handleAddCategory}
            onRenameCategory={handleRenameCategory}
            onRemoveCategory={handleRemoveCategory}
            onImportBackup={handleImportBackup}
            onOpenHadith={() => {
              setCurrentHadith(getNextHadith());
              setHadithOpen(true);
            }}
            onNotify={notify}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />

      <PaymentModal
        open={modalOpen}
        initialDirection={modalDirection}
        initialDate={modalInitialDate}
        editingPayment={editingPayment}
        paymentTypes={paymentTypes}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onSave={handleSavePayment}
        onDelete={handleDeletePayment}
      />

      <EventModal
        open={eventModalOpen}
        initialDate={eventInitialDate}
        editingEvent={editingEvent}
        onClose={() => setEventModalOpen(false)}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
      />

      <HadithModal
        hadith={currentHadith}
        open={hadithOpen}
        onClose={() => setHadithOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#17241F] text-white text-[13px] font-semibold px-4 py-2.5 rounded-[14px] shadow-lg whitespace-nowrap animate-fade-in"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
