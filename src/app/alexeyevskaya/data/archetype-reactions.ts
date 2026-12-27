import { VillageArchetypeDef } from './alexeyevskaya-data';
import { InfluenceLayerId } from './archetypes-layers';
import { SeasonId, SeasonPhase } from './village-seasons';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';

export type CollectionGroup = 'everyday' | 'nature';

export interface CityArchetypeDef extends VillageArchetypeDef {
  readonly collectionGroup: CollectionGroup;
  readonly collectionSubtitle: string;
  /** Optional local guide/persona who leads this collection (omitted for community-curated collections). */
  readonly curatorName?: string;
  /** Short badge label shown in the collections list (e.g. 'Грибник' or 'от жителей'). */
  readonly curatorBadge: string;
  readonly influenceLayer?: InfluenceLayerId;
  readonly seasonalCoords?: Partial<Record<SeasonId, { readonly lat: number; readonly lon: number }>>;
}

export type ArchetypeMood = 'hot' | 'alert' | 'active' | 'calm' | 'offseason';

export interface EvaluatedArchetypeState {
  readonly archetype: CityArchetypeDef;
  readonly lat: number;
  readonly lon: number;
  readonly mood: ArchetypeMood;
  readonly statusBadge: string;
  readonly speech: string;
  readonly visibleOnMap: boolean;
}

