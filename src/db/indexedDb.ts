import type {
  AppSettings,
  CalendarEvent,
  Category,
  Payment,
  PaymentType,
  WeatherLocation,
} from '../types/expense';

const DB_NAME = 'daily_expense_pk_db';
const DB_VERSION = 2;

const STORES = {
  payments: 'payments',
  paymentTypes: 'paymentTypes',
  categories: 'categories',
  settings: 'settings',
  calendarEvents: 'calendarEvents',
} as const;

export const DEFAULT_PAYMENT_TYPES: Array<{id: string; name: string}> = [
  {id: 'pt_cash', name: 'Cash'},
  {id: 'pt_jazzcash', name: 'JazzCash'},
  {id: 'pt_easypaisa', name: 'Easypaisa'},
  {id: 'pt_bank', name: 'Bank'},
];

export const DEFAULT_CATEGORIES: Array<{id: string; name: string}> = [
  {id: 'cat_food', name: 'Food'},
  {id: 'cat_bills', name: 'Bills'},
  {id: 'cat_mobile_load', name: 'Mobile load'},
  {id: 'cat_transport', name: 'Transport'},
  {id: 'cat_shopping', name: 'Shopping'},
  {id: 'cat_health', name: 'Health'},
  {id: 'cat_salary', name: 'Salary'},
  {id: 'cat_other', name: 'Other'},
];

export const DEFAULT_SETTINGS: AppSettings = {
  hijriOffset: 0,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.payments)) {
        const payStore = db.createObjectStore(STORES.payments, {keyPath: 'id'});
        payStore.createIndex('date', 'date', {unique: false});
        payStore.createIndex('timestamp', 'timestamp', {unique: false});
      }
      if (!db.objectStoreNames.contains(STORES.paymentTypes)) {
        db.createObjectStore(STORES.paymentTypes, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORES.categories)) {
        db.createObjectStore(STORES.categories, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, {keyPath: 'key'});
      }
      if (!db.objectStoreNames.contains(STORES.calendarEvents)) {
        const evtStore = db.createObjectStore(STORES.calendarEvents, {keyPath: 'id'});
        evtStore.createIndex('date', 'date', {unique: false});
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Could not open IndexedDB'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export interface HydratedData {
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  events: CalendarEvent[];
  settings: AppSettings;
}

/**
 * Opens IndexedDB, seeds default payment types & categories once on first run,
 * and returns all records.
 */
export async function loadAllData(): Promise<HydratedData> {
  const db = await openDatabase();

  const readTx = db.transaction(
    [
      STORES.payments,
      STORES.paymentTypes,
      STORES.categories,
      STORES.settings,
      STORES.calendarEvents,
    ],
    'readonly'
  );

  const [rawPayments, rawTypes, rawCats, rawOffset, rawWeatherLoc, rawEvents] = await Promise.all([
    reqToPromise<Payment[]>(readTx.objectStore(STORES.payments).getAll()),
    reqToPromise<PaymentType[]>(readTx.objectStore(STORES.paymentTypes).getAll()),
    reqToPromise<Category[]>(readTx.objectStore(STORES.categories).getAll()),
    reqToPromise<{key: string; value: unknown} | undefined>(
      readTx.objectStore(STORES.settings).get('hijriOffset')
    ),
    reqToPromise<{key: string; value: unknown} | undefined>(
      readTx.objectStore(STORES.settings).get('weatherLocation')
    ),
    reqToPromise<CalendarEvent[]>(readTx.objectStore(STORES.calendarEvents).getAll()),
  ]);

  let paymentTypes = rawTypes;
  let categories = rawCats;
  const now = Date.now();

  if (paymentTypes.length === 0 || categories.length === 0) {
    const seedTx = db.transaction([STORES.paymentTypes, STORES.categories, STORES.settings], 'readwrite');
    if (paymentTypes.length === 0) {
      const ptStore = seedTx.objectStore(STORES.paymentTypes);
      paymentTypes = DEFAULT_PAYMENT_TYPES.map((item, idx) => ({
        id: item.id,
        name: item.name,
        openingBalance: 0,
        order: idx,
        isDefault: true,
        archived: false,
        createdAt: now + idx,
      }));
      for (const pt of paymentTypes) ptStore.put(pt);
    }
    if (categories.length === 0) {
      const catStore = seedTx.objectStore(STORES.categories);
      categories = DEFAULT_CATEGORIES.map((item, idx) => ({
        id: item.id,
        name: item.name,
        order: idx,
        isDefault: true,
        archived: false,
        createdAt: now + idx,
      }));
      for (const cat of categories) catStore.put(cat);
    }
    await txDone(seedTx);
  }

  const offsetNum = Number(rawOffset?.value);
  const validOffset: AppSettings['hijriOffset'] =
    offsetNum === -2 || offsetNum === -1 || offsetNum === 0 || offsetNum === 1 || offsetNum === 2
      ? offsetNum
      : 0;

  const wl = rawWeatherLoc?.value as WeatherLocation | undefined;
  const weatherLocation =
    wl &&
    typeof wl.name === 'string' &&
    typeof wl.latitude === 'number' &&
    typeof wl.longitude === 'number'
      ? wl
      : undefined;

  return {
    payments: [...rawPayments].sort((a, b) => b.timestamp - a.timestamp || b.createdAt - a.createdAt),
    paymentTypes: [...paymentTypes].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    categories: [...categories].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    events: [...rawEvents].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      if (a.time && b.time) return a.time.localeCompare(b.time);
      if (a.time) return -1;
      if (b.time) return 1;
      return a.createdAt - b.createdAt;
    }),
    settings: {hijriOffset: validOffset, weatherLocation},
  };
}

