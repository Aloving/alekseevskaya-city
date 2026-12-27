import { VillageLonLat } from './alexeyevskaya-geometry';
import { HarvestWindowStatus, MediaGalleryItem } from './archetype-threads.types';
import { SeasonId } from './village-seasons';

export type InfluenceLayerId =
  | 'shops'
  | 'minibus'
  | 'tech-repair'
  | 'medical'
  | 'construction'
  | 'running'
  | 'power-grid'
  | 'fishing'
  | 'beaches'
  | 'hunting'
  | 'mushrooms'
  | 'forest-trails'
  | 'herbs'
  | 'gardens'
  | 'farming'
  | 'grazing'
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
  { id: 'medical', label: 'Медицина, стоматологии и аптеки', shortLabel: 'Медицина', icon: '🏥', accentColor: '#0d9488', archetypeId: 'medical', activeByDefault: false },
  { id: 'construction', label: 'Стройка и хозтовары', shortLabel: 'Стройка', icon: '🧱', accentColor: '#b45309', archetypeId: 'construction', activeByDefault: false },
  { id: 'running', label: 'Спорт и маршруты', shortLabel: 'Спорт', icon: '🏃', accentColor: '#f97316', archetypeId: 'runner', activeByDefault: false },
  { id: 'fishing', label: 'Рыбалка', shortLabel: 'Рыбалка', icon: '🎣', accentColor: '#0284c7', archetypeId: 'fisher', activeByDefault: true },
  { id: 'beaches', label: 'Пляжи Бузулука', shortLabel: 'Пляжи', icon: '🏖️', accentColor: '#06b6d4', archetypeId: 'beachgoer', activeByDefault: false },
  { id: 'hunting', label: 'Охота и охотничьи сезоны', shortLabel: 'Охота', icon: '🦌', accentColor: '#92400e', archetypeId: 'hunter', activeByDefault: false },
  { id: 'power-grid', label: 'Электрики и РЭС', shortLabel: 'Электрики', icon: '⚡', accentColor: '#eab308', archetypeId: 'electrician', activeByDefault: false },
  { id: 'mushrooms', label: 'Грибной лес', shortLabel: 'Грибы', icon: '🍄', accentColor: '#15803d', archetypeId: 'mushroomer', activeByDefault: false },
  { id: 'forest-trails', label: 'Лесные тропы и посты', shortLabel: 'Лес', icon: '🌲', accentColor: '#166534', archetypeId: 'forester', activeByDefault: false },
  { id: 'herbs', label: 'Точки трав и чая', shortLabel: 'Травы', icon: '🌿', accentColor: '#10b981', archetypeId: 'herbalist', activeByDefault: false },
  { id: 'gardens', label: 'Огороды', shortLabel: 'Огороды', icon: '🌱', accentColor: '#65a30d', archetypeId: 'gardener', activeByDefault: false },
  { id: 'farming', label: 'Поля фермера', shortLabel: 'Поля', icon: '🚜', accentColor: '#ca8a04', archetypeId: 'farmer', activeByDefault: false },
  { id: 'grazing', label: 'Выгул скота (2 гурта)', shortLabel: 'Выгул скота', icon: '🐄', accentColor: '#84cc16', archetypeId: 'shepherd', activeByDefault: false },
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
  readonly parentArchetypeId?: 'herbalist' | 'mushroomer' | 'forester';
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
  readonly layer: 'running' | 'tech-repair' | 'grazing' | 'construction';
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
  readonly layer: 'mushrooms' | 'gardens' | 'farming' | 'construction' | 'hunting' | 'grazing';
  readonly name: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly center: { readonly lat: number; readonly lon: number };
  readonly ring: readonly VillageLonLat[];
  readonly description: string;
  readonly seasons: readonly SeasonId[];
}

export interface BeachCardDef {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly photoUrl: string;
  readonly waterHint: string;
  readonly shoreType: string;
  readonly tags: readonly string[];
  readonly description: string;
  readonly bestTime: string;
}

export interface HuntingSeasonDef {
  readonly id: string;
  readonly title: string;
  readonly emoji: string;
  readonly windowShort: string;
  readonly months: readonly number[];
  readonly accentColor: string;
  readonly gameList: readonly string[];
  readonly rulesNote: string;
}

