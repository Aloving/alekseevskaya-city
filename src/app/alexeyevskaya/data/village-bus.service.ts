import { Injectable, inject, signal } from '@angular/core';
import { AdminModeService } from './admin-mode.service';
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
  readonly moderationStatus?: 'published' | 'pending';
  readonly isLocalCustom?: boolean;
}

const BUS_PENDING_STORAGE_KEY = 'alex_city_bus_pending_v1';

/** Removed legacy/deprecated DB messages that should no longer clutter the curated Signal Bus. */
const RETIRED_BUS_IDS = new Set(['bus-bank-atm', 'bus-admin-holidays', 'bus-post-ozon-hours']);

function loadCustomBusMessages(): readonly VillageBusItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BUS_PENDING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as VillageBusItem[]) : [];
  } catch {
    return [];
  }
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
 * Unified Village Signal Bus: curated seasonal notices (thin ice across Tsaplino/Buzuluk/Chiganak,
 * winter rink, weekly Friday bazaar, New Year's night, winter school holidays), live weather/weekday
 * reactions, and Admin-managed announcements.
 */
@Injectable({ providedIn: 'root' })
export class VillageBusService {
  private readonly api = inject(CityApiService);
  private readonly admin = inject(AdminModeService);
  private readonly localPosted = signal<readonly VillageBusItem[]>(loadCustomBusMessages());

  buildFeed(
    season: SeasonId,
    weather: VillageWeatherSnapshot,
    nowDate: Date = new Date(),
  ): readonly VillageBusItem[] {
    const items: VillageBusItem[] = [];
    const cond = weather.condition;
    const isWet = cond === 'rain' || cond === 'drizzle' || cond === 'storm';
    const rainedRecently = weather.past3DaysPrecipMm >= 1.5 || isWet;
    const temp = weather.temperatureC;
    const hiddenSet = new Set(this.admin.hiddenBusIds());

    // 1. Winter thin-ice warning — expanded with full list of affected water bodies (Tsaplino, Buzuluk, Chiganak)
    if (season === 'winter') {
      const thawRisk = temp >= -5 && temp <= 3.5;
      items.push({
        id: 'live-thin-ice',
        kind: 'ALERT',
        isPinned: true,
        title: 'Осторожно: тонкий лёд — Цаплино, Бузулук и Чиганак',
        body:
          `Затронутые водоёмы: озеро Цаплино (у Дома охотников), река Бузулук (течение у моста и Остролучки), озеро и затон Чиганак (у берега рядом с домом). ` +
          (thawRisk
            ? `При ${temp > 0 ? '+' : ''}${temp}°C лёд особенно коварный — предупредите детей и не выходите на течение!`
            : `Даже при ${temp}°C на течении Бузулука и у родников Чиганака возможны промоины.`),
        icon: '🧊',
        accentColor: '#ef4444',
        source: 'WEATHER',
        sourceLabel: 'Безопасность · 3 водоёма',
        placeId: 'lake-tsaplino',
        eventId: 'event-winter-ice-tsaplino',
        archetypeId: 'fisher',
        dateLabel: thawRisk ? 'Опасно сейчас' : 'Зимний контроль',
      });

      // Winter school holidays (official RF Ministry of Education 2026/2027 dates)
      items.push({
        id: 'bus-winter-school-holidays',
        kind: 'EVENT',
        isPinned: true,
        title: 'Зимние школьные каникулы: 31 дек – 10 янв',
        body: 'По графику Минпросвещения РФ: 11 дней отдыха (последний учебный день — 30 декабря, выход в Алексеевскую СОШ — 11 января). Доп. каникулы первоклассников: 15–21 февраля.',
        icon: '🎒',
        accentColor: '#8b5cf6',
        source: 'ORGANIZATION',
        sourceLabel: 'Алексеевская СОШ · Каникулы',
        placeId: 'b263386937',
        eventId: 'event-winter-school-holidays',
        dateLabel: '31 дек – 10 янв',
      });

      // Winter ice rink
      items.push({
        id: 'ev-bus-event-winter-rink',
        kind: 'EVENT',
        isPinned: false,
        title: 'Зимний каток и снежная горка у стадиона',
        body: 'Залитый каток на Коммунальной ул. и ледяная горка — работает при устойчивом минусе (t° ≤ −2°C).',
        icon: '⛸️',
        accentColor: '#38bdf8',
        source: 'SCHEDULE',
        sourceLabel: 'Стадион · Коммунальная ул.',
        eventId: 'event-winter-rink',
        dateLabel: temp <= -2 ? '🟢 Открыт сегодня' : '❄️ При t° ≤ −2°C',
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

    // 3. Curated organization announcements & Admin-posted entries
    const upperSeason = season.toUpperCase();
    const customEntries = this.localPosted();
    const persisted: VillageBusItem[] = this.api.connected()
      ? [
          ...customEntries,
          ...this.api
            .busMessages()
            .filter(
              (r) =>
                !RETIRED_BUS_IDS.has(r.id) &&
                (!r.seasons?.length || r.seasons.includes(upperSeason)),
            )
            .map(mapApiRow),
        ]
      : [
          ...customEntries,
          ...(season === 'winter' ? OFFLINE_ORG_FALLBACK : []),
        ];

    for (const m of persisted) {
      items.push(m);
    }

    // 3b. Recurring weekly event: Friday local bazaar next to Детский сад «Сказка» (reacts to virtual weekday!)
    const isFriday = nowDate.getDay() === 5;
    const mins = nowDate.getHours() * 60 + nowDate.getMinutes();
    const bazaarOpenNow = isFriday && mins >= 7 * 60 && mins < 13 * 60;
    items.push({
      id: 'bus-weekly-friday-bazaar',
      kind: 'EVENT',
      isPinned: isFriday,
      title: 'Пятница — местный базар у д/с «Сказка»',
      body: 'Каждую пятницу с 07:00 до 13:00 рядом с детским садом «Сказка»: свежие продукты, мёд, овощи, хозтовары и одежда.',
      icon: '🧺',
      accentColor: '#f59e0b',
      source: 'SCHEDULE',
      sourceLabel: isFriday ? 'Сегодня пятница · Базар' : 'Повторяющееся событие · Пт',
      placeId: 'shop-friday-bazaar',
      eventId: 'event-weekly-friday-bazaar',
      dateLabel: bazaarOpenNow
        ? '🟢 Идёт сейчас (до 13:00)'
        : isFriday
          ? 'Сегодня · 07:00–13:00'
          : 'Каждую пятницу',
    });

    // 4. Non-winter seasonal herb windows & seasonal events
    if (season !== 'winter') {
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

      const seasonEvs = ALEX_SEASONAL_EVENTS.filter((e) => e.season === season);
      for (const ev of seasonEvs.slice(0, 2)) {
        items.push({
          id: `ev-bus-${ev.id}`,
          kind: 'EVENT',
          isPinned: false,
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
    }

    // Filter out admin-hidden items and sort: pinned alerts first, then other pinned, then remaining
    return items
      .filter((it) => !hiddenSet.has(it.id))
      .sort((a, b) => {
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
    if (!this.admin.isAdmin()) return;
    const local: VillageBusItem = {
      id: `admin-bus-${Date.now()}`,
      kind: input.kind,
      isPinned: Boolean(input.isPinned),
      title: input.title,
      body: input.body,
      icon: input.icon ?? '📢',
      accentColor: input.accentColor ?? '#0ea5e9',
      source: input.source ?? 'ORGANIZATION',
      sourceLabel: input.sourceLabel,
      placeId: input.placeId ?? null,
      archetypeId: input.archetypeId ?? null,
      dateLabel: input.dateLabel ?? 'Только что',
      moderationStatus: 'published',
      isLocalCustom: true,
    };
    this.localPosted.update((prev) => {
      const next = [local, ...prev].slice(0, 30);
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(BUS_PENDING_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    if (this.api.connected()) {
      await this.api.postBusMessage({ ...input, source: input.source ?? 'ORGANIZATION' });
    }
  }

  removeMessage(item: VillageBusItem): void {
    if (!this.admin.isAdmin()) return;
    if (item.isLocalCustom) {
      this.localPosted.update((prev) => {
        const next = prev.filter((x) => x.id !== item.id);
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(BUS_PENDING_STORAGE_KEY, JSON.stringify(next));
          }
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    } else {
      this.admin.hideBusItem(item.id);
    }
  }
}
