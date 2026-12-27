import { SeasonId } from './village-seasons';

export type FishingSpotMode = 'open-water' | 'winter-ice';

export interface VillageFishingSpot {
  readonly id: string;
  readonly name: string;
  /** Compact map label so pins never stretch into wide banners on the map. */
  readonly shortLabel: string;
  readonly subtitle: string;
  readonly lat: number;
  readonly lon: number;
  readonly mode: FishingSpotMode;
  readonly seasons: readonly SeasonId[];
  readonly emoji: string;
  readonly accentColor: string;
  readonly depthHint: string;
  readonly description: string;
  readonly fish: readonly string[];
  readonly photoUrl?: string;
  readonly safetyNote?: string;
}

/**
 * Real fishing spots imported from alekseevskaya-fishing (data/maps/alekseevskaya_region.json)
 * plus distinct winter ice-fishing locations for seasonal map switching.
 */
export const ALEX_FISHING_SPOTS: readonly VillageFishingSpot[] = [
  // --- Open-water spots (Весна / Лето / Осень) from alekseevskaya-fishing ---
  {
    id: 'fish-chiganak',
    name: 'Чиганак',
    shortLabel: 'Чиганак',
    subtitle: 'Открытая вода · рядом с жилой застройкой',
    lat: 50.29778,
    lon: 42.172657,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🪷',
    accentColor: '#0284c7',
    depthHint: '1.2–2.0 м · кувшинки и ил',
    description:
      'Уютный Чиганак прямо у жилых домов — самая доступная локация станицы. По краям кувшинок держится линь и карась, по центру стоит плотва, изредка заходит карп.',
    fish: ['Карась', 'Плотва', 'Линь', 'Карп'],
    photoUrl: 'places/fishing/chiganak.jpg',
  },
  {
    id: 'fish-chiganak-oxbow',
    name: 'Старица Чиганак (Затон)',
    shortLabel: 'Затон Чиганак',
    subtitle: 'Открытая вода · глубокий затон 3–4 м',
    lat: 50.297856,
    lon: 42.169352,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🌊',
    accentColor: '#0369a1',
    depthHint: '3.0–4.5 м · свалы и коряжник',
    description:
      'Глубокий затон старицы: 3–4 м почти сразу в двух-трёх метрах от берега. За камышом держатся карп и линь, на свалах много плотвы и есть крупная щука.',
    fish: ['Плотва', 'Щука', 'Карп', 'Линь', 'Карась'],
    photoUrl: 'places/fishing/chiganak_zaton.jpg',
  },
  {
    id: 'fish-ostroluchka-1',
    name: 'Остролучка 1 (Мелководье)',
    shortLabel: 'Остролучка 1',
    subtitle: 'Река Бузулук · песчаная отмель и камыш',
    lat: 50.296086,
    lon: 42.169878,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🏖️',
    accentColor: '#0891b2',
    depthHint: '0.6–1.3 м · течение',
    description:
      'Мелководный участок Бузулука ниже по течению. У камышей до 1.3 м (плотва, краснопёрка, окунь), вдоль дальнего берега на 0.6 м ходят косяки голавля.',
    fish: ['Плотва', 'Краснопёрка', 'Окунь', 'Голавль', 'Щука', 'Пескарь', 'Уклейка'],
    photoUrl: 'places/fishing/ostroluchka_1.jpg',
  },
  {
    id: 'fish-ostroluchka-2',
    name: 'Остролучка 2 (Пристань)',
    shortLabel: 'Остролучка 2',
    subtitle: 'Река Бузулук · ямы до 3 м под обрывом',
    lat: 50.295794,
    lon: 42.165458,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '⚓',
    accentColor: '#0284c7',
    depthHint: '1.5–3.0 м · серия ямок',
    description:
      'Пристань выше по течению Бузулука. Под обрывом ямка 2.2 м с язём и лещом, правее серия ямок до 3 м со щукой, окунем и голавлём.',
    fish: ['Краснопёрка', 'Окунь', 'Голавль', 'Плотва', 'Язь', 'Лещ', 'Щука'],
    photoUrl: 'places/fishing/ostroluchka_2.jpg',
  },
  {
    id: 'fish-tsaplino',
    name: 'Озеро Цаплино (Камыши)',
    shortLabel: 'Цаплино',
    subtitle: 'Восток станицы · тихие утренние выходы',
    lat: 50.2876,
    lon: 42.1948,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🦆',
    accentColor: '#0ea5e9',
    depthHint: '1.4–3.2 м · ил и камыш',
    description:
      'Тихое станичное озеро на восточном краю Алексеевской. Заросли камыша, мягкий ил и утренние выходы карася, линя и засадной щуки.',
    fish: ['Карась', 'Линь', 'Краснопёрка', 'Плотва', 'Карп', 'Щука', 'Окунь'],
    photoUrl: 'places/shop-fishing.svg',
  },
  {
    id: 'fish-buzuluk-bridge',
    name: 'Река Бузулук у моста',
    shortLabel: 'Бузулук · Мост',
    subtitle: 'Мост на Поклоновский · перекат и яма',
    lat: 50.2896,
    lon: 42.1759,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🌉',
    accentColor: '#06b6d4',
    depthHint: '2.0–4.5 м · быстрая струя',
    description:
      'Струя на перекате, песчаные косы, старая ива и коряжник с голавлём, бронзовым лещом и ночным судаком.',
    fish: ['Голавль', 'Язь', 'Пескарь', 'Уклейка', 'Плотва', 'Окунь', 'Лещ', 'Судак', 'Щука'],
    photoUrl: 'places/fishing/buzuluk_summer.jpg',
  },
  {
    id: 'fish-mokhovets',
    name: 'Озеро Моховец (Яма)',
    shortLabel: 'Моховец',
    subtitle: 'Юго-восток · глубокая пойменная старица',
    lat: 50.274,
    lon: 42.221,
    mode: 'open-water',
    seasons: ['spring', 'summer', 'autumn'],
    emoji: '🐚',
    accentColor: '#1d4ed8',
    depthHint: '3.0–6.2 м · ракушечник',
    description:
      'Глубокая пойменная старица к юго-востоку от станицы. Крутые бровки с ракушечником, завалы деревьев и крупные лещи, карпы и судаки.',
    fish: ['Лещ', 'Густера', 'Судак', 'Окунь', 'Карп', 'Язь', 'Щука', 'Плотва'],
    photoUrl: 'places/shop-fishing.svg',
  },

  // --- Winter ice-fishing spots (Зима — отдельные зимние точки) ---
  {
    id: 'fish-winter-tsaplino',
    name: 'Цаплино · Зимние лунки',
    shortLabel: 'Цаплино · Лунки',
    subtitle: 'Подлёдный лов · восточная чаша озера',
    lat: 50.2892,
    lon: 42.1965,
    mode: 'winter-ice',
    seasons: ['winter'],
    emoji: '🧊',
    accentColor: '#38bdf8',
    depthHint: '2.2–3.1 м · спокойный лёд',
    description:
      'Зимой рыба смещается от мелководных камышей в центральную чашу Цаплино. На мормышку и балансир берут окунь и плотва, у бровок ставят жерлицы на щуку.',
    fish: ['Окунь', 'Плотва', 'Щука (жерлицы)'],
    safetyNote: 'Проверяйте толщину льда пешнёй; при оттепели выше −2°C держитесь берега.',
  },
  {
    id: 'fish-winter-chiganak-zaton',
    name: 'Затон Чиганак · Зимняя яма',
    shortLabel: 'Затон Чиганак',
    subtitle: 'Подлёдный лов · без течения',
    lat: 50.2981,
    lon: 42.1704,
    mode: 'winter-ice',
    seasons: ['winter'],
    emoji: '❄️',
    accentColor: '#0ea5e9',
    depthHint: '3.2–4.2 м · тихая вода',
    description:
      'Затон промерзает одним из первых в станице. Зимой на прикормленном мотылём свале стабильно ловится плотва и полосатый окунь.',
    fish: ['Плотва', 'Окунь', 'Щука', 'Густера'],
    safetyNote: 'Безопаснее русла Бузулука, но избегайте мест с родниками у берега.',
  },
  {
    id: 'fish-winter-mokhovets',
    name: 'Моховец · Глубокий лёд',
    shortLabel: 'Моховец · Лёд',
    subtitle: 'Подлёдный лов · зимовальная бровка',
    lat: 50.2756,
    lon: 42.2194,
    mode: 'winter-ice',
    seasons: ['winter'],
    emoji: '🥶',
    accentColor: '#2563eb',
    depthHint: '4.5–6.0 м · ракушечная бровка',
    description:
      'Зимняя точка для ловли подлещика, густеры и судака на блесну в глубокой старице.',
    fish: ['Лещ', 'Густера', 'Судак', 'Окунь'],
    safetyNote: 'Выход на лёд только в устойчивый мороз от −6°C и ниже.',
  },
  {
    id: 'fish-winter-ostroluchka-bay',
    name: 'Заводь у Остролучки · Заберег',
    shortLabel: 'Остролучка · Заводь',
    subtitle: 'Зимняя рыбалка · осторожно: рядом струя!',
    lat: 50.2954,
    lon: 42.1672,
    mode: 'winter-ice',
    seasons: ['winter'],
    emoji: '⚠️',
    accentColor: '#0284c7',
    depthHint: '1.6–2.4 м · край тихой заводи',
    description:
      'Ловят только в тихой заводи у берега, не выходя на основное течение Бузулука. Клюёт крупная речная плотва и окунь.',
    fish: ['Плотва', 'Окунь', 'Елец', 'Голавль'],
    safetyNote: 'На русле Бузулука лёд коварный и тонкий — не переходите границу заводи!',
  },
];

export function getFishingSpotsForSeason(season: SeasonId): readonly VillageFishingSpot[] {
  return ALEX_FISHING_SPOTS.filter((spot) => spot.seasons.includes(season));
}
