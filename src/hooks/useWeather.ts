import {useCallback, useEffect, useState} from 'react';
import type {CachedWeather, WeatherLocation} from '../types/expense';

export const PAKISTAN_CITIES: readonly WeatherLocation[] = [
  {name: 'Islamabad', latitude: 33.6844, longitude: 73.0479},
  {name: 'Lahore', latitude: 31.5497, longitude: 74.3436},
  {name: 'Karachi', latitude: 24.8607, longitude: 67.0011},
  {name: 'Rawalpindi', latitude: 33.5651, longitude: 73.0169},
  {name: 'Faisalabad', latitude: 31.4504, longitude: 73.135},
  {name: 'Multan', latitude: 30.1575, longitude: 71.5249},
  {name: 'Peshawar', latitude: 34.0151, longitude: 71.5249},
  {name: 'Quetta', latitude: 30.1798, longitude: 66.975},
  {name: 'Gujranwala', latitude: 32.1877, longitude: 74.1945},
  {name: 'Sialkot', latitude: 32.4945, longitude: 74.5229},
];

export const DEFAULT_WEATHER_LOCATION: WeatherLocation = PAKISTAN_CITIES[0];

const CACHE_KEY = 'daily_expense_weather_cache_v1';

export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Fair';
}

function readCache(): CachedWeather | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeather;
    if (
      typeof parsed.temperatureC === 'number' &&
      typeof parsed.weatherCode === 'number' &&
      typeof parsed.locationName === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCache(data: CachedWeather) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function useWeather(location: WeatherLocation) {
  const [weather, setWeather] = useState<CachedWeather | null>(() => readCache());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = useCallback(async (target: WeatherLocation) => {
    setLoading(true);
    setError(null);
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${target.latitude}&longitude=${target.longitude}&current=temperature_2m,weather_code&timezone=Asia%2FKarachi`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Weather unavailable');
      const json = (await res.json()) as {
        current?: {temperature_2m?: number; weather_code?: number};
      };
      const temp = json.current?.temperature_2m;
      const code = json.current?.weather_code ?? 0;
      if (typeof temp !== 'number' || !Number.isFinite(temp)) {
        throw new Error('Weather unavailable');
      }
      const next: CachedWeather = {
        temperatureC: Math.round(temp),
        weatherCode: code,
        locationName: target.name,
        updatedAt: Date.now(),
      };
      setWeather(next);
      writeCache(next);
    } catch {
      setError('Offline — showing last saved reading.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWeather(location);
    const id = window.setInterval(() => fetchWeather(location), 30 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [location.latitude, location.longitude, location.name, fetchWeather]);

  return {
    weather,
    loading,
    error,
    refresh: () => fetchWeather(location),
  };
}
