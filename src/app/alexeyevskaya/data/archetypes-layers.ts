import { VillageLonLat } from './alexeyevskaya-geometry';
import { HarvestWindowStatus, MediaGalleryItem } from './archetype-threads.types';
import { SeasonId } from './village-seasons';

export type InfluenceLayerId =
  | 'shops'
  | 'minibus'
  | 'tech-repair'
  | 'running'
  | 'power-grid'
  | 'fishing'
  | 'mushrooms'
  | 'herbs'
  | 'gardens'
  | 'farming'
  | 'events';

export interface InfluenceLayerDef {
  readonly id: InfluenceLayerId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly archetypeId?: string;
  readonly activeByDefault: boolean;
}

export const CITY_INFLUENCE_LAYERS: readonly InfluenceLayerDef[] = [
  { id: 'events', label: 'Сезонные события', shortLabel: 'События', icon: '🎉', accentColor: '#ec4899', activeByDefault: true },
  { id: 'shops', label: 'Магазины и часы', shortLabel: 'Магазины', icon: '🏪', accentColor: '#d97706', activeByDefault: true },
  { id: 'minibus', label: 'Маршрутки и рейсы', shortLabel: 'Маршрутки', icon: '🚐', accentColor: '#0ea5e9', activeByDefault: true },
  { id: 'tech-repair', label: 'Компьютеры и Ремонт', shortLabel: 'ПК и Ремонт', icon: '💻', accentColor: '#6366f1', archetypeId: 'tech-master', activeByDefault: false },
  { id: 'running', label: 'Спорт и маршруты', shortLabel: 'Спорт', icon: '🏃', accentColor: '#f97316', archetypeId: 'runner', activeByDefault: false },
  { id: 'fishing', label: 'Рыбалка', shortLabel: 'Рыбалка', icon: '🎣', accentColor: '#0284c7', archetypeId: 'fisher', activeByDefault: true },
  { id: 'power-grid', label: 'Электрики и РЭС', shortLabel: 'Электрики', icon: '⚡', accentColor: '#eab308', archetypeId: 'electrician', activeByDefault: false },
  { id: 'mushrooms', label: 'Грибной лес', shortLabel: 'Грибы', icon: '🍄', accentColor: '#15803d', archetypeId: 'mushroomer', activeByDefault: false },
  { id: 'herbs', label: 'Точки трав и чая', shortLabel: 'Травы', icon: '🌿', accentColor: '#10b981', archetypeId: 'herbalist', activeByDefault: false },
  { id: 'gardens', label: 'Огороды', shortLabel: 'Огороды', icon: '🌱', accentColor: '#65a30d', archetypeId: 'gardener', activeByDefault: false },
  { id: 'farming', label: 'Поля фермера', shortLabel: 'Поля', icon: '🚜', accentColor: '#ca8a04', archetypeId: 'farmer', activeByDefault: false },
];

export interface PowerLineDef {
  readonly id: string;
  readonly name: string;
  readonly voltageKv: number;
  readonly pts: readonly VillageLonLat[];
}

export interface PowerNodeDef {
  readonly id: string;
  readonly name: string;
  readonly lat: number;
  readonly lon: number;
  readonly sector: string;
  readonly note: string;
}

export interface HerbSpotDef {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly herb: string;
  readonly emoji: string;
  readonly lat: number;
  readonly lon: number;
  readonly seasons: readonly SeasonId[];
  /** Calendar months (1..12) when the harvest window is open. */
  readonly months: readonly number[];
  readonly windowShort: string;
  readonly accentColor: string;
  readonly description: string;
  readonly harvestWindow: string;
  readonly tips: string;
  readonly gallery: readonly MediaGalleryItem[];
}

export const MONTH_SHORT_RU = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'] as const;
const MONTH_PREP_RU = [
  'январе', 'феврале', 'марте', 'апреле', 'мае', 'июне',
  'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре',
] as const;

const SEASON_REPRESENTATIVE_MONTH: Record<SeasonId, number> = {
  winter: 1,
  spring: 5,
  summer: 7,
  autumn: 9,
};

export function evaluateHarvestWindow(months: readonly number[], season: SeasonId): HarvestWindowStatus {
  const curMonth = SEASON_REPRESENTATIVE_MONTH[season];
  if (months.includes(curMonth)) {
    return {
      isOpenNow: true,
      badge: '🟢 Окно открыто',
      detail: 'Сейчас идёт оптимальное окно сбора в сухую погоду',
      accentColor: '#10b981',
    };
  }
  const sorted = [...months].sort((a, b) => a - b);
  const nextMonth = sorted.find((m) => m > curMonth) ?? sorted[0] ?? 6;
  const label = MONTH_PREP_RU[(nextMonth - 1 + 12) % 12];
  return {
    isOpenNow: false,
    badge: `⏳ Откроется в ${label}`,
    detail: `Ближайшее окно сбора откроется в ${label}`,
    accentColor: '#f59e0b',
  };
}

