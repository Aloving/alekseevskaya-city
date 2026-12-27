import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import { CITY_MAP_PACK } from '@city-map-core';
import { ALEXEYEVSKAYA_MAP_PACK } from '@map-pack-alekseevskaya';
import {
  GlobusWeatherConditionId,
  GlobusWeatherPresetOption,
  GlobusWeatherSnapshot,
} from '@lemon/globus-contracts';

export type WeatherConditionId = GlobusWeatherConditionId;
export type WeatherPresetId = WeatherConditionId | 'live' | 'frost';
export type VillageWeatherSnapshot = GlobusWeatherSnapshot;
export interface WeatherPresetOption {
  readonly id: WeatherPresetId;
  readonly label: string;
  readonly icon: string;
}

export interface HourlyWeatherSlot {
  readonly hour: number;
  readonly label: string;
  readonly condition: WeatherConditionId;
  readonly icon: string;
  readonly conditionLabel: string;
  readonly temperatureC: number;
  readonly precipProbPct: number;
}

export const WEATHER_PRESET_OPTIONS: readonly WeatherPresetOption[] = [
  { id: 'live', label: 'Живая', icon: '📡' },
  { id: 'clear', label: 'Ясно', icon: '☀️' },
  { id: 'cloudy', label: 'Облачно', icon: '⛅' },
  { id: 'rain', label: 'Дождь', icon: '🌧️' },
  { id: 'storm', label: 'Гроза', icon: '⛈️' },
  { id: 'fog', label: 'Туман', icon: '🌫️' },
  { id: 'snow', label: 'Снег', icon: '❄️' },
  { id: 'frost', label: 'Заморозки', icon: '🥶' },
];

const SIMULATED_PRESETS: Record<WeatherConditionId, Omit<VillageWeatherSnapshot, 'updatedAt' | 'source'>> = {
  clear: {
    condition: 'clear',
    label: 'Ясно и солнечно',
    icon: '☀️',
    temperatureC: 26,
    apparentTempC: 27,
    humidityPct: 44,
    windSpeedKmh: 9,
    windDirectionDeg: 210,
    precipitationMm: 0,
    past3DaysPrecipMm: 0,
    cloudCoverPct: 12,
    isDay: true,
    weatherCode: 0,
  },
  'partly-cloudy': {
    condition: 'partly-cloudy',
    label: 'Переменная облачность',
    icon: '⛅',
    temperatureC: 21,
    apparentTempC: 20,
    humidityPct: 55,
    windSpeedKmh: 13,
    windDirectionDeg: 235,
    precipitationMm: 0,
    past3DaysPrecipMm: 0.4,
    cloudCoverPct: 48,
    isDay: true,
    weatherCode: 2,
  },
  cloudy: {
    condition: 'cloudy',
    label: 'Пасмурно',
    icon: '☁️',
    temperatureC: 16,
    apparentTempC: 15,
    humidityPct: 68,
    windSpeedKmh: 16,
    windDirectionDeg: 260,
    precipitationMm: 0,
    past3DaysPrecipMm: 1.2,
    cloudCoverPct: 86,
    isDay: true,
    weatherCode: 3,
  },
  fog: {
    condition: 'fog',
    label: 'Туман над поймой',
    icon: '🌫️',
    temperatureC: 9,
    apparentTempC: 8,
    humidityPct: 95,
    windSpeedKmh: 5,
    windDirectionDeg: 180,
    precipitationMm: 0,
    past3DaysPrecipMm: 2.1,
    cloudCoverPct: 90,
    isDay: true,
    weatherCode: 45,
  },
  drizzle: {
    condition: 'drizzle',
    label: 'Моросящий дождь',
    icon: '🌦️',
    temperatureC: 14,
    apparentTempC: 13,
    humidityPct: 86,
    windSpeedKmh: 14,
    windDirectionDeg: 245,
    precipitationMm: 0.8,
    past3DaysPrecipMm: 5.4,
    cloudCoverPct: 92,
    isDay: true,
    weatherCode: 53,
  },
  rain: {
    condition: 'rain',
    label: 'Идёт дождь',
    icon: '🌧️',
    temperatureC: 15,
    apparentTempC: 14,
    humidityPct: 91,
    windSpeedKmh: 20,
    windDirectionDeg: 250,
    precipitationMm: 3.4,
    past3DaysPrecipMm: 12.6,
    cloudCoverPct: 96,
    isDay: true,
    weatherCode: 63,
  },
  storm: {
    condition: 'storm',
    label: 'Гроза и ливень',
    icon: '⛈️',
    temperatureC: 18,
    apparentTempC: 17,
    humidityPct: 94,
    windSpeedKmh: 34,
    windDirectionDeg: 270,
    precipitationMm: 7.2,
    past3DaysPrecipMm: 18.5,
    cloudCoverPct: 100,
    isDay: true,
    weatherCode: 95,
  },
  snow: {
    condition: 'snow',
    label: 'Идёт снег',
    icon: '❄️',
    temperatureC: -4,
    apparentTempC: -8,
    humidityPct: 84,
    windSpeedKmh: 16,
    windDirectionDeg: 35,
    precipitationMm: 1.6,
    past3DaysPrecipMm: 4.8,
    cloudCoverPct: 92,
    isDay: true,
    weatherCode: 73,
  },
};

