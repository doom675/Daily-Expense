export type PaymentDirection = 'in' | 'out';

export interface Payment {
  id: string;
  type: PaymentDirection;
  amount: number;
  paymentTypeId: string;
  paymentTypeName: string;
  categoryId: string | null;
  categoryName: string;
  note: string;
  /** YYYY-MM-DD in Asia/Karachi local calendar */
  date: string;
  /** HH:mm (24h) in Asia/Karachi local clock */
  time: string;
  /** Epoch ms representing the chosen date/time for sorting */
  timestamp: number;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentType {
  id: string;
  name: string;
  openingBalance: number;
  order: number;
  isDefault?: boolean;
  /** Soft-deleted types keep their openingBalance and historical payments intact */
  archived?: boolean;
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  order: number;
  isDefault?: boolean;
  archived?: boolean;
  createdAt: number;
}

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  time: string; // optional HH:mm or ''
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface WeatherLocation {
  name: string;
  latitude: number;
  longitude: number;
  isGPS?: boolean;
}

export interface CachedWeather {
  temperatureC: number;
  weatherCode: number;
  locationName: string;
  updatedAt: number;
}

export interface AppSettings {
  hijriOffset: -2 | -1 | 0 | 1 | 2;
  weatherLocation?: WeatherLocation;
}

export type AppTab = 'home' | 'calendar' | 'reports' | 'settings';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface ImportResult {
  paymentsAdded: number;
  paymentsSkipped: number;
  paymentTypesAdded: number;
  paymentTypesUpdated: number;
  categoriesAdded: number;
  categoriesUpdated: number;
  eventsAdded: number;
  eventsSkipped: number;
}