export interface RunningRouteDef {
  readonly id: string;
  readonly layer: 'running' | 'tech-repair';
  readonly name: string;
  readonly badgeText: string;
  readonly distanceKm: number;
  readonly surface: string;
  readonly accentColor: string;
  readonly seasons: readonly SeasonId[];
  readonly pts: readonly VillageLonLat[];
}

/** Extra thematic points shown when a specialized theme/archetype layer is active (e.g. Computers & Repair, Sport). */
export interface ThematicSpotDef {
  readonly id: string;
  readonly layer: 'tech-repair' | 'running';
  readonly title: string;
  readonly shortLabel: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly seasons: readonly SeasonId[];
  readonly hoursText: string;
  readonly description: string;
  readonly photoUrl: string;
  readonly services: readonly string[];
  readonly tips: string;
}

export interface InfluenceAreaDef {
  readonly id: string;
  readonly layer: 'mushrooms' | 'gardens' | 'farming';
  readonly name: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly center: { readonly lat: number; readonly lon: number };
  readonly ring: readonly VillageLonLat[];
  readonly description: string;
  readonly seasons: readonly SeasonId[];
}

export interface LocalElectricianContact {
  readonly id: string;
  readonly name: string;
  readonly specialty: string;
  readonly phone: string;
  readonly hours: string;
}

export interface ElectricityServiceDirectory {
  readonly officeName: string;
  readonly officeAddress: string;
  readonly officeHours: string;
  readonly officePhone: string;
  readonly emergencyPhone: string;
  readonly lat: number;
  readonly lon: number;
  readonly note: string;
  readonly localElectricians: readonly LocalElectricianContact[];
}

/** Practical local electricity directory: main RES building, hours, dispatch & local electricians. */
export const ELECTRICITY_SERVICE_INFO: ElectricityServiceDirectory = {
  officeName: 'Алексеевский РЭС · Главное здание',
  officeAddress: 'ст. Алексеевская, ул. Красногвардейская (ориентир)',
  officeHours: 'Пн–Пт 08:00–17:00 · обед 12:00–13:00 · Сб–Вс вых.',
  officePhone: '8 (84446) 3-XX-XX · абонотдел (уточняется)',
  emergencyPhone: '8 (84446) 3-XX-XX / 112 · диспетчерская 24/7',
  lat: 50.29065,
  lon: 42.18725,
  note: 'Вместо схемы ЛЭП здесь собраны контакты: главное здание РЭС, время приёма, диспетчерская и местные мастера. Номера можно заменить на актуальные контакты станичников.',
  localElectricians: [
    {
      id: 'el-master-1',
      name: 'Местный электрик · Частные дома',
      specialty: 'Проводка, щитки, розетки, замена автоматов',
      phone: '+7 (900) 000-01-XX (заглушка)',
      hours: '08:00–20:00',
    },
    {
      id: 'el-master-2',
      name: 'Мастер по подключению 220/380 В',
      specialty: 'Счётчики, ввод в дом, стабилизаторы, заземление',
      phone: '+7 (900) 000-02-XX (заглушка)',
      hours: '09:00–19:00',
    },
    {
      id: 'el-edds',
      name: 'Аварийная служба / ЕДДС района',
      specialty: 'Обрывы, отключения света по улице, шторм',
      phone: '112 · круглосуточно',
      hours: '24/7',
    },
  ],
};

/** Highlighted market area for the weekly Friday bazaar right beside Детский сад «Сказка». */
export const FRIDAY_BAZAAR_ZONE = {
  id: 'zone-friday-bazaar',
  name: 'Пятничный базар · у д/с «Сказка»',
  shortLabel: 'Пт · Базар',
  accentColor: '#f59e0b',
  center: { lat: 50.29185, lon: 42.18908 },
  ring: [
    [42.18874, 50.29154],
    [42.18934, 50.29154],
    [42.18934, 50.29218],
    [42.18874, 50.29218],
    [42.18874, 50.29154],
  ] as readonly VillageLonLat[],
} as const;

export interface SeasonalEventDef {
  readonly id: string;
  readonly season: SeasonId | 'all';
  readonly kind: 'npc' | 'object' | 'beach' | 'weekly';
  readonly title: string;
  readonly shortLabel?: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly description: string;
  readonly scheduleBadge: string;
  readonly photoUrl: string;
}

