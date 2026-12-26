export interface ShopHoursRange {
  /** Minutes from 00:00 (e.g. 8 * 60 = 480) */
  readonly openMin: number;
  readonly closeMin: number;
}

export type ShopCategory =
  | 'grocery'
  | 'pharmacy'
  | 'hardware'
  | 'tech'
  | 'services'
  | 'fishing'
  | 'fuel'
  | 'transport';

export interface VillageShopDef {
  readonly id: string;
  readonly buildingId?: string;
  readonly name: string;
  /** Compact crisp map label shown on the map canvas (e.g. "Fix Price", "Почта · Ozon"). */
  readonly shortLabel: string;
  readonly category: ShopCategory;
  readonly icon: string;
  readonly addr: string;
  readonly lat: number;
  readonly lon: number;
  readonly is24h?: boolean;
  readonly weekdays: ShopHoursRange | null;
  readonly saturday: ShopHoursRange | null;
  readonly sunday: ShopHoursRange | null;
  readonly scheduleText: string;
  readonly note: string;
  readonly photoUrl: string;
  readonly services: readonly string[];
  readonly tips: string;
  /** Thematic archetype/layer IDs that include this shared base point. */
  readonly linkedLayers: readonly string[];
}

export interface ShopOpenStatus {
  readonly state: 'open' | 'closing-soon' | 'closed';
  readonly badge: string;
  readonly detail: string;
  readonly dotColor: string;
}

function hm(h: number, m = 0): number {
  return h * 60 + m;
}

