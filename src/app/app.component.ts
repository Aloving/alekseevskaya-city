import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { GlobusCameraConstraints, GlobusPin, GlobusThemeId } from '@lemon/globus-contracts';
import { GLOBE_THEMES, GLOBE_THEME_LIST } from '@lemon/globus-core';
import { GlobusViewComponent } from '@lemon/globus-angular';
import { AdminModeService } from './alexeyevskaya/data/admin-mode.service';
import {
  ALEXEYEVSKAYA_VILLAGE_DEF,
  ALEX_DEMO_PINS,
  ALEX_VILLAGE_CENTER,
} from './alexeyevskaya/data/alexeyevskaya-data';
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

export type AlexViewScale = 'village' | 'globe-context';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [GlobusViewComponent, GlobeVillageViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly admin = inject(AdminModeService);
  readonly adminCodeDraft = signal('');
  readonly exportCopied = signal(false);

  readonly district = ALEXEYEVSKAYA_VILLAGE_DEF;
  readonly themes = GLOBE_THEME_LIST;
  readonly seasons = SEASON_OPTIONS;
  readonly phases = SEASON_PHASE_OPTIONS;
  readonly pins: readonly GlobusPin[] = ALEX_DEMO_PINS;

  private readonly initialSeason = detectCurrentSeason();

  readonly scale = signal<AlexViewScale>('village');
  readonly engine = signal<VillageRenderEngine>('maplibre');
  readonly themeId = signal<GlobusThemeId>('pastel');
  readonly season = signal<SeasonId>(this.initialSeason.season);
  readonly seasonPhase = signal<SeasonPhase>(this.initialSeason.phase);
  readonly showZones = signal(false);
  readonly showArchetypes = signal(true);
  readonly showLandmarkLabels = signal(false);
  readonly activePinId = signal<string | null>(null);

  readonly activeTheme = computed(() => GLOBE_THEMES[this.themeId()]);

  /** Locked-region globe constraints: users inspect Alexeyevskaya context without spinning away across Earth. */
  readonly lockedGlobeConstraints: GlobusCameraConstraints = {
    mode: 'locked-region',
    lockCenter: { lat: ALEX_VILLAGE_CENTER.lat, lon: ALEX_VILLAGE_CENTER.lon },
    maxAngularOffsetDeg: 6,
    allowFreeSpin: false,
    minZoom: 1.0,
    maxZoom: 3.1,
    initialZoom: 1.9,
    detailTransitionZoom: 2.55,
  };

  readonly globeContextPins: readonly GlobusPin[] = [
    {
      id: 'alex-village-anchor',
      lat: ALEX_VILLAGE_CENTER.lat,
      lon: ALEX_VILLAGE_CENTER.lon,
      placeLabel: 'Ст. Алексеевская',
      country: 'Россия',
      title: 'Станица Алексеевская · Волгоградская область',
      snippet: 'Приблизьте колёсиком мыши или нажмите «Карта», чтобы открыть сезонную карту и подборки станицы.',
      emoji: '🏡',
      category: 'Станица',
      color: '#16a34a',
      accentBg: '#dcfce7',
      actorName: 'р. Бузулук',
      dateKey: null,
      sortKey: '0001',
      shortDateLabel: '',
      monthIndex: null,
      dateLabel: '50.29°N, 42.18°E',
      tags: ['алексеевская', 'бузулук', 'цаплино'],
      linkedIds: [],
    },
  ];

  enterVillage(): void {
    this.scale.set('village');
  }

  enterGlobeContext(): void {
    this.scale.set('globe-context');
  }

  onGlobeZoomChange(zoom: number): void {
    const threshold = this.lockedGlobeConstraints.detailTransitionZoom ?? 2.55;
    if (this.scale() === 'globe-context' && zoom >= threshold) {
      this.scale.set('village');
    }
  }

  onSelectGlobePin(): void {
    this.scale.set('village');
  }

  cyclePhase(): void {
    const order: SeasonPhase[] = ['early', 'mid', 'late'];
    const idx = order.indexOf(this.seasonPhase());
    this.seasonPhase.set(order[(idx + 1) % order.length]);
  }

  phaseLabel(): string {
    return this.phases.find((p) => p.id === this.seasonPhase())?.label ?? 'Середина';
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