/** Dedicated extra points for Computers & Repair (💻) and Sport (🏃) complementing shared village shops. */
export const ALEX_THEMATIC_SPOTS: readonly ThematicSpotDef[] = [
  // 💻 Компьютеры и Ремонт
  {
    id: 'tech-print-library',
    layer: 'tech-repair',
    title: 'Печать, скан и Wi-Fi · Библиотека',
    shortLabel: 'Печать · Wi-Fi',
    subtitle: 'ул. Ленина, 43 · ЗАГС и Библиотека',
    emoji: '🖨️',
    accentColor: '#6366f1',
    lat: 50.29177,
    lon: 42.18462,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    hoursText: 'Пн–Пт 09:00–17:30 · Сб 09:00–14:00',
    description: 'Точка с общественным компьютером, интернетом и распечаткой/сканированием документов в центре станицы.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Распечатка А4', 'Сканирование', 'Гостевой Wi-Fi', 'Помощь с Госуслугами'],
    tips: 'Удобно, если нужно срочно распечатать билет, справку или отсканировать документы.',
  },
  {
    id: 'tech-telecom-hub',
    layer: 'tech-repair',
    title: 'Узел связи и интернета',
    shortLabel: 'Связь · Центр',
    subtitle: 'ул. Ленина, 39 · Административный квартал',
    emoji: '📡',
    accentColor: '#4f46e5',
    lat: 50.29128,
    lon: 42.1852,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    hoursText: 'Круглосуточная зона уверенного 4G/LTE',
    description: 'Центральный сектор с лучшим приёмом сотовой связи 4G и точкой подключения оптоволоконного интернета.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Стабильный 4G/LTE', 'Оптика и роутеры', 'Ориентир по связи'],
    tips: 'Если нужно провести видеозвонок или загрузить крупный файл — в этом квартале самый стабильный сигнал.',
  },
  {
    id: 'tech-pc-workshop',
    layer: 'tech-repair',
    title: 'Точка диагностики ПК и ноутбуков',
    shortLabel: 'Сервис ПК',
    subtitle: 'пер. Калинина · рядом с «Матрицей»',
    emoji: '🖥️',
    accentColor: '#4338ca',
    lat: 50.29215,
    lon: 42.18375,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    hoursText: 'Пн–Пт 09:00–18:00 · Сб по записи',
    description: 'Чистка систем охлаждения, замена термопасты, переустановка ОС, подбор SSD/ОЗУ и восстановление данных.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Чистка и термопаста', 'Установка SSD / ОС', 'Подбор комплектующих Ozon'],
    tips: 'Сначала сделайте диагностику здесь, а редкие комплектующие удобно заказать в ПВЗ Ozon в 3 минутах ходьбы.',
  },

  // 🏃 Спорт (Спортсмен)
  {
    id: 'sport-workout',
    layer: 'running',
    title: 'Воркаут и турники у стадиона',
    shortLabel: 'Воркаут · Турники',
    subtitle: 'Коммунальная ул. · Станичный стадион',
    emoji: '💪',
    accentColor: '#f97316',
    lat: 50.29292,
    lon: 42.19245,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    hoursText: 'Открыто 24/7 · свободный вход',
    description: 'Уличная площадка с турниками, брусьями и зоной разминки перед бегом по кругу.',
    photoUrl: 'places/sport-stadium.svg',
    services: ['Турники и брусья', 'Беговая дорожка', 'Разминка и ОФП'],
    tips: 'Лучшее время летом — до 08:30 утра или после 18:30, когда спадает жара.',
  },
  {
    id: 'sport-school-court',
    layer: 'running',
    title: 'Спортплощадка Алексеевской СОШ',
    shortLabel: 'Площадка СОШ',
    subtitle: 'ул. Ленина, 44А',
    emoji: '🏀',
    accentColor: '#ea580c',
    lat: 50.29295,
    lon: 42.18285,
    seasons: ['spring', 'summer', 'autumn'],
    hoursText: 'После уроков 16:00–20:30 · Выходные',
    description: 'Школьная площадка для баскетбола, волейбола и интервальных тренировок.',
    photoUrl: 'places/sport-stadium.svg',
    services: ['Баскетбол / волейбол', 'Короткие спринты', 'Ровное покрытие'],
    tips: 'Удобная точка старта, если живёте ближе к Набережной и центру.',
  },
  {
    id: 'sport-park-warmup',
    layer: 'running',
    title: 'Тенистая аллея и разминка в парке',
    shortLabel: 'Аллея парка',
    subtitle: 'Центральный парк · ул. Ленина',
    emoji: '🌳',
    accentColor: '#fb923c',
    lat: 50.2914,
    lon: 42.18625,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    hoursText: 'Открыто 24/7 · вечернее освещение',
    description: 'Тень деревьев в летний зной, лавочки для растяжки и освещённые дорожки для вечерней ходьбы.',
    photoUrl: 'places/sport-stadium.svg',
    services: ['Тень летом', 'Освещение вечером', 'Растяжка и заминка'],
    tips: 'Рядом «Магнит» и «Пятёрочка» — удобно взять воду до или после тренировки.',
  },
];

