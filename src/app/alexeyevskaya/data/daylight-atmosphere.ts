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

export function resolveDaylightAtmosphere(mins: number): DaylightAtmosphere {
  const normalized = ((Math.round(mins) % 1440) + 1440) % 1440;
  // 05:00..07:29 — soft morning dawn
  if (normalized >= 300 && normalized < 450) {
    return {
      phase: 'dawn',
      label: 'Рассвет',
      icon: '🌅',
      veilColor: 'rgba(251, 191, 36, 0.24)',
      veilOpacity: 0.24,
    };
  }
  // 07:30..17:59 — clear daytime (no veil)
  if (normalized >= 450 && normalized < 1080) {
    return {
      phase: 'day',
      label: 'День',
      icon: '☀️',
      veilColor: 'transparent',
      veilOpacity: 0,
    };
  }
  // 18:00..20:29 — gentle warm dusk
  if (normalized >= 1080 && normalized < 1230) {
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
