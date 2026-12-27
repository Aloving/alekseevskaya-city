import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GlobusPin, GlobusThemeId } from '@lemon/globus-contracts';
import { GLOBE_THEMES } from '@lemon/globus-core';
import { AdminModeService } from './alexeyevskaya/data/admin-mode.service';
import {
  ALEXEYEVSKAYA_VILLAGE_DEF,
  ALEX_DEMO_PINS,
} from './alexeyevskaya/data/alexeyevskaya-data';
import { FeatureFlagsService } from './alexeyevskaya/data/feature-flags.service';
import {
  SEASON_OPTIONS,
  SEASON_PHASE_OPTIONS,
  SeasonId,
  SeasonPhase,
  detectCurrentSeason,
} from './alexeyevskaya/data/village-seasons';
import {
  GlobeVillageViewComponent,
  VillageRenderEngine,
} from './alexeyevskaya/map/village-view.component';
import {
  GlobeVillageWeatherService,
  WEATHER_PRESET_OPTIONS,
  WeatherPresetId,
} from './alexeyevskaya/weather/village-weather.service';

export interface CityThemeOption {
  readonly id: GlobusThemeId;
  readonly icon: string;
  readonly label: string;
  readonly title: string;
}

const DAY_NIGHT_THEMES: readonly CityThemeOption[] = [
  { id: 'pastel', icon: '☀️', label: 'День', title: 'Дневной стиль карты' },
  { id: 'night', icon: '🌙', label: 'Ночь', title: 'Мягкий ночной стиль карты' },
];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [GlobeVillageViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly admin = inject(AdminModeService);
  readonly flags = inject(FeatureFlagsService);
  readonly weatherService = inject(GlobeVillageWeatherService);

  readonly adminCodeDraft = signal('');
  readonly exportCopied = signal(false);
  readonly devPanelOpen = signal(false);

  readonly district = ALEXEYEVSKAYA_VILLAGE_DEF;
  readonly themes = DAY_NIGHT_THEMES;
  readonly seasons = SEASON_OPTIONS;
  readonly phases = SEASON_PHASE_OPTIONS;
  readonly weatherPresets = WEATHER_PRESET_OPTIONS;
  readonly pins: readonly GlobusPin[] = ALEX_DEMO_PINS;

  private readonly initialSeason = detectCurrentSeason();

  readonly engine = signal<VillageRenderEngine>('maplibre');
  readonly themeId = signal<GlobusThemeId>('pastel');
  readonly season = signal<SeasonId>(this.initialSeason.season);
  readonly seasonPhase = signal<SeasonPhase>(this.initialSeason.phase);
  readonly showZones = signal(false);
  readonly showArchetypes = signal(true);
  readonly showLandmarkLabels = signal(false);
  readonly activePinId = signal<string | null>(null);

  readonly activeTheme = computed(() => GLOBE_THEMES[this.themeId()]);

  readonly selectedWeatherPreset = computed<WeatherPresetId>(
    () => this.weatherService.simulatedCondition() ?? 'live',
  );

  readonly hasActiveDevOverride = computed(
    () =>
      this.season() !== this.initialSeason.season ||
      this.seasonPhase() !== this.initialSeason.phase ||
      this.selectedWeatherPreset() !== 'live' ||
      this.flags.dayWalkthroughEnabled(),
  );

  cyclePhase(): void {
    const order: SeasonPhase[] = ['early', 'mid', 'late'];
    const idx = order.indexOf(this.seasonPhase());
    this.seasonPhase.set(order[(idx + 1) % order.length]);
  }

  phaseLabel(): string {
    return this.phases.find((p) => p.id === this.seasonPhase())?.label ?? 'Середина';
  }

  selectWeatherPreset(id: WeatherPresetId): void {
    this.weatherService.setWeatherPreset(id);
  }

  resetDevSimulation(): void {
    this.season.set(this.initialSeason.season);
    this.seasonPhase.set(this.initialSeason.phase);
    this.weatherService.setWeatherPreset('live');
  }

  submitAdminLogin(event: Event): void {
    event.preventDefault();
    if (this.admin.login(this.adminCodeDraft())) {
      this.adminCodeDraft.set('');
    }
  }

  copyAdminExport(): void {
    const json = this.admin.exportOverridesJson();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(json);
    }
    this.exportCopied.set(true);
    setTimeout(() => this.exportCopied.set(false), 1800);
  }
}
