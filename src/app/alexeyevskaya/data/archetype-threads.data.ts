import {
  ALEX_FOREST_TRAIL_SPOTS,
  ALEX_HERB_SPOTS,
  ALEX_INFLUENCE_AREAS,
  ALEX_MUSHROOM_SPOTS,
  ALEX_THEMATIC_SPOTS,
  BUZULUK_BEACHES,
  HUNTING_SEASONS,
  evaluateHarvestWindow,
} from './archetypes-layers';
import {
  ArchetypeThreadConfig,
  EvaluatedArchetypeThread,
  MediaGalleryItem,
  ThreadQuickPlace,
} from './archetype-threads.types';
import { SeasonId } from './village-seasons';

/** Unified community threads for herbalist, mushroomer, and forester (extensible to any archetype). */
export const ARCHETYPE_THREADS: Readonly<Record<string, ArchetypeThreadConfig>> = {
  herbalist: {
    archetypeId: 'herbalist',
    headline: 'Подборка «Травы и чай» · ведёт Травник',
    summary: 'Подсвечивает леса и все точки сбора трав вокруг Алексеевской: чёбр, Иван-чай, шалфей, ромашка и шиповник.',
    highlightLayers: ['herbs', 'mushrooms'],
    upcomingEvents: [
      {
        id: 'ev-herb-spring-summer',
        title: 'Весенне-летний сезон чая',
        dateLabel: 'Май – Август',
        icon: '🌿',
        accentColor: '#10b981',
        seasons: ['spring', 'summer'],
        placeId: 'herb-thyme',
        description: 'Главное окно станичного травника: сперва степной чёбр и шалфей, затем большой сбор Иван-чая у бора.',
      },
      {
        id: 'ev-herb-thyme-window',
        title: 'Окно сбора чёбра',
        dateLabel: 'Конец мая – Июль',
        icon: '🟣',
        accentColor: '#059669',
        seasons: ['spring', 'summer'],
        placeId: 'herb-thyme',
        description: 'Южный степной склон прогревается быстрее всего — чёбр даёт максимум аромата на старте цветения.',
      },
      {
        id: 'ev-herb-ivanchai-window',
        title: 'Ферментация Иван-чая',
        dateLabel: 'Июнь – Август',
        icon: '🌸',
        accentColor: '#db2777',
        seasons: ['summer'],
        placeId: 'herb-ivanchai',
        description: 'Солнечная опушка соснового бора: собираем лист до пуха и ферментируем ароматный тёмный чай.',
      },
      {
        id: 'ev-herb-sage-window',
        title: 'Сбор шалфея у Бузулука',
        dateLabel: 'Июнь – Июль',
        icon: '🪻',
        accentColor: '#7c3aed',
        seasons: ['spring', 'summer'],
        placeId: 'herb-sage',
        description: 'Ароматные фиолетовые свечки шалфея на сухом взгорье над поймой реки.',
      },
      {
        id: 'ev-herb-rosehip-autumn',
        title: 'Осенний шиповник у Цаплино',
        dateLabel: 'Сентябрь – Октябрь',
        icon: '🍒',
        accentColor: '#dc2626',
        seasons: ['autumn', 'winter'],
        placeId: 'herb-rosehip',
        description: 'Витаминные плоды к зимним чаям — собираем до первых сильных морозов.',
      },
    ],
    seedComments: [
      {
        id: 'c-herb-1',
        author: 'Денис · Травник',
        roleBadge: 'Ведущий треда',
        avatar: '🌿',
        text: 'Утром прошёлся по южному склону — чёбр уже набирает цвет и пахнет на всю степь! Лучше идти с ножницами до 11 утра, пока сухо.',
        createdAtLabel: 'Вчера, 09:40',
        likes: 12,
        placeId: 'herb-thyme',
        placeLabel: 'Степной склон · Чёбр',
      },
      {
        id: 'c-herb-2',
        author: 'Ольга с Набережной',
        roleBadge: 'Станичница',
        avatar: '🪻',
        text: 'Над поймой Бузулука в этом году отличный шалфей. Сушу в тени на веранде и добавляю по пару листиков к Иван-чаю.',
        createdAtLabel: '2 дня назад',
        likes: 9,
        placeId: 'herb-sage',
        placeLabel: 'Солнечное взгорье · Шалфей',
      },
      {
        id: 'c-herb-3',
        author: 'Баба Нина',
        roleBadge: 'Знаток трав',
        avatar: '🌸',
        text: 'Кто пойдёт за Иван-чаем к сосновому бору — берите только середину стебля, нижние листья грубые. Вчера заварили первую партию — янтарный!',
        createdAtLabel: '4 дня назад',
        likes: 18,
        placeId: 'herb-ivanchai',
        placeLabel: 'Поляна Иван-чая',
      },
    ],
    articles: [
      {
        id: 'art-thyme',
        title: 'Степной чёбр (чабрец): где искать за станицей и как заваривать',
        subtitle: 'Местная классика степных склонов',
        icon: '🌿',
        readMinutes: 3,
        seasons: ['spring', 'summer'],
        herbTag: 'Чёбр',
        coverUrl: 'places/herb-thyme.svg',
        excerpt: 'Почему наш степной чёбр ароматнее садового, в какое окно его срезать и с чем он лучше всего раскрывается в чайнике.',
        sections: [
          {
            heading: 'Когда открывается окно сбора',
            body: 'На прогреваемых склонах за Алексеевской чёбр начинает цвести в конце мая и держит пик эфирных масел весь июнь и первую половину июля. Идти нужно в сухой солнечный день после схода росы.',
          },
          {
            heading: 'Бережный сбор и сушка',
            body: 'Срезайте только верхние 6–8 см цветущих побегов ножницами или секатором — выдёргивать кустик с корнем нельзя, он живёт много лет. Сушите тонким слоем в тени на бумаге 4–5 дней.',
          },
          {
            heading: 'Станичный рецепт чая',
            body: 'Щепотка чёбра + чайная ложка ферментированного Иван-чая на 500 мл воды ~90°C. Настаивать 7 минут — получается мягкий вечерний напиток с медовым степным ароматом.',
          },
        ],
      },
      {
        id: 'art-ivanchai',
        title: 'Станичный Иван-чай: окно сбора и домашняя ферментация',
        subtitle: 'Опушка южного соснового бора',
        icon: '🌸',
        readMinutes: 4,
        seasons: ['summer', 'autumn'],
        herbTag: 'Иван-чай',
        coverUrl: 'places/herb-ivanchai.svg',
        excerpt: 'Пошаговая памятка от местных травников: как подвялить, скрутить и просушить кипрей, чтобы чай получился насыщенным.',
        sections: [
          {
            heading: 'Окно сбора у соснового бора',
            body: 'Кипрей собирают с середины июня по август, пока на верхушке ещё нет белого пуха. Проведите рукой сверху вниз по стеблю, оставляя 3–4 цветка для пчёл и семян.',
          },
          {
            heading: 'Простая ферментация дома',
            body: '1) Подвяльте листья в тени 12 часов, чтобы они стали мягкими. 2) Скрутите в ладонях или пропустите через мясорубку. 3) Укройте влажной тканью на 18–24 часа до фруктового запаха, затем подсушите в духовке при 80–90°C с приоткрытой дверцей.',
          },
          {
            heading: 'Хранение',
            body: 'Через 2–3 недели в стеклянной банке вкус «дозревает» и становится глубже. Отлично сочетается с нашим чёбром, мятой и осенним шиповником.',
          },
        ],
      },
      {
        id: 'art-sage',
        title: 'Шалфей у Бузулука: полезные свойства и заготовка',
        subtitle: 'Солнечное взгорье над поймой',
        icon: '🪻',
        readMinutes: 3,
        seasons: ['spring', 'summer', 'winter'],
        herbTag: 'Шалфей',
        coverUrl: 'places/herb-sage.svg',
        excerpt: 'Как отличить ароматный степной шалфей, когда снимать лист и почему в зимнем сборе его кладут понемногу.',
        sections: [
          {
            heading: 'Где и когда собирать',
            body: 'Шалфей любит сухие, открытые солнцу взгорья вдоль Бузулука. Лучшее время — с конца мая по июль в фазе бутонизации и начала цветения, когда листья серебристые и слегка бархатистые.',
          },
          {
            heading: 'Как сушить без потери аромата',
            body: 'Свяжите небольшие пучки и подвесьте под навесом в проветриваемой тени, либо разложите на сетке. Прямое солнце быстро выветривает эфирные масла.',
          },
          {
            heading: 'В зимних чаях и настоях',
            body: 'Шалфей очень концентрированный: на целый чайник хватает 2–3 сушёных листиков. Зимой он отлично согревает и смягчает горло в паре с липовым мёдом и шиповником.',
          },
        ],
      },
    ],
  },

  mushroomer: {
    archetypeId: 'mushroomer',
    headline: 'Подборка «Грибы и лес» · ведёт Грибник',
    summary: 'Сводка влажности, окна выхода маслят, рыжиков и осенних опят, плюс живые сообщения с опушек.',
    highlightLayers: ['mushrooms'],
    upcomingEvents: [
      {
        id: 'ev-mush-rain',
        title: 'Выход маслят после дождя',
        dateLabel: 'Через 2–3 дня после осадков',
        icon: '🌧️',
        accentColor: '#15803d',
        seasons: ['spring', 'summer', 'autumn'],
        placeId: 'mush-pine-boletus',
        description: 'Тёплый дождь в южном сосновом бору запускает быстрый слой молодых маслят на песчаных просеках.',
      },
      {
        id: 'ev-mush-autumn',
        title: 'Пик рыжиков и подберёзовиков',
        dateLabel: 'Сентябрь – Октябрь',
        icon: '🍄',
        accentColor: '#ea580c',
        seasons: ['autumn'],
        placeId: 'mush-east-birch',
        description: 'Прохладные утренние туманы в восточном бору за Цаплино — главное грибное время станицы.',
      },
    ],
    seedComments: [
      {
        id: 'c-mush-1',
        author: 'Сергей · Южный бор',
        roleBadge: 'Грибник',
        avatar: '🍄',
        text: 'После вчерашнего дождика на краю соснового бора полезли мелкие маслята. К выходным можно идти с корзинкой к 06:30!',
        createdAtLabel: 'Сегодня, 08:15',
        likes: 14,
        placeId: 'mush-pine-boletus',
        placeLabel: 'Южный бор · Маслята',
      },
      {
        id: 'c-mush-2',
        author: 'Анна',
        roleBadge: 'Станичница',
        avatar: '🧺',
        text: 'В восточном бору за Цаплино трава ещё влажная — видели пару крепких подберёзовиков вдоль старой дороги.',
        createdAtLabel: '2 дня назад',
        likes: 7,
        placeId: 'mush-east-birch',
        placeLabel: 'Восточный бор · Подберёзовики',
      },
    ],
    articles: [
      {
        id: 'art-mush-pine',
        title: 'Маслята и рыжики южного бора: как читать погоду',
        subtitle: 'Короткая памятка грибника',
        icon: '🍄',
        readMinutes: 2,
        seasons: ['summer', 'autumn'],
        coverUrl: 'places/forest-mushrooms.svg',
        excerpt: 'Почему один ливень не гарантирует слой и сколько дней ждать после тёплого дождя.',
        sections: [
          {
            heading: 'Правило трёх дней',
            body: 'Песчаная почва в южном бору быстро впитывает воду. Если за 3 дня выпало от 5–10 мм осадков и ночи тёплые, первые шляпки маслят появляются на солнечных просеках через 48–72 часа.',
          },
          {
            heading: 'Ориентиры',
            body: 'Маслята любят молодой сосняк по краю бора, а за подберёзовиками и опятами лучше ехать в смешанный восточный лес за Цаплино.',
          },
        ],
      },
    ],
  },

  runner: {
    archetypeId: 'runner',
    headline: 'Чат спортсменов · ведёт Спортсмен',
    summary: 'Общение бегунов и любителей воркаута станицы, состояние дорожек, совместные утренние пробежки и 3 беговых маршрута.',
    highlightLayers: ['running'],
    upcomingEvents: [
      {
        id: 'ev-run-sat',
        title: 'Субботняя пробежка 5 км у стадиона',
        dateLabel: 'Каждую Сб · 08:00',
        icon: '🏃',
        accentColor: '#f97316',
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        placeId: 'sport-workout',
        description: 'Дружеский общий старт от турников у стадиона в спокойном разговорном темпе ~5:30–6:00/км.',
      },
      {
        id: 'ev-run-pine',
        title: 'Трейл по сосновому бору 4.6 км',
        dateLabel: 'Вс · 09:00 (сухая тропа)',
        icon: '🌲',
        accentColor: '#ea580c',
        seasons: ['spring', 'summer', 'autumn'],
        placeId: 'sport-park-warmup',
        description: 'Мягкая хвойная грунтовка в сторону Усть-Бузулука — отлично разгружает колени.',
      },
    ],
    seedComments: [
      {
        id: 'c-run-1',
        author: 'Артём · Стадион',
        roleBadge: 'Спортсмен',
        avatar: '🏃',
        text: 'Сегодня в 07:15 бежал круг по Набережной — ветра почти нет, асфальт сухой! Кто в субботу на 08:00 к стадиону на лёгкие 5 км?',
        createdAtLabel: 'Сегодня, 08:20',
        likes: 11,
        placeId: 'sport-workout',
        placeLabel: 'Воркаут · Турники',
      },
      {
        id: 'c-run-2',
        author: 'Мария',
        roleBadge: 'Бегунья',
        avatar: '👟',
        text: 'Я приду в субботу! В парке после 18:30 сейчас классно делать растяжку и заминку — тень и фонари уже горят.',
        createdAtLabel: 'Вчера, 19:45',
        likes: 8,
        placeId: 'sport-park-warmup',
        placeLabel: 'Аллея парка',
      },
      {
        id: 'c-run-3',
        author: 'Илья · Северный',
        roleBadge: 'Воркаут',
        avatar: '💪',
        text: 'На школьной площадке вчера играли в баскетбол до заката — сетки целые, покрытие ровное.',
        createdAtLabel: '2 дня назад',
        likes: 6,
        placeId: 'sport-school-court',
        placeLabel: 'Площадка СОШ',
      },
    ],
    articles: [
      {
        id: 'art-run-routes',
        title: 'Где лучше бегать в Алексеевской в разную погоду',
        subtitle: 'Гид по 3 маршрутам станицы',
        icon: '🏃',
        readMinutes: 2,
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        coverUrl: 'places/sport-stadium.svg',
        excerpt: 'Как выбрать круг между стадионом, Набережной и сосновым бором в жару, ветер или мороз.',
        sections: [
          {
            heading: 'Летняя жара и тень',
            body: 'В июле выходите до 08:30 или выбирайте сосновую трейл-тропу и тенистую аллею парка. Воду удобно докупить в Магните или Пятёрочке прямо по кругу.',
          },
          {
            heading: 'Зима и ветер',
            body: 'Зимой центральный круг (Стадион → Центр → Набережная) расчищен лучше всего; в сильный западный ветер с Бузулука комфортнее бежать утренний круг в пос. Северный.',
          },
        ],
      },
    ],
  },

  beachgoer: {
    archetypeId: 'beachgoer',
    headline: 'Пляжи Бузулука · отзывы и вода',
    summary: 'Сводка по чистоте берега, температуре воды и свободным местам на пляжах Бузулука и Остролучки.',
    highlightLayers: ['beaches'],
    upcomingEvents: [
      {
        id: 'ev-beach-open',
        title: 'Открытие купального сезона на Бузулуке',
        dateLabel: 'Июнь – Август',
        icon: '☀️',
        accentColor: '#06b6d4',
        seasons: ['summer'],
        placeId: 'beach-bridge-1',
        description: 'Когда вода у моста прогревается выше +21°C — собираемся на Пляж 1 и Остролучку!',
      },
    ],
    seedComments: [
      {
        id: 'c-beach-1',
        author: 'Елена',
        roleBadge: 'Пляжница',
        avatar: '🏖️',
        text: 'На Пляже 1 у моста сегодня песок чистый и вода прозрачная! С детьми отлично до полудня, потом лучше перебраться в тень ив на Остролучку.',
        createdAtLabel: 'Вчера, 15:10',
        likes: 15,
        placeId: 'beach-bridge-1',
        placeLabel: 'Пляж 1 у моста',
      },
      {
        id: 'c-beach-2',
        author: 'Максим',
        roleBadge: 'Станичник',
        avatar: '⛱️',
        text: 'На Остролучке-2 вода чуть свежее и глубже — супер для тех, кто любит именно поплавать, а не стоять у берега.',
        createdAtLabel: '3 дня назад',
        likes: 9,
        placeId: 'beach-ostroluchka-2',
        placeLabel: 'Остролучка 2',
      },
    ],
    articles: [
      {
        id: 'art-beach-guide',
        title: '4 лучших места для купания в станице Алексеевской',
        subtitle: 'Сравнение берега, тени и глубины',
        icon: '🏖️',
        readMinutes: 2,
        seasons: ['summer', 'spring'],
        coverUrl: 'places/fishing/buzuluk_summer.jpg',
        excerpt: 'Куда ехать с маленькими детьми, где есть естественная тень и где вода прогревается раньше всего.',
        sections: [
          {
            heading: 'Для семьи и детей',
            body: 'Пляж 1 у моста и отмель Остролучки 1 — самый пологий песчаный вход и спокойная глубина у берега.',
          },
          {
            heading: 'Для плавания и тишины',
            body: 'Остролучка 2 у пристани даёт чистый глубокий плёс до 3 метров и красивые вечерние закаты над Бузулуком.',
          },
        ],
      },
    ],
  },

  hunter: {
    archetypeId: 'hunter',
    headline: 'Охота и охотничьи сезоны · ведёт Охотник',
    summary: 'Календарь сезонов Волгоградской области, границы угодий за чертой станицы, фото с трофеями, статьи и живой чат охотников.',
    highlightLayers: ['hunting'],
    upcomingEvents: [
      {
        id: 'ev-hunt-spring',
        title: 'Весеннее окно (селезень / вальдшнеп)',
        dateLabel: 'Апрель · 10 дней',
        icon: '🦆',
        accentColor: '#0284c7',
        seasons: ['spring'],
        placeId: 'area-hunting-floodplain',
        description: 'Традиционная весенняя охота из укрытия с подсадной уткой и на вечерней тяге.',
      },
      {
        id: 'ev-hunt-autumn',
        title: 'Открытие по водоплавающей и степной дичи',
        dateLabel: 'Август – Ноябрь',
        icon: '🌾',
        accentColor: '#d97706',
        seasons: ['summer', 'autumn'],
        placeId: 'area-hunting-steppe',
        description: 'Главное открытие сезона: перепел, куропатка в восточной степи и осенний пролёт утки на старицах.',
      },
      {
        id: 'ev-hunt-winter',
        title: 'Зимний сезон по пушному зверю',
        dateLabel: 'Ноябрь – Февраль',
        icon: '🦊',
        accentColor: '#475569',
        seasons: ['winter'],
        placeId: 'area-hunting-steppe',
        description: 'Заяц-русак и лисица в восточных балках по первому снегу.',
      },
    ],
    seedComments: [
      {
        id: 'c-hunt-1',
        author: 'Николай · Охотник',
        roleBadge: 'Ведущий треда',
        avatar: '🦌',
        text: 'На зорьке за Моховцом прошёл хороший косяк кряквы. Напоминаю ребятам — путёвки в общество лучше брать заранее в будни до 16:00.',
        createdAtLabel: 'Вчера, 07:30',
        likes: 16,
        placeId: 'area-hunting-floodplain',
        placeLabel: 'Пойма за Моховцом',
      },
      {
        id: 'c-hunt-2',
        author: 'Владимир',
        roleBadge: 'Степной охотник',
        avatar: '🐕',
        text: 'С дратхааром прошли восточные балки за Цаплино — перепела в этом году хватает, трава сухая. Всем ни пуха ни пера!',
        createdAtLabel: '3 дня назад',
        likes: 12,
        placeId: 'area-hunting-steppe',
        placeLabel: 'Восточные степные угодья',
      },
    ],
    articles: [
      {
        id: 'art-hunt-prep',
        title: 'Памятка охотника Алексеевского района: сроки и путёвки',
        subtitle: 'Степь и пойма Бузулука',
        icon: '🦌',
        readMinutes: 3,
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        coverUrl: 'places/hunting-grounds.svg',
        excerpt: 'Где границы угодий, как подготовиться к утренней зорьке и какие правила безопасности обязательны в степи.',
        sections: [
          {
            heading: 'Границы и дистанция от жилья',
            body: 'Стрельба ближе 200 метров от жилых построек станицы строго запрещена. Все рабочие угодья расположены восточнее озера Цаплино и в пойме южнее Моховца.',
          },
          {
            heading: 'Сборы на зорьку',
            body: 'Обязательны охотничий билет, РОХа, путёвка/разрешение на добычу, яркий сигнальный элемент на групповой охоте и термос с чаем.',
          },
        ],
      },
      {
        id: 'art-hunt-trophies',
        title: 'Осенний пролёт утки на старицах Бузулука',
        subtitle: 'Тактика зорьки и маскировка',
        icon: '🦆',
        readMinutes: 3,
        seasons: ['autumn', 'spring'],
        coverUrl: 'places/fishing/chiganak_zaton.jpg',
        excerpt: 'Как выбрать скрадок в камыше, на какую погоду идёт северная утка и как правильно выставить чучела.',
        sections: [
          {
            heading: 'Погода на пролёт',
            body: 'Лучший лёт в Алексеевском районе — при прохладном северном ветре и низкой облачности, когда птица идёт ниже вдоль русла и стариц.',
          },
          {
            heading: 'Бережное отношение к природе',
            body: 'Всегда забирайте стреляные гильзы из камыша и не оставляйте мусор на стоянках — чистые угодья возвращают дичь из года в год.',
          },
        ],
      },
    ],
  },

  gardener: {
    archetypeId: 'gardener',
    headline: 'Огород и рассада · календарь и статьи Огородника',
    summary: 'Подробный гид по срокам посева перца, томатов и огурцов в климате Алексеевской, памятки по поливу и витрина местных товаров.',
    defaultTab: 'articles',
    highlightLayers: ['gardens'],
    upcomingEvents: [
      {
        id: 'ev-gard-pepper',
        title: 'Посев перца и баклажанов на рассаду',
        dateLabel: 'Февраль – Начало марта',
        icon: '🌶️',
        accentColor: '#dc2626',
        seasons: ['winter', 'spring'],
        placeId: 'area-gardens-center',
        description: 'Сладкий перец всходит 10–14 дней — начинаем посев заранее на тёплом солнечном подоконнике с досветкой.',
      },
      {
        id: 'ev-gard-tomato',
        title: 'Посев и пикировка томатов',
        dateLabel: 'Март – Апрель',
        icon: '🍅',
        accentColor: '#ea580c',
        seasons: ['spring'],
        placeId: 'area-gardens-severny',
        description: 'Главное весеннее окно для рассады помидоров: пикировка после 2 настоящих листьев и закаливание на веранде.',
      },
      {
        id: 'ev-gard-cucumber',
        title: 'Высадка огурцов и кабачков в грунт',
        dateLabel: 'Май (после заморозков)',
        icon: '🥒',
        accentColor: '#16a34a',
        seasons: ['spring', 'summer'],
        placeId: 'area-gardens-center',
        description: 'В Алексеевской почва надёжно прогревается к середине мая — высаживаем огурцы, кабачки и зелень под укрывной.',
      },
      {
        id: 'ev-gard-garlic',
        title: 'Осенняя уборка и озимый чеснок',
        dateLabel: 'Сентябрь – Октябрь',
        icon: '🧄',
        accentColor: '#65a30d',
        seasons: ['autumn'],
        placeId: 'area-gardens-severny',
        description: 'Убираем тыквы и поздний перец, вносим перегной и высаживаем озимый чеснок за 3 недели до устойчивых морозов.',
      },
    ],
    seedComments: [
      {
        id: 'c-gard-1',
        author: 'Галина Петровна',
        roleBadge: 'Огородник',
        avatar: '🌱',
        text: 'Сладкий перец в этом году замочила 20 февраля — взошёл дружно за 8 дней! На пятничном базаре уже спрашивали рассаду ранних томатов.',
        createdAtLabel: 'Вчера, 11:20',
        likes: 17,
        placeId: 'area-gardens-center',
        placeLabel: 'Огороды станицы',
      },
      {
        id: 'c-gard-2',
        author: 'Виктор · Северный',
        roleBadge: 'Теплицы',
        avatar: '🍅',
        text: 'В Fix Price завезли удобные кассеты и торфяные стаканчики, а семена перца «Подарок Молдовы» брал в Хозтоварах на Советском.',
        createdAtLabel: '2 дня назад',
        likes: 11,
        placeId: 'area-gardens-severny',
        placeLabel: 'Сады Северного',
      },
    ],
    articles: [
      {
        id: 'art-gard-pepper',
        title: 'Посев сладкого перца на рассаду: точные сроки и секреты всходов',
        subtitle: 'Приближающийся посев · Февраль – Март',
        icon: '🌶️',
        readMinutes: 3,
        seasons: ['winter', 'spring'],
        herbTag: 'Перец',
        coverUrl: 'places/posters/garden-pepper.svg',
        excerpt: 'Почему перец нельзя сеять слишком поздно, какая температура нужна для дружных петелек и как не залить рассаду.',
        sections: [
          {
            heading: 'Когда сеять в Волгоградской области',
            body: 'Для теплиц перец высевают 15–25 февраля, для открытого грунта — с 25 февраля по 10 марта. К моменту высадки в мае кусту нужно 65–75 дней.',
          },
          {
            heading: 'Температура и грунт',
            body: 'До появления всходов держите контейнеры в тепле +25…+27°C (не на холодном стекле!). Грунт берите рыхлый, с перлитом или речным песком.',
          },
          {
            heading: 'Осторожно с пикировкой',
            body: 'Перец не любит травму корней — лучше сразу сеять по 1–2 семечка в отдельные стаканчики 200 мл и потом просто перевалить в пол-литра.',
          },
        ],
      },
      {
        id: 'art-gard-tomato',
        title: 'Посев томатов: от семечка до крепкой коренастой рассады',
        subtitle: 'Весенний календарь · Март – Апрель',
        icon: '🍅',
        readMinutes: 4,
        seasons: ['winter', 'spring'],
        herbTag: 'Томаты',
        coverUrl: 'places/posters/garden-tomato.svg',
        excerpt: 'Какие сорта лучше держат летнюю жару в Алексеевской, как избежать вытягивания и когда выносить рассаду на закалку.',
        sections: [
          {
            heading: 'Сроки посева помидоров',
            body: 'Высокорослые (индетерминантные) сорта для теплиц сеют 5–15 марта, а грунтовые среднеспелые томаты — 15–28 марта.',
          },
          {
            heading: 'Чтобы рассада не вытягивалась',
            body: 'Сразу после всходов снизьте температуру на 5 дней до +16…+18°C и дайте максимум света. Поливайте тёплой водой утром, под корень.',
          },
          {
            heading: 'Высадка в открытый грунт',
            body: 'За 10 дней до высадки начинайте выносить ящики в тень на улицу. Высаживайте после 10–15 мая, когда земля на глубине 10 см прогреется до +15°C.',
          },
        ],
      },
      {
        id: 'art-gard-cucumber',
        title: 'Огурцы и кабачки на степной грядке: старт в мае и защита от жары',
        subtitle: 'Поздняя весна и лето',
        icon: '🥒',
        readMinutes: 3,
        seasons: ['spring', 'summer'],
        herbTag: 'Огурцы',
        coverUrl: 'places/posters/garden-cucumber.svg',
        excerpt: 'Как сажать огурцы в тёплую лунку, зачем нужна мульча из соломы и почему поливать лучше тёплой отстоянной водой.',
        sections: [
          {
            heading: 'Посадка в прогретую почву',
            body: 'В станице огурцы высаживают в грунт после Николы Вешнего (середина–конец мая). В лунку добавьте перегной и золу.',
          },
          {
            heading: 'Защита в июльский зной',
            body: 'Замульчируйте грядки скошенной травой или соломой слоем 5 см и натяните притеняющую сетку — огурцы не будут горчить даже при +34°C.',
          },
        ],
      },
      {
        id: 'art-gard-autumn',
        title: 'Подготовка грядок под зиму и посадка озимого чеснока',
        subtitle: 'Осень на участке',
        icon: '🧄',
        readMinutes: 2,
        seasons: ['autumn', 'winter'],
        herbTag: 'Чеснок',
        coverUrl: 'places/posters/garden-garlic.svg',
        excerpt: 'Когда сажать озимый чеснок в Алексеевской, чтобы он успел укорениться и не пророс раньше срока.',
        sections: [
          {
            heading: 'Оптимальное окно',
            body: 'Лучшее время для озимого чеснока — первая половина октября. Глубина посадки — 6–8 см, сверху лёгкий слой перегноя или листвы.',
          },
        ],
      },
    ],
  },

  shepherd: {
    archetypeId: 'shepherd',
    headline: 'Выгул скота · чат и сводка пастухов',
    summary: 'Оперативные сообщения по выгону и возвращению Гурта №1 (к мосту) и Гурта №2 (к дамбе по Набережной).',
    highlightLayers: ['grazing'],
    upcomingEvents: [
      {
        id: 'ev-herd-morning',
        title: 'Утренний выгон: Гурт №1 (06:00) и №2 (06:15)',
        dateLabel: 'Ежедневно · Апр–Окт',
        icon: '🌅',
        accentColor: '#65a30d',
        seasons: ['spring', 'summer', 'autumn'],
        placeId: 'area-grazing-bridge',
        description: 'Выводите коров к переулкам за 10 минут до прохода стада.',
      },
      {
        id: 'ev-herd-evening',
        title: 'Вечернее возвращение в станицу',
        dateLabel: '19:45–20:40 · оба гурта',
        icon: '🏠',
        accentColor: '#ca8a04',
        seasons: ['spring', 'summer', 'autumn'],
        placeId: 'area-grazing-dam',
        description: 'Гурт №1 возвращается от моста к 20:00, Гурт №2 идёт по Набережной от дамбы к 20:15.',
      },
    ],
    seedComments: [
      {
        id: 'c-herd-1',
        author: 'Пастух Василий (Гурт №1)',
        roleBadge: 'Пастух · Мост',
        avatar: '🐄',
        text: 'Сегодня трава у моста сочная, стадо спокойно пасётся у воды. Вечером пригоним ровно к 19:50.',
        createdAtLabel: 'Сегодня, 08:40',
        likes: 10,
        placeId: 'area-grazing-bridge',
        placeLabel: 'Луга у моста',
      },
      {
        id: 'c-herd-2',
        author: 'Александр (Гурт №2)',
        roleBadge: 'Пастух · Дамба',
        avatar: '🏞️',
        text: 'Северный гурт прошёл по Набережной до дамбы без задержек. Просьба к жителям Юбилейного закрывать калитки на обратном ходе после 20:10.',
        createdAtLabel: 'Вчера, 19:15',
        likes: 8,
        placeId: 'area-grazing-dam',
        placeLabel: 'За дамбой (Набережная)',
      },
    ],
    articles: [
      {
        id: 'art-herd-rules',
        title: 'Памятка по выгулу скота: два гурта и безопасность на дорогах',
        subtitle: 'Для владельцев и водителей станицы',
        icon: '🐄',
        readMinutes: 2,
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        coverUrl: 'places/posters/herd-pasture.svg',
        excerpt: 'Как распределены южный и северный гурты, во сколько стадо пересекает Набережную и что делать в грозу.',
        sections: [
          {
            heading: 'Два направления с разных концов станицы',
            body: 'Чтобы не перегружать центр станицы, выпас разделён на два гурта: южный Гурт №1 уходит к мосту через Бузулук, а северный Гурт №2 идёт вдоль всей Набережной до дамбы.',
          },
          {
            heading: 'В жаркую погоду и грозу',
            body: 'При температуре выше +32°C дневной перерыв на водопой и тень увеличивается на 30–40 минут. При шквалистом ветре и грозе пастухи гонят стадо домой заранее.',
          },
        ],
      },
    ],
  },

  forester: {
    archetypeId: 'forester',
    headline: 'Подборка «Лесные тропы» · ведёт Лесник',
    summary: 'Оперативная сводка по лесным тропам, пожарной обстановке и бережному сбору вокруг Алексеевской.',
    highlightLayers: ['forest-trails', 'mushrooms'],
    upcomingEvents: [
      {
        id: 'ev-for-fire',
        title: 'Сухой режим в сосновом бору',
        dateLabel: 'Июнь – Август',
        icon: '🔥',
        accentColor: '#f59e0b',
        seasons: ['summer'],
        placeId: 'forest-fire-post',
        description: 'В сухую жару запрещено разводить костры в хвойном лесу — берегите южный бор.',
      },
      {
        id: 'ev-for-trails',
        title: 'Расчистка лесных просек',
        dateLabel: 'Весна и Осень',
        icon: '🌲',
        accentColor: '#166534',
        seasons: ['spring', 'autumn'],
        placeId: 'forest-ust-buzuluk-trail',
        description: 'Проверка троп к Усть-Бузулуку и подходов к полянам сбора трав.',
      },
    ],
    seedComments: [
      {
        id: 'c-for-1',
        author: 'Лесник Пётр',
        roleBadge: 'Хранитель бора',
        avatar: '🌲',
        text: 'Убрали пару упавших веток на южной тропе после ветра. Прошу всех травников и грибников не оставлять пакеты на опушке.',
        createdAtLabel: 'Вчера, 17:20',
        likes: 21,
        placeId: 'forest-ust-buzuluk-trail',
        placeLabel: 'Сосновая тропа',
      },
    ],
    articles: [
      {
        id: 'art-forester-rules',
        title: 'Правила тихого леса у станицы Алексеевской',
        subtitle: 'Памятка для прогулок и сборов',
        icon: '🌲',
        readMinutes: 2,
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        coverUrl: 'places/forest-mushrooms.svg',
        excerpt: 'Как сохранить сосновый бор, поляны Иван-чая и грибницы живыми на долгие годы.',
        sections: [
          {
            heading: 'Бережный сбор',
            body: 'Грибы аккуратно срезайте или выкручивайте, не разрывая хвойную подстилку. Травы (чёбр, шалфей, Иван-чай) срезайте только на треть куста, оставляя часть растений на семена.',
          },
          {
            heading: 'Пожарная безопасность',
            body: 'Сосновая хвоя летом вспыхивает мгновенно — используйте термос вместо костра и не оставляйте стеклянные бутылки на солнце.',
          },
        ],
      },
    ],
  },
};