function fmtMin(total: number): string {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Real OSM shops & essential services of Stanitsa Alexeyevskaya + «Клёвый» from alekseevskaya-fishing. */
export const ALEX_SHOPS: readonly VillageShopDef[] = [
  {
    id: 'shop-magnit',
    buildingId: 'b263386938',
    name: 'Магнит',
    shortLabel: 'Магнит',
    category: 'grocery',
    icon: '🛒',
    addr: 'ул. Ленина / Советский пер.',
    lat: 50.29027,
    lon: 42.18413,
    weekdays: { openMin: hm(8, 0), closeMin: hm(21, 0) },
    saturday: { openMin: hm(8, 0), closeMin: hm(21, 0) },
    sunday: { openMin: hm(8, 0), closeMin: hm(21, 0) },
    scheduleText: 'Ежедневно 08:00–21:00',
    note: 'Продукты, свежая выпечка, вода и товары повседневного спроса в центре станицы.',
    photoUrl: 'places/shop-grocery.svg',
    services: ['Оплата картой', 'Свежая выпечка', 'Вода и перекус'],
    tips: 'Удобная точка купить воду перед пробежкой или провизию на рыбалку.',
    linkedLayers: ['running', 'fishing'],
  },
  {
    id: 'shop-pokupochka',
    buildingId: 'b263385760',
    name: 'Покупочка',
    shortLabel: 'Покупочка',
    category: 'grocery',
    icon: '🧺',
    addr: 'Советский пер., 15',
    lat: 50.29039,
    lon: 42.18527,
    weekdays: { openMin: hm(8, 0), closeMin: hm(22, 0) },
    saturday: { openMin: hm(8, 0), closeMin: hm(22, 0) },
    sunday: { openMin: hm(8, 0), closeMin: hm(22, 0) },
    scheduleText: 'Ежедневно 08:00–22:00',
    note: 'Продуктовый супермаркет на Советском переулке — работает до позднего вечера.',
    photoUrl: 'places/shop-grocery.svg',
    services: ['До 22:00', 'Оплата картой', 'Напитки и перекус'],
    tips: 'Работает дольше других продуктовых в центре — удобно после вечерней пробежки.',
    linkedLayers: ['running'],
  },
  {
    id: 'shop-safari-fixprice',
    buildingId: 'b263386940',
    name: 'Сафари · Fix Price',
    shortLabel: 'Fix Price',
    category: 'grocery',
    icon: '🛍️',
    addr: 'ул. Ленина, 32',
    lat: 50.28989,
    lon: 42.18397,
    weekdays: { openMin: hm(8, 30), closeMin: hm(20, 0) },
    saturday: { openMin: hm(9, 0), closeMin: hm(19, 30) },
    sunday: { openMin: hm(9, 0), closeMin: hm(19, 0) },
    scheduleText: 'Пн–Пт 08:30–20:00 · Сб–Вс 09:00–19:00',
    note: 'Товары для дома, кабели и батарейки, сезонные мелочи для огорода, спорта и подарки.',
    photoUrl: 'places/shop-grocery.svg',
    services: ['USB-кабели и батарейки', 'Товары для огорода', 'Спортивные мелочи'],
    tips: 'Здесь часто берут недорогие кабели, батарейки, перчатки и горшки для весенней рассады.',
    linkedLayers: ['tech-repair', 'gardens'],
  },
  {
    id: 'shop-phone-repair',
    buildingId: 'b263924600',
    name: 'Ремонт телефонов',
    shortLabel: 'Ремонт телефонов',
    category: 'tech',
    icon: '📱',
    addr: 'Красногвардейская ул., 72',
    lat: 50.28983,
    lon: 42.18698,
    weekdays: { openMin: hm(9, 0), closeMin: hm(18, 0) },
    saturday: { openMin: hm(10, 0), closeMin: hm(15, 0) },
    sunday: null,
    scheduleText: 'Пн–Пт 09:00–18:00 · Сб 10:00–15:00 · Вс вых.',
    note: 'Диагностика, замена экранов и разъёмов, защитные стёкла, зарядки и мелкий ремонт электроники.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Замена экранов', 'Замена АКБ и разъёмов', 'Чехлы и стёкла', 'Диагностика'],
    tips: 'В субботу работает до 15:00 — сложную диагностику лучше приносить в будни утром.',
    linkedLayers: ['tech-repair'],
  },
  {
    id: 'shop-matrix-pc',
    buildingId: 'b377578393',
    name: 'Фирма «Матрица» · Компьютеры',
    shortLabel: 'Матрица · ПК',
    category: 'tech',
    icon: '💻',
    addr: 'переулок Калинина, 27',
    lat: 50.29199,
    lon: 42.18339,
    weekdays: { openMin: hm(9, 0), closeMin: hm(18, 0) },
    saturday: { openMin: hm(9, 30), closeMin: hm(15, 0) },
    sunday: null,
    scheduleText: 'Пн–Пт 09:00–18:00 · Сб 09:30–15:00 · Вс вых.',
    note: 'Компьютерная и офисная техника, комплектующие, периферия, заправка картриджей и обслуживание ПК.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Компьютеры и периферия', 'Заправка картриджей', 'Сборка и апгрейд ПК', 'Кабели и роутеры'],
    tips: 'Главная точка в станице по ПК, роутерам и расходникам для принтеров.',
    linkedLayers: ['tech-repair'],
  },
  {
    id: 'shop-domotekhnika',
    buildingId: 'b554536146',
    name: 'Домотехника',
    shortLabel: 'Домотехника',
    category: 'tech',
    icon: '🔌',
    addr: 'ул. Ленина, центр',
    lat: 50.29181,
    lon: 42.185,
    weekdays: { openMin: hm(9, 0), closeMin: hm(18, 0) },
    saturday: { openMin: hm(9, 0), closeMin: hm(17, 0) },
    sunday: { openMin: hm(9, 0), closeMin: hm(15, 0) },
    scheduleText: 'Пн–Пт 09:00–18:00 · Сб до 17:00 · Вс до 15:00',
    note: 'Бытовая техника, электроника, сетевые фильтры, стабилизаторы напряжения и аксессуары.',
    photoUrl: 'places/shop-tech.svg',
    services: ['Сетевые фильтры и ИБП', 'Бытовая электроника', 'Лампы и удлинители'],
    tips: 'Хороший выбор сетевых фильтров и стабилизаторов при скачках напряжения.',
    linkedLayers: ['tech-repair', 'power-grid'],
  },
  {
    id: 'shop-post-ozon',
    buildingId: 'b263385764',
    name: 'Почта России · Ozon',
    shortLabel: 'Почта · Ozon',
    category: 'services',
    icon: '📦',
    addr: 'Советский пер., 22',
    lat: 50.29008,
    lon: 42.18661,
    weekdays: { openMin: hm(9, 0), closeMin: hm(19, 0) },
    saturday: { openMin: hm(9, 0), closeMin: hm(18, 0) },
    sunday: { openMin: hm(10, 0), closeMin: hm(16, 0) },
    scheduleText: 'Пн–Пт 09:00–19:00 · Сб 09:00–18:00 · Вс ПВЗ 10:00–16:00',
    note: 'Почтовое отделение и пункт выдачи заказов Ozon — основной канал доставки редких запчастей и комплектующих ПК.',
    photoUrl: 'places/shop-post.svg',
    services: ['Выдача заказов Ozon', 'Отправка посылок', 'Доставка запчастей ПК'],
    tips: 'Если нужной детали (SSD, матрицы или блока питания) нет в станице — заказывайте сюда в ПВЗ Ozon.',
    linkedLayers: ['tech-repair'],
  },
  {
    id: 'shop-klevy',
    name: 'Рыболовный «Клёвый»',
    shortLabel: 'Клёвый · Снасти',
    category: 'fishing',
    icon: '🎣',
    addr: 'Советский пер., 18А',
    lat: 50.2904,
    lon: 42.185,
    weekdays: { openMin: hm(6, 0), closeMin: hm(19, 0) },
    saturday: { openMin: hm(5, 30), closeMin: hm(19, 0) },
    sunday: { openMin: hm(5, 30), closeMin: hm(18, 0) },
    scheduleText: 'Пн–Пт 06:00–19:00 · Сб–Вс с 05:30',
    note: 'Снасти, червь, опарыш, мотыль зимой, прикормки и свежие новости по клёву на Бузулуке, Чиганаке и Цаплино.',
    photoUrl: 'places/shop-fishing.svg',
    services: ['Живая наживка', 'Мотыль зимой', 'Фидер и спиннинг', 'Советы по клёву'],
    tips: 'В выходные открывается в 05:30 — успеете взять наживку к утренней зорьке!',
    linkedLayers: ['fishing'],
  },
  {
    id: 'shop-pharmacy',
    buildingId: 'b263386181',
    name: 'Аптека у ЦРБ',
    shortLabel: 'Аптека',
    category: 'pharmacy',
    icon: '💊',
    addr: 'Красногвардейская ул., 87',
    lat: 50.294,
    lon: 42.18731,
    weekdays: { openMin: hm(8, 0), closeMin: hm(20, 0) },
    saturday: { openMin: hm(8, 30), closeMin: hm(19, 0) },
    sunday: { openMin: hm(9, 0), closeMin: hm(18, 0) },
    scheduleText: 'Пн–Пт 08:00–20:00 · Сб 08:30–19:00 · Вс 09:00–18:00',
    note: 'Аптека рядом с Алексеевской ЦРБ и поликлиникой: лекарства, перевязка, эластичные бинты и витамины.',
    photoUrl: 'places/shop-pharmacy.svg',
    services: ['Лекарства и рецепты', 'Спортивная аптечка', 'Средства от комаров/клещей'],
    tips: 'Полезно заглянуть перед выходом в грибной бор (репелленты) или за эластичным бинтом для бега.',
    linkedLayers: ['running', 'mushrooms'],
  },
  {
    id: 'shop-metaldonstroy',
    buildingId: 'b377681986',
    name: 'Металдонстрой',
    shortLabel: 'Металдонстрой',
    category: 'hardware',
    icon: '🛠️',
    addr: 'Советский пер.',
    lat: 50.29014,
    lon: 42.18758,
    weekdays: { openMin: hm(8, 0), closeMin: hm(17, 30) },
    saturday: { openMin: hm(8, 30), closeMin: hm(15, 0) },
    sunday: null,
    scheduleText: 'Пн–Пт 08:00–17:30 · Сб 08:30–15:00 · Вс вых.',
    note: 'Стройматериалы, кабель и электрика, крепёж, садовый инструмент и хозтовары.',
    photoUrl: 'places/shop-hardware.svg',
    services: ['Электрика и кабель', 'Стройматериалы', 'Садовый инструмент'],
    tips: 'Основной магазин по электрике (автоматы, розетки, кабель) и садовому инвентарю.',
    linkedLayers: ['power-grid', 'gardens'],
  },
  {
    id: 'shop-hoztovary',
    buildingId: 'b263385759',
    name: 'Хозтовары · Банк «Пойдём»',
    shortLabel: 'Хозтовары',
    category: 'hardware',
    icon: '🧰',
    addr: 'Советский пер., 35',
    lat: 50.2904,
    lon: 42.18498,
    weekdays: { openMin: hm(8, 30), closeMin: hm(17, 30) },
    saturday: { openMin: hm(9, 0), closeMin: hm(15, 0) },
    sunday: null,
    scheduleText: 'Пн–Пт 08:30–17:30 · Сб до 15:00 · Вс вых.',
    note: 'Хозяйственные мелочи, семена перца/томатов/огурцов для огорода и банковское отделение.',
    photoUrl: 'places/shop-hardware.svg',
    services: ['Семена и грунт', 'Хозтовары', 'Отделение банка'],
    tips: 'Весной здесь большой выбор семян перца, помидоров и огурцов от местных поставщиков.',
    linkedLayers: ['gardens', 'power-grid'],
  },
  {
    id: 'shop-forsazh',
    buildingId: 'b377925575',
    name: 'Автомагазин «Форсаж»',
    shortLabel: 'Форсаж · Авто',
    category: 'hardware',
    icon: '🚗',
    addr: 'Коммунальная ул., 95В',
    lat: 50.29477,
    lon: 42.19221,
    weekdays: { openMin: hm(8, 30), closeMin: hm(18, 0) },
    saturday: { openMin: hm(9, 0), closeMin: hm(16, 0) },
    sunday: null,
    scheduleText: 'Пн–Пт 08:30–18:00 · Сб до 16:00 · Вс вых.',
    note: 'Автозапчасти, масла, аккумуляторы и расходники для легковых машин и сельхозтехники.',
    photoUrl: 'places/shop-hardware.svg',
    services: ['Автозапчасти', 'Масла и фильтры', 'Расходники для техники'],
    tips: 'Рядом с выездом на Северный и стадионом — удобно для фермеров и автовладельцев.',
    linkedLayers: ['farming'],
  },
  {
    id: 'shop-bus-station',
    buildingId: 'b263924598',
    name: 'Алексеевская автостанция',
    shortLabel: 'Автостанция',
    category: 'transport',
    icon: '🚌',
    addr: 'Красногвардейская ул.',
    lat: 50.28951,
    lon: 42.18748,
    weekdays: { openMin: hm(6, 0), closeMin: hm(19, 30) },
    saturday: { openMin: hm(6, 30), closeMin: hm(19, 0) },
    sunday: { openMin: hm(7, 0), closeMin: hm(19, 0) },
    scheduleText: 'Ежедневно 06:00–19:30',
    note: 'Междугородние и районные рейсы (Новоаннинский, Урюпинск, Волгоград).',
    photoUrl: 'places/shop-hardware.svg',
    services: ['Касса билетов', 'Районные рейсы', 'Зал ожидания'],
    tips: 'Отсюда ходят рейсы на Новоаннинский и Волгоград — удобно для поездок за крупными покупками.',
    linkedLayers: [],
  },
  {
    id: 'shop-lukoil',
    buildingId: 'b230720759',
    name: 'АЗС «Лукойл»',
    shortLabel: 'Лукойл 24/7',
    category: 'fuel',
    icon: '⛽',
    addr: 'Трасса Новоаннинский — Алексеевская',
    lat: 50.30734,
    lon: 42.21258,
    is24h: true,
    weekdays: { openMin: 0, closeMin: 1440 },
    saturday: { openMin: 0, closeMin: 1440 },
    sunday: { openMin: 0, closeMin: 1440 },
    scheduleText: 'Круглосуточно 24/7',
    note: 'Топливо, горячий кофе и круглосуточный мини-маркет на северо-восточном въезде в станицу.',
    photoUrl: 'places/shop-hardware.svg',
    services: ['24/7', 'Топливо', 'Кофе и мини-маркет', 'Подкачка шин'],
    tips: 'Единственная круглосуточная точка поблизости — выручит ночью.',
    linkedLayers: ['farming'],
  },
];