/** Scenic Buzuluk & Tsaplino beach cards for the enhanced Beaches modal (Note 17). */
export const BUZULUK_BEACHES: readonly BeachCardDef[] = [
  {
    id: 'beach-bridge-1',
    name: 'Пляж 1 у моста Бузулука',
    subtitle: 'Песчаная коса · 5 мин от центра',
    emoji: '🏖️',
    accentColor: '#06b6d4',
    lat: 50.28995,
    lon: 42.17635,
    photoUrl: 'places/fishing/buzuluk_summer.jpg',
    waterHint: 'Умеренное течение · пологий вход',
    shoreType: 'Тёплый речной песок',
    tags: ['Для детей', 'Волейбол', 'Песок', 'Близко к центру'],
    description: 'Главный станичный пляж рядом с мостом на Поклоновский: мягкий светлый песок, удобный пологий заход и просторная площадка.',
    bestTime: 'Июнь–Август · лучше до 11:30 и после 16:00',
  },
  {
    id: 'beach-ostroluchka-1',
    name: 'Пляж Остролучка (Отмель)',
    subtitle: 'Тихая излучина Бузулука · тень от ив',
    emoji: '⛱️',
    accentColor: '#0ea5e9',
    lat: 50.296086,
    lon: 42.169878,
    photoUrl: 'places/fishing/ostroluchka_1.jpg',
    waterHint: 'Чистая проточная вода · 0.6–1.3 м',
    shoreType: 'Песок и зелёный берег',
    tags: ['Тень от ив', 'Тихая бухта', 'Семейный отдых'],
    description: 'Любимая летняя поляна у излучины Бузулука: естественная тень ив в полуденный зной, мелкий заход и кристально чистая речная вода.',
    bestTime: 'В ясную погоду от +23°C',
  },
  {
    id: 'beach-ostroluchka-2',
    name: 'Остролучка 2 (Пристань)',
    subtitle: 'Глубокий плёс · для любителей поплавать',
    emoji: '⚓',
    accentColor: '#0284c7',
    lat: 50.295794,
    lon: 42.165458,
    photoUrl: 'places/fishing/ostroluchka_2.jpg',
    waterHint: 'Глубина 1.5–3.0 м · освежающая вода',
    shoreType: 'Высокий живописный берег',
    tags: ['Глубоко', 'Закаты', 'Купание + рыбалка'],
    description: 'Живописный плёс выше по течению Бузулука с освежающей водой, красивыми закатами и спокойной атмосферой вдали от шума.',
    bestTime: 'Вторая половина дня и вечер',
  },
  {
    id: 'beach-chiganak',
    name: 'Берег Чиганака',
    subtitle: 'Тихая заводь у кувшинок',
    emoji: '🪷',
    accentColor: '#0891b2',
    lat: 50.29778,
    lon: 42.172657,
    photoUrl: 'places/fishing/chiganak.jpg',
    waterHint: 'Без течения · быстро прогревается',
    shoreType: 'Зелёный берег и мостки',
    tags: ['Тёплая вода', 'Пикник', 'Рядом со станицей'],
    description: 'Спокойная прогреваемая вода без сильного течения — сюда приходят позагорать в начале лета, когда русло Бузулука ещё прохладное.',
    bestTime: 'С конца мая по август',
  },
];

export interface GardenerProductCard {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly priceHint: string;
  readonly tag: string;
  readonly emoji: string;
  readonly photoUrl: string;
  readonly shopId: string;
  readonly shopName: string;
}

/** Compact products gallery inside the enriched Gardener modal (Note 26). */
export const GARDENER_PRODUCTS_GALLERY: readonly GardenerProductCard[] = [
  {
    id: 'gp-seeds',
    title: 'Семена перца и томатов',
    subtitle: 'Ранние и степные сорта',
    priceHint: 'от 35 ₽',
    tag: 'Посев фев–мар',
    emoji: '🌶️',
    photoUrl: 'places/shop-hardware.svg',
    shopId: 'shop-hoztovary',
    shopName: 'Хозтовары · Советский, 35',
  },
  {
    id: 'gp-pots',
    title: 'Стаканчики, кассеты и плёнка',
    subtitle: 'Всё для пикировки рассады',
    priceHint: 'от 59 ₽',
    tag: 'Хит весны',
    emoji: '🌱',
    photoUrl: 'places/shop-grocery.svg',
    shopId: 'shop-safari-fixprice',
    shopName: 'Fix Price · ТЦ «Сафари»',
  },
  {
    id: 'gp-tools',
    title: 'Шланги, опрыскиватели, лопаты',
    subtitle: 'Полив и садовый инструмент',
    priceHint: 'в наличии',
    tag: 'Инвентарь',
    emoji: '🚿',
    photoUrl: 'places/shop-hardware.svg',
    shopId: 'shop-metaldonstroy',
    shopName: 'Металдонстрой',
  },
  {
    id: 'gp-seedlings',
    title: 'Домашняя рассада и саженцы',
    subtitle: 'Перец, томаты, огурцы с грядки',
    priceHint: 'по пятницам',
    tag: 'Базар Пт',
    emoji: '🍅',
    photoUrl: 'places/nature-event.svg',
    shopId: 'shop-friday-bazaar',
    shopName: 'Пятничный базар',
  },
  {
    id: 'gp-greenhouse',
    title: 'Дуги, агроволокно, поликарбонат',
    subtitle: 'Защита от ночных заморозков',
    priceHint: 'удобный выезд',
    tag: 'Теплицы',
    emoji: '🧱',
    photoUrl: 'places/shop-hardware.svg',
    shopId: 'shop-stroymaster',
    shopName: 'Строймастер · Ленина, 72',
  },
];

