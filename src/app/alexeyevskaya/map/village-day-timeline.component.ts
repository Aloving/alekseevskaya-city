import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import { FeatureFlagsService } from '../data/feature-flags.service';
import { VillageBusItem } from '../data/village-bus.service';
import { WEEKDAY_OPTIONS, VillageClockService } from '../data/village-clock.service';
import { SeasonId } from '../data/village-seasons';
import { HourlyWeatherSlot } from '../weather/village-weather.service';

export interface TimelineMilestone {
  readonly id: string;
  readonly minute: number;
  readonly timeLabel: string;
  readonly icon: string;
  readonly label: string;
  readonly action?: 'minibus' | 'bazaar' | 'rink' | 'school';
}

/**
 * Standalone Daily Timeline module:
 * - Shows & scrubs 24h village time with gentle day/night atmosphere
 * - Switches day of week (Mon–Sun) driving live shop/bazaar/weekday reactions
 * - Renders the 24h hourly weather forecast ribbon
 * - Surfaces day milestones, important news, and seasonal events from the Signal Bus
 */
@Component({
  selector: 'app-village-day-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-day-timeline.component.html',
})
export class VillageDayTimelineComponent {
  readonly clock = inject(VillageClockService);
  readonly flags = inject(FeatureFlagsService);
  readonly weekdays = WEEKDAY_OPTIONS;

  readonly season = input<SeasonId>('winter');
  readonly isDark = input(false);
  readonly busItems = input<readonly VillageBusItem[]>([]);
  readonly weatherRibbon = input<readonly HourlyWeatherSlot[]>([]);
  readonly openShopsCount = input(0);
  readonly totalShopsCount = input(0);

  readonly selectBusItem = output<VillageBusItem>();
  readonly selectMinibus = output<void>();

  readonly expanded = model(false);

  /** Active 3-hour weather slot nearest to the selected clock hour. */
  readonly activeWeatherSlot = computed<HourlyWeatherSlot | null>(() => {
    const slots = this.weatherRibbon();
    if (!slots.length) return null;
    const hr = this.clock.currentHour();
    let best = slots[0];
    let bestDist = Math.abs(slots[0].hour - hr);
    for (const s of slots) {
      const d = Math.abs(s.hour - hr);
      if (d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    return best;
  });

  /** Expected next weather transition later today (e.g. evening cool-down or precipitation shift). */
  readonly nextWeatherChange = computed<HourlyWeatherSlot | null>(() => {
    const slots = this.weatherRibbon();
    const hr = this.clock.currentHour();
    const upcoming = slots.filter((s) => s.hour > hr);
    if (!upcoming.length) return null;
    const cur = this.activeWeatherSlot();
    const changed = upcoming.find(
      (s) =>
        (cur && s.condition !== cur.condition) ||
        (cur && Math.abs(s.temperatureC - cur.temperatureC) >= 2.5) ||
        s.precipProbPct >= 45,
    );
    return changed ?? upcoming[0];
  });

  /** Contextual milestones plotted along the 24h timeline based on season & weekday. */
  readonly milestones = computed<readonly TimelineMilestone[]>(() => {
    const s = this.season();
    const isFri = this.clock.isFriday();
    const isWknd = this.clock.isWeekend();

    const list: TimelineMilestone[] = [
      { id: 'ms-bus-arr', minute: 5 * 60 + 45, timeLabel: '05:45', icon: '🚐', label: 'Заезд маршрутки', action: 'minibus' },
      { id: 'ms-bus-dep', minute: 6 * 60, timeLabel: '06:00', icon: '🚏', label: 'Выезд 06:00', action: 'minibus' },
    ];

    if (isFri) {
      list.push({ id: 'ms-bazaar', minute: 7 * 60, timeLabel: '07:00', icon: '🧺', label: 'Базар (Пт)', action: 'bazaar' });
    }

    list.push({
      id: 'ms-open',
      minute: 8 * 60,
      timeLabel: '08:00',
      icon: isWknd ? '🏪' : '🏛️',
      label: isWknd ? 'Магазины' : 'Учреждения и магазины',
    });

    if (s === 'winter') {
      list.push({ id: 'ms-rink', minute: 17 * 60, timeLabel: '17:00', icon: '⛸️', label: 'Вечерний каток', action: 'rink' });
      list.push({ id: 'ms-ny', minute: 22 * 60, timeLabel: '22:00', icon: '🎄', label: 'Площадь и ёлка' });
    } else if (s === 'summer') {
      list.push({ id: 'ms-beach', minute: 10 * 60, timeLabel: '10:00', icon: '🏖️', label: 'Пляжи Бузулука' });
      list.push({ id: 'ms-dk', minute: 19 * 60, timeLabel: '19:00', icon: '🎶', label: 'Вечер у ДК' });
    } else {
      list.push({ id: 'ms-noon', minute: 12 * 60, timeLabel: '12:00', icon: '☀️', label: 'Полдень' });
      list.push({ id: 'ms-dusk', minute: 18 * 60 + 30, timeLabel: '18:30', icon: '🌇', label: 'Вечер в станице' });
    }

    return list;
  });

  readonly highlightedNews = computed(() => this.busItems().slice(0, 5));

  onScrub(event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(val)) {
      this.clock.setMinutes(val);
    }
  }

  onPickMilestone(ms: TimelineMilestone): void {
    this.clock.setMinutes(ms.minute);
    if (ms.action === 'minibus') {
      this.selectMinibus.emit();
    } else if (ms.action === 'bazaar') {
      const bz = this.busItems().find((i) => i.eventId === 'event-weekly-friday-bazaar');
      if (bz) this.selectBusItem.emit(bz);
    } else if (ms.action === 'rink') {
      const rk = this.busItems().find((i) => i.eventId === 'event-winter-rink');
      if (rk) this.selectBusItem.emit(rk);
    }
  }

  milestonePercent(minute: number): number {
    return Math.max(2, Math.min(98, (minute / 1439) * 100));
  }
}