export function mapWmoCodeToCondition(code: number): {
  condition: WeatherConditionId;
  label: string;
  icon: string;
} {
  if (code === 0) return { condition: 'clear', label: 'Ясно', icon: '☀️' };
  if (code === 1 || code === 2) return { condition: 'partly-cloudy', label: 'Переменная облачность', icon: '⛅' };
  if (code === 3) return { condition: 'cloudy', label: 'Пасмурно', icon: '☁️' };
  if (code === 45 || code === 48) return { condition: 'fog', label: 'Туман', icon: '🌫️' };
  if (code >= 51 && code <= 57) return { condition: 'drizzle', label: 'Морось', icon: '🌦️' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Идёт дождь', icon: '🌧️' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: 'Идёт снег', icon: '❄️' };
  }
  if (code >= 95) return { condition: 'storm', label: 'Гроза', icon: '⛈️' };
  return { condition: 'cloudy', label: 'Облачно', icon: '☁️' };
}

interface OpenMeteoResponse {
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    rain?: number;
    snowfall?: number;
    weather_code?: number;
    cloud_cover?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    is_day?: number;
  };
  daily?: {
    precipitation_sum?: number[];
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    weather_code?: number[];
    precipitation_probability?: number[];
  };
}

const CACHE_TTL_MS = 5 * 60 * 1000;

/** Live Open-Meteo weather stream for Stanitsa Alexeyevskaya with simulation override for testing. */
@Injectable({ providedIn: 'root' })
export class GlobeVillageWeatherService {
  private readonly ngZone = inject(NgZone);
  private readonly mapPack = inject(CITY_MAP_PACK, { optional: true }) ?? ALEXEYEVSKAYA_MAP_PACK;
  private lastFetchAt = 0;
  private inflight: Promise<void> | null = null;
  private refreshTimerId: number | null = null;

