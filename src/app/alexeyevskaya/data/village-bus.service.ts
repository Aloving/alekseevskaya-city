import { Injectable, inject, signal } from '@angular/core';
import { ALEX_HERB_SPOTS, ALEX_SEASONAL_EVENTS, evaluateHarvestWindow } from './archetypes-layers';
import { ApiBusMessageRow, CityApiService } from './city-api.service';
import { SeasonId } from './village-seasons';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';

export type BusFilterTab = 'all' | 'pinned' | 'message' | 'event';
export type BusItemKind = 'ALERT' | 'MESSAGE' | 'EVENT';
export type BusItemSource = 'ORGANIZATION' | 'WEATHER' | 'ARCHETYPE' | 'COMMUNITY' | 'SCHEDULE';

export interface VillageBusItem {
  readonly id: string;
  readonly kind: BusItemKind;
  readonly isPinned: boolean;
  readonly title: string;
  readonly body: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly source: BusItemSource;
  readonly sourceLabel: string;
  readonly placeId?: string | null;
  readonly archetypeId?: string | null;
  readonly eventId?: string | null;
  readonly dateLabel?: string | null;
}

const OFFLINE_ORG_FALLBACK: readonly VillageBusItem[] = [
  {
    id: 'bus-ny-tree-event',
    kind: 'EVENT',
    isPinned: true,
    title: 'Новогодняя ночь у Главной ёлки и поздравления',
    body: '31 декабря с 22:00 на площади у ДК — Дед Мороз, Снегурочка, подарки, пожелания и хоровод!',
    icon: '🎄',
    accentColor: '#16a34a',
    source: 'ORGANIZATION',
    sourceLabel: 'Дом Культуры',
    placeId: 'b263385757',
    eventId: 'event-winter-santa',
    dateLabel: '31 дек · 22:00',
  },
  {
    id: 'bus-admin-holidays',
    kind: 'MESSAGE',
    isPinned: true,
    title: 'График работы учреждений в новогодние праздники',
    body: 'С 1 по 8 января работают дежурные службы; обычный приём граждан и ЗАГС с 9 января.',
    icon: '🏛️',
    accentColor: '#4b6c94',
    source: 'ORGANIZATION',
    sourceLabel: 'Администрация района',
    placeId: 'b263385762',
    dateLabel: '1–8 янв',
  },
  {
    id: 'bus-bank-atm',
    kind: 'ALERT',
    isPinned: true,
    title: 'Банкомат на профилактике с 14:00 до 16:00',
    body: 'Плановое обслуживание терминала на Советском пер., 35. Оплата картой в магазинах работает штатно.',
    icon: '🏦',
    accentColor: '#f59e0b',
    source: 'ORGANIZATION',
    sourceLabel: 'Банк «Пойдём»',
    placeId: 'shop-hoztovary',
    dateLabel: 'Сегодня · 14:00–16:00',
  },
  {
    id: 'bus-post-ozon-hours',
    kind: 'MESSAGE',
    isPinned: false,
    title: 'Изменение режима выдачи заказов Ozon и почты',
    body: '31 декабря отделение до 17:00, 1–2 января — выходной, с 3 января обычный график.',
    icon: '📦',
    accentColor: '#2563eb',
    source: 'ORGANIZATION',
    sourceLabel: 'Почта России · Ozon',
    placeId: 'shop-post-ozon',
    dateLabel: '31 дек · до 17:00',
  },
];

function mapApiRow(r: ApiBusMessageRow): VillageBusItem {
  return {
    id: r.id,
    kind: r.kind,
    isPinned: r.is_pinned,
    title: r.title,
    body: r.body,
    icon: r.icon || '📢',
    accentColor: r.accent_color || '#0ea5e9',
    source: r.source,
    sourceLabel: r.source_label,
    placeId: r.place_id,
    archetypeId: r.archetype_id,
    eventId: r.id === 'bus-ny-tree-event' ? 'event-winter-santa' : null,
    dateLabel: r.date_label,
  };
}

/**
 * Unified Village Signal Bus: merges live weather alerts (thin ice, frost, heat, storms),
 * archetype signals (mushroomer after rain, gardener frost tip), organization announcements
 * attached to real buildings from PostgreSQL, and upcoming seasonal windows/events.
 */
@Injectable({ providedIn: 'root' })
export class VillageBusService {
  private readonly api = inject(CityApiService);
  private readonly localPosted = signal<readonly VillageBusItem[]>([]);