/** Electrician power lines running along real OSM streets of Stanitsa Alexeyevskaya. */
export const ELECTRICIAN_POWER_LINES: readonly PowerLineDef[] = [
  {
    id: 'line-krasnogvardeiskaya',
    name: 'Линия ЛЭП · Красногвардейская (10 кВ)',
    voltageKv: 10,
    pts: [
      [42.18832, 50.28012],
      [42.18775, 50.28347],
      [42.18723, 50.28952],
      [42.18715, 50.29032],
      [42.18678, 50.29488],
      [42.18657, 50.2966],
      [42.18678, 50.29991],
      [42.18871, 50.30214],
    ],
  },
  {
    id: 'line-sovetsky',
    name: 'Фидер · Советский пер. — Центр (0.4 кВ)',
    voltageKv: 0.4,
    pts: [
      [42.17769, 50.28964],
      [42.18413, 50.29027],
      [42.18715, 50.29032],
      [42.19219, 50.29065],
    ],
  },
  {
    id: 'line-vasilieva',
    name: 'Фидер · пер. Васильева — Посёлок Северный',
    voltageKv: 10,
    pts: [
      [42.17799, 50.29436],
      [42.18678, 50.29488],
      [42.19091, 50.29535],
      [42.19466, 50.29829],
      [42.20045, 50.30134],
    ],
  },
  {
    id: 'line-lenina',
    name: 'Линия · ул. Ленина — СОШ и ДК',
    voltageKv: 0.4,
    pts: [
      [42.18475, 50.2851],
      [42.18433, 50.29009],
      [42.18422, 50.29186],
      [42.18385, 50.29471],
      [42.18348, 50.29978],
    ],
  },
];

export const ELECTRICIAN_POWER_NODES: readonly PowerNodeDef[] = [
  { id: 'tp-center', name: 'ТП-1 «Центральная»', lat: 50.2906, lon: 42.1872, sector: 'Центр и Советский пер.', note: 'Питает магазины, ДК, почту и администрацию.' },
  { id: 'tp-hospital', name: 'ТП-2 «ЦРБ и Светофор»', lat: 50.2947, lon: 42.1869, sector: 'ЦРБ, аптека, перекрёсток', note: 'Резервный ввод для больницы и светофора.' },
  { id: 'tp-severny', name: 'ТП-3 «Северный»', lat: 50.3004, lon: 42.1955, sector: 'Микрорайон Северный', note: 'Обслуживает ул. Строителей, Лесную и северный сектор.' },
  { id: 'tp-naberezhnaya', name: 'ТП-4 «Набережная»', lat: 50.2912, lon: 42.1782, sector: 'Набережная и мост', note: 'Чувствительна к сильным западным порывам ветра с Бузулука.' },
];

