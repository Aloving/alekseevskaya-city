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
  destination: 'Усть-Бузулук → Поликлиника (05:45) → пер. Васильева → АЗС «Лукойл» → выезд',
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
      note: 'В 05:45 заезжает со стороны Усть-Бузулука, посадка у Поликлиники, выезд ровно в 06:00',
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
    { time: '05:45', label: 'Появляется со стороны Усть-Бузулука · заезд по Красногвардейской' },
    { time: '05:50', label: 'Подача и посадка пассажиров у Поликлиники' },
    { time: '06:00', label: 'Отправление · выезд через Светофор и пер. Васильева' },
    { time: '06:05', label: 'Проезд АЗС «Лукойл» на выезде' },
    { time: '06:08', label: 'Выход на трассу (выезд из станицы)' },
  ],
  tips: 'Первый рейс появляется в 05:45 со стороны Усть-Бузулука, ждёт пассажиров у Поликлиники и отходит в 06:00. Для дневных рейсов время ориентировочное.',
};

/** Approach road from the Ust-Buzuluk side (south) along Krasnogvardeiskaya St to Policlinic (05:45 → 05:50). */
export const MINIBUS_ARRIVAL_ROUTE: readonly VillageLonLat[] = [
  [42.18855, 50.2756],   // Въезд со стороны Усть-Бузулука (юг)
  [42.18832, 50.28012],  // Красногвардейская ул. (южный въезд)
  [42.18775, 50.28347],  // Красногвардейская ул.
  [42.18723, 50.28952],  // Центр · Советский пер.
  [42.18695, 50.29115],  // Подъезд к Поликлинике
  [42.1866, 50.29237],   // Поликлиника (остановка и посадка)
];

/** Real OSM road waypoints from Policlinic → Traffic Light → Vasilyeva Ln → Lukoil Gas Station → Highway Exit (06:00+). */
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

export type MinibusPhase = 'arriving' | 'boarding' | 'departing' | 'lukoil' | 'exiting';

export interface MinibusDepartureState {
  readonly phase: MinibusPhase;
  /** 0..1 progress along current leg (arrival or departure) */
  readonly routeProgress: number;
  readonly lat: number;
  readonly lon: number;
  /** Direction vector (dxLon, dyLat) in geographic degrees */
  readonly dirLon: number;
  readonly dirLat: number;
  readonly clockLabel: string;
  readonly pillLabel: string;
  readonly statusText: string;
  readonly lukoilFlash: number;
  readonly opacity: number;
  readonly traveledPts: readonly VillageLonLat[];
}

function measurePolyline(pts: readonly VillageLonLat[]): { lengths: number[]; total: number } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const d = Math.hypot((x2 - x1) * 0.64, y2 - y1);
    lengths.push(d);
    total += d;
  }
  return { lengths, total };
}