export interface CattleHerdSlot {
  readonly time: string;
  readonly label: string;
  readonly detail: string;
}

export interface CattleHerdDef {
  readonly id: string;
  readonly name: string;
  readonly directionShort: string;
  readonly endOfVillage: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly routeId: string;
  readonly areaId: string;
  readonly focusLat: number;
  readonly focusLon: number;
  readonly morningStartMin: number;
  readonly morningEndMin: number;
  readonly eveningStartMin: number;
  readonly eveningEndMin: number;
  readonly summary: string;
  readonly slots: readonly CattleHerdSlot[];
  readonly driverNote: string;
}

/** Two local cow herds departing from opposite ends of Stanitsa Alexeyevskaya (Note 28). */
export const CATTLE_HERDS: readonly CattleHerdDef[] = [
  {
    id: 'herd-bridge',
    name: 'Гурт №1 · В сторону моста',
    directionShort: 'Южный конец → Мост через Бузулук',
    endOfVillage: 'Юго-запад станицы (пер. Гулина / Советский пер.)',
    emoji: '🌉',
    accentColor: '#65a30d',
    routeId: 'route-grazing-bridge',
    areaId: 'area-grazing-bridge',
    focusLat: 50.2886,
    focusLon: 42.1768,
    morningStartMin: 6 * 60,
    morningEndMin: 11 * 60 + 30,
    eveningStartMin: 15 * 60 + 30,
    eveningEndMin: 20 * 60 + 15,
    summary: 'Собирает коров с южной и центральной части станицы и гонит вдоль южного участка Набережной на пойменные луга в сторону моста через Бузулук.',
    slots: [
      { time: '06:00', label: 'Утренний сбор дворов', detail: 'Вывод коров к переулкам Колхозному и Гулина' },
      { time: '06:25', label: 'Прогон к мосту Бузулука', detail: 'Движение по южной Набережной к мосту на Поклоновский' },
      { time: '06:45–11:30', label: 'Утренний выпас на пойме', detail: 'Сочные луга у моста, водопой на пологом берегу' },
      { time: '15:30–19:30', label: 'Вечерний выпас', detail: 'Выход после полуденного зноя (летом — на полчаса позже)' },
      { time: '19:45–20:15', label: 'Возвращение домой', detail: 'Встречайте коров у дворов, водителям — сбавить скорость у моста' },
    ],
    driverNote: 'С 06:15 до 06:50 и с 19:40 до 20:15 возможен выход стада на подъезд к мосту через Бузулук.',
  },
  {
    id: 'herd-dam',
    name: 'Гурт №2 · В сторону дамбы',
    directionShort: 'Северный конец → Конец ул. Набережной (дамба)',
    endOfVillage: 'Северо-запад станицы (ул. Набережная → дамба у Чиганака)',
    emoji: '🏞️',
    accentColor: '#ca8a04',
    routeId: 'route-grazing-dam',
    areaId: 'area-grazing-dam',
    focusLat: 50.2968,
    focusLon: 42.1755,
    morningStartMin: 6 * 60 + 15,
    morningEndMin: 12 * 60,
    eveningStartMin: 16 * 60,
    eveningEndMin: 20 * 60 + 40,
    summary: 'Собирает стадо с северного конца станицы и идёт вдоль всей улицы Набережной до самого конца — на луга в сторону дамбы (плотины у Чиганака).',
    slots: [
      { time: '06:15', label: 'Сбор северного гурта', detail: 'От пер. Васильева и пер. Калинина выход на ул. Набережную' },
      { time: '06:35', label: 'Прогон до конца Набережной', detail: 'Стадо идёт вдоль берега Бузулука к дамбе и Чиганаку' },
      { time: '07:00–12:00', label: 'Утренний выпас за дамбой', detail: 'Чиганакские луга и северная пойма' },
      { time: '16:00–20:00', label: 'Вечерний выпас', detail: 'Обратный ход к станице начинается ближе к закату' },
      { time: '20:10–20:40', label: 'Возвращение по Набережной', detail: 'Коровы расходятся по дворам вдоль Набережной и Юбилейного пер.' },
    ],
    driverNote: 'С 06:25 до 07:05 и с 20:05 до 20:45 стадо проходит по всей ул. Набережной до дамбы.',
  },
];