/** Herbalist foraging points (Травник) with multi-photo galleries & harvest windows. */
export const ALEX_HERB_SPOTS: readonly HerbSpotDef[] = [
  {
    id: 'herb-thyme',
    name: 'Степной склон · Чёбр (чабрец)',
    shortLabel: 'Чёбр',
    herb: 'Чёбр (степной чабрец)',
    emoji: '🌿',
    lat: 50.2862,
    lon: 42.2018,
    seasons: ['spring', 'summer'],
    months: [5, 6, 7],
    windowShort: 'Май–Июль',
    accentColor: '#059669',
    description: 'Прогреваемый южный склон в степи за станицей, где ковром цветёт душистый местный чёбр (чабрец) для ароматного чая.',
    harvestWindow: 'Конец мая – июль (в разгар цветения)',
    tips: 'Срезайте ножницами только верхние цветущие веточки, не вырывая с корнем — куст восстановится к следующему сезону.',
    gallery: [
      { id: 'g-thyme-1', url: 'places/herb-thyme.svg', caption: 'Ковёр цветущего чёбра на степном склоне', credit: 'Травник станицы', season: 'summer' },
      { id: 'g-thyme-2', url: 'places/nature-event.svg', caption: 'Утренний выход на склон за станицей', credit: 'Архив станичников', season: 'spring' },
    ],
  },
  {
    id: 'herb-ivanchai',
    name: 'Поляна Иван-чая у бора',
    shortLabel: 'Иван-чай',
    herb: 'Иван-чай (кипрей узколистный)',
    emoji: '🌸',
    lat: 50.2814,
    lon: 42.1842,
    seasons: ['summer', 'autumn'],
    months: [6, 7, 8],
    windowShort: 'Июнь–Авг',
    accentColor: '#db2777',
    description: 'Солнечная опушка на краю соснового бора — главное место сбора кипрея для домашнего ферментированного чая.',
    harvestWindow: 'Июнь – август (до появления пуха)',
    tips: 'Берите листья со средней части стебля с 8 до 11 утра, пока солнце не высушило эфирные масла, и ферментируйте в тот же день.',
    gallery: [
      { id: 'g-ivan-1', url: 'places/herb-ivanchai.svg', caption: 'Цветущий Иван-чай на южной опушке бора', credit: 'Денис · Травник', season: 'summer' },
      { id: 'g-ivan-2', url: 'places/forest-mushrooms.svg', caption: 'Сосновый бор рядом с поляной кипрея', credit: 'Станичный альбом', season: 'summer' },
    ],
  },
  {
    id: 'herb-sage',
    name: 'Солнечное взгорье · Шалфей',
    shortLabel: 'Шалфей',
    herb: 'Шалфей степной и луговой',
    emoji: '🪻',
    lat: 50.2874,
    lon: 42.1786,
    seasons: ['spring', 'summer'],
    months: [5, 6, 7],
    windowShort: 'Май–Июль',
    accentColor: '#7c3aed',
    description: 'Сухой солнечный берег над поймой Бузулука с фиолетовыми свечками ароматного шалфея.',
    harvestWindow: 'Конец мая – июль (период бутонизации и цветения)',
    tips: 'Сушите шалфей в тени под навесом при хорошей тяге воздуха — на открытом солнце он быстро теряет эфирный аромат.',
    gallery: [
      { id: 'g-sage-1', url: 'places/herb-sage.svg', caption: 'Цветущий шалфей над поймой Бузулука', credit: 'Ольга · Набережная', season: 'summer' },
      { id: 'g-sage-2', url: 'places/herb-thyme.svg', caption: 'Солнечные сухие склоны для сбора трав', credit: 'Травник станицы', season: 'spring' },
    ],
  },
  {
    id: 'herb-chamomile',
    name: 'Ромашковый луг у Бузулука',
    shortLabel: 'Ромашка',
    herb: 'Ромашка и мята пойменная',
    emoji: '🌼',
    lat: 50.2932,
    lon: 42.1744,
    seasons: ['spring', 'summer'],
    months: [5, 6, 7, 8],
    windowShort: 'Май–Авг',
    accentColor: '#16a34a',
    description: 'Пойменный луг вдоль берега Бузулука — после схода весенней воды здесь цветут ромашка и душистая дикая мята.',
    harvestWindow: 'Май – август',
    tips: 'Идеальное дополнение к вечернему сбору с Иван-чаем: достаточно одной щепотки сушёной мяты на заварник.',
    gallery: [
      { id: 'g-cham-1', url: 'places/herb-sage.svg', caption: 'Пойма Бузулука в период цветения луговых трав', credit: 'Станичный альбом', season: 'spring' },
      { id: 'g-cham-2', url: 'places/shop-fishing.svg', caption: 'Берег реки рядом с ромашковым лугом', credit: 'Станица Алексеевская', season: 'summer' },
    ],
  },
  {
    id: 'herb-rosehip',
    name: 'Шиповник и боярышник у Цаплино',
    shortLabel: 'Шиповник',
    herb: 'Шиповник, боярышник, зверобой',
    emoji: '🍒',
    lat: 50.2846,
    lon: 42.1922,
    seasons: ['summer', 'autumn'],
    months: [7, 9, 10],
    windowShort: 'Июль · Сен–Окт',
    accentColor: '#dc2626',
    description: 'Кустарники вдоль тропы к озеру Цаплино — летом собирают зверобой, а осенью витаминные ягоды шиповника.',
    harvestWindow: 'Июль (зверобой) · Сентябрь–октябрь (ягоды)',
    tips: 'Собирайте плоды шиповника до первых сильных заморозков, пока они ярко-алые и упругие — в них максимум витамина C.',
    gallery: [
      { id: 'g-rose-1', url: 'places/nature-event.svg', caption: 'Тропа к озеру Цаплино в осенних красках', credit: 'Виктор · Северный', season: 'autumn' },
      { id: 'g-rose-2', url: 'places/forest-mushrooms.svg', caption: 'Лесная опушка со зверобоем и шиповником', credit: 'Травник станицы', season: 'summer' },
    ],
  },
];

