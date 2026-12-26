import { VillageLonLat } from './alexeyevskaya-geometry';

export interface MinibusDepartureSlot {
  readonly id: string;
  readonly boardingTime: string;
  readonly departureTime: string;
  readonly title: string;
  readonly note: string;
  readonly isApproximate?: boolean;
}

export interface MinibusStopDef {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly routeNumber: string;
  readonly phonePlaceholder: string;
  readonly boardingTime: string;
  readonly departureTime: string;
  readonly destination: string;
  readonly addr: string;
  readonly lat: number;
  readonly lon: number;
  readonly accentColor: string;
  readonly photoUrl: string;
  readonly departures: readonly MinibusDepartureSlot[];
  readonly checkpoints: readonly { readonly time: string; readonly label: string }[];
  readonly tips: string;
}

export const ALEX_MINIBUS_STOP: MinibusStopDef = {
  id: 'minibus-polyclinic',
  name: 'Маршрутки · Поликлиника',
  shortLabel: 'Маршрутки',
  routeNumber: 'Районные рейсы',
  phonePlaceholder: '+7 (900) 000-00-00 · диспетчер (заглушка)',
  boardingTime: '05:45',
  departureTime: '06:00',
  destination: 'Поликлиника → пер. Васильева → АЗС «Лукойл» → выезд из станицы',
  addr: 'ул. Красногвардейская · у Поликлиники',
  lat: 50.29237,
  lon: 42.1866,
  accentColor: '#0ea5e9',
  photoUrl: 'places/minibus-exit.svg',
  departures: [
    {
      id: 'dep-0600',
      boardingTime: '05:45',
      departureTime: '06:00',
      title: 'Ранний утренний рейс',
      note: 'Подача к 05:45 у Поликлиники, выезд ровно в 06:00',
    },
    {
      id: 'dep-1045',
      boardingTime: '10:35',
      departureTime: '10:45',
      title: 'Утренне-дневной рейс',
      note: 'От Поликлиники через центр и выезд к трассе',
      isApproximate: true,
    },
    {
      id: 'dep-1200',
      boardingTime: '11:50',
      departureTime: '12:00',
      title: 'Полуденный рейс',
      note: 'Отправление около полудня, посадка за 10 мин',
      isApproximate: true,
    },
    {
      id: 'dep-1530',
      boardingTime: '15:20',
      departureTime: '15:30',
      title: 'Послеобеденный рейс',
      note: 'По наполнению и сезону — лучше уточнить по телефону',
      isApproximate: true,
    },
  ],
  checkpoints: [
    { time: '05:45', label: 'Подача и посадка у Поликлиники' },
    { time: '06:00', label: 'Отправление · выезд через Светофор и пер. Васильева' },
    { time: '06:05', label: 'Проезд АЗС «Лукойл» на выезде' },
    { time: '06:08', label: 'Выход на трассу (выезд из станицы)' },
  ],
  tips: 'Первый рейс стабильно подаётся к 05:45 и отходит в 06:00. Для дневных рейсов время ориентировочное — позже заменим на точное расписание и контакты водителей.',
};

/** Real OSM road waypoints from Policlinic → Traffic Light → Vasilyeva Ln → Lukoil Gas Station → Highway Exit. */
export const MINIBUS_EXIT_ROUTE: readonly VillageLonLat[] = [
  [42.1866, 50.29237],   // Поликлиника (старт)
  [42.18688, 50.29325],  // Красногвардейская ул.
  [42.18678, 50.29488],  // Светофор (поворот направо)
  [42.1891, 50.29502],   // пер. Васильева
  [42.19091, 50.29535],  // пер. Васильева
  [42.19286, 50.29663],  // поворот к Северному
  [42.19466, 50.29829],  // выездная улица
  [42.20045, 50.30134],  // начало трассы
  [42.2065, 50.30434],   // подъезд к заправке
  [42.21258, 50.30734],  // АЗС «Лукойл»
  [42.21699, 50.3103],   // разгон на трассу
  [42.22143, 50.31549],  // выезд из станицы
];

export const LUKOIL_CHECKPOINT: { readonly lat: number; readonly lon: number; readonly routeFraction: number } = {
  lat: 50.30734,
  lon: 42.21258,
  routeFraction: 0.72,
};

export type MinibusPhase = 'boarding' | 'departing' | 'lukoil' | 'exiting';

export interface MinibusDepartureState {
  readonly phase: MinibusPhase;
  /** 0..1 progress along MINIBUS_EXIT_ROUTE */
  readonly routeProgress: number;
  readonly lat: number;
  readonly lon: number;
  /** Screen-space direction vector (dxLon, dyLat) in geographic degrees */
  readonly dirLon: number;
  readonly dirLat: number;
  readonly clockLabel: string;
  readonly pillLabel: string;
  readonly statusText: string;
  readonly lukoilFlash: number;
  readonly opacity: number;
  readonly traveledPts: readonly VillageLonLat[];
}

