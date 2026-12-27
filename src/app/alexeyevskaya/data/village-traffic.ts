import { sampleGeoPolyline } from '@city-map-core';
import { VillageLonLat } from './alexeyevskaya-geometry';
import { SeasonId } from './village-seasons';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';

export interface AmbientNpcRoute {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly routeLabel: string;
  readonly emoji: string;
  readonly rainEmoji?: string;
  readonly accentColor: string;
  readonly speed: number; // cycles per second along polyline
  readonly phaseOffset: number;
  readonly seasons: readonly SeasonId[];
  readonly skipInStorm?: boolean;
  readonly pts: readonly VillageLonLat[];
}

export interface AmbientNpcPosition {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly routeLabel: string;
  readonly emoji: string;
  readonly statusLine: string;
  readonly accentColor: string;
  readonly lon: number;
  readonly lat: number;
}

/** Deterministic street & park activity paths grounded on real OSM roads of Stanitsa Alexeyevskaya. */
const AMBIENT_NPC_ROUTES: readonly AmbientNpcRoute[] = [
  {
    id: 'npc-runner-loop',
    name: 'Спортсмен (в движении)',
    role: 'Живая пробежка по станице',
    routeLabel: 'Стадион → пер. Калинина → Набережная → пер. Васильева (3.8 км)',
    emoji: '🏃',
    accentColor: '#f97316',
    speed: 0.022,
    phaseOffset: 0.1,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    skipInStorm: true,
    pts: [
      [42.19265, 50.2928],
      [42.19118, 50.29318],
      [42.18697, 50.29211],
      [42.17776, 50.29126],
      [42.17799, 50.29436],
      [42.18678, 50.29488],
      [42.1911, 50.29545],
      [42.19265, 50.2928],
    ],
  },
  {
    id: 'npc-center-walker-1',
    name: 'Станичник на прогулке',
    role: 'Повседневная активность',
    routeLabel: 'Советский пер. → Почта · Ozon → Парк → ул. Ленина',
    emoji: '🚶',
    rainEmoji: '☂️',
    accentColor: '#6366f1',
    speed: 0.014,
    phaseOffset: 0.35,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    pts: [
      [42.18413, 50.29027],
      [42.18527, 50.29039],
      [42.18661, 50.29008],
      [42.18715, 50.29032],
      [42.18697, 50.29211],
      [42.185, 50.29181],
      [42.18413, 50.29027],
    ],
  },
  {
    id: 'npc-center-walker-2',
    name: 'Покупатель в центре',
    role: 'Маршрут по магазинам',
    routeLabel: 'Светофор → Магнит → Сафари · Fix Price → ул. Ленина',
    emoji: '🛍️',
    rainEmoji: '☂️',
    accentColor: '#d97706',
    speed: 0.013,
    phaseOffset: 0.72,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    pts: [
      [42.18678, 50.29488],
      [42.18715, 50.29032],
      [42.18397, 50.28989],
      [42.18422, 50.29186],
      [42.18385, 50.29471],
      [42.18678, 50.29488],
    ],
  },
  {
    id: 'npc-cyclist-river',
    name: 'Велосипедист',
    role: 'Прогулка вдоль р. Бузулук',
    routeLabel: 'Набережная ул. (от Чиганака до моста на Поклоновский)',
    emoji: '🚲',
    accentColor: '#06b6d4',
    speed: 0.025,
    phaseOffset: 0.5,
    seasons: ['spring', 'summer', 'autumn'],
    skipInStorm: true,
    pts: [
      [42.17414, 50.29814],
      [42.17755, 50.29523],
      [42.1785, 50.29304],
      [42.17776, 50.29126],
      [42.17769, 50.28964],
      [42.17803, 50.28851],
      [42.17769, 50.28964],
      [42.17776, 50.29126],
      [42.1785, 50.29304],
      [42.17414, 50.29814],
    ],
  },
  {
    id: 'npc-electrician-van',
    name: 'Машина электрика',
    role: 'Объезд линий ЛЭП и подстанций',
    routeLabel: 'Красногвардейская ул. ↔ пер. Васильева ↔ ТП-1..ТП-3',
    emoji: '🚐',
    accentColor: '#eab308',
    speed: 0.028,
    phaseOffset: 0.2,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    pts: [
      [42.18723, 50.28952],
      [42.18678, 50.29488],
      [42.19091, 50.29535],
      [42.19466, 50.29829],
      [42.19091, 50.29535],
      [42.18678, 50.29488],
      [42.18775, 50.28347],
      [42.18723, 50.28952],
    ],
  },
  {
    id: 'npc-farmer-tractor',
    name: 'Трактор фермера',
    role: 'Сельхозработы в восточной степи',
    routeLabel: 'Поля к востоку от оз. Цаплино',
    emoji: '🚜',
    accentColor: '#ca8a04',
    speed: 0.016,
    phaseOffset: 0.4,
    seasons: ['spring', 'summer', 'autumn'],
    skipInStorm: true,
    pts: [
      [42.202, 50.2815],
      [42.2135, 50.282],
      [42.2135, 50.2875],
      [42.202, 50.287],
      [42.202, 50.2815],
    ],
  },
  {
    id: 'npc-park-dog',
    name: 'Станичный пёс Дружок',
    role: 'Дружелюбный завсегдатай парка',
    routeLabel: 'Центральный парк и площадь у Дома Культуры',
    emoji: '🐕',
    accentColor: '#b45309',
    speed: 0.019,
    phaseOffset: 0.85,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    skipInStorm: true,
    pts: [
      [42.1856, 50.2914],
      [42.1864, 50.2916],
      [42.1866, 50.2908],
      [42.1858, 50.2907],
      [42.1856, 50.2914],
    ],
  },
  {
    id: 'npc-winter-santa-walk',
    name: 'Дед Мороз и Снегурочка',
    role: 'Зимний ивентовый обход',
    routeLabel: 'Вокруг главной ёлки и Дома Культуры',
    emoji: '🎅',
    accentColor: '#ef4444',
    speed: 0.015,
    phaseOffset: 0.15,
    seasons: ['winter'],
    pts: [
      [42.18565, 50.291],
      [42.1858, 50.2917],
      [42.1867, 50.2918],
      [42.1868, 50.2907],
      [42.1859, 50.2906],
      [42.18565, 50.291],
    ],
  },
  {
    id: 'npc-herd-bridge',
    name: 'Гурт №1 · Коровы (к мосту)',
    role: 'Прогон стада к мосту через Бузулук',
    routeLabel: 'Южный конец → Набережная → пойма у моста',
    emoji: '🐄',
    accentColor: '#65a30d',
    speed: 0.011,
    phaseOffset: 0.25,
    seasons: ['spring', 'summer', 'autumn'],
    skipInStorm: true,
    pts: [
      [42.1838, 50.2856],
      [42.1795, 50.2868],
      [42.17803, 50.28851],
      [42.17769, 50.28964],
      [42.17587, 50.28956],
      [42.1732, 50.2882],
      [42.17587, 50.28956],
      [42.17803, 50.28851],
      [42.1838, 50.2856],
    ],
  },
  {
    id: 'npc-herd-dam',
    name: 'Гурт №2 · Коровы (к дамбе)',
    role: 'Прогон по Набережной до дамбы',
    routeLabel: 'Северный конец → вся ул. Набережная → дамба',
    emoji: '🐄',
    accentColor: '#ca8a04',
    speed: 0.01,
    phaseOffset: 0.65,
    seasons: ['spring', 'summer', 'autumn'],
    skipInStorm: true,
    pts: [
      [42.1806, 50.2932],
      [42.1785, 50.29304],
      [42.17755, 50.29523],
      [42.17668, 50.29687],
      [42.17414, 50.29814],
      [42.1718, 50.2994],
      [42.17414, 50.29814],
      [42.17755, 50.29523],
      [42.1806, 50.2932],
    ],
  },
];