/** Runner jogging routes + Tech & Repair shopping/service walking loop. */
export const ALEX_RUNNING_ROUTES: readonly RunningRouteDef[] = [
  {
    id: 'run-center-loop',
    layer: 'running',
    name: 'Круг Стадион → Центр → Набережная',
    badgeText: '🏃 3.8 км',
    distanceKm: 3.8,
    surface: 'Асфальт и набережная',
    accentColor: '#f97316',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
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
    id: 'run-severny',
    layer: 'running',
    name: 'Утренний круг · Посёлок Северный',
    badgeText: '🏃 2.4 км',
    distanceKm: 2.4,
    surface: 'Тихие жилые улицы',
    accentColor: '#fb923c',
    seasons: ['spring', 'summer', 'autumn'],
    pts: [
      [42.18678, 50.29991],
      [42.18871, 50.30106],
      [42.19378, 50.30209],
      [42.19688, 50.30215],
      [42.19466, 50.29829],
      [42.19091, 50.29535],
      [42.18678, 50.29488],
      [42.18678, 50.29991],
    ],
  },
  {
    id: 'run-pine-trail',
    layer: 'running',
    name: 'Сосновая трейл-тропа к Усть-Бузулуку',
    badgeText: '🏃 4.6 км',
    distanceKm: 4.6,
    surface: 'Грунт и хвоя',
    accentColor: '#ea580c',
    seasons: ['spring', 'summer', 'autumn'],
    pts: [
      [42.18723, 50.28952],
      [42.18775, 50.28347],
      [42.1858, 50.2825],
      [42.182, 50.2815],
      [42.1806, 50.2853],
      [42.18475, 50.2851],
      [42.18723, 50.28952],
    ],
  },
  {
    id: 'route-tech-center',
    layer: 'tech-repair',
    name: 'Маршрут «ПК, ремонт и запчасти» (пешком ~9 мин)',
    badgeText: '💻 Тех-круг 0.8 км',
    distanceKm: 0.8,
    surface: 'Матрица → Домотехника → Почта/Ozon → Ремонт тел.',
    accentColor: '#6366f1',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    pts: [
      [42.18339, 50.29199], // Матрица ПК
      [42.18462, 50.29177], // Библиотека / Печать
      [42.185, 50.29181],   // Домотехника
      [42.18697, 50.29211],
      [42.18715, 50.29032],
      [42.18698, 50.28983], // Ремонт телефонов
      [42.18661, 50.29008], // Почта · Ozon
      [42.18339, 50.29199],
    ],
  },
];

