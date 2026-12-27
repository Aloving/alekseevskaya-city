import { Injectable, NgZone, computed, inject, signal } from '@angular/core';

export type DayPhaseId = 'night' | 'dawn' | 'day' | 'dusk';

export interface WeekdayOption {
  /** JS Date.getDay() index (0 = Sun, 1 = Mon ... 6 = Sat) */
  readonly jsDay: number;
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly isWeekend: boolean;
}

export const WEEKDAY_OPTIONS: readonly WeekdayOption[] = [
  { jsDay: 1, shortLabel: 'Пн', fullLabel: 'Понедельник', isWeekend: false },
  { jsDay: 2, shortLabel: 'Вт', fullLabel: 'Вторник', isWeekend: false },
  { jsDay: 3, shortLabel: 'Ср', fullLabel: 'Среда', isWeekend: false },
  { jsDay: 4, shortLabel: 'Чт', fullLabel: 'Четверг', isWeekend: false },
  { jsDay: 5, shortLabel: 'Пт', fullLabel: 'Пятница', isWeekend: false },
  { jsDay: 6, shortLabel: 'Сб', fullLabel: 'Суббота', isWeekend: true },
  { jsDay: 0, shortLabel: 'Вс', fullLabel: 'Воскресенье', isWeekend: true },
];

export interface DaylightAtmosphere {
  readonly phase: DayPhaseId;
  readonly label: string;
  readonly icon: string;
  /** Subtle, map-readable overlay color — never obscures roads or landmarks at night. */
  readonly veilColor: string;
  readonly veilOpacity: number;
}

function resolveDaylightAtmosphere(mins: number): DaylightAtmosphere {
  // 05:00..07:29 — soft morning dawn
  if (mins >= 300 && mins < 450) {
    return {
      phase: 'dawn',
      label: 'Рассвет',
      icon: '🌅',
      veilColor: 'rgba(251, 191, 36, 0.24)',
      veilOpacity: 0.24,
    };
  }
  // 07:30..17:59 — clear daytime (no veil)
  if (mins >= 450 && mins < 1080) {
    return {
      phase: 'day',
      label: 'День',
      icon: '☀️',
      veilColor: 'transparent',
      veilOpacity: 0,
    };
  }
  // 18:00..20:29 — gentle warm dusk
  if (mins >= 1080 && mins < 1230) {
    return {
      phase: 'dusk',
      label: 'Вечер',
      icon: '🌇',
      veilColor: 'rgba(234, 88, 12, 0.20)',
      veilOpacity: 0.26,
    };
  }
  // 20:30..04:59 — mild readable night twilight (intentionally subtle so users never get lost)
  return {
    phase: 'night',
    label: 'Ночь',
    icon: '🌙',
    veilColor: 'rgba(15, 23, 56, 0.42)',
    veilOpacity: 0.32,
  };
}

/**
 * Shared map clock & day-of-week simulation service powering:
 * - Live / scrubbable 24h Daily Timeline
 * - Subtle day/night atmospheric tint on the map
 * - Day-of-week & time-of-day reactions for shops, Friday bazaar, herds, and minibus schedule
 */
@Injectable({ providedIn: 'root' })
export class VillageClockService {
  private readonly ngZone = inject(NgZone);
  private liveTimer: number | null = null;
  private playTimer: number | null = null;

  private readonly nowInit = new Date();

  /** Minutes from 00:00 (0..1439). */
  readonly minutesOfDay = signal<number>(this.nowInit.getHours() * 60 + this.nowInit.getMinutes());
  /** JS Date.getDay(): 0=Sun, 1=Mon..6=Sat. */
  readonly dayOfWeek = signal<number>(this.nowInit.getDay());
  /** True when synced to real wall-clock time; false when scrubbed/overridden via timeline. */
  readonly isLive = signal<boolean>(true);
  /** True when auto-playing the 24h timeline preview. */
  readonly isPlaying = signal<boolean>(false);

  readonly formattedTime = computed(() => {
    const m = ((Math.round(this.minutesOfDay()) % 1440) + 1440) % 1440;
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  });

  readonly currentHour = computed(() => Math.floor((((Math.round(this.minutesOfDay()) % 1440) + 1440) % 1440) / 60));

  readonly weekdayInfo = computed<WeekdayOption>(() => {
    const d = this.dayOfWeek();
    return WEEKDAY_OPTIONS.find((w) => w.jsDay === d) ?? WEEKDAY_OPTIONS[0];
  });

  readonly isFriday = computed(() => this.dayOfWeek() === 5);
  readonly isWeekend = computed(() => this.dayOfWeek() === 0 || this.dayOfWeek() === 6);

  readonly atmosphere = computed<DaylightAtmosphere>(() => resolveDaylightAtmosphere(this.minutesOfDay()));

  /** Virtual Date matching the active weekday and minutesOfDay (used by shop status, bus, herds). */
  readonly virtualDate = computed<Date>(() => {
    const base = new Date();
    const diffDays = this.dayOfWeek() - base.getDay();
    base.setDate(base.getDate() + diffDays);
    const m = ((Math.round(this.minutesOfDay()) % 1440) + 1440) % 1440;
    base.setHours(Math.floor(m / 60), m % 60, 0, 0);
    return base;
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.ngZone.runOutsideAngular(() => {
        this.liveTimer = window.setInterval(() => {
          if (!this.isLive() || this.isPlaying()) return;
          const now = new Date();
          const mins = now.getHours() * 60 + now.getMinutes();
          const dow = now.getDay();
          if (mins !== this.minutesOfDay() || dow !== this.dayOfWeek()) {
            this.ngZone.run(() => {
              this.minutesOfDay.set(mins);
              this.dayOfWeek.set(dow);
            });
          }
        }, 30_000);
      });
    }
  }

  setMinutes(mins: number): void {
    const clamped = ((Math.round(mins) % 1440) + 1440) % 1440;
    this.isLive.set(false);
    this.minutesOfDay.set(clamped);
  }

  setHour(hour: number, minute = 0): void {
    this.setMinutes(hour * 60 + minute);
  }

  setDayOfWeek(jsDay: number): void {
    this.isLive.set(false);
    this.dayOfWeek.set(((jsDay % 7) + 7) % 7);
  }

  resetToLive(): void {
    this.stopPlay();
    const now = new Date();
    this.minutesOfDay.set(now.getHours() * 60 + now.getMinutes());
    this.dayOfWeek.set(now.getDay());
    this.isLive.set(true);
  }

  togglePlay(): void {
    if (this.isPlaying()) {
      this.stopPlay();
      return;
    }
    this.isLive.set(false);
    this.isPlaying.set(true);
    if (typeof window !== 'undefined') {
      this.ngZone.runOutsideAngular(() => {
        this.playTimer = window.setInterval(() => {
          this.ngZone.run(() => {
            this.minutesOfDay.update((m) => (m + 10) % 1440);
          });
        }, 280);
      });
    }
  }

  stopPlay(): void {
    this.isPlaying.set(false);
    if (this.playTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.playTimer);
      this.playTimer = null;
    }
  }
}