export function evaluateHerdLiveStatus(
  herd: CattleHerdDef,
  season: SeasonId,
  nowDate = new Date(),
): { readonly badge: string; readonly detail: string; readonly color: string } {
  if (season === 'winter') {
    return {
      badge: '❄️ Зимнее стойло',
      detail: 'Зимой выгул на лугах закрыт — сезон гуртов с апреля по октябрь',
      color: '#64748b',
    };
  }
  const mins = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (mins >= herd.morningStartMin && mins < herd.morningStartMin + 45) {
    return { badge: '🔔 Утренний сбор / прогон', detail: 'Стадо собирается и идёт на пастбище', color: '#f59e0b' };
  }
  if (mins >= herd.morningStartMin + 45 && mins <= herd.morningEndMin) {
    return { badge: '🟢 На утреннем выпасе', detail: 'Гурт пасётся на пойменных лугах', color: '#16a34a' };
  }
  if (mins >= herd.eveningStartMin && mins < herd.eveningEndMin - 35) {
    return { badge: '🟢 На вечернем выпасе', detail: 'Стадо на лугах после дневного отдыха', color: '#16a34a' };
  }
  if (mins >= herd.eveningEndMin - 35 && mins <= herd.eveningEndMin) {
    return { badge: '🏠 Возвращение в станицу', detail: 'Встречайте коров у дворов!', color: '#f59e0b' };
  }
  return { badge: '🌙 В дворах (перерыв)', detail: 'Следующий выгон по расписанию гурта', color: '#64748b' };
}

/** Volgograd Oblast / Alexeyevsky District hunting seasons calendar (Note 18). */
export const HUNTING_SEASONS: readonly HuntingSeasonDef[] = [
  {
    id: 'hunt-spring-waterfowl',
    title: 'Весенняя охота (водоплавающая и боровая)',
    emoji: '🦆',
    windowShort: 'Апр (10 дней)',
    months: [4],
    accentColor: '#0284c7',
    gameList: ['Селезень с подсадной', 'Гусь на пролёте', 'Вальдшнеп на тяге'],
    rulesNote: 'Строго из укрытия с подсадной или чучелами, по путёвке Алексеевского общества охотников.',
  },
  {
    id: 'hunt-summer-steppe',
    title: 'Летне-осенняя на степную и полевую дичь',
    emoji: '🌾',
    windowShort: 'Авг–Ноя',
    months: [8, 9, 10, 11],
    accentColor: '#d97706',
    gameList: ['Перепел', 'Голубь-вяхирь', 'Серая куропатка', 'Фазан (по лицензии)'],
    rulesNote: 'С подружейными собаками открытие раньше на 2 недели; соблюдайте границы воспроизводственных участков.',
  },
  {
    id: 'hunt-autumn-duck',
    title: 'Осенний пролёт водоплавающей на пойме',
    emoji: '🌅',
    windowShort: 'Сен–Ноя',
    months: [9, 10, 11],
    accentColor: '#92400e',
    gameList: ['Кряква', 'Чирок', 'Лысуха', 'Пролётный гусь'],
    rulesNote: 'Утренние и вечерние зорьки на старицах и пойменных озёрах за пределами жилой черты.',
  },
  {
    id: 'hunt-winter-fur',
    title: 'Осенне-зимняя на пушного зверя',
    emoji: '🦊',
    windowShort: 'Ноя–Фев',
    months: [11, 12, 1, 2],
    accentColor: '#475569',
    gameList: ['Заяц-русак', 'Лисица', 'Енотовидная собака'],
    rulesNote: 'По первому снегу в восточной степи и балках; обязателен жилет и трезвый контроль дистанции.',
  },
];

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

