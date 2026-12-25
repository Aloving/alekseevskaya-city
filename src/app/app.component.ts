import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { GlobusCameraConstraints, GlobusPin, GlobusThemeId } from '@lemon/globus-contracts';
import { GLOBE_THEMES, GLOBE_THEME_LIST } from '@lemon/globus-core';
import { GlobusViewComponent } from '@lemon/globus-angular';
import {
  ALEXEYEVSKAYA_VILLAGE_DEF,
  ALEX_DEMO_PINS,
  ALEX_VILLAGE_CENTER,
} from './alexeyevskaya/data/alexeyevskaya-data';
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
  readonly district = ALEXEYEVSKAYA_VILLAGE_DEF;
  readonly themes = GLOBE_THEME_LIST;
  readonly pins: readonly GlobusPin[] = ALEX_DEMO_PINS;

  readonly scale = signal<AlexViewScale>('village');
  readonly engine = signal<VillageRenderEngine>('canvas');
  readonly themeId = signal<GlobusThemeId>('pastel');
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
      snippet: 'Приблизьте колёсиком мыши или нажмите «Открыть карту станицы», чтобы перейти к 2.5D-карте.',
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
}