  buildFeed(season: SeasonId, weather: VillageWeatherSnapshot): readonly VillageBusItem[] {
    const items: VillageBusItem[] = [];
    const cond = weather.condition;
    const isWet = cond === 'rain' || cond === 'drizzle' || cond === 'storm';
    const rainedRecently = weather.past3DaysPrecipMm >= 1.5 || isWet;
    const temp = weather.temperatureC;

    // 1. Auto-generated live weather alerts & warnings (pinned high-priority)
    if (season === 'winter' && temp >= -5 && temp <= 2.5) {
      items.push({
        id: 'live-thin-ice',
        kind: 'ALERT',
        isPinned: true,
        title: 'Осторожно: тонкий лёд на Бузулуке и Цаплино',
        body: `При ${temp > 0 ? '+' : ''}${temp}°C лёд на реке и у берегов озера коварный — предупредите детей и не выходите на течение!`,
        icon: '🧊',
        accentColor: '#ef4444',
        source: 'WEATHER',
        sourceLabel: 'Погода · Безопасность',
        placeId: 'lake-tsaplino',
        archetypeId: 'fisher',
        dateLabel: 'Сейчас',
      });
    }

    if (temp <= -12 || ((season === 'spring' || season === 'autumn') && temp <= 2)) {
      items.push({
        id: 'live-frost-alert',
        kind: 'ALERT',
        isPinned: true,
        title: temp <= -12 ? `Сильные заморозки (${temp}°C)` : `Предупреждение о заморозках (${temp}°C)`,
        body:
          season === 'winter'
            ? 'Одевайтесь теплее, проверьте водопровод в хозпостройках и прогрейте машину заранее.'
            : 'Ночью возможны заморозки — укройте рассаду в теплицах и на грядках!',
        icon: '🥶',
        accentColor: '#0284c7',
        source: 'WEATHER',
        sourceLabel: 'Виджет погоды',
        placeId: 'b263385762',
        archetypeId: season === 'winter' ? null : 'gardener',
        dateLabel: 'Предупреждение',
      });
    }

    if (season === 'summer' && temp >= 29 && cond === 'clear') {
      items.push({
        id: 'live-heat-alert',
        kind: 'ALERT',
        isPinned: true,
        title: `Сильная жара (+${temp}°C) — сухой режим в бору`,
        body: 'В сосновом лесу повышенная пожароопасность: костры запрещены. На пляжах Бузулука берите воду и головной убор.',
        icon: '🔥',
        accentColor: '#ea580c',
        source: 'WEATHER',
        sourceLabel: 'Погода · Лесник',
        placeId: 'pine-forest-mushrooms',
        archetypeId: 'forester',
        dateLabel: 'Важно',
      });
    }

    if (cond === 'storm' || weather.windSpeedKmh >= 22) {
      items.push({
        id: 'live-storm-alert',
        kind: 'ALERT',
        isPinned: true,
        title: `Шквалистый ветер (${weather.windSpeedKmh} км/ч) — проверьте ИБП`,
        body: 'Возможны скачки напряжения на западных фидерах у Набережной. Электрик и тех-мастер на связи.',
        icon: '⚡',
        accentColor: '#eab308',
        source: 'WEATHER',
        sourceLabel: 'Электрик · Погода',
        archetypeId: 'electrician',
        dateLabel: 'Сейчас',
      });
    }

    // 2. Live archetype signal from weather: Mushroomer after rain!
    if (season !== 'winter' && rainedRecently) {
      items.push({
        id: 'live-mushroomer-rain',
        kind: 'MESSAGE',
        isPinned: false,
        title: 'Грибник: после дождя в сосновом бору пойдут маслята!',
        body: isWet
          ? 'Сейчас идёт тёплый дождик — через 2–3 дня на песчаных просеках южного бора ждём молодой слой.'
          : `За 3 дня выпало ${weather.past3DaysPrecipMm} мм осадков — земля влажная, можно выходить с корзинкой к 06:30!`,
        icon: '🍄',
        accentColor: '#15803d',
        source: 'ARCHETYPE',
        sourceLabel: 'Грибник · Сосновый бор',
        placeId: 'pine-forest-mushrooms',
        archetypeId: 'mushroomer',
        dateLabel: 'После дождя',
      });
    }

    // 3. Organization announcements & community greetings from PostgreSQL (or offline fallback)
    const upperSeason = season.toUpperCase();
    const persisted: VillageBusItem[] = this.api.connected()
      ? this.api
          .busMessages()
          .filter((r) => !r.seasons?.length || r.seasons.includes(upperSeason))
          .map(mapApiRow)
      : [...this.localPosted(), ...OFFLINE_ORG_FALLBACK];

    for (const m of persisted) {
      items.push(m);
    }

    // 3b. Recurring weekly event: Friday local bazaar next to Детский сад «Сказка»
    const isFriday = new Date().getDay() === 5;
    items.push({
      id: 'bus-weekly-friday-bazaar',
      kind: 'EVENT',
      isPinned: isFriday,
      title: 'Пятница — местный базар у д/с «Сказка»',
      body: 'Каждую пятницу с 07:00 до 13:00 рядом с детским садом «Сказка»: свежие продукты, мёд, овощи, хозтовары и одежда.',
      icon: '🧺',
      accentColor: '#f59e0b',
      source: 'SCHEDULE',
      sourceLabel: 'Повторяющееся событие · Пт',
      placeId: 'shop-friday-bazaar',
      eventId: 'event-weekly-friday-bazaar',
      dateLabel: isFriday ? 'Сегодня · 07:00–13:00' : 'Каждую пятницу',
    });

    // 4. Upcoming seasonal herb windows & seasonal events
    const openHerbs = ALEX_HERB_SPOTS.filter((h) => evaluateHarvestWindow(h.months, season).isOpenNow);
    for (const h of openHerbs.slice(0, 2)) {
      items.push({
        id: `win-bus-${h.id}`,
        kind: 'EVENT',
        isPinned: false,
        title: `Открыто окно сбора: ${h.shortLabel}`,
        body: `${h.harvestWindow}. ${h.tips}`,
        icon: h.emoji,
        accentColor: h.accentColor,
        source: 'SCHEDULE',
        sourceLabel: 'Травник · Окно сбора',
        placeId: h.id,
        archetypeId: 'herbalist',
        dateLabel: h.windowShort,
      });
    }

    const seasonEvs = ALEX_SEASONAL_EVENTS.filter((e) => e.season === season && e.id !== 'event-winter-tree');
    for (const ev of seasonEvs.slice(0, 2)) {
      if (ev.id === 'event-winter-santa' && items.some((x) => x.eventId === 'event-winter-santa')) continue;
      items.push({
        id: `ev-bus-${ev.id}`,
        kind: 'EVENT',
        isPinned: ev.id === 'event-winter-santa',
        title: ev.title,
        body: ev.description,
        icon: ev.emoji,
        accentColor: ev.accentColor,
        source: 'SCHEDULE',
        sourceLabel: ev.subtitle,
        eventId: ev.id,
        dateLabel: ev.scheduleBadge,
      });
    }

    // Sort: pinned alerts first, then other pinned, then remaining
    return items.sort((a, b) => {
      const pa = (a.isPinned ? 4 : 0) + (a.kind === 'ALERT' ? 2 : 0);
      const pb = (b.isPinned ? 4 : 0) + (b.kind === 'ALERT' ? 2 : 0);
      return pb - pa;
    });
  }