/** Full local collections roster (thematic titles + optional local guide/curator) powering map layers & live reactions. */
export const ALEX_CITY_ARCHETYPES: readonly CityArchetypeDef[] = [
  {
    id: 'tech-master',
    name: 'Компьютеры и ремонт',
    role: 'Мастера ПК, электроники и связи',
    collectionGroup: 'everyday',
    collectionSubtitle: 'Техника, ремонт, печать и связь',
    curatorBadge: 'от жителей',
    emoji: '💻',
    accentColor: '#6366f1',
    lat: 50.292,
    lon: 42.1835,
    zoneIds: [],
    influenceLayer: 'tech-repair',
    bio: 'Объединяет общие магазины техники (Матрица, Домотехника, Ремонт телефонов, Почта · Ozon) и дополнительные точки печати, диагностики и Wi-Fi.',
    activeHint: 'Включите подборку «Компьютеры и ремонт» — подсветит все нужные магазины + точки печати/сервиса и пеший маршрут!',
  },
  {
    id: 'electrician',
    name: 'Электрики и РЭС',
    role: 'Главное здание РЭС, диспетчерская и мастера',
    collectionGroup: 'everyday',
    collectionSubtitle: 'Телефоны электриков, РЭС и время работы',
    curatorBadge: 'справка',
    emoji: '⚡',
    accentColor: '#eab308',
    lat: 50.29065,
    lon: 42.18725,
    zoneIds: [],
    influenceLayer: 'power-grid',
    bio: 'Полезная справка по электричеству: главное здание РЭС, режим приёма, диспетчерская 24/7, контакты местных электриков и магазины электрики.',
    activeHint: 'Откройте подборку, чтобы увидеть часы работы РЭС, телефоны и местных мастеров.',
  },
  {
    id: 'medical',
    name: 'Медицина и аптеки',
    role: 'Поликлиника ЦРБ, 2 стоматологии, анализы, рентген и аптеки',
    collectionGroup: 'everyday',
    collectionSubtitle: 'ЦРБ, стоматологии, анализы, рентген, ветклиника',
    curatorBadge: 'справка',
    emoji: '🏥',
    accentColor: '#0d9488',
    lat: 50.2932,
    lon: 42.1866,
    zoneIds: [],
    influenceLayer: 'medical',
    bio: 'Единая медицинская справка станицы: Поликлиника и ЦРБ, сдача анализов, рентген, две стоматологии, 4 аптеки и районная ветклиника.',
    activeHint: 'Включите подборку, чтобы увидеть все медицинские точки, аптеки и часы приёма.',
  },
  {
    id: 'construction',
    name: 'Стройка и хозтовары',
    role: 'Стройбазы, стройматериалы и хозтовары станицы',
    collectionGroup: 'everyday',
    collectionSubtitle: 'Стройбазы, металл, лес и хозтовары',
    curatorBadge: 'стройбазы',
    emoji: '🧱',
    accentColor: '#b45309',
    lat: 50.2988,
    lon: 42.1885,
    zoneIds: [],
    influenceLayer: 'construction',
    bio: 'Строительные базы на выездах из станицы, Металдонстрой и Хозтовары в центре — лес, металл, сухие смеси, крепёж и садово-хозяйственный инвентарь.',
    activeHint: 'Подсвечивает все строительные базы, Металдонстрой и Хозтовары на карте.',
  },
  {
    id: 'fisher',
    name: 'Рыбалка',
    role: 'Знаток Чиганака, Остролучки, Цаплино и Моховца',
    collectionGroup: 'nature',
    collectionSubtitle: 'Чиганак, Остролучка, Цаплино и Моховец',
    curatorName: 'Рыбак',
    curatorBadge: 'Рыбак',
    emoji: '🎣',
    accentColor: '#0284c7',
    lat: 50.2876,
    lon: 42.1948,
    zoneIds: ['tsaplino-lake', 'buzuluk-river'],
    influenceLayer: 'fishing',
    seasonalCoords: {
      spring: { lat: 50.29778, lon: 42.172657 }, // Чиганак
      summer: { lat: 50.295794, lon: 42.165458 }, // Остролучка 2
      autumn: { lat: 50.2876, lon: 42.1948 }, // Цаплино
      winter: { lat: 50.2892, lon: 42.1965 }, // Зимние лунки Цаплино
    },
    bio: 'Переключает точки ловли по сезону: 7 летних мест с открытой водой и 4 зимние подлёдные точки.',
    activeHint: 'Меняйте сезон, чтобы увидеть различие летней и зимней рыбалки.',
  },
  {
    id: 'mushroomer',
    name: 'Грибы и лес',
    role: 'Проводник по сосновому бору',
    collectionGroup: 'nature',
    collectionSubtitle: 'Сосновый и восточный бор',
    curatorName: 'Грибник',
    curatorBadge: 'Грибник',
    emoji: '🍄',
    accentColor: '#15803d',
    lat: 50.2819,
    lon: 42.183,
    zoneIds: ['pine-forest-south'],
    influenceLayer: 'mushrooms',
    bio: 'Знает все грибные полянки в сосновом лесу на выезде в Усть-Бузулук и в восточном бору.',
    activeHint: 'Реагирует на дождь и осеннюю влагу — зовёт за маслятами и рыжиками.',
  },
  {
    id: 'herbalist',
    name: 'Травы и чай',
    role: 'Хранитель трав, Иван-чая и настоев',
    collectionGroup: 'nature',
    collectionSubtitle: 'Чёбр, Иван-чай, шалфей и шиповник',
    curatorName: 'Травник',
    curatorBadge: 'Травник',
    emoji: '🌿',
    accentColor: '#10b981',
    lat: 50.2814,
    lon: 42.1844,
    zoneIds: ['pine-forest-south'],
    influenceLayer: 'herbs',
    bio: 'Собирает Иван-чай, степной чабрец, ромашку и шиповник вокруг станицы в сухие солнечные дни.',
    activeHint: 'Включите слой «Точки трав» для маршрута сбора по сезону.',
  },
  {
    id: 'runner',
    name: 'Спорт и пробежки',
    role: 'Бегун по станице и стадиону',
    collectionGroup: 'nature',
    collectionSubtitle: 'Стадион, набережная и беговые круги',
    curatorName: 'Спортсмен',
    curatorBadge: 'Спортсмен',
    emoji: '🏃',
    accentColor: '#f97316',
    lat: 50.2928,
    lon: 42.1926,
    zoneIds: ['severny-district'],
    influenceLayer: 'running',
    bio: 'Выходит на регулярные пробежки от стадиона по набережной Бузулука, Северному и сосновой тропе.',
    activeHint: 'Включите слой «Маршруты бега», чтобы увидеть 3 трека с дистанцией.',
  },
  {
    id: 'gardener',
    name: 'Огород и рассада',
    role: 'Мастер рассады, теплиц и грядок',
    collectionGroup: 'nature',
    collectionSubtitle: 'Календарь посадок, теплиц и грядок',
    curatorName: 'Огородник',
    curatorBadge: 'Огородник',
    emoji: '🌱',
    accentColor: '#65a30d',
    lat: 50.2878,
    lon: 42.1842,
    zoneIds: ['severny-district'],
    influenceLayer: 'gardens',
    bio: 'Подсказывает точный календарь посадок по фазам весны: от перца и помидоров до огурцов и осенней уборки.',
    activeHint: 'Попробуйте переключить фазу весны (Начало / Середина / Конец)!',
  },
  {
    id: 'farmer',
    name: 'Поля и урожай',
    role: 'Хозяин степных полей и урожая',
    collectionGroup: 'nature',
    collectionSubtitle: 'Восточная степь · посевная и страда',
    curatorName: 'Фермер',
    curatorBadge: 'Фермер',
    emoji: '🚜',
    accentColor: '#ca8a04',
    lat: 50.2848,
    lon: 42.2065,
    zoneIds: [],
    influenceLayer: 'farming',
    bio: 'Ведёт посевную весной, сенокос и полив летом, уборку зерна и подсолнечника осенью.',
    activeHint: 'Включите слой «Поля фермера» для просмотра сельхозсезона.',
  },
  {
    id: 'beachgoer',
    name: 'Пляжи Бузулука',
    role: 'Завсегдатай пляжей Бузулука и Остролучки',
    collectionGroup: 'nature',
    collectionSubtitle: 'Пляж 1, Остролучка, Пристань и Чиганак',
    curatorName: 'Пляжник',
    curatorBadge: 'Пляжник',
    emoji: '🏖️',
    accentColor: '#06b6d4',
    lat: 50.28995,
    lon: 42.17635,
    zoneIds: ['buzuluk-river'],
    influenceLayer: 'beaches',
    bio: 'Красивая подборка летних пляжей Бузулука и Чиганака с карточками берега, условиями купания и советами станичников.',
    activeHint: 'Активен летом при ясной тёплой погоде.',
  },
  {
    id: 'hunter',
    name: 'Охота и сезоны',
    role: 'Знаток охотничьих сезонов и степных угодий',
    collectionGroup: 'nature',
    collectionSubtitle: 'Сезоны, угодья, трофеи, статьи и чат',
    curatorName: 'Охотник',
    curatorBadge: 'Охотник',
    emoji: '🦌',
    accentColor: '#92400e',
    lat: 50.2825,
    lon: 42.2145,
    zoneIds: [],
    influenceLayer: 'hunting',
    bio: 'Календарь охотничьих сезонов Алексеевского района, карта угодий за чертой станицы, фото с трофеями, памятки и живой чат охотников.',
    activeHint: 'Откройте подборку, чтобы посмотреть календарь сезонов и границы угодий.',
  },
  {
    id: 'shepherd',
    name: 'Выгул скота',
    role: 'Пастух · Два гурта коров (к мосту и к дамбе)',
    collectionGroup: 'nature',
    collectionSubtitle: 'Расписание 2 гуртов: мост и конец Набережной',
    curatorName: 'Пастух',
    curatorBadge: 'Пастух',
    emoji: '🐄',
    accentColor: '#65a30d',
    lat: 50.2932,
    lon: 42.1778,
    zoneIds: ['buzuluk-river'],
    influenceLayer: 'grazing',
    bio: 'Расписание выгона и возвращения двух стад коров с разных концов Алексеевки: Гурт №1 идёт в сторону моста Бузулука, Гурт №2 — по ул. Набережной до дамбы.',
    activeHint: 'Откройте подборку, чтобы сверить часы сбора и прогона по Набережной.',
  },
  {
    id: 'forester',
    name: 'Лесные тропы',
    role: 'Скрытный хранитель лесных троп',
    collectionGroup: 'nature',
    collectionSubtitle: 'Состояние бора, просек и тихих троп',
    curatorName: 'Лесник',
    curatorBadge: 'Лесник',
    emoji: '🌲',
    accentColor: '#166534',
    lat: 50.2826,
    lon: 42.1815,
    zoneIds: ['pine-forest-south'],
    influenceLayer: 'mushrooms',
    stealth: true,
    bio: 'Скрытный знаток бора: появляется, когда вы выбираете подборку или наводите курсор на сосновый лес.',
    activeHint: 'Наведите на сосновый лес, чтобы обнаружить Лесника.',
  },
];