export function evaluateArchetypeThread(
  archetypeId: string,
  season: SeasonId,
): EvaluatedArchetypeThread | null {
  const config = ARCHETYPE_THREADS[archetypeId];
  if (!config) return null;

  const events = config.upcomingEvents
    .map((ev) => ({ ...ev, isNow: ev.seasons.includes(season) }))
    .sort((a, b) => Number(b.isNow) - Number(a.isNow));

  const articles = config.articles
    .map((art) => ({ ...art, isSeasonalNow: art.seasons.includes(season) }))
    .sort((a, b) => Number(b.isSeasonalNow) - Number(a.isSeasonalNow));

  const places: ThreadQuickPlace[] = [];
  const gallery: MediaGalleryItem[] = [];
  let openWindowsCount = 0;

  if (archetypeId === 'herbalist') {
    for (const h of ALEX_HERB_SPOTS) {
      const win = evaluateHarvestWindow(h.months, season);
      if (win.isOpenNow) openWindowsCount++;
      places.push({
        id: h.id,
        kind: 'herb',
        title: h.name,
        subtitle: h.windowShort,
        emoji: h.emoji,
        accentColor: h.accentColor,
        lat: h.lat,
        lon: h.lon,
        windowBadge: win.badge,
        windowOpen: win.isOpenNow,
        thumbnailUrl: h.gallery[0]?.url,
      });
      for (const item of h.gallery) {
        gallery.push({
          ...item,
          placeId: h.id,
          placeName: h.shortLabel,
        });
      }
    }
    // Also add forest zones so user sees forests + herb spots together
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'mushrooms')) {
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: 'Лесная зона · Опушки трав',
        emoji: '🌲',
        accentColor: '#15803d',
        lat: area.center.lat,
        lon: area.center.lon,
        thumbnailUrl: 'places/forest-mushrooms.svg',
      });
    }
  } else if (archetypeId === 'runner') {
    for (const sp of ALEX_THEMATIC_SPOTS.filter((s) => s.layer === 'running')) {
      openWindowsCount++;
      places.push({
        id: sp.id,
        kind: 'thematic',
        title: sp.title,
        subtitle: sp.hoursText,
        emoji: sp.emoji,
        accentColor: sp.accentColor,
        lat: sp.lat,
        lon: sp.lon,
        windowBadge: '🟢 Открыто',
        windowOpen: true,
        thumbnailUrl: sp.photoUrl,
      });
    }
    gallery.push(
      { id: 'gr-1', url: 'places/sport-stadium.svg', caption: 'Стадион и площадка воркаута на Коммунальной', credit: 'Спортсмены станицы', placeId: 'sport-workout', placeName: 'Стадион' },
      { id: 'gr-2', url: 'places/forest-mushrooms.svg', caption: 'Сосновая трейл-тропа 4.6 км к Усть-Бузулуку', credit: 'Беговой клуб', placeId: 'sport-park-warmup', placeName: 'Сосновая тропа' },
    );
  } else if (archetypeId === 'beachgoer') {
    for (const b of BUZULUK_BEACHES) {
      const openNow = season === 'summer';
      if (openNow) openWindowsCount++;
      places.push({
        id: b.id,
        kind: 'beach',
        title: b.name,
        subtitle: b.shoreType,
        emoji: b.emoji,
        accentColor: b.accentColor,
        lat: b.lat,
        lon: b.lon,
        windowBadge: openNow ? '☀️ Купальный сезон' : '🗓️ Ждёт лета',
        windowOpen: openNow,
        thumbnailUrl: b.photoUrl,
      });
      gallery.push({
        id: `gb-${b.id}`,
        url: b.photoUrl,
        caption: `${b.name} — ${b.waterHint}`,
        credit: 'Пляжи Бузулука',
        placeId: b.id,
        placeName: b.name,
      });
    }
  } else if (archetypeId === 'hunter') {
    for (const hs of HUNTING_SEASONS) {
      if (evaluateHarvestWindow(hs.months, season).isOpenNow) openWindowsCount++;
    }
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'hunting')) {
      const openNow = area.seasons.includes(season);
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: area.subtitle,
        emoji: area.emoji,
        accentColor: area.accentColor,
        lat: area.center.lat,
        lon: area.center.lon,
        windowBadge: openNow ? '🟢 Сезон открыт' : '🗓️ Межсезонье',
        windowOpen: openNow,
        thumbnailUrl: 'places/hunting-grounds.svg',
      });
    }
    gallery.push(
      { id: 'gh-1', url: 'places/hunting-grounds.svg', caption: 'Утренняя зорька над восточной степью · трофей кряквы', credit: 'Николай · Охотник', placeId: 'area-hunting-steppe', placeName: 'Восточная степь' },
      { id: 'gh-2', url: 'places/fishing/chiganak_zaton.jpg', caption: 'Осенний пролёт на пойменной старице · 3 селезня', credit: 'Общество охотников', placeId: 'area-hunting-floodplain', placeName: 'Пойма Бузулука' },
      { id: 'gh-3', url: 'places/forest-mushrooms.svg', caption: 'По первому снегу в сосновой полосе · заяц-русак', credit: 'Владимир · Алексеевская', placeId: 'area-hunting-steppe', placeName: 'Зимняя тропа' },
      { id: 'gh-4', url: 'places/fishing/ostroluchka_2.jpg', caption: 'Вечерняя тяга у излучины реки', credit: 'Архив охотников', placeId: 'area-hunting-floodplain', placeName: 'Вечерняя зорька' },
    );
  } else if (archetypeId === 'gardener') {
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'gardens')) {
      const openNow = area.seasons.includes(season);
      if (openNow) openWindowsCount++;
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: area.subtitle,
        emoji: area.emoji,
        accentColor: area.accentColor,
        lat: area.center.lat,
        lon: area.center.lon,
        windowBadge: openNow ? '🟢 Сезон работ' : '📦 Подготовка семян',
        windowOpen: openNow,
        thumbnailUrl: 'places/nature-event.svg',
      });
    }
    gallery.push(
      { id: 'gg-1', url: 'places/nature-event.svg', caption: 'Весенние теплицы и грядки станицы Алексеевской', credit: 'Огородники станицы', placeId: 'area-gardens-center', placeName: 'Огороды центра' },
      { id: 'gg-2', url: 'places/shop-hardware.svg', caption: 'Семена, кассеты и инвентарь к посевному сезону', credit: 'Местные магазины', placeId: 'area-gardens-severny', placeName: 'Сады Северного' },
    );
  } else if (archetypeId === 'shepherd') {
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'grazing')) {
      const openNow = area.seasons.includes(season);
      if (openNow) openWindowsCount++;
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: area.subtitle,
        emoji: area.emoji,
        accentColor: area.accentColor,
        lat: area.center.lat,
        lon: area.center.lon,
        windowBadge: openNow ? '🟢 Выпас открыт' : '❄️ Зимнее стойло',
        windowOpen: openNow,
        thumbnailUrl: 'places/nature-event.svg',
      });
    }
    gallery.push(
      { id: 'gs-1', url: 'places/fishing/buzuluk_summer.jpg', caption: 'Пойменные луга у моста Бузулука — пастбище Гурта №1', credit: 'Пастух', placeId: 'area-grazing-bridge', placeName: 'У моста' },
      { id: 'gs-2', url: 'places/fishing/chiganak.jpg', caption: 'Луга за дамбой в конце ул. Набережной — Гурт №2', credit: 'Пастух', placeId: 'area-grazing-dam', placeName: 'У дамбы' },
    );
  } else if (archetypeId === 'mushroomer') {
    // Unified Herbalist-style spots with live harvest windows, galleries & detail cards (Note 38)
    for (const m of ALEX_MUSHROOM_SPOTS) {
      const win = evaluateHarvestWindow(m.months, season);
      if (win.isOpenNow) openWindowsCount++;
      places.push({
        id: m.id,
        kind: 'herb',
        title: m.name,
        subtitle: m.windowShort,
        emoji: m.emoji,
        accentColor: m.accentColor,
        lat: m.lat,
        lon: m.lon,
        windowBadge: win.badge,
        windowOpen: win.isOpenNow,
        thumbnailUrl: m.gallery[0]?.url,
      });
      for (const item of m.gallery) {
        gallery.push({
          ...item,
          placeId: m.id,
          placeName: m.shortLabel,
        });
      }
    }
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'mushrooms')) {
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: area.subtitle,
        emoji: area.emoji,
        accentColor: area.accentColor,
        lat: area.center.lat,
        lon: area.center.lon,
        thumbnailUrl: 'places/forest-mushrooms.svg',
      });
    }
  } else if (archetypeId === 'forester') {
    // Unified Herbalist-style forest trails & stewardship points with galleries & detail cards (Note 38)
    for (const f of ALEX_FOREST_TRAIL_SPOTS) {
      const win = evaluateHarvestWindow(f.months, season);
      if (win.isOpenNow) openWindowsCount++;
      places.push({
        id: f.id,
        kind: 'herb',
        title: f.name,
        subtitle: f.windowShort,
        emoji: f.emoji,
        accentColor: f.accentColor,
        lat: f.lat,
        lon: f.lon,
        windowBadge: win.badge,
        windowOpen: win.isOpenNow,
        thumbnailUrl: f.gallery[0]?.url,
      });
      for (const item of f.gallery) {
        gallery.push({
          ...item,
          placeId: f.id,
          placeName: f.shortLabel,
        });
      }
    }
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'mushrooms')) {
      places.push({
        id: area.id,
        kind: 'area',
        title: area.name,
        subtitle: 'Лесной массив · Контроль троп',
        emoji: '🌲',
        accentColor: '#166534',
        lat: area.center.lat,
        lon: area.center.lon,
        thumbnailUrl: 'places/forest-mushrooms.svg',
      });
    }
  }

  return {
    config,
    openWindowsCount,
    totalPlacesCount: places.length,
    events,
    articles,
    places,
    gallery,
  };
}