export function evaluateShopStatus(shop: VillageShopDef, nowDate = new Date()): ShopOpenStatus {
  if (shop.is24h) {
    return {
      state: 'open',
      badge: '24/7',
      detail: 'Открыто круглосуточно',
      dotColor: '#22c55e',
    };
  }
  const day = nowDate.getDay();
  const range = day === 0 ? shop.sunday : day === 6 ? shop.saturday : shop.weekdays;
  const mins = nowDate.getHours() * 60 + nowDate.getMinutes();

  if (!range) {
    return {
      state: 'closed',
      badge: 'Выходной',
      detail: 'Сегодня выходной · откроется в будни',
      dotColor: '#94a3b8',
    };
  }

  if (mins >= range.openMin && mins < range.closeMin) {
    const left = range.closeMin - mins;
    if (left <= 45) {
      return {
        state: 'closing-soon',
        badge: `До ${fmtMin(range.closeMin)}`,
        detail: `Скоро закроется (осталось ~${left} мин)`,
        dotColor: '#f59e0b',
      };
    }
    return {
      state: 'open',
      badge: `До ${fmtMin(range.closeMin)}`,
      detail: `Открыто сейчас · закрытие в ${fmtMin(range.closeMin)}`,
      dotColor: '#22c55e',
    };
  }

  if (mins < range.openMin) {
    return {
      state: 'closed',
      badge: `С ${fmtMin(range.openMin)}`,
      detail: `Сейчас закрыто · откроется в ${fmtMin(range.openMin)}`,
      dotColor: '#94a3b8',
    };
  }

  return {
    state: 'closed',
    badge: 'Закрыто',
    detail: `Закрылось в ${fmtMin(range.closeMin)}`,
    dotColor: '#94a3b8',
  };
}

export function findShopByBuildingId(buildingId: string): VillageShopDef | null {
  return ALEX_SHOPS.find((s) => s.buildingId === buildingId) ?? null;
}

export function getLinkedShopsForLayer(layerId: string): readonly VillageShopDef[] {
  return ALEX_SHOPS.filter((s) => s.linkedLayers.includes(layerId));
}