  filterItems(items: readonly VillageBusItem[], tab: BusFilterTab): readonly VillageBusItem[] {
    switch (tab) {
      case 'pinned':
        return items.filter((i) => i.isPinned || i.kind === 'ALERT');
      case 'message':
        return items.filter((i) => i.kind === 'MESSAGE');
      case 'event':
        return items.filter((i) => i.kind === 'EVENT');
      default:
        return items;
    }
  }

  getItemsForPlace(
    items: readonly VillageBusItem[],
    placeId: string | null | undefined,
    secondaryId?: string | null,
  ): readonly VillageBusItem[] {
    if (!placeId && !secondaryId) return [];
    return items.filter(
      (i) => (placeId && i.placeId === placeId) || (secondaryId && i.placeId === secondaryId),
    );
  }

  async publishMessage(input: {
    kind: BusItemKind;
    isPinned?: boolean;
    title: string;
    body: string;
    icon?: string;
    accentColor?: string;
    source?: BusItemSource;
    sourceLabel: string;
    placeId?: string | null;
    archetypeId?: string | null;
    dateLabel?: string;
  }): Promise<void> {
    if (this.api.connected()) {
      await this.api.postBusMessage(input);
      return;
    }
    const local: VillageBusItem = {
      id: `local-bus-${Date.now()}`,
      kind: input.kind,
      isPinned: Boolean(input.isPinned),
      title: input.title,
      body: input.body,
      icon: input.icon ?? '💬',
      accentColor: input.accentColor ?? '#0ea5e9',
      source: input.source ?? 'COMMUNITY',
      sourceLabel: input.sourceLabel,
      placeId: input.placeId ?? null,
      archetypeId: input.archetypeId ?? null,
      dateLabel: input.dateLabel ?? 'Только что',
    };
    this.localPosted.update((prev) => [local, ...prev]);
  }
}