/** Evaluates live reaction, seasonal relocation, and speech bubble for each archetype. */
export function evaluateArchetypeState(
  arch: CityArchetypeDef,
  season: SeasonId,
  phase: SeasonPhase,
  weather: VillageWeatherSnapshot,
): EvaluatedArchetypeState {
  const coords = arch.seasonalCoords?.[season] ?? { lat: arch.lat, lon: arch.lon };
  const cond = weather.condition;
  const isWet = cond === 'rain' || cond === 'drizzle' || cond === 'storm';
  const rainedRecently = weather.past3DaysPrecipMm >= 1.5 || isWet;
  const windy = weather.windSpeedKmh >= 22 || cond === 'storm';
  const thinIce = season === 'winter' && weather.temperatureC >= -5 && weather.temperatureC <= 2;

  switch (arch.id) {
    case 'tech-master': {
      if (windy) {
        return {
          archetype: arch, ...coords, mood: 'alert',
          statusBadge: '🔌 Проверьте ИБП!',
          speech: 'При грозе и скачках напряжения держите ПК через стабилизатор/ИБП (есть в Домотехнике) и сохраняйте файлы!',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'active',
        statusBadge: '💻 4 магазина + 3 точки',
        speech: 'Собраны все точки по ПК и ремонту: Матрица, Ремонт телефонов, Домотехника, ПВЗ Ozon для запчастей + печать в библиотеке и пеший тех-маршрут.',
        visibleOnMap: true,
      };
    }

    case 'mushroomer': {
      if (season === 'winter') {
        return {
          archetype: arch, ...coords, mood: 'offseason',
          statusBadge: '❄️ Лес под снегом',
          speech: 'Зимой грибов нет — сушу осенние белые и готовлю корзины к весне.',
          visibleOnMap: true,
        };
      }
      if (rainedRecently) {
        return {
          archetype: arch, ...coords, mood: 'hot',
          statusBadge: '🍄 Грибы пошли!',
          speech: isWet
            ? 'Идёт отличный грибной дождик! Через пару дней в сосновом бору пойдут маслята и рыжики.'
            : 'После недавнего дождя земля влажная — самое время идти в бор за маслятами и белыми!',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: season === 'autumn' ? 'active' : 'calm',
        statusBadge: season === 'autumn' ? '🍂 Осенний обход' : '🍄 Жду дождика',
        speech: season === 'autumn'
          ? 'Осенью по утренней росе уже встречаются опята и подберёзовики в восточном бору.'
          : 'В бору сейчас суховато — включите дождь или подождите осадков для большого грибного выхода!',
        visibleOnMap: true,
      };
    }

    case 'gardener': {
      if (season === 'spring') {
        if (phase === 'early') {
          return {
            archetype: arch, ...coords, mood: 'hot',
            statusBadge: '🌶️ Сеем перец!',
            speech: 'Начало весны: самое время высевать сладкий перец и баклажаны на рассаду на солнечном подоконнике!',
            visibleOnMap: true,
          };
        }
        if (phase === 'mid') {
          return {
            archetype: arch, ...coords, mood: 'hot',
            statusBadge: '🍅 Время помидоров!',
            speech: 'Середина весны: пикируем и закаляем рассаду помидоров, готовим грядки и теплицы к высадке!',
            visibleOnMap: true,
          };
        }
        return {
          archetype: arch, ...coords, mood: 'hot',
          statusBadge: '🥒 Высаживаем огурцы!',
          speech: 'Конец весны: земля наконец прогрелась — высаживаем в грунт огурцы, кабачки и зелень!',
          visibleOnMap: true,
        };
      }
      if (season === 'summer') {
        return {
          archetype: arch, ...coords, mood: isWet ? 'calm' : 'active',
          statusBadge: isWet ? '🌧️ Природа полила' : '🚿 Полив и прополка',
          speech: isWet
            ? 'Дождик сам полил грядки — можно отдохнуть в тени и проверить подвязку томатов.'
            : 'Летний огород кипит: вечерний полив огурцов, пасынкование томатов и сбор первой зелени!',
          visibleOnMap: true,
        };
      }
      if (season === 'autumn') {
        return {
          archetype: arch, ...coords, mood: 'active',
          statusBadge: '🧺 Уборка грядок',
          speech: 'Собираем поздний перец, тыквы и корни, перекапываем грядки и сажаем озимый чеснок.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'offseason',
        statusBadge: '📦 Семена к весне',
        speech: 'Зимой грядки отдыхают под снегом — перебираю семена перца и томатов к началу весны.',
        visibleOnMap: true,
      };
    }

    case 'farmer': {
      if (season === 'spring') {
        return {
          archetype: arch, ...coords, mood: isWet ? 'calm' : 'hot',
          statusBadge: isWet ? '🌧️ Ждём просушки' : '🚜 Посевная!',
          speech: isWet
            ? 'Поля намокли — техника ждёт прояснения, чтобы продолжить сев без пробуксовки.'
            : 'Весенняя посевная в разгаре! Тракторы в восточной степи сеют пшеницу и подсолнечник.',
          visibleOnMap: true,
        };
      }
      if (season === 'summer') {
        return {
          archetype: arch, ...coords, mood: 'active',
          statusBadge: '🌾 Сенокос и уход',
          speech: 'Летний сезон: косим травы на сено, обрабатываем поля и следим за созреванием бахчи.',
          visibleOnMap: true,
        };
      }
      if (season === 'autumn') {
        return {
          archetype: arch, ...coords, mood: isWet ? 'alert' : 'hot',
          statusBadge: isWet ? '⛈️ Успеть до ливня' : '🌻 Уборка урожая!',
          speech: isWet
            ? 'Дождь тормозит комбайны — ловим каждое сухое окно, чтобы убрать подсолнечник!'
            : 'Главная страда года: убираем подсолнечник, зерно и бахчу, везём урожай на ярмарку!',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'offseason',
        statusBadge: '🔧 Ремонт техники',
        speech: 'Зимой степные поля спят под снегом — перебираем тракторы и готовим семена к весенней посевной.',
        visibleOnMap: true,
      };
    }

    case 'beachgoer': {
      if (season !== 'summer') {
        return {
          archetype: arch, ...coords, mood: 'offseason',
          statusBadge: '🗓️ Ждёт лета',
          speech: 'Купальный сезон на Бузулуке ещё не открыт — встретимся летом на Пляже 1 и Остролучке!',
          visibleOnMap: false,
        };
      }
      if (isWet || cond === 'fog') {
        return {
          archetype: arch, ...coords, mood: 'calm',
          statusBadge: '☂️ Ушёл с пляжа',
          speech: 'На Бузулуке дождик — зонтики сложены, ждём возвращения солнца!',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'hot',
        statusBadge: '🏖️ Все на Бузулук!',
        speech: 'Лето в разгаре! Вода у моста и на Остролучке тёплая — идеальный день для пляжа.',
        visibleOnMap: true,
      };
    }

    case 'electrician': {
      if (windy) {
        return {
          archetype: arch, ...coords, mood: 'alert',
          statusBadge: '⚡ Аварийные номера',
          speech: 'При сильном ветре и грозе возможны перебои — держите под рукой телефон диспетчерской РЭС и ЕДДС 112.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'calm',
        statusBadge: '📞 РЭС · Пн–Пт 08–17',
        speech: 'Главное здание РЭС, расписание приёма, диспетчерская 24/7 и контакты местных электриков по дому.',
        visibleOnMap: true,
      };
    }

    case 'fisher': {
      if (season === 'winter') {
        return {
          archetype: arch, ...coords, mood: thinIce ? 'alert' : 'hot',
          statusBadge: thinIce ? '⚠️ Тонкий лёд!' : '🧊 Зимняя рыбалка',
          speech: thinIce
            ? 'Осторожно! При температуре около нуля лёд на Бузулуке и Цаплино тонкий — не выходите далеко!'
            : 'Подлёдный сезон открыт: на карте включены зимние лунки на Цаплино, Затоне Чиганак и Моховце.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: cond === 'cloudy' || cond === 'drizzle' ? 'hot' : 'active',
        statusBadge: cond === 'cloudy' || cond === 'drizzle' ? '🎣 Отличный клёв!' : '🎣 7 точек ловли',
        speech: cond === 'cloudy' || cond === 'drizzle'
          ? 'Пасмурно и без жары — карась на Чиганаке и голавль на Остролучке сегодня берут особенно активно!'
          : 'Открыты все 7 точек открытой воды из «Алексеевской рыбалки» — от Чиганака до глубокого Моховца.',
        visibleOnMap: true,
      };
    }

    case 'herbalist': {
      if (season === 'winter') {
        return {
          archetype: arch, ...coords, mood: 'offseason',
          statusBadge: '🍵 Заваривает сборы',
          speech: 'Зимой травы спят под снегом — завариваем летний Иван-чай с чабрецом и шиповником.',
          visibleOnMap: true,
        };
      }
      if (isWet) {
        return {
          archetype: arch, ...coords, mood: 'calm',
          statusBadge: '💧 Травы мокрые',
          speech: 'Мокрые травы не собирают — подождём сухого солнышка для Иван-чая и ромашки.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: season === 'summer' ? 'hot' : 'active',
        statusBadge: season === 'summer' ? '🌿 Сбор Иван-чая' : season === 'autumn' ? '🍒 Сбор шиповника' : '🌼 Весенние травы',
        speech: season === 'summer'
          ? 'Сухой солнечный день — идём на опушку бора за Иван-чаем и в степь за чабрецом!'
          : season === 'autumn'
            ? 'У Цаплино поспел шиповник и боярышник — отличный витаминный сбор на зиму.'
            : 'На пойменном лугу Бузулука распускаются первые весенние травы и ромашка.',
        visibleOnMap: true,
      };
    }

    case 'medical': {
      return {
        archetype: arch, ...coords, mood: 'active',
        statusBadge: '🏥 ЦРБ · 2 стомат. · 4 аптеки',
        speech: 'Все медучреждения станицы: Поликлиника и стационар ЦРБ, лаборатория анализов, рентген, две стоматологии, 4 аптеки и ветклиника у плотины.',
        visibleOnMap: true,
      };
    }

    case 'construction': {
      return {
        archetype: arch, ...coords, mood: 'active',
        statusBadge: '🧱 5 стройбаз и хозтоваров',
        speech: 'Стройматериалы, лес, металл и хозтовары: базы на северном и южном выездах (Строймастер, Коммунальная 36, Красногвардейская 2Б), Металдонстрой и Хозтовары в центре.',
        visibleOnMap: true,
      };
    }

    case 'hunter': {
      if (season === 'autumn') {
        return {
          archetype: arch, ...coords, mood: 'hot',
          statusBadge: '🦆 Осенний пролёт открыт',
          speech: 'Главный охотничий сезон в Алексеевском районе: осенний пролёт утки на пойме и полевая дичь в восточной степи!',
          visibleOnMap: true,
        };
      }
      if (season === 'winter') {
        return {
          archetype: arch, ...coords, mood: 'active',
          statusBadge: '🦊 Тропа на пушного',
          speech: 'Зимний сезон по первому снегу: заяц-русак и лисица в восточных балках. Не забывайте путёвку и яркий жилет!',
          visibleOnMap: true,
        };
      }
      if (season === 'spring') {
        return {
          archetype: arch, ...coords, mood: 'hot',
          statusBadge: '🦆 Весеннее окно 10 дн.',
          speech: 'Короткое весеннее окно на селезня с подсадной и вальдшнепа на тяге — проверяйте приказ по Волгоградской области.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'calm',
        statusBadge: '🗓️ Подготовка к августу',
        speech: 'Летнее межсезонье тишины: готовим снаряжение, тренируем собак и ждём августовского открытия по полевой дичи.',
        visibleOnMap: true,
      };
    }

    case 'shepherd': {
      if (season === 'winter') {
        return {
          archetype: arch, ...coords, mood: 'offseason',
          statusBadge: '❄️ Стойловый сезон',
          speech: 'Зимой коровы на тёплых дворах — выгон двух гуртов к мосту и к дамбе возобновим весной в апреле.',
          visibleOnMap: true,
        };
      }
      if (cond === 'storm') {
        return {
          archetype: arch, ...coords, mood: 'alert',
          statusBadge: '⛈️ Гоним стадо раньше!',
          speech: 'Надвигается гроза — оба гурта (от моста и от дамбы) возвращаются по Набережной раньше расписания!',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'active',
        statusBadge: '🐄 2 гурта · 06:00 и 06:15',
        speech: 'Два гурта с разных концов Алексеевки: №1 уходит в сторону моста Бузулука (06:00), №2 — по всей ул. Набережной до дамбы (06:15).',
        visibleOnMap: true,
      };
    }

    case 'runner': {
      if (cond === 'storm') {
        return {
          archetype: arch, ...coords, mood: 'calm',
          statusBadge: '🏠 Разминка дома',
          speech: 'В грозу пробежку по улице переносим на разминку в помещении.',
          visibleOnMap: true,
        };
      }
      return {
        archetype: arch, ...coords, mood: 'active',
        statusBadge: season === 'winter' ? '🏃 Зимний круг 3.8 км' : '🏃 На пробежке',
        speech: season === 'winter'
          ? 'Зимой бегаю по расчищенному центральному кругу от стадиона к набережной.'
          : 'Хорошая погода для пробежки! Доступны маршруты через стадион, Северный и сосновый бор.',
        visibleOnMap: true,
      };
    }

    default: {
      return {
        archetype: arch, ...coords, mood: 'calm',
        statusBadge: '🌲 В лесу',
        speech: arch.bio,
        visibleOnMap: true,
      };
    }
  }
}