/** Influence areas for Mushroomer, Gardener, and Farmer. */
export const ALEX_INFLUENCE_AREAS: readonly InfluenceAreaDef[] = [
  {
    id: 'area-mushrooms-south',
    layer: 'mushrooms',
    name: 'Сосновый грибной бор',
    subtitle: 'Маслята, белые и рыжики',
    emoji: '🍄',
    accentColor: '#15803d',
    center: { lat: 50.2819, lon: 42.183 },
    ring: [
      [42.1775, 50.2775], [42.1864, 50.2778], [42.1862, 50.2848],
      [42.1782, 50.2846], [42.1775, 50.2775],
    ],
    description: 'Главный хвойный бор у южного выезда — через 2–3 дня после тёплого дождя здесь собирают маслята и рыжики.',
    seasons: ['spring', 'summer', 'autumn'],
  },
  {
    id: 'area-mushrooms-east',
    layer: 'mushrooms',
    name: 'Восточный бор (за Цаплино)',
    subtitle: 'Подосиновики и подберёзовики',
    emoji: '🌲',
    accentColor: '#166534',
    center: { lat: 50.2962, lon: 42.2075 },
    ring: [
      [42.2022, 50.2912], [42.2148, 50.2915], [42.2165, 50.3008],
      [42.2032, 50.3012], [42.2022, 50.2912],
    ],
    description: 'Тихий смешанный лес к востоку от станицы: опята и подберёзовики по осенней прохладе.',
    seasons: ['summer', 'autumn'],
  },
  {
    id: 'area-gardens-center',
    layer: 'gardens',
    name: 'Приусадебные огороды станицы',
    subtitle: 'Перец · Помидоры · Огурцы · Зелень',
    emoji: '🌱',
    accentColor: '#65a30d',
    center: { lat: 50.2878, lon: 42.1842 },
    ring: [
      [42.1795, 50.2852], [42.1905, 50.2856], [42.1902, 50.2896],
      [42.1794, 50.2894], [42.1795, 50.2852],
    ],
    description: 'Частные дворы и теплицы по переулкам Гулина, Колхозному и Пионерскому — центр огородного сезона.',
    seasons: ['spring', 'summer', 'autumn'],
  },
  {
    id: 'area-gardens-severny',
    layer: 'gardens',
    name: 'Сады и теплицы · Северный',
    subtitle: 'Яблони, вишня и ранняя рассада',
    emoji: '🍅',
    accentColor: '#84cc16',
    center: { lat: 50.301, lon: 42.192 },
    ring: [
      [42.1882, 50.2988], [42.1984, 50.299], [42.1986, 50.3036],
      [42.1885, 50.3034], [42.1882, 50.2988],
    ],
    description: 'Просторные участки в посёлке Северном с теплицами для перца, томатов и огурцов.',
    seasons: ['spring', 'summer', 'autumn'],
  },
  {
    id: 'area-farm-steppe',
    layer: 'farming',
    name: 'Фермерские поля · Восточная степь',
    subtitle: 'Пшеница, подсолнечник и бахча',
    emoji: '🚜',
    accentColor: '#ca8a04',
    center: { lat: 50.2845, lon: 42.2085 },
    ring: [
      [42.2008, 50.2785], [42.2165, 50.2792], [42.217, 50.2895],
      [42.2012, 50.289], [42.2008, 50.2785],
    ],
    description: 'Степные сельхозугодья: весной — посевная, летом — уход и сенокос, осенью — уборка подсолнечника и зерновых.',
    seasons: ['spring', 'summer', 'autumn'],
  },
];