/** Mushroomer foraging spots (Грибник) matching Herbalist's rich multi-photo & harvest window format (Note 38). */
export const ALEX_MUSHROOM_SPOTS: readonly HerbSpotDef[] = [
  {
    id: 'mush-pine-boletus',
    name: 'Южный сосновый бор · Маслята',
    shortLabel: 'Маслята',
    herb: 'Маслята (молодой сосняк и просеки)',
    emoji: '🍄',
    lat: 50.2818,
    lon: 42.1828,
    seasons: ['spring', 'summer', 'autumn'],
    months: [5, 6, 7, 8, 9, 10],
    windowShort: 'Май–Окт',
    accentColor: '#15803d',
    description: 'Песчаные просеки молодого хвойника у южного выезда — первые маслята выходят здесь уже через 48–72 часа после тёплого дождя.',
    harvestWindow: 'Май – октябрь (через 2–3 дня после дождя)',
    tips: 'Идите с 06:00 до 09:00, пока шляпки крепкие. Срезайте аккуратно ножом, не разрывая хвойную подстилку.',
    parentArchetypeId: 'mushroomer',
    gallery: [
      { id: 'g-mush-1', url: 'places/forest-mushrooms.svg', caption: 'Утренний слой маслят на опушке южного бора', credit: 'Сергей · Грибник', season: 'autumn' },
      { id: 'g-mush-2', url: 'places/herb-ivanchai.svg', caption: 'Солнечная просека на краю сосняка', credit: 'Станичный альбом', season: 'summer' },
    ],
  },
  {
    id: 'mush-pine-saffron',
    name: 'Песчаные гряды · Рыжики и белые',
    shortLabel: 'Рыжики',
    herb: 'Рыжики сосновые и белые грибы',
    emoji: '🟠',
    lat: 50.2794,
    lon: 42.1806,
    seasons: ['summer', 'autumn'],
    months: [8, 9, 10],
    windowShort: 'Авг–Окт',
    accentColor: '#ea580c',
    description: 'Прохладные хвойные низины в глубине южного бора — главное место сбора сосновых рыжиков и крепких белых по осенним росам.',
    harvestWindow: 'Конец августа – октябрь (прохладные ночи)',
    tips: 'Рыжики прячутся под слоем опавшей хвои — ищите лёгкие бугорки у основания молодых сосен.',
    parentArchetypeId: 'mushroomer',
    gallery: [
      { id: 'g-mush-3', url: 'places/forest-mushrooms.svg', caption: 'Хвойная подстилка — любимое место рыжиков', credit: 'Грибники станицы', season: 'autumn' },
      { id: 'g-mush-4', url: 'places/nature-event.svg', caption: 'Дорога через южный бор в туманное утро', credit: 'Архив станичников', season: 'autumn' },
    ],
  },
  {
    id: 'mush-east-birch',
    name: 'Восточный бор · Подберёзовики',
    shortLabel: 'Подберёзовики',
    herb: 'Подберёзовики и подосиновики',
    emoji: '🌳',
    lat: 50.2958,
    lon: 42.2068,
    seasons: ['summer', 'autumn'],
    months: [6, 7, 8, 9, 10],
    windowShort: 'Июн–Окт',
    accentColor: '#166534',
    description: 'Смешанные колки за озером Цаплино вдоль старой просёлочной дороги — стабильный сбор подберёзовиков после летних и осенних дождей.',
    harvestWindow: 'Июнь – октябрь (влажная трава на опушках)',
    tips: 'Проверяйте светлые берёзовые опушки вдоль старой дороги — там грибы чище и крупнее.',
    parentArchetypeId: 'mushroomer',
    gallery: [
      { id: 'g-mush-5', url: 'places/nature-event.svg', caption: 'Смешанный восточный лес за Цаплино', credit: 'Анна · Станичница', season: 'autumn' },
      { id: 'g-mush-6', url: 'places/forest-mushrooms.svg', caption: 'Берёзовые опушки после утренней росы', credit: 'Грибники станицы', season: 'summer' },
    ],
  },
  {
    id: 'mush-east-honey',
    name: 'Старые вырубки за Цаплино · Опята',
    shortLabel: 'Опята',
    herb: 'Осенние опята на пнях и валежнике',
    emoji: '🪵',
    lat: 50.2986,
    lon: 42.2104,
    seasons: ['autumn'],
    months: [9, 10, 11],
    windowShort: 'Сен–Ноя',
    accentColor: '#ca8a04',
    description: 'Затенённые вырубки и старый валежник севернее восточного бора — осенние опята идут здесь дружными гроздьями до первых заморозков.',
    harvestWindow: 'Сентябрь – начало ноября (после похолодания)',
    tips: 'Берите корзину попросторнее и проверяйте наличие «юбочки»-колечка под шляпкой настоящего осеннего опёнка.',
    parentArchetypeId: 'mushroomer',
    gallery: [
      { id: 'g-mush-7', url: 'places/forest-mushrooms.svg', caption: 'Осенние опята на старом валежнике', credit: 'Грибники станицы', season: 'autumn' },
      { id: 'g-mush-8', url: 'places/nature-event.svg', caption: 'Тропа к северному краю восточного бора', credit: 'Станичный альбом', season: 'autumn' },
    ],
  },
];

