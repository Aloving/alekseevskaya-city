import {
  ALEX_HERB_SPOTS,
  ALEX_INFLUENCE_AREAS,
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
        description: 'Тёплый дождь в южном сосновом бору запускает быстрый слой молодых маслят на песчаных просеках.',
      },
      {
        id: 'ev-mush-autumn',
        title: 'Пик рыжиков и подберёзовиков',
        dateLabel: 'Сентябрь – Октябрь',
        icon: '🍄',
        accentColor: '#ea580c',
        seasons: ['autumn'],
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
      },
      {
        id: 'c-mush-2',
        author: 'Анна',
        roleBadge: 'Станичница',
        avatar: '🧺',
        text: 'В восточном бору за Цаплино трава ещё влажная — видели пару крепких подберёзовиков вдоль старой дороги.',
        createdAtLabel: '2 дня назад',
        likes: 7,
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

  forester: {
    archetypeId: 'forester',
    headline: 'Подборка «Лесные тропы» · ведёт Лесник',
    summary: 'Оперативная сводка по лесным тропам, пожарной обстановке и бережному сбору вокруг Алексеевской.',
    highlightLayers: ['mushrooms', 'herbs'],
    upcomingEvents: [
      {
        id: 'ev-for-fire',
        title: 'Сухой режим в сосновом бору',
        dateLabel: 'Июнь – Август',
        icon: '🔥',
        accentColor: '#f59e0b',
        seasons: ['summer'],
        description: 'В сухую жару запрещено разводить костры в хвойном лесу — берегите южный бор.',
      },
      {
        id: 'ev-for-trails',
        title: 'Расчистка лесных просек',
        dateLabel: 'Весна и Осень',
        icon: '🌲',
        accentColor: '#166534',
        seasons: ['spring', 'autumn'],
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
  } else if (archetypeId === 'mushroomer' || archetypeId === 'forester') {
    for (const area of ALEX_INFLUENCE_AREAS.filter((a) => a.layer === 'mushrooms')) {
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
        windowBadge: openNow ? '🟢 Сезон открыт' : '❄️ Зимний покой',
        windowOpen: openNow,
        thumbnailUrl: 'places/forest-mushrooms.svg',
      });
    }
    gallery.push(
      { id: 'gf-1', url: 'places/forest-mushrooms.svg', caption: 'Южный сосновый бор после дождя', credit: 'Грибники станицы', placeName: 'Сосновый бор' },
      { id: 'gf-2', url: 'places/herb-ivanchai.svg', caption: 'Солнечная опушка на границе леса', credit: 'Лесник Пётр', placeName: 'Опушка бора' },
      { id: 'gf-3', url: 'places/nature-event.svg', caption: 'Лесная тропа к озеру Цаплино', credit: 'Станичный альбом', placeName: 'Восточный бор' },
    );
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