export async function savePayment(payment: Payment): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.payments, 'readwrite');
  tx.objectStore(STORES.payments).put(payment);
  await txDone(tx);
}

export async function deletePaymentById(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.payments, 'readwrite');
  tx.objectStore(STORES.payments).delete(id);
  await txDone(tx);
}

export async function savePaymentType(pt: PaymentType): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.paymentTypes, 'readwrite');
  tx.objectStore(STORES.paymentTypes).put(pt);
  await txDone(tx);
}

export async function savePaymentTypesBatch(list: PaymentType[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.paymentTypes, 'readwrite');
  const store = tx.objectStore(STORES.paymentTypes);
  for (const item of list) store.put(item);
  await txDone(tx);
}

export async function saveCategory(cat: Category): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.categories, 'readwrite');
  tx.objectStore(STORES.categories).put(cat);
  await txDone(tx);
}

export async function saveCategoriesBatch(list: Category[]): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.categories, 'readwrite');
  const store = tx.objectStore(STORES.categories);
  for (const item of list) store.put(item);
  await txDone(tx);
}

export async function saveCalendarEvent(evt: CalendarEvent): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.calendarEvents, 'readwrite');
  tx.objectStore(STORES.calendarEvents).put(evt);
  await txDone(tx);
}

export async function deleteCalendarEventById(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.calendarEvents, 'readwrite');
  tx.objectStore(STORES.calendarEvents).delete(id);
  await txDone(tx);
}

export async function saveSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K]
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.settings, 'readwrite');
  tx.objectStore(STORES.settings).put({key, value});
  await txDone(tx);
}

export async function bulkPutRestoreData(data: {
  payments: Payment[];
  paymentTypes: PaymentType[];
  categories: Category[];
  events?: CalendarEvent[];
  settings?: Partial<AppSettings>;
}): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [
      STORES.payments,
      STORES.paymentTypes,
      STORES.categories,
      STORES.settings,
      STORES.calendarEvents,
    ],
    'readwrite'
  );
  const payStore = tx.objectStore(STORES.payments);
  const ptStore = tx.objectStore(STORES.paymentTypes);
  const catStore = tx.objectStore(STORES.categories);
  const settingsStore = tx.objectStore(STORES.settings);
  const evtStore = tx.objectStore(STORES.calendarEvents);

  for (const pt of data.paymentTypes) ptStore.put(pt);
  for (const cat of data.categories) catStore.put(cat);
  for (const p of data.payments) payStore.put(p);
  if (data.events) {
    for (const evt of data.events) evtStore.put(evt);
  }
  if (data.settings?.hijriOffset !== undefined) {
    settingsStore.put({key: 'hijriOffset', value: data.settings.hijriOffset});
  }
  if (data.settings?.weatherLocation !== undefined) {
    settingsStore.put({key: 'weatherLocation', value: data.settings.weatherLocation});
  }
  await txDone(tx);
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