/** Forester trail & stewardship points (Лесник) matching Herbalist's rich format (Note 38). */
export const ALEX_FOREST_TRAIL_SPOTS: readonly HerbSpotDef[] = [
  {
    id: 'forest-ust-buzuluk-trail',
    name: 'Сосновая тропа к Усть-Бузулуку',
    shortLabel: 'Сосновая тропа',
    herb: 'Прогулочная хвойная просека (4.6 км)',
    emoji: '🌲',
    lat: 50.2804,
    lon: 42.1851,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    months: [4, 5, 6, 7, 8, 9, 10],
    windowShort: 'Апр–Окт',
    accentColor: '#166534',
    description: 'Расчищенная лесная просека через южный сосновый бор — удобна для пеших прогулок, скандинавской ходьбы и выхода к полянам трав.',
    harvestWindow: 'Апрель – октябрь (сухая хвойная грунтовка)',
    tips: 'После сильного ветра лесник проверяет просеку на упавшие сучья — сообщайте о завалах в чат треда.',
    parentArchetypeId: 'forester',
    gallery: [
      { id: 'g-for-1', url: 'places/forest-mushrooms.svg', caption: 'Главная просека южного соснового бора', credit: 'Лесник Пётр', season: 'summer' },
      { id: 'g-for-2', url: 'places/herb-ivanchai.svg', caption: 'Выход тропы к солнечной опушке', credit: 'Станичный альбом', season: 'spring' },
    ],
  },
  {
    id: 'forest-fire-post',
    name: 'Опушка бора · Пожарный контроль',
    shortLabel: 'Пожарный пост',
    herb: 'Режим тихого леса и контроль огня',
    emoji: '🔥',
    lat: 50.2836,
    lon: 42.1844,
    seasons: ['spring', 'summer', 'autumn'],
    months: [5, 6, 7, 8, 9],
    windowShort: 'Май–Сен',
    accentColor: '#f59e0b',
    description: 'Въездная точка в южный сосновый бор: в сухую жару и ветер действует строгий запрет на костры, мангалы и въезд машин на хвою.',
    harvestWindow: 'Май – сентябрь (высокий класс пожарной опасности)',
    tips: 'Берите термос вместо костра и уносите стеклянные бутылки — линза на солнце способна поджечь сухую хвою.',
    parentArchetypeId: 'forester',
    gallery: [
      { id: 'g-for-3', url: 'places/nature-event.svg', caption: 'Южная опушка бора — контроль в сухой сезон', credit: 'Лесник Пётр', season: 'summer' },
      { id: 'g-for-4', url: 'places/forest-mushrooms.svg', caption: 'Хвойная граница соснового массива', credit: 'Станица Алексеевская', season: 'summer' },
    ],
  },
  {
    id: 'forest-tsaplino-glade',
    name: 'Лесная просека к оз. Цаплино',
    shortLabel: 'Просека Цаплино',
    herb: 'Тихая тропа между озером и восточным бором',
    emoji: '🌿',
    lat: 50.2916,
    lon: 42.2015,
    seasons: ['spring', 'summer', 'autumn'],
    months: [4, 5, 6, 7, 8, 9, 10],
    windowShort: 'Апр–Окт',
    accentColor: '#15803d',
    description: 'Живописный переход от берега Цаплино в сторону восточного смешанного леса — место гнездования птиц и сбора осенних плодов.',
    harvestWindow: 'Апрель – октябрь (чистая проходимая тропа)',
    tips: 'Весной в период гнездования держите собак на поводке и не сходите с основной тропы.',
    parentArchetypeId: 'forester',
    gallery: [
      { id: 'g-for-5', url: 'places/nature-event.svg', caption: 'Лесная тропа к озеру Цаплино', credit: 'Станичный альбом', season: 'autumn' },
      { id: 'g-for-6', url: 'places/herb-sage.svg', caption: 'Луговые опушки по дороге к бору', credit: 'Лесник Пётр', season: 'spring' },
    ],
  },
  {
    id: 'forest-winter-feeder',
    name: 'Лесная кормушка и зимняя тропа',
    shortLabel: 'Кормушка · Зима',
    herb: 'Подкормка косуль, зайцев и лесных птиц',
    emoji: '🦌',
    lat: 50.2942,
    lon: 42.2045,
    seasons: ['autumn', 'winter', 'spring'],
    months: [11, 12, 1, 2, 3],
    windowShort: 'Ноя–Мар',
    accentColor: '#0284c7',
    description: 'Укромная поляна в восточном бору с кормушкой и солонцом — зимой сюда закладывают сено и зерно для диких животных.',
    harvestWindow: 'Ноябрь – март (зимняя подкормка)',
    tips: 'Если идёте на лыжах в мороз, можно оставить несолёные семечки или веник из сухого сена у кормушки.',
    parentArchetypeId: 'forester',
    gallery: [
      { id: 'g-for-7', url: 'places/forest-mushrooms.svg', caption: 'Зимний бор и тропа к лесной кормушке', credit: 'Лесник Пётр', season: 'winter' },
      { id: 'g-for-8', url: 'places/hunting-grounds.svg', caption: 'Тихие просеки в восточной части бора', credit: 'Станичный альбом', season: 'winter' },
    ],
  },
];