const ROUTE_SEG_LENGTHS: number[] = [];
let ROUTE_TOTAL_LEN = 0;
for (let i = 1; i < MINIBUS_EXIT_ROUTE.length; i++) {
  const [x1, y1] = MINIBUS_EXIT_ROUTE[i - 1];
  const [x2, y2] = MINIBUS_EXIT_ROUTE[i];
  const d = Math.hypot((x2 - x1) * 0.64, y2 - y1);
  ROUTE_SEG_LENGTHS.push(d);
  ROUTE_TOTAL_LEN += d;
}

const CYCLE_DURATION_MS = 20000;
const BOARDING_FRAC = 0.16;
const EXIT_FADE_FRAC = 0.88;

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

/**
 * Computes the smooth animated departure of the 06:00 minibus from Поликлиника toward АЗС «Лукойл» and the highway exit.
 * Replays cleanly from `05:45 → 06:00` whenever `replayStartMs` is updated, and loops smoothly for live preview.
 */
export function computeMinibusDepartureState(
  nowMs: number,
  replayStartMs: number | null = null,
): MinibusDepartureState {
  const elapsed = replayStartMs !== null ? Math.max(0, nowMs - replayStartMs) : nowMs;
  const cycleT = (elapsed % CYCLE_DURATION_MS) / CYCLE_DURATION_MS;

  if (cycleT < BOARDING_FRAC) {
    const bT = cycleT / BOARDING_FRAC;
    const min = Math.floor(45 + bT * 14);
    const clock = `05:${String(min).padStart(2, '0')}`;
    const [lon, lat] = MINIBUS_EXIT_ROUTE[0];
    return {
      phase: 'boarding',
      routeProgress: 0,
      lat,
      lon,
      dirLon: 0,
      dirLat: 1,
      clockLabel: clock,
      pillLabel: `🚐 №105 · ${clock} Посадка`,
      statusText: 'Посадка пассажиров у Поликлиники (выезд в 06:00)',
      lukoilFlash: 0,
      opacity: 1,
      traveledPts: [MINIBUS_EXIT_ROUTE[0]],
    };
  }

  const moveRaw = Math.min(1, (cycleT - BOARDING_FRAC) / (EXIT_FADE_FRAC - BOARDING_FRAC));
  const routeProgress = easeInOutSine(moveRaw);
  const fadeAlpha =
    cycleT > EXIT_FADE_FRAC ? Math.max(0, 1 - (cycleT - EXIT_FADE_FRAC) / (1 - EXIT_FADE_FRAC)) : 1;

  // Walk along the OSM polyline to find exact coordinates, tangent & traveled trail
  const targetDist = routeProgress * ROUTE_TOTAL_LEN;
  let acc = 0;
  let lon = MINIBUS_EXIT_ROUTE[0][0];
  let lat = MINIBUS_EXIT_ROUTE[0][1];
  let dirLon = 0.001;
  let dirLat = 0.001;
  const traveledPts: VillageLonLat[] = [MINIBUS_EXIT_ROUTE[0]];

  for (let i = 0; i < ROUTE_SEG_LENGTHS.length; i++) {
    const segLen = ROUTE_SEG_LENGTHS[i];
    const [x1, y1] = MINIBUS_EXIT_ROUTE[i];
    const [x2, y2] = MINIBUS_EXIT_ROUTE[i + 1];
    if (acc + segLen >= targetDist || i === ROUTE_SEG_LENGTHS.length - 1) {
      const localT = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / segLen)) : 0;
      lon = x1 + (x2 - x1) * localT;
      lat = y1 + (y2 - y1) * localT;
      dirLon = x2 - x1;
      dirLat = y2 - y1;
      traveledPts.push([lon, lat]);
      break;
    }
    traveledPts.push([x2, y2]);
    acc += segLen;
  }

  const minsAfterSix = Math.min(9, Math.floor(routeProgress * 9));
  const clock = `06:0${minsAfterSix}`;
  const distToLukoil = Math.abs(routeProgress - LUKOIL_CHECKPOINT.routeFraction);
  const lukoilFlash = distToLukoil < 0.1 ? 1 - distToLukoil / 0.1 : 0;

  let phase: MinibusPhase = 'departing';
  let pillLabel = `🚐 №105 · ${clock} Выезд`;
  let statusText = '06:00 — выезжает от Поликлиники в сторону заправки';

  if (routeProgress >= 0.84) {
    phase = 'exiting';
    pillLabel = `🚐 №105 · ${clock} На трассу →`;
    statusText = 'Вышла на трассу — выезд из станицы Алексеевской';
  } else if (routeProgress >= 0.62) {
    phase = 'lukoil';
    pillLabel = `🚐 №105 · ${clock} ⛽ АЗС Лукойл`;
    statusText = 'Проезжает мимо АЗС «Лукойл» на выезд из станицы';
  } else if (routeProgress >= 0.24) {
    statusText = 'Движется по пер. Васильева к бензозаправке на выезд';
  }

  return {
    phase,
    routeProgress,
    lat,
    lon,
    dirLon,
    dirLat,
    clockLabel: clock,
    pillLabel,
    statusText,
    lukoilFlash,
    opacity: fadeAlpha,
    traveledPts,
  };
}