function samplePolyline(
  pts: readonly VillageLonLat[],
  metrics: { lengths: number[]; total: number },
  progress: number,
): { lon: number; lat: number; dirLon: number; dirLat: number; traveledPts: VillageLonLat[] } {
  const clamped = Math.max(0, Math.min(1, progress));
  const targetDist = clamped * metrics.total;
  let acc = 0;
  let lon = pts[0][0];
  let lat = pts[0][1];
  let dirLon = 0.0001;
  let dirLat = 0.001;
  const traveledPts: VillageLonLat[] = [pts[0]];

  for (let i = 0; i < metrics.lengths.length; i++) {
    const segLen = metrics.lengths[i];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    if (acc + segLen >= targetDist || i === metrics.lengths.length - 1) {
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
  return { lon, lat, dirLon, dirLat, traveledPts };
}

const ARRIVAL_METRICS = measurePolyline(MINIBUS_ARRIVAL_ROUTE);
const EXIT_METRICS = measurePolyline(MINIBUS_EXIT_ROUTE);

const CYCLE_DURATION_MS = 26000;
const ARRIVE_END_FRAC = 0.24;     // 05:45 → 05:50: appears from Ust-Buzuluk side & drives to Policlinic
const BOARDING_END_FRAC = 0.44;   // 05:50 → 06:00: waits patiently for boarding at Policlinic
const EXIT_FADE_FRAC = 0.90;      // 06:00 → 06:08: departs toward Lukoil & exits village

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

/**
 * Computes the animated sequence of the morning minibus:
 * 1) 05:45 — appears from the Ust-Buzuluk side (south) and approaches Policlinic.
 * 2) 05:50–05:59 — stops and waits at Policlinic for boarding (no instant departure!).
 * 3) 06:00–06:08 — departs through Traffic Light & Vasilyeva Ln past Lukoil to the highway exit.
 */
export function computeMinibusDepartureState(
  nowMs: number,
  replayStartMs: number | null = null,
): MinibusDepartureState {
  const elapsed = replayStartMs !== null ? Math.max(0, nowMs - replayStartMs) : nowMs;
  const cycleT = (elapsed % CYCLE_DURATION_MS) / CYCLE_DURATION_MS;

  // Phase 1: Arriving from Ust-Buzuluk (05:45 → 05:50)
  if (cycleT < ARRIVE_END_FRAC) {
    const rawT = cycleT / ARRIVE_END_FRAC;
    const progress = easeInOutSine(rawT);
    const fadeIn = Math.min(1, rawT * 4.5);
    const sample = samplePolyline(MINIBUS_ARRIVAL_ROUTE, ARRIVAL_METRICS, progress);
    const min = Math.min(49, Math.floor(45 + rawT * 5));
    const clock = `05:${String(min).padStart(2, '0')}`;
    return {
      phase: 'arriving',
      routeProgress: progress,
      lat: sample.lat,
      lon: sample.lon,
      dirLon: sample.dirLon,
      dirLat: sample.dirLat,
      clockLabel: clock,
      pillLabel: `🚐 ${clock} · Из Усть-Бузулука`,
      statusText: '05:45 — заезжает в станицу со стороны Усть-Бузулука к Поликлинике',
      lukoilFlash: 0,
      opacity: fadeIn,
      traveledPts: sample.traveledPts,
    };
  }

  // Phase 2: Boarding stop at Policlinic (05:50 → 05:59)
  if (cycleT < BOARDING_END_FRAC) {
    const bT = (cycleT - ARRIVE_END_FRAC) / (BOARDING_END_FRAC - ARRIVE_END_FRAC);
    const min = Math.min(59, Math.floor(50 + bT * 10));
    const clock = `05:${String(min).padStart(2, '0')}`;
    const [lon, lat] = MINIBUS_EXIT_ROUTE[0];
    return {
      phase: 'boarding',
      routeProgress: 0,
      lat,
      lon,
      dirLon: 0.0002,
      dirLat: 0.001,
      clockLabel: clock,
      pillLabel: `🚐 ${clock} · Посадка`,
      statusText: 'Посадка пассажиров у Поликлиники (отправление ровно в 06:00)',
      lukoilFlash: 0,
      opacity: 1,
      traveledPts: [MINIBUS_EXIT_ROUTE[0]],
    };
  }

  // Phase 3: Departing 06:00 → Lukoil → Highway Exit
  const moveRaw = Math.min(1, (cycleT - BOARDING_END_FRAC) / (EXIT_FADE_FRAC - BOARDING_END_FRAC));
  const routeProgress = easeInOutSine(moveRaw);
  const fadeAlpha =
    cycleT > EXIT_FADE_FRAC ? Math.max(0, 1 - (cycleT - EXIT_FADE_FRAC) / (1 - EXIT_FADE_FRAC)) : 1;

  const sample = samplePolyline(MINIBUS_EXIT_ROUTE, EXIT_METRICS, routeProgress);
  const minsAfterSix = Math.min(8, Math.floor(routeProgress * 9));
  const clock = `06:0${minsAfterSix}`;
  const distToLukoil = Math.abs(routeProgress - LUKOIL_CHECKPOINT.routeFraction);
  const lukoilFlash = distToLukoil < 0.1 ? 1 - distToLukoil / 0.1 : 0;

  let phase: MinibusPhase = 'departing';
  let pillLabel = `🚐 ${clock} · Выезд`;
  let statusText = '06:00 — выезжает от Поликлиники в сторону заправки';

  if (routeProgress >= 0.84) {
    phase = 'exiting';
    pillLabel = `🚐 ${clock} · На трассу →`;
    statusText = 'Вышла на трассу — выезд из станицы Алексеевской';
  } else if (routeProgress >= 0.62) {
    phase = 'lukoil';
    pillLabel = `🚐 ${clock} · ⛽ АЗС Лукойл`;
    statusText = 'Проезжает мимо АЗС «Лукойл» на выезд из станицы';
  } else if (routeProgress >= 0.24) {
    statusText = 'Движется по пер. Васильева к бензозаправке на выезд';
  }

  return {
    phase,
    routeProgress,
    lat: sample.lat,
    lon: sample.lon,
    dirLon: sample.dirLon,
    dirLat: sample.dirLat,
    clockLabel: clock,
    pillLabel,
    statusText,
    lukoilFlash,
    opacity: fadeAlpha,
    traveledPts: sample.traveledPts,
  };
}