export const ALL_NATURE_FORAGING_SPOTS: readonly HerbSpotDef[] = [
  ...ALEX_HERB_SPOTS,
  ...ALEX_MUSHROOM_SPOTS,
  ...ALEX_FOREST_TRAIL_SPOTS,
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
  // 🐄 Выгул скота: 2 гурта с разных концов станицы (Note 28)
  {
    id: 'route-grazing-bridge',
    layer: 'grazing',
    name: 'Гурт №1 · Прогон к мосту Бузулука (южный конец)',
    badgeText: '🐄 Гурт №1 → Мост',
    distanceKm: 1.9,
    surface: 'Южный конец → Набережная → пойма у моста',
    accentColor: '#65a30d',
    seasons: ['spring', 'summer', 'autumn'],
    pts: [
      [42.1838, 50.2856],
      [42.1795, 50.2868],
      [42.17803, 50.28851],
      [42.17769, 50.28964],
      [42.17587, 50.28956],
      [42.1732, 50.2882],
    ],
  },
  {
    id: 'route-grazing-dam',
    layer: 'grazing',
    name: 'Гурт №2 · Прогон к дамбе (до конца ул. Набережной)',
    badgeText: '🐄 Гурт №2 → Дамба',
    distanceKm: 2.3,
    surface: 'Север → вся ул. Набережная → дамба у Чиганака',
    accentColor: '#ca8a04',
    seasons: ['spring', 'summer', 'autumn'],
    pts: [
      [42.1806, 50.2932],
      [42.1785, 50.29304],
      [42.17799, 50.29436],
      [42.17755, 50.29523],
      [42.17668, 50.29687],
      [42.17414, 50.29814],
      [42.1718, 50.2994],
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
  // 🦌 Охотничьи угодья за чертой станицы (Note 18)
  {
    id: 'area-hunting-steppe',
    layer: 'hunting',
    name: 'Восточные степные угодья',
    subtitle: 'Заяц-русак, перепел и лисица · балки за Цаплино',
    emoji: '🦌',
    accentColor: '#92400e',
    center: { lat: 50.2825, lon: 42.2145 },
    ring: [
      [42.2065, 50.2745], [42.2235, 50.275], [42.2245, 50.2905],
      [42.207, 50.29], [42.2065, 50.2745],
    ],
    description: 'Степные балки и лесополосы восточнее станицы: осенняя охота по перу (перепел, куропатка) и зимняя тропа по зайцу-русаку и лисице.',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
  },
  {
    id: 'area-hunting-floodplain',
    layer: 'hunting',
    name: 'Пойма и старицы к юго-востоку (Моховец)',
    subtitle: 'Водоплавающая дичь на зорьках',
    emoji: '🦆',
    accentColor: '#78350f',
    center: { lat: 50.2728, lon: 42.216 },
    ring: [
      [42.208, 50.268], [42.224, 50.2685], [42.2235, 50.277],
      [42.2075, 50.2765], [42.208, 50.268],
    ],
    description: 'Пойменные старицы и камышовые разливы вдали от жилых кварталов — утренние и вечерние пролёты кряквы и чирка в сезон.',
    seasons: ['spring', 'autumn'],
  },
  // 🐄 Пастбищные зоны двух гуртов (Note 28)
  {
    id: 'area-grazing-bridge',
    layer: 'grazing',
    name: 'Выпас Гурта №1 · Луга у моста',
    subtitle: 'Пойма Бузулука у моста на Поклоновский',
    emoji: '🐄',
    accentColor: '#65a30d',
    center: { lat: 50.2881, lon: 42.1732 },
    ring: [
      [42.1704, 50.2856], [42.1762, 50.2862], [42.1758, 50.2904],
      [42.1702, 50.29], [42.1704, 50.2856],
    ],
    description: 'Пойменные луга за мостом и вдоль южного берега Бузулука — пастбище первого гурта (06:45–11:30 и 15:30–19:30).',
    seasons: ['spring', 'summer', 'autumn'],
  },
  {
    id: 'area-grazing-dam',
    layer: 'grazing',
    name: 'Выпас Гурта №2 · За дамбой (конец Набережной)',
    subtitle: 'Чиганакские луга у плотины',
    emoji: '🐄',
    accentColor: '#ca8a04',
    center: { lat: 50.2992, lon: 42.1722 },
    ring: [
      [42.1684, 50.2974], [42.1756, 50.2978], [42.1752, 50.3016],
      [42.1682, 50.3012], [42.1684, 50.2974],
    ],
    description: 'Северные луга в сторону дамбы в конце улицы Набережной — пастбище второго гурта (07:00–12:00 и 16:00–20:00).',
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
    id: 'event-winter-school-holidays',
    season: 'winter',
    kind: 'object',
    title: 'Зимние школьные каникулы',
    shortLabel: '🎒 Каникулы',
    subtitle: 'Алексеевская СОШ · ул. Ленина, 44А',
    emoji: '🎒',
    accentColor: '#8b5cf6',
    lat: 50.29286,
    lon: 42.18319,
    description: 'Рекомендованные Минпросвещения РФ зимние каникулы 2026/2027: с 31 декабря по 10 января (11 дней). Последний учебный день — 30 декабря, выход в школу — понедельник, 11 января. Доп. каникулы первоклассников: 15–21 февраля.',
    scheduleBadge: '❄️ 31 дек – 10 янв · выход 11 янв',
    photoUrl: 'places/nature-event.svg',
  },
  {
    id: 'event-winter-ice-tsaplino',
    season: 'winter',
    kind: 'object',
    title: 'Осторожно: тонкий лёд · Цаплино (у Дома охотников)',
    shortLabel: '⚠️ Лёд · Цаплино',
    subtitle: 'Озеро Цаплино · берег рядом с Домом охотников',
    emoji: '⚠️',
    accentColor: '#ef4444',
    lat: 50.2881,
    lon: 42.1932,
    description: 'Предупреждение о тонком льде на озере Цаплино у берега рядом с Домом охотников и причалом. При оттепелях и в начале зимы лёд хрупкий — не отпускайте детей на берег и проверяйте толщину льда пешнёй.',
    scheduleBadge: '🧊 Опасно: тонкий лёд · Цаплино',
    photoUrl: 'places/fishing/buzuluk_summer.jpg',
  },
  {
    id: 'event-winter-ice-chiganak',
    season: 'winter',
    kind: 'object',
    title: 'Осторожно: тонкий лёд · Чиганак (у дома)',
    shortLabel: '⚠️ Лёд · Чиганак',
    subtitle: 'Озеро Чиганак · выход к воде рядом с домом',
    emoji: '⚠️',
    accentColor: '#ef4444',
    lat: 50.2981,
    lon: 42.1742,
    description: 'Предупреждение о тонком льде на озере и затоне Чиганак прямо у жилых домов. Из-за родников и мягкого дна кромка льда у берега часто подмывается — избегайте выхода на лёд без устойчивого мороза.',
    scheduleBadge: '🧊 Опасно: тонкий лёд · Чиганак',
    photoUrl: 'places/fishing/chiganak.jpg',
  },
  {
    id: 'event-winter-ice-buzuluk',
    season: 'winter',
    kind: 'object',
    title: 'Осторожно: тонкий лёд · река Бузулук',
    shortLabel: '⚠️ Лёд · Бузулук',
    subtitle: 'Русло реки Бузулук · у моста и Остролучки',
    emoji: '⚠️',
    accentColor: '#dc2626',
    lat: 50.2903,
    lon: 42.1757,
    description: 'На течении реки Бузулук лёд всегда неоднородный и опасный, особенно у моста на Поклоновский и на излучинах Остролучки. Выход на русло категорически не рекомендуется!',
    scheduleBadge: '🧊 Опасно: течение и промоины',
    photoUrl: 'places/fishing/ostroluchka_1.jpg',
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

export function getMushroomSpotsForSeason(_season: SeasonId): readonly HerbSpotDef[] {
  return ALEX_MUSHROOM_SPOTS;
}

export function getForestSpotsForSeason(_season: SeasonId): readonly HerbSpotDef[] {
  return ALEX_FOREST_TRAIL_SPOTS;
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