  readonly liveWeather = signal<VillageWeatherSnapshot>({
    ...SIMULATED_PRESETS.cloudy,
    label: 'Загрузка погоды…',
    updatedAt: '',
    source: 'fallback',
  });
  readonly liveHourly = signal<readonly HourlyWeatherSlot[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly simulatedCondition = signal<WeatherConditionId | 'frost' | null>(null);

  /** 24h diurnal weather forecast ribbon (real Open-Meteo hourly when live, smooth realistic curve for presets/offline). */
  readonly dailyWeatherRibbon = computed<readonly HourlyWeatherSlot[]>(() => {
    const sim = this.simulatedCondition();
    const liveSlots = this.liveHourly();
    if (!sim && liveSlots.length >= 8) {
      return liveSlots;
    }
    const base = this.activeWeather();
    const hours = [0, 3, 6, 9, 12, 15, 18, 21];
    // Realistic diurnal temperature swing: coolest around 03–06, warmest around 15:00
    const tempOffsets: Record<number, number> = {
      0: -2.5,
      3: -3.5,
      6: -3.0,
      9: -0.5,
      12: 2.0,
      15: 3.0,
      18: 1.0,
      21: -1.5,
    };
    return hours.map((h) => {
      const t = Math.round((base.temperatureC + (tempOffsets[h] ?? 0)) * 10) / 10;
      let cond: WeatherConditionId = base.condition;
      let icon = base.icon;
      let label = base.label;
      let precip = base.precipitationMm > 0 ? 70 : base.cloudCoverPct > 70 ? 25 : 5;
      if (base.condition === 'clear' && (h < 6 || h >= 21)) {
        icon = '🌙';
        label = 'Ясная ночь';
      } else if (base.condition === 'partly-cloudy' && h === 6) {
        cond = 'fog';
        icon = '🌫️';
        label = 'Утренняя дымка';
        precip = 15;
      } else if (base.condition === 'rain' && h === 21) {
        cond = 'drizzle';
        icon = '🌦️';
        label = 'Слабая морось';
        precip = 45;
      }
      return {
        hour: h,
        label: `${String(h).padStart(2, '0')}:00`,
        condition: cond,
        icon,
        conditionLabel: label,
        temperatureC: t,
        precipProbPct: precip,
      };
    });
  });

  readonly activeWeather = computed<VillageWeatherSnapshot>(() => {
    const sim = this.simulatedCondition();
    if (sim === 'frost') {
      return {
        ...SIMULATED_PRESETS.snow,
        condition: 'clear',
        label: 'Заморозки −15°C',
        icon: '🥶',
        temperatureC: -15,
        apparentTempC: -21,
        windSpeedKmh: 18,
        precipitationMm: 0,
        updatedAt: 'Тест-режим',
        source: 'simulated',
      };
    }
    if (sim) {
      return {
        ...SIMULATED_PRESETS[sim],
        updatedAt: 'Тест-режим',
        source: 'simulated',
      };
    }
    return this.liveWeather();
  });

  readonly isLiveMode = computed(() => this.simulatedCondition() === null);
  readonly rainedRecently = computed(() => this.activeWeather().past3DaysPrecipMm >= 1.5);
  readonly thinIceRisk = computed(() => {
    const t = this.activeWeather().temperatureC;
    return t <= 2 && t >= -5;
  });
  readonly frostAlert = computed(() => this.activeWeather().temperatureC <= -12);

  setWeatherPreset(id: WeatherPresetId): void {
    if (id === 'live') {
      this.simulatedCondition.set(null);
      void this.ensureFresh();
    } else {
      this.simulatedCondition.set(id);
    }
  }

  startPolling(): () => void {
    void this.ensureFresh();
    this.ngZone.runOutsideAngular(() => {
      if (this.refreshTimerId !== null) window.clearInterval(this.refreshTimerId);
      this.refreshTimerId = window.setInterval(() => {
        void this.refresh(true);
      }, CACHE_TTL_MS);
    });
    return () => {
      if (this.refreshTimerId !== null) {
        window.clearInterval(this.refreshTimerId);
        this.refreshTimerId = null;
      }
    };
  }

  async ensureFresh(): Promise<void> {
    if (Date.now() - this.lastFetchAt < CACHE_TTL_MS && this.liveWeather().source === 'live') {
      return;
    }
    await this.refresh(false);
  }

  async refresh(force = true): Promise<void> {
    if (this.inflight) return this.inflight;
    if (!force && Date.now() - this.lastFetchAt < CACHE_TTL_MS && this.liveWeather().source === 'live') {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${this.mapPack.center.lat}&longitude=${this.mapPack.center.lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,is_day` +
      `&hourly=temperature_2m,weather_code,precipitation_probability` +
      `&daily=precipitation_sum&past_days=3&forecast_days=1&timezone=Europe%2FVolgograd`;

    const run = async (): Promise<void> => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as OpenMeteoResponse;
        const c = json.current ?? {};
        const code = Number(c.weather_code ?? 3);
        let mapped = mapWmoCodeToCondition(code);
        // Refine precipitation detection directly from snowfall/rain fields
        if (Number(c.snowfall ?? 0) > 0.05) {
          mapped = { condition: 'snow', label: 'Идёт снег', icon: '❄️' };
        } else if (Number(c.rain ?? 0) > 0.1 && mapped.condition !== 'storm') {
          mapped = { condition: 'rain', label: 'Идёт дождь', icon: '🌧️' };
        }
        const dailyPrecip = json.daily?.precipitation_sum ?? [];
        const past3Days = Math.round(dailyPrecip.reduce((acc, v) => acc + (Number(v) || 0), 0) * 10) / 10;
        const timeStr = c.time ? c.time.slice(11, 16) : new Date().toTimeString().slice(0, 5);
        // Extract today's 3-hour forecast slots (last 24 entries of past_days=3 + forecast_days=1)
        const hTimes = json.hourly?.time ?? [];
        const hTemps = json.hourly?.temperature_2m ?? [];
        const hCodes = json.hourly?.weather_code ?? [];
        const hProbs = json.hourly?.precipitation_probability ?? [];
        const todayStart = Math.max(0, hTimes.length - 24);
        const parsedHourly: HourlyWeatherSlot[] = [];
        for (let idx = todayStart; idx < hTimes.length; idx += 3) {
          const tStr = hTimes[idx] ?? '';
          const hr = Number(tStr.slice(11, 13));
          if (!Number.isFinite(hr)) continue;
          const hc = mapWmoCodeToCondition(Number(hCodes[idx] ?? code));
          parsedHourly.push({
            hour: hr,
            label: `${String(hr).padStart(2, '0')}:00`,
            condition: hc.condition,
            icon: hc.condition === 'clear' && (hr < 6 || hr >= 21) ? '🌙' : hc.icon,
            conditionLabel: hc.label,
            temperatureC: Math.round(Number(hTemps[idx] ?? c.temperature_2m ?? 0) * 10) / 10,
            precipProbPct: Math.round(Number(hProbs[idx] ?? 0)),
          });
        }
        this.ngZone.run(() => {
          if (parsedHourly.length > 0) this.liveHourly.set(parsedHourly);
          this.liveWeather.set({
            condition: mapped.condition,
            label: mapped.label,
            icon: mapped.icon,
            temperatureC: Math.round(Number(c.temperature_2m ?? 0) * 10) / 10,
            apparentTempC: Math.round(Number(c.apparent_temperature ?? c.temperature_2m ?? 0) * 10) / 10,
            humidityPct: Math.round(Number(c.relative_humidity_2m ?? 60)),
            windSpeedKmh: Math.round(Number(c.wind_speed_10m ?? 0)),
            windDirectionDeg: Math.round(Number(c.wind_direction_10m ?? 0)),
            precipitationMm: Math.round(Number(c.precipitation ?? 0) * 10) / 10,
            past3DaysPrecipMm: past3Days,
            cloudCoverPct: Math.round(Number(c.cloud_cover ?? 50)),
            isDay: c.is_day !== 0,
            weatherCode: code,
            updatedAt: timeStr,
            source: 'live',
          });
          this.lastFetchAt = Date.now();
          this.loading.set(false);
        });
      } catch {
        this.ngZone.run(() => {
          this.error.set('Нет связи с Open-Meteo — можно выбрать погоду вручную');
          this.loading.set(false);
        });
      } finally {
        this.inflight = null;
      }
    };
    this.inflight = run();
    return this.inflight;
  }
}
