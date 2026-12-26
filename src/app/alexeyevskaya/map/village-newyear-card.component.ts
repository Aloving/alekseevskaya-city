import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ThreadArticle } from '../data/archetype-threads.types';
import { CityApiService, mapApiArticle } from '../data/city-api.service';
import { VillageBusService } from '../data/village-bus.service';

interface NewYearGift {
  readonly icon: string;
  readonly title: string;
  readonly wish: string;
}

const SANTA_GIFTS: readonly NewYearGift[] = [
  {
    icon: '🍊',
    title: 'Корзинка мандаринов и тепла',
    wish: 'Пусть в новом году дома всегда пахнет уютом, свежей выпечкой и тёплым чаем с нашим степным чёбром!',
  },
  {
    icon: '🍄',
    title: 'Полная корзинка удачи',
    wish: 'Желаем щедрого урожая в огороде, тёплых грибных дождей в бору и самых добрых новостей в станице!',
  },
  {
    icon: '🎣',
    title: 'Тихие рассветы у Бузулука',
    wish: 'Пусть год подарит спокойные утренние зори, крепкое здоровье и радостные встречи с близкими!',
  },
  {
    icon: '✨',
    title: 'Светлая звезда над Алексеевской',
    wish: 'Пусть все задуманные дела складываются легко, дороги будут ровными, а рядом всегда будут верные друзья!',
  },
  {
    icon: '🎄',
    title: 'Новогоднее чудо у Главной ёлки',
    wish: 'С Новым годом, станичники! Пусть каждый день приносит повод улыбнуться и поделиться добром!',
  },
];

const FALLBACK_NY_ARTICLES: readonly ThreadArticle[] = [
  {
    id: 'art-ny-olivier',
    title: 'Классический станичный Оливье: пропорции и 2 секрета вкуса',
    subtitle: 'Проверенный рецепт к новогоднему столу',
    icon: '🥗',
    readMinutes: 3,
    seasons: ['winter'],
    excerpt: 'Баланс солёных и свежих огурцов, температура нарезки и чек-лист продуктов в центре станицы.',
    coverUrl: 'places/nature-event.svg',
    sections: [
      {
        heading: 'Золотые пропорции на 6–8 порций',
        body: '4 картофелины в мундире, 2 моркови, 5 яиц, 350 г говядины или докторской колбасы, банка горошка, 3 бочковых огурца и 1 свежий.',
      },
      {
        heading: 'Два секрета идеального вкуса',
        body: 'Полностью остудите овощи 2–3 часа перед нарезкой, а майонез с перцем добавляйте прямо перед подачей на стол.',
      },
    ],
  },
  {
    id: 'art-ny-table',
    title: 'Правила праздничного стола без суеты 31 декабря',
    subtitle: 'Удобный тайминг подготовки',
    icon: '🍽️',
    readMinutes: 3,
    seasons: ['winter'],
    excerpt: 'Что сделать вечером 30-го и почему чай с чабрецом и шиповником идеально завершает вечер.',
    coverUrl: 'places/nature-event.svg',
    sections: [
      {
        heading: 'Вечер 30 декабря — 60% дела',
        body: 'Отварите овощи и яйца заранее, замаринуйте горячее — тогда 31 декабря останется на спокойную сервировку и прогулку к ёлке.',
      },
    ],
  },
];

const UPCOMING_NY_SCHEDULE = [
  { time: '31 дек · 22:00', label: 'Праздничная музыка и огни на площади у ДК' },
  { time: '31 дек · 23:00', label: 'Поздравление от Деда Мороза и Снегурочки' },
  { time: '1 янв · 00:15', label: 'Общий хоровод у Главной ёлки станицы' },
  { time: '2–7 янв · 12:00', label: 'Каток у стадиона и прогулки в Центральном парке' },
] as const;

@Component({
  selector: 'app-village-newyear-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-newyear-card.component.html',
})
export class VillageNewyearCardComponent {
  private readonly cityApi = inject(CityApiService);
  private readonly busSvc = inject(VillageBusService);

  readonly schedule = UPCOMING_NY_SCHEDULE;
  readonly activeTab = signal<'gift' | 'articles' | 'schedule'>('gift');
  readonly giftIndex = signal<number | null>(null);
  readonly activeArticleId = signal<string | null>(null);
  readonly authorDraft = signal('');
  readonly wishDraft = signal('');
  readonly sentBanner = signal(false);

  readonly currentGift = computed<NewYearGift | null>(() => {
    const idx = this.giftIndex();
    return idx === null ? null : SANTA_GIFTS[idx % SANTA_GIFTS.length];
  });

  readonly articles = computed<readonly ThreadArticle[]>(() => {
    if (this.cityApi.connected()) {
      const fromDb = this.cityApi
        .articles()
        .filter((a) => a.tags?.includes('new-year') || a.id.startsWith('art-ny-'))
        .map(mapApiArticle);
      if (fromDb.length > 0) return fromDb;
    }
    return FALLBACK_NY_ARTICLES;
  });

  readonly activeArticle = computed<ThreadArticle | null>(() => {
    const id = this.activeArticleId();
    return id ? (this.articles().find((a) => a.id === id) ?? null) : null;
  });

  openNextGift(): void {
    this.giftIndex.update((cur) => (cur === null ? Math.floor(Math.random() * SANTA_GIFTS.length) : (cur + 1) % SANTA_GIFTS.length));
  }

  async sendNewYearGreeting(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.wishDraft().trim();
    if (!text) return;
    const author = this.authorDraft().trim() || 'Станичник';

    await this.busSvc.publishMessage({
      kind: 'MESSAGE',
      isPinned: false,
      title: `С Новым годом от ${author}!`,
      body: text,
      icon: '🎄',
      accentColor: '#16a34a',
      source: 'COMMUNITY',
      sourceLabel: `Ёлка у ДК · ${author}`,
      placeId: 'b263385757',
      dateLabel: 'Поздравление',
    });

    this.wishDraft.set('');
    this.sentBanner.set(true);
    setTimeout(() => this.sentBanner.set(false), 3500);
  }
}