function describeNpcStatus(
  r: AmbientNpcRoute,
  season: SeasonId,
  weather: VillageWeatherSnapshot,
): string {
  const isWet = weather.condition === 'rain' || weather.condition === 'drizzle' || weather.condition === 'storm';
  const isWindy = weather.windSpeedKmh >= 22 || weather.condition === 'storm';

  if (r.id === 'npc-electrician-van') {
    return isWindy
      ? '⚡ Усиленный патруль ЛЭП из-за ветра/грозы!'
      : 'Плановый объезд подстанций ТП-1..ТП-3.';
  }
  if (r.id === 'npc-farmer-tractor') {
    return season === 'spring'
      ? '🌱 Весенняя посевная в степных полях'
      : season === 'summer'
        ? '🌾 Летний сенокос и уход за посевами'
        : '🌻 Осенняя уборка урожая подсолнечника';
  }
  if (r.id === 'npc-runner-loop') {
    return season === 'winter'
      ? '❄️ Зимняя пробежка по расчищенному кругу'
      : '🏃 Держит темп ~5:05/км по станице';
  }
  if (r.id === 'npc-winter-santa-walk') {
    return '🎄 Поздравляют станичников у главной ёлки!';
  }
  if (isWet && r.rainEmoji) {
    return '☂️ Идёт под зонтиком по дождливой станице';
  }
  if (season === 'winter') {
    return '❄️ Морозная прогулка по зимним улицам';
  }
  return r.role;
}

/** Computes smooth deterministic NPC positions along real streets for the current frame. */
export function computeAmbientCityTraffic(
  nowMs: number,
  season: SeasonId,
  weather: VillageWeatherSnapshot,
): AmbientNpcPosition[] {
  const sec = nowMs * 0.001;
  const isWet = weather.condition === 'rain' || weather.condition === 'drizzle' || weather.condition === 'storm';
  const isStorm = weather.condition === 'storm';
  const isWindy = weather.windSpeedKmh >= 22 || isStorm;
  const out: AmbientNpcPosition[] = [];

  for (const r of AMBIENT_NPC_ROUTES) {
    if (!r.seasons.includes(season)) continue;
    if (r.skipInStorm && isStorm) continue;
    const speedMult = r.id === 'npc-electrician-van' && isWindy ? 1.65 : 1.0;
    const pt = sampleGeoPolyline(r.pts, sec * r.speed * speedMult + r.phaseOffset);
    out.push({
      id: r.id,
      name: r.name,
      role: r.role,
      routeLabel: r.routeLabel,
      emoji: isWet && r.rainEmoji ? r.rainEmoji : r.emoji,
      statusLine: describeNpcStatus(r, season, weather),
      accentColor: r.accentColor,
      lon: pt.lon,
      lat: pt.lat,
    });
  }
  return out;
}