/** Temporary seasonal + recurring weekly event NPCs & objects (Friday Bazaar, Santa, Beaches, Fairs). */
export const ALEX_SEASONAL_EVENTS: readonly SeasonalEventDef[] = [
  {
    id: 'event-weekly-friday-bazaar',
    season: 'all',
    kind: 'weekly',
    title: 'Пятница — базар у д/с «Сказка»',
    shortLabel: 'Пт · Базар',
    subtitle: 'Повторяющееся событие · рядом с д/с «Сказка»',
    emoji: '🧺',
    accentColor: '#f59e0b',
    lat: 50.29185,
    lon: 42.18908,
    description: 'Местный станичный базар каждую пятницу рядом с детским садом «Сказка»: свежие домашние продукты, мёд, овощи, одежда, хозтовары и сезонная рассада.',
    scheduleBadge: '🔁 Каждую пятницу · 07:00–13:00',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-winter-santa',
    season: 'winter',
    kind: 'npc',
    title: 'Дед Мороз и Снегурочка',
    subtitle: 'Зимний ивент · Площадь у Дома Культуры',
    emoji: '🎅',
    accentColor: '#ef4444',
    lat: 50.29095,
    lon: 42.18595,
    description: 'Главные зимние гости станицы! Поздравляют жителей, водят хороводы вокруг ёлки и раздают подарки детям.',
    scheduleBadge: '❄️ Зимний ивент · Декабрь–Январь',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-winter-tree',
    season: 'winter',
    kind: 'object',
    title: 'Главная новогодняя ёлка',
    subtitle: 'Центральный парк станицы',
    emoji: '🎄',
    accentColor: '#16a34a',
    lat: 50.2913,
    lon: 42.1862,
    description: 'Нарядная станичная ёлка с гирляндами в самом сердце парка у Дома Культуры.',
    scheduleBadge: '✨ Вечерняя подсветка с 16:30',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-winter-rink',
    season: 'winter',
    kind: 'object',
    title: 'Зимний каток и снежная горка',
    subtitle: 'У стадиона · Коммунальная ул.',
    emoji: '⛸️',
    accentColor: '#38bdf8',
    lat: 50.29275,
    lon: 42.1924,
    description: 'Залитый каток на стадионе и ледяная горка — работает при устойчивом минусе.',
    scheduleBadge: '❄️ Работает при t° ≤ −2°C',
    photoUrl: 'places/sport-stadium.svg',
  },
  {
    id: 'event-summer-beach-1',
    season: 'summer',
    kind: 'beach',
    title: 'Пляж 1 у моста Бузулука',
    subtitle: 'Летний пляж · Песчаная коса',
    emoji: '🏖️',
    accentColor: '#06b6d4',
    lat: 50.28995,
    lon: 42.17635,
    description: 'Главный станичный пляж прямо рядом с мостом на Поклоновский: тёплый песок, пологий заход в воду и волейбол.',
    scheduleBadge: '☀️ Летний объект · Июнь–Август',
    photoUrl: 'places/shop-fishing.svg',
  },
  {
    id: 'event-summer-beach-ostroluchka',
    season: 'summer',
    kind: 'beach',
    title: 'Пляж Остролучка',
    subtitle: 'Летний пляж · Тихая излучина Бузулука',
    emoji: '⛱️',
    accentColor: '#0ea5e9',
    lat: 50.2958,
    lon: 42.1704,
    description: 'Любимое летнее место купания жителей станицы: тень от ив, чистая речная вода и песчаный берег.',
    scheduleBadge: '☀️ Лучше в ясную погоду ≥ 23°C',
    photoUrl: 'places/shop-fishing.svg',
  },
  {
    id: 'event-summer-dk-evening',
    season: 'summer',
    kind: 'npc',
    title: 'Летний вечер и музыка у ДК',
    subtitle: 'Площадь перед Домом Культуры',
    emoji: '🎶',
    accentColor: '#f59e0b',
    lat: 50.2909,
    lon: 42.1856,
    description: 'Вечерние встречи жителей, мороженое и концерты под открытым небом по выходным.',
    scheduleBadge: '🌅 Пт–Вс · 19:00–22:00',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-spring-seedlings',
    season: 'spring',
    kind: 'npc',
    title: 'Весенняя ярмарка рассады',
    subtitle: 'Советский переулок · Центр',
    emoji: '🌷',
    accentColor: '#22c55e',
    lat: 50.29045,
    lon: 42.1859,
    description: 'Станичники обмениваются рассадой перца, томатов, огурцов и саженцами плодовых деревьев.',
    scheduleBadge: '🌸 Каждую субботу весны · 08:00–13:00',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-spring-cossacks',
    season: 'spring',
    kind: 'object',
    title: 'Казачьи гуляния у памятника',
    subtitle: 'Центр станицы · Памятник Казакам',
    emoji: '🎺',
    accentColor: '#b45309',
    lat: 50.2901,
    lon: 42.18685,
    description: 'Весенний праздник станичных традиций, фольклорные песни и полевая кухня.',
    scheduleBadge: '🌸 Майские праздники',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-autumn-fair',
    season: 'autumn',
    kind: 'npc',
    title: 'Осенняя ярмарка урожая',
    subtitle: 'Площадь у Дома Культуры',
    emoji: '🎃',
    accentColor: '#ea580c',
    lat: 50.291,
    lon: 42.1858,
    description: 'Фермеры и огородники привозят арбузы, дыни, мёд, тыквы, свежие яблоки и домашние соленья.',
    scheduleBadge: '🍂 Сентябрь–Октябрь · Выходные',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-autumn-mushrooms',
    season: 'autumn',
    kind: 'object',
    title: 'Грибной пост на опушке бора',
    subtitle: 'Южный выезд · Сосновый лес',
    emoji: '🧺',
    accentColor: '#15803d',
    lat: 50.2825,
    lon: 42.1846,
    description: 'Точка сбора грибников после осенних дождей: делятся маршрутами, где пошли маслята и рыжики.',
    scheduleBadge: '🌧️ Особенно оживлённо после дождя',
    photoUrl: 'places/nature-event.svg',
  },
];

export function getEventsForSeason(season: SeasonId): readonly SeasonalEventDef[] {
  return ALEX_SEASONAL_EVENTS.filter((e) => e.season === season || e.season === 'all');
}

export function getHerbsForSeason(_season: SeasonId): readonly HerbSpotDef[] {
  // Show all herb spots so residents can always see which windows are open now vs opening soon
  return ALEX_HERB_SPOTS;
}

export function getRoutesForActiveLayers(
  season: SeasonId,
  activeLayers: ReadonlySet<InfluenceLayerId>,
): readonly RunningRouteDef[] {
  return ALEX_RUNNING_ROUTES.filter((r) => r.seasons.includes(season) && activeLayers.has(r.layer));
}

export function getThematicSpotsForActiveLayers(
  season: SeasonId,
  activeLayers: ReadonlySet<InfluenceLayerId>,
): readonly ThematicSpotDef[] {
  return ALEX_THEMATIC_SPOTS.filter((s) => s.seasons.includes(season) && activeLayers.has(s.layer));
}

export function getInfluenceAreasForSeason(season: SeasonId): readonly InfluenceAreaDef[] {
  return ALEX_INFLUENCE_AREAS.filter((a) => a.seasons.includes(season));
}
