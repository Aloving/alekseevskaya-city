import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone,
  computed, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import {
  VillageDistrictDef,
} from '../data/alexeyevskaya-data';
import {
  ALEX_CITY_ARCHETYPES,
  EvaluatedArchetypeState,
  evaluateArchetypeState,
} from '../data/archetype-reactions';
import { ARCHETYPE_THREADS } from '../data/archetype-threads.data';
import {
  ALEX_INFLUENCE_AREAS,
  ALEX_SEASONAL_EVENTS,
  ALEX_THEMATIC_SPOTS,
  ALL_NATURE_FORAGING_SPOTS,
  BUZULUK_BEACHES,
  CITY_INFLUENCE_LAYERS,
  InfluenceLayerId,
  getEventsForSeason,
} from '../data/archetypes-layers';
import { ALEX_BUILDING_BY_ID } from '../data/alexeyevskaya-geometry';
import { resolveChurchCalendarState } from '../data/building-directory';
import { ALEX_FISHING_SPOTS, getFishingSpotsForSeason } from '../data/fishing-spots';
import { ALEX_MINIBUS_STOP } from '../data/minibus-schedule';
import { ALEX_SHOPS, evaluateShopStatus } from '../data/shops-catalog';
import { computeAmbientCityTraffic } from '../data/village-traffic';
import { ThreadTabId } from './village-thread-panel.component';
import { CityApiService } from '../data/city-api.service';
import { VillageBusItem, VillageBusService } from '../data/village-bus.service';
import { VillageClockService } from '../data/village-clock.service';
import {
  PLACE_CATEGORY_TABS,
  PlaceListCategory,
  VillagePlaceEntry,
  buildVillagePlacesCatalog,
  filterVillagePlaces,
} from '../data/village-places.catalog';
import { SeasonId, SeasonPhase } from '../data/village-seasons';
import {
  GlobusArc as GlobeArcPair,
  GlobusPin as GlobePinItem,
  GlobusThemePalette as GlobeThemePalette,
} from '@lemon/globus-contracts';
import { GlobePinAnchorPos } from '@lemon/globus-core';
import { CalloutTarget, resolveSelectedCalloutTarget } from './callout-leader-draw';
import { VillageBusPanelComponent } from './village-bus-panel.component';
import { VillageDayTimelineComponent } from './village-day-timeline.component';
import { VillageDetailCardComponent } from './village-detail-card.component';
import { GlobeVillageMaplibreComponent } from './village-maplibre.component';
import { BuildingDisplayMode } from './village-maplibre-style';
import {
  GlobeVillageViewportController,
  VillageHoverTip,
  VillageSelectedEntity,
} from './village-viewport';
import {
  GlobeVillageWeatherService, WEATHER_PRESET_OPTIONS, WeatherPresetId,
} from '../weather/village-weather.service';

export type VillageRenderEngine = 'canvas' | 'maplibre';

export interface ModalNavHistoryEntry {
  readonly key: string;
  readonly entity: VillageSelectedEntity;
  readonly label: string;
  readonly icon: string;
  readonly threadTab?: ThreadTabId;
}

const LAYER_EXTRA_BUILDING_IDS: Partial<Record<InfluenceLayerId, readonly string[]>> = {
  'tech-repair': ['b263924131'], // ЗАГС · Библиотека (Печать/Wi-Fi)
  medical: ['b377683195', 'b377683099', 'b377683060', 'b377683213', 'b263386181', 'b263385756'],
  running: ['b263386937'], // СОШ (спортплощадка)
  events: ['b263385757', 'b332672528'], // ДК и д/с Сказка
};

@Component({
  selector: 'app-globe-village-view',
  standalone: true,
  imports: [GlobeVillageMaplibreComponent, VillageDetailCardComponent, VillageBusPanelComponent, VillageDayTimelineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-view.component.html',
  host: {
    '(document:keydown.escape)': 'clearSelection()',
  },
})
export class GlobeVillageViewComponent {
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('villageCanvas');
  private readonly maplibreRef = viewChild(GlobeVillageMaplibreComponent);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  readonly weatherService = inject(GlobeVillageWeatherService);
  readonly clock = inject(VillageClockService);
  private readonly cityApi = inject(CityApiService);
  private readonly busSvc = inject(VillageBusService);
  private viewport: GlobeVillageViewportController | null = null;
  private destroyed = false;

  readonly district = input.required<VillageDistrictDef>();
  readonly theme = input.required<GlobeThemePalette>();
  readonly engine = input<VillageRenderEngine>('canvas');
  readonly season = input<SeasonId>('summer');
  readonly seasonPhase = input<SeasonPhase>('mid');
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly isPickMode = input(false);
  readonly canPost = input(false);
  readonly showZones = input(false);
  readonly showArchetypes = input(true);
  readonly showLandmarkLabels = input(false);

  readonly selectPin = output<GlobePinItem>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly fpsChange = output<number>();
  readonly switchEngine = output<VillageRenderEngine>();

  readonly weatherPresets = WEATHER_PRESET_OPTIONS;
  readonly layerDefs = CITY_INFLUENCE_LAYERS;
  readonly placeCategoryTabs = PLACE_CATEGORY_TABS;
  readonly minibusStop = ALEX_MINIBUS_STOP;

  readonly activeLayers = signal<ReadonlySet<InfluenceLayerId>>(new Set<InfluenceLayerId>(['events', 'shops']));
  readonly showTraffic = signal(true);
  readonly showWeatherFx = signal(true);
  readonly showAllArchetypesOnMap = signal(false);
  readonly railOpen = signal(true);
  readonly mobileDrawerOpen = signal(false);
  readonly focusDetached = signal(false);
  readonly weatherOpen = signal(false);
  readonly busExpanded = signal(false);
  readonly timelineExpanded = signal(false);
  readonly buildingMode = signal<BuildingDisplayMode>('auto-lod');
  readonly detailCardVisible = signal(true);
  private detailRevealTimer: ReturnType<typeof setTimeout> | null = null;
  readonly railTab = signal<'collections' | 'places'>('collections');
  readonly placeCategory = signal<PlaceListCategory>('all');
  readonly placeQuery = signal('');
  readonly webglUnavailable = signal(false);
  readonly minibusReplayStartMs = signal<number | null>(null);

  readonly useCanvasRenderer = computed(() => this.engine() === 'canvas' || this.webglUnavailable());
  readonly useOsmRasterHybrid = computed(() => this.engine() === 'maplibre' && this.webglUnavailable());

  readonly selectedEntity = signal<VillageSelectedEntity | null>(null);
  /** Persistent active sidebar collection (archetype ID, 'minibus', or 'events-hub') even while inspecting its map points (Note 29). */
  readonly activeCollectionId = signal<string | null>(null);
  readonly entityHistory = signal<readonly ModalNavHistoryEntry[]>([]);
  readonly activeThreadTab = signal<ThreadTabId>('comments');
  private applyingHashRoute = false;

  readonly parentNavEntry = computed<ModalNavHistoryEntry | null>(() => {
    const stack = this.entityHistory();
    return stack.length > 0 ? stack[stack.length - 1] : null;
  });

  readonly resolvedSelectedEntity = computed<VillageSelectedEntity | null>(() => {
    const sel = this.selectedEntity();
    if (!sel) return null;
    if (sel.kind === 'archetype') {
      const live = this.archetypeStates().find((s) => s.archetype.id === sel.state.archetype.id);
      return live ? { kind: 'archetype', state: live } : sel;
    }
    return sel;
  });

  /**
   * Context dimming (Note 3): when a thematic collection layer is focused (like Computers & Repair),
   * return the set of relevant building IDs so unrelated hero buildings (school, GIBDD, court, etc.)
   * softly recede instead of cluttering the map.
   */
  readonly focusedBuildingIds = computed<ReadonlySet<string> | null>(() => {
    const layers = this.activeLayers();
    if (layers.size === 0 || layers.has('shops')) return null;
    const thematicLayers = Array.from(layers).filter((l) => l !== 'events' && l !== 'minibus');
    if (thematicLayers.length === 0) return null;
    const ids = new Set<string>();
    for (const layer of thematicLayers) {
      for (const shop of ALEX_SHOPS) {
        if (shop.buildingId && shop.linkedLayers.includes(layer)) {
          ids.add(shop.buildingId);
        }
      }
      for (const extraId of LAYER_EXTRA_BUILDING_IDS[layer] ?? []) {
        ids.add(extraId);
      }
    }
    const activeBId = this.activeBuildingId();
    if (activeBId) ids.add(activeBId);
    return ids;
  });
  readonly hoveredTip = signal<VillageHoverTip | null>(null);
  readonly foresterSpotted = signal(false);

  readonly weather = this.weatherService.activeWeather;
  readonly dailyWeatherRibbon = this.weatherService.dailyWeatherRibbon;
  readonly selectedWeatherPreset = computed<WeatherPresetId>(
    () => this.weatherService.simulatedCondition() ?? 'live',
  );
  readonly busItems = computed<readonly VillageBusItem[]>(() =>
    this.busSvc.buildFeed(this.season(), this.weather(), this.clock.virtualDate()),
  );

  readonly archetypeStates = computed<readonly EvaluatedArchetypeState[]>(() => {
    const s = this.season();
    const p = this.seasonPhase();
    const w = this.weather();
    return ALEX_CITY_ARCHETYPES.map((arch) => evaluateArchetypeState(arch, s, p, w));
  });

  readonly everydayCollections = computed<readonly EvaluatedArchetypeState[]>(() =>
    this.archetypeStates().filter((st) => st.archetype.collectionGroup === 'everyday'),
  );

  readonly natureCollections = computed<readonly EvaluatedArchetypeState[]>(() =>
    this.archetypeStates().filter((st) => st.archetype.collectionGroup === 'nature'),
  );

  /** Total collections count: Маршрутки + События сезона + Церковные праздники + themed collections. */
  readonly totalCollectionsCount = computed(() => 3 + this.archetypeStates().length);

  readonly nextChurchHolidayShort = computed(() => {
    const cal = resolveChurchCalendarState(new Date(), 0);
    return cal.active.dateLabel.split(' ').slice(0, 2).join(' ');
  });

  /**
   * Keep the currently active collection's anchor visible even while inspecting its child map points (Note 29).
   */
  readonly mapArchetypeStates = computed<readonly EvaluatedArchetypeState[]>(() => {
    const all = this.archetypeStates();
    if (this.showAllArchetypesOnMap()) return all;
    const activeId = this.activeArchetypeId() ?? this.activeCollectionArchetypeId();
    return activeId ? all.filter((st) => st.archetype.id === activeId) : [];
  });

  readonly placesCatalog = computed<readonly VillagePlaceEntry[]>(() => {
    // Re-evaluate shop statuses when season/weather or Daily Timeline clock updates
    this.weather();
    return buildVillagePlacesCatalog(this.clock.virtualDate());
  });

  readonly filteredPlaces = computed<readonly VillagePlaceEntry[]>(() =>
    filterVillagePlaces(this.placesCatalog(), this.placeCategory(), this.placeQuery()),
  );

  readonly shopStatuses = computed(() => {
    const now = this.clock.virtualDate();
    return ALEX_SHOPS.map((shop) => ({ shop, status: evaluateShopStatus(shop, now) }));
  });

  readonly openShopsCount = computed(
    () => this.shopStatuses().filter((x) => x.status.state !== 'closed').length,
  );

  readonly seasonFishingCount = computed(() => getFishingSpotsForSeason(this.season()).length);
  readonly seasonEventsCount = computed(() => getEventsForSeason(this.season()).length);

  /** Strictly the currently open archetype modal (never a background collection while inspecting another building/spot — Notes 42 & 43). */
  readonly activeArchetypeId = computed(() => {
    const e = this.selectedEntity();
    return e?.kind === 'archetype' ? e.state.archetype.id : null;
  });

  readonly activeCollectionArchetypeId = computed(() => {
    const cid = this.activeCollectionId();
    if (cid && cid !== 'minibus' && cid !== 'events-hub' && cid !== 'church-holidays') return cid;
    return null;
  });

  readonly activeCollectionLabel = computed<string | null>(() => {
    const cid = this.activeCollectionId();
    if (!cid) return null;
    if (cid === 'minibus') return '🚐 Маршрутки';
    if (cid === 'events-hub') return '🎉 События';
    if (cid === 'church-holidays') return '⛪ Праздники';
    const st = this.archetypeStates().find((s) => s.archetype.id === cid);
    return st ? `${st.archetype.emoji} ${st.archetype.name}` : null;
  });

  readonly activeBuildingId = computed(() => {
    const e = this.selectedEntity();
    return e?.kind === 'building' ? e.building.id : null;
  });

  readonly selectedCallout = computed<CalloutTarget | null>(() =>
    resolveSelectedCalloutTarget(this.resolvedSelectedEntity()),
  );

  readonly activeEntityId = computed(() => {
    const e = this.selectedEntity();
    if (!e) return null;
    switch (e.kind) {
      case 'building': return e.building.id;
      case 'npc': return e.npc.id;
      case 'shop': return e.shop.id;
      case 'thematic': return e.spot.id;
      case 'fishing': return e.spot.id;
      case 'herb': return e.herb.id;
      case 'minibus': return e.stop.id;
      case 'event': return e.event.id;
      case 'events-hub': return 'events-hub';
      case 'beach': return e.beach.id;
      case 'power': return e.node.id;
      case 'landmark': return e.landmark.id;
      default: return null;
    }
  });

  constructor() {
    void this.cityApi.ensureLoaded();
    const stopPolling = this.weatherService.startPolling();

    // Smart hash routing for modals (Note 12): deep-link restore + browser Back/Forward gliding
    const onHashOrPop = (): void => {
      if (this.destroyed || this.applyingHashRoute) return;
      this.applyEntityFromUrlHash(false);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('popstate', onHashOrPop);
      setTimeout(() => {
        if (!this.destroyed) this.applyEntityFromUrlHash(true);
      }, 120);
    }

    effect((onCleanup) => {
      const useCanvas = this.useCanvasRenderer();
      this.hoveredTip.set(null);
      const canvasEl = this.canvasRef()?.nativeElement;
      if (!useCanvas || !canvasEl) {
        this.viewport?.destroy();
        this.viewport = null;
        return;
      }
      const containerEl = canvasEl.parentElement ?? this.hostRef.nativeElement;
      const controller = new GlobeVillageViewportController(containerEl, canvasEl, {
        getSnapshot: () => {
          const sel = this.selectedEntity();
          return {
            theme: this.theme(),
            season: this.season(),
            osmBasemap: this.useOsmRasterHybrid(),
            weather: this.weather(),
            activeLayers: this.activeLayers(),
            showTraffic: this.showTraffic(),
            showWeatherFx: this.showWeatherFx(),
            showZones: this.showZones(),
            showArchetypes: this.showArchetypes(),
            showLandmarkLabels: this.showLandmarkLabels(),
            archetypeStates: this.mapArchetypeStates(),
            sidebarOpen: this.railOpen(),
            isPickMode: this.isPickMode(),
            pins: this.pins(),
            arcs: this.arcs(),
            activePinId: this.activePinId(),
            activeLandmarkId: sel?.kind === 'landmark' ? sel.landmark.id : null,
            activeBuildingId: sel?.kind === 'building' ? sel.building.id : null,
            activeZoneId: sel?.kind === 'zone' ? sel.zone.id : null,
            activeArchetypeId: sel?.kind === 'archetype' ? sel.state.archetype.id : null,
            activeEntityId: this.activeEntityId(),
            selectedCallout: this.selectedCallout(),
            minibusReplayStartMs: this.minibusReplayStartMs(),
            buildingMode: this.buildingMode(),
          };
        },
        onHoverTip: (tip) => this.ngZone.run(() => this.hoveredTip.set(tip)),
        onForesterState: (revealed) => this.ngZone.run(() => this.foresterSpotted.set(revealed)),
        onSelectPin: (pin) =>
          this.ngZone.run(() => {
            this.selectedEntity.set(null);
            this.selectPin.emit(pin);
          }),
        onSelectEntity: (entity) => this.ngZone.run(() => this.handleSelectEntity(entity)),
        onActivePinPosition: (pos) => {
          if (!this.destroyed) this.activePinPosition.emit(pos);
        },
        onPickGeo: (payload) => this.ngZone.run(() => this.pickGeo.emit(payload)),
        onCameraGeo: (geo) => this.ngZone.run(() => this.cameraGeo.emit(geo)),
        onFps: (fps) => this.ngZone.run(() => this.fpsChange.emit(fps)),
      });
      this.viewport = controller;
      controller.resetCamera(true);
      this.ngZone.runOutsideAngular(() => controller.start());
      onCleanup(() => {
        controller.destroy();
        if (this.viewport === controller) this.viewport = null;
      });
    }, { allowSignalWrites: true });

    effect(() => {
      const id = this.activePinId();
      if (!id) return;
      const pin = this.pins().find((p) => p.id === id);
      if (pin) this.flyToLatLon(pin.lat, pin.lon);
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('popstate', onHashOrPop);
      }
      if (this.detailRevealTimer) {
        clearTimeout(this.detailRevealTimer);
        this.detailRevealTimer = null;
      }
      stopPolling();
      this.viewport?.destroy();
      this.viewport = null;
    });
  }

  toggleLayer(id: InfluenceLayerId): void {
    this.activeLayers.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  cycleBuildingMode(): void {
    const order: readonly BuildingDisplayMode[] = ['hero-only', 'auto-lod', 'all-3d'];
    const cur = this.buildingMode();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.buildingMode.set(next);
  }

  buildingModeShort(): string {
    switch (this.buildingMode()) {
      case 'auto-lod':
        return '2→3';
      case 'hero-only':
        return '🏛️';
      case 'all-3d':
        return '3D+';
    }
  }

  buildingModeTitle(): string {
    switch (this.buildingMode()) {
      case 'auto-lod':
        return 'Дома: Авто 2D→3D (обзор лёгкий 2D, при приближении — 3D). Нажмите для смены режима';
      case 'hero-only':
        return 'Дома: Только главные в 3D (максимальная лёгкость). Нажмите для смены режима';
      case 'all-3d':
        return 'Дома: Все 3 228 зданий в 3D сразу. Нажмите для смены режима';
    }
  }

  openMobileDrawer(tab: 'collections' | 'places'): void {
    if (this.mobileDrawerOpen() && this.railTab() === tab) {
      this.mobileDrawerOpen.set(false);
      return;
    }
    this.railTab.set(tab);
    this.mobileDrawerOpen.set(true);
    this.weatherOpen.set(false);
    this.busExpanded.set(false);
    this.timelineExpanded.set(false);
  }

  toggleWeatherOpen(): void {
    const next = !this.weatherOpen();
    this.weatherOpen.set(next);
    if (next) {
      this.busExpanded.set(false);
      this.mobileDrawerOpen.set(false);
      this.timelineExpanded.set(false);
    }
  }

  onBusExpandedChange(open: boolean): void {
    this.busExpanded.set(open);
    if (open) {
      this.weatherOpen.set(false);
      this.mobileDrawerOpen.set(false);
      this.timelineExpanded.set(false);
    }
  }

  onTimelineExpandedChange(open: boolean): void {
    this.timelineExpanded.set(open);
    if (open) {
      this.weatherOpen.set(false);
      this.busExpanded.set(false);
      this.mobileDrawerOpen.set(false);
    }
  }

  selectWeatherPreset(id: WeatherPresetId): void {
    this.weatherService.setWeatherPreset(id);
    if (id !== 'live') {
      this.showWeatherFx.set(true);
    }
  }

  refreshLiveWeather(): void {
    this.weatherService.setWeatherPreset('live');
    void this.weatherService.refresh(true);
  }

  readonly siblingCarousel = computed<{ readonly index: number; readonly total: number } | null>(() => {
    const sel = this.resolvedSelectedEntity();
    if (!sel) return null;
    if (sel.kind === 'herb') {
      const group = sel.herb.parentArchetypeId ?? 'herbalist';
      const same = ALL_NATURE_FORAGING_SPOTS.filter((h) => (h.parentArchetypeId ?? 'herbalist') === group);
      const idx = same.findIndex((h) => h.id === sel.herb.id);
      return idx >= 0 && same.length > 1 ? { index: idx, total: same.length } : null;
    }
    if (sel.kind === 'beach') {
      const idx = BUZULUK_BEACHES.findIndex((b) => b.id === sel.beach.id);
      return idx >= 0 && BUZULUK_BEACHES.length > 1 ? { index: idx, total: BUZULUK_BEACHES.length } : null;
    }
    if (sel.kind === 'thematic') {
      const same = ALEX_THEMATIC_SPOTS.filter((s) => s.layer === sel.spot.layer);
      const idx = same.findIndex((s) => s.id === sel.spot.id);
      return idx >= 0 && same.length > 1 ? { index: idx, total: same.length } : null;
    }
    return null;
  });

  stepSiblingCarousel(delta: number): void {
    const sel = this.resolvedSelectedEntity();
    if (!sel) return;
    if (sel.kind === 'herb') {
      const group = sel.herb.parentArchetypeId ?? 'herbalist';
      const same = ALL_NATURE_FORAGING_SPOTS.filter((h) => (h.parentArchetypeId ?? 'herbalist') === group);
      const idx = same.findIndex((h) => h.id === sel.herb.id);
      const next = same[(idx + delta + same.length) % same.length];
      if (next) this.handleSelectEntity({ kind: 'herb', herb: next }, { skipHistoryPush: true });
      return;
    }
    if (sel.kind === 'beach') {
      const idx = BUZULUK_BEACHES.findIndex((b) => b.id === sel.beach.id);
      const next = BUZULUK_BEACHES[(idx + delta + BUZULUK_BEACHES.length) % BUZULUK_BEACHES.length];
      if (next) this.handleSelectEntity({ kind: 'beach', beach: next }, { skipHistoryPush: true });
      return;
    }
    if (sel.kind === 'thematic') {
      const same = ALEX_THEMATIC_SPOTS.filter((s) => s.layer === sel.spot.layer);
      const idx = same.findIndex((s) => s.id === sel.spot.id);
      const next = same[(idx + delta + same.length) % same.length];
      if (next) this.handleSelectEntity({ kind: 'thematic', spot: next }, { skipHistoryPush: true });
    }
  }

  focusMapPoint(payload: { lat: number; lon: number; zoom?: number }): void {
    this.flyToLatLon(payload.lat, payload.lon, 2.3, payload.zoom ?? 14.8, true, false);
  }

  selectArchetypeFromList(st: EvaluatedArchetypeState): void {
    const isAlreadyActive = this.activeCollectionId() === st.archetype.id;
    const isViewingItsOwnModal = this.selectedEntity()?.kind === 'archetype' && this.selectedEntity()?.kind === 'archetype' && (this.selectedEntity() as { kind: 'archetype'; state: EvaluatedArchetypeState }).state.archetype.id === st.archetype.id;
    // If clicking the already-active collection while its own modal is open, deactivate it cleanly.
    // If viewing a child point of that collection, bring its main modal back without losing the collection! (Note 29)
    if (isAlreadyActive && isViewingItsOwnModal) {
      this.clearMapOverlays();
      return;
    }
    const thread = ARCHETYPE_THREADS[st.archetype.id];
    const layersToEnable: InfluenceLayerId[] = thread
      ? [...thread.highlightLayers]
      : st.archetype.influenceLayer
        ? [st.archetype.influenceLayer]
        : [];
    // Preserve independent additive "Все магазины" toggle if user enabled it (Note 30)
    const keepShops = this.activeLayers().has('shops');
    const nextLayers = new Set<InfluenceLayerId>(layersToEnable);
    if (keepShops) nextLayers.add('shops');
    this.activeLayers.set(nextLayers);
    this.activeCollectionId.set(st.archetype.id);
    this.minibusReplayStartMs.set(null);
    this.entityHistory.set([]);
    this.activeThreadTab.set(thread?.defaultTab ?? 'comments');
    // Keep user's current zoom when switching collections in sidebar (Note 2)
    this.handleSelectEntity({ kind: 'archetype', state: st }, { keepZoom: true, preserveCollection: true });
  }

  openEventsHub(): void {
    const isAlreadyOpen = this.activeCollectionId() === 'events-hub' && this.selectedEntity()?.kind === 'events-hub';
    if (isAlreadyOpen) {
      this.clearMapOverlays();
      return;
    }
    const keepShops = this.activeLayers().has('shops');
    const next = new Set<InfluenceLayerId>(['events']);
    if (keepShops) next.add('shops');
    this.activeLayers.set(next);
    this.activeCollectionId.set('events-hub');
    this.minibusReplayStartMs.set(null);
    this.entityHistory.set([]);
    this.handleSelectEntity({ kind: 'events-hub' }, { keepZoom: true, preserveCollection: true });
  }

  /** Opens Храм Михаила Архангела modal directly from the "Церковные праздники" sidebar collection (Note 41). */
  openChurchHolidays(): void {
    const church = ALEX_BUILDING_BY_ID.get('ms-church-michael');
    if (!church) return;
    const isAlreadyOpen =
      this.activeCollectionId() === 'church-holidays' &&
      this.activeBuildingId() === 'ms-church-michael';
    if (isAlreadyOpen) {
      this.clearMapOverlays();
      return;
    }
    const keepShops = this.activeLayers().has('shops');
    const next = new Set<InfluenceLayerId>(keepShops ? ['shops'] : []);
    this.activeLayers.set(next);
    this.activeCollectionId.set('church-holidays');
    this.minibusReplayStartMs.set(null);
    this.entityHistory.set([]);
    this.handleSelectEntity({ kind: 'building', building: church }, { preserveCollection: true });
  }

  selectPlaceFromList(entry: VillagePlaceEntry): void {
    // Clear transient archetype foraging layers while keeping seasonal events if active
    this.activeLayers.update((prev) => (prev.has('events') ? new Set<InfluenceLayerId>(['events']) : new Set<InfluenceLayerId>()));
    this.entityHistory.set([]);
    if (entry.kind === 'shop' && entry.shop) {
      const status = entry.shopStatus ?? evaluateShopStatus(entry.shop);
      this.handleSelectEntity({ kind: 'shop', shop: entry.shop, status });
      return;
    }
    if (entry.kind === 'landmark' && entry.landmark) {
      this.handleSelectEntity({ kind: 'landmark', landmark: entry.landmark });
      return;
    }
    if (entry.building) {
      this.handleSelectEntity({ kind: 'building', building: entry.building });
    }
  }

  onSelectBusItem(item: VillageBusItem): void {
    if (item.eventId) {
      const ev = ALEX_SEASONAL_EVENTS.find((e) => e.id === item.eventId);
      if (ev) {
        this.activeLayers.update((prev) => new Set<InfluenceLayerId>([...prev, 'events']));
        this.handleSelectEntity({ kind: 'event', event: ev });
        return;
      }
    }
    if (item.placeId === ALEX_MINIBUS_STOP.id) {
      this.triggerMinibusDeparture();
      return;
    }
    if (item.placeId) {
      const herb = ALL_NATURE_FORAGING_SPOTS.find((h) => h.id === item.placeId);
      if (herb) {
        const layer: InfluenceLayerId =
          herb.parentArchetypeId === 'mushroomer'
            ? 'mushrooms'
            : herb.parentArchetypeId === 'forester'
              ? 'forest-trails'
              : 'herbs';
        this.activeLayers.update((prev) => new Set<InfluenceLayerId>([...prev, layer]));
        this.handleSelectEntity({ kind: 'herb', herb });
        return;
      }
      const place = this.placesCatalog().find(
        (p) => p.id === item.placeId || p.building?.id === item.placeId || p.shop?.id === item.placeId,
      );
      if (place) {
        this.selectPlaceFromList(place);
        return;
      }
    }
    if (item.archetypeId) {
      this.openArchetypeById(item.archetypeId);
    }
  }

  recenterSelectedEntity(): void {
    const sel = this.resolvedSelectedEntity();
    if (!sel) return;
    if (sel.kind === 'npc') {
      const liveNpc = computeAmbientCityTraffic(performance.now(), this.season(), this.weather()).find(
        (n) => n.id === sel.npc.id,
      );
      if (liveNpc) {
        this.flyToLatLon(liveNpc.lat, liveNpc.lon, 2.8, 15.8, true);
        return;
      }
    }
    this.handleSelectEntity(sel, { skipHistoryPush: true, keepZoom: false });
  }

  isPlaceSelected(entry: VillagePlaceEntry): boolean {
    if (entry.kind === 'building' && entry.building) {
      return this.activeBuildingId() === entry.building.id;
    }
    return this.activeEntityId() === entry.id;
  }

  clearMapOverlays(): void {
    this.activeLayers.set(new Set());
    this.activeCollectionId.set(null);
    this.minibusReplayStartMs.set(null);
    this.showAllArchetypesOnMap.set(false);
    this.clearSelection();
  }

  openArchetypeById(archetypeId: string): void {
    const targetKey = `archetype:${archetypeId}`;
    const existingIdx = this.entityHistory().findIndex((h) => h.key === targetKey);
    if (existingIdx !== -1) {
      this.restoreFromHistoryIndex(existingIdx);
      return;
    }
    const st = this.archetypeStates().find((s) => s.archetype.id === archetypeId);
    if (st) this.selectArchetypeFromList(st);
  }

  /** Cycle-safe nested navigation from inside a modal (Notes 11 & 16). */
  navigateFromModal(entity: VillageSelectedEntity): void {
    const targetKey = this.entityKey(entity);
    const current = this.resolvedSelectedEntity();
    const currentKey = current ? this.entityKey(current) : null;
    if (currentKey === targetKey) return;

    // Prevent cycles: if target is already in stack, unwind back to it cleanly
    const existingIdx = this.entityHistory().findIndex((h) => h.key === targetKey);
    if (existingIdx !== -1) {
      this.restoreFromHistoryIndex(existingIdx);
      return;
    }

    if (current) {
      const entry = this.buildHistoryEntry(current);
      this.entityHistory.update((prev) => [...prev.slice(-5), entry]);
    }
    this.handleSelectEntity(entity, { skipHistoryPush: true });
  }

  goBackInModal(): void {
    const stack = this.entityHistory();
    if (stack.length === 0) {
      this.clearSelection();
      return;
    }
    this.restoreFromHistoryIndex(stack.length - 1);
  }

  private restoreFromHistoryIndex(idx: number): void {
    const stack = this.entityHistory();
    const target = stack[idx];
    if (!target) return;
    this.entityHistory.set(stack.slice(0, idx));
    if (target.threadTab) {
      this.activeThreadTab.set(target.threadTab);
    }
    this.handleSelectEntity(target.entity, { skipHistoryPush: true, keepZoom: target.entity.kind === 'archetype' || target.entity.kind === 'events-hub' });
  }

  onThreadTabChange(tab: ThreadTabId): void {
    this.activeThreadTab.set(tab);
    const sel = this.resolvedSelectedEntity();
    if (sel?.kind === 'archetype') {
      this.syncUrlHash(sel, true);
    }
  }

  openRelatedPlace(payload: { buildingId?: string; shopId?: string }): void {
    if (payload.shopId) {
      const shop = ALEX_SHOPS.find((s) => s.id === payload.shopId);
      if (shop) {
        this.navigateFromModal({ kind: 'shop', shop, status: evaluateShopStatus(shop) });
        return;
      }
    }
    if (payload.buildingId) {
      const building = ALEX_BUILDING_BY_ID.get(payload.buildingId);
      if (building) {
        this.navigateFromModal({ kind: 'building', building });
      }
    }
  }

  jumpToThreadPlace(payload: { placeId: string; kind: 'herb' | 'area' | 'thematic' | 'beach' }): void {
    if (payload.kind === 'herb') {
      const herb = ALL_NATURE_FORAGING_SPOTS.find((h) => h.id === payload.placeId);
      if (!herb) return;
      const layer: InfluenceLayerId =
        herb.parentArchetypeId === 'mushroomer'
          ? 'mushrooms'
          : herb.parentArchetypeId === 'forester'
            ? 'forest-trails'
            : 'herbs';
      if (!this.activeLayers().has(layer)) this.toggleLayer(layer);
      this.navigateFromModal({ kind: 'herb', herb });
      return;
    }
    if (payload.kind === 'thematic') {
      const spot = ALEX_THEMATIC_SPOTS.find((s) => s.id === payload.placeId);
      if (!spot) return;
      if (!this.activeLayers().has(spot.layer)) this.toggleLayer(spot.layer);
      this.navigateFromModal({ kind: 'thematic', spot });
      return;
    }
    if (payload.kind === 'beach') {
      const beach = BUZULUK_BEACHES.find((b) => b.id === payload.placeId);
      if (!beach) return;
      if (!this.activeLayers().has('beaches')) this.toggleLayer('beaches');
      this.navigateFromModal({ kind: 'beach', beach });
      return;
    }
    const area = ALEX_INFLUENCE_AREAS.find((a) => a.id === payload.placeId);
    if (!area) return;
    if (!this.activeLayers().has(area.layer)) this.toggleLayer(area.layer);
    this.flyToLatLon(area.center.lat, area.center.lon, 2.2, 14.8, true, true);
  }

  triggerMinibusDeparture(fitCorridor = false): void {
    const isAlreadyOpen = !fitCorridor && this.activeCollectionId() === 'minibus' && this.selectedEntity()?.kind === 'minibus';
    if (isAlreadyOpen) {
      this.clearMapOverlays();
      return;
    }
    const keepShops = this.activeLayers().has('shops');
    const next = new Set<InfluenceLayerId>(['minibus']);
    if (keepShops) next.add('shops');
    this.activeLayers.set(next);
    this.activeCollectionId.set('minibus');
    this.minibusReplayStartMs.set(performance.now());
    this.entityHistory.set([]);
    this.handleSelectEntity(
      { kind: 'minibus', stop: ALEX_MINIBUS_STOP },
      { keepZoom: !fitCorridor, preserveCollection: true },
    );
  }

  selectShopFromList(item: { shop: (typeof ALEX_SHOPS)[number]; status: ReturnType<typeof evaluateShopStatus> }): void {
    if (!this.activeLayers().has('shops')) this.toggleLayer('shops');
    this.handleSelectEntity({ kind: 'shop', shop: item.shop, status: item.status });
  }

  /** Clicking a point directly on the map preserves the active collection in sidebar & back-bar (Note 29). */
  onMapSelectEntity(entity: VillageSelectedEntity): void {
    const activeCol = this.activeCollectionId();
    if (activeCol && entity.kind !== 'archetype' && entity.kind !== 'events-hub') {
      const current = this.resolvedSelectedEntity();
      if (current && (current.kind === 'archetype' || current.kind === 'events-hub')) {
        this.navigateFromModal(entity);
        return;
      }
      // Ensure parent collection stays in back history even when switching between two map spots inside a collection
      if (this.entityHistory().length === 0) {
        const parentEntity = this.resolveCollectionEntity(activeCol);
        if (parentEntity) {
          this.entityHistory.set([this.buildHistoryEntry(parentEntity)]);
        }
      }
      this.handleSelectEntity(entity, { skipHistoryPush: true, preserveCollection: true });
      return;
    }
    this.handleSelectEntity(entity);
  }

  private resolveCollectionEntity(colId: string): VillageSelectedEntity | null {
    if (colId === 'events-hub') return { kind: 'events-hub' };
    if (colId === 'minibus') return { kind: 'minibus', stop: ALEX_MINIBUS_STOP };
    if (colId === 'church-holidays') {
      const church = ALEX_BUILDING_BY_ID.get('ms-church-michael');
      return church ? { kind: 'building', building: church } : null;
    }
    const st = this.archetypeStates().find((s) => s.archetype.id === colId);
    return st ? { kind: 'archetype', state: st } : null;
  }

  handleSelectEntity(
    entity: VillageSelectedEntity,
    opts?: { keepZoom?: boolean; skipHistoryPush?: boolean; skipUrlSync?: boolean; preserveCollection?: boolean },
  ): void {
    if (this.detailRevealTimer) {
      clearTimeout(this.detailRevealTimer);
      this.detailRevealTimer = null;
    }
    if (!opts?.skipHistoryPush) {
      this.entityHistory.set([]);
    }
    if (!opts?.preserveCollection && !opts?.skipHistoryPush) {
      if (entity.kind === 'archetype') this.activeCollectionId.set(entity.state.archetype.id);
      else if (entity.kind === 'events-hub') this.activeCollectionId.set('events-hub');
      else if (entity.kind === 'minibus') this.activeCollectionId.set('minibus');
    }
    this.selectedEntity.set(entity);
    this.focusDetached.set(false);
    this.detailCardVisible.set(true);
    // Auto-collapse floating HUD panels & mobile list drawer so modals/cards are never obscured (#bunch7)
    this.timelineExpanded.set(false);
    this.weatherOpen.set(false);
    this.busExpanded.set(false);
    this.mobileDrawerOpen.set(false);
    if (!opts?.skipUrlSync) {
      this.syncUrlHash(entity, false);
    }

    const keepZoom = opts?.keepZoom ?? false;
    switch (entity.kind) {
      case 'archetype':
        this.flyToLatLon(entity.state.lat, entity.state.lon, 2.4, 15.1, true, keepZoom);
        break;
      case 'events-hub':
        this.flyToLatLon(50.29125, 42.18625, 2.2, 14.8, true, keepZoom);
        break;
      case 'beach':
        this.flyToLatLon(entity.beach.lat, entity.beach.lon, 2.5, 15.2, true, keepZoom);
        break;
      case 'npc':
        this.flyToLatLon(entity.npc.lat, entity.npc.lon, 2.8, 15.6, true, keepZoom);
        break;
      case 'shop':
        this.flyToLatLon(entity.shop.lat, entity.shop.lon, 3.2, 15.9, true, keepZoom);
        break;
      case 'thematic':
        this.flyToLatLon(entity.spot.lat, entity.spot.lon, 3.0, 15.7, true, keepZoom);
        break;
      case 'fishing':
        this.flyToLatLon(entity.spot.lat, entity.spot.lon, 2.3, 14.8, true, keepZoom);
        break;
      case 'herb':
        this.flyToLatLon(entity.herb.lat, entity.herb.lon, 2.5, 15.1, true, keepZoom);
        break;
      case 'minibus':
        this.flyToLatLon(50.2915, 42.192, 1.5, 13.4, true, keepZoom);
        break;
      case 'event':
        this.flyToLatLon(entity.event.lat, entity.event.lon, 2.8, 15.5, true, keepZoom);
        break;
      case 'power':
        this.flyToLatLon(entity.node.lat, entity.node.lon, 2.6, 15.4, true, keepZoom);
        break;
      case 'building':
        this.flyToLatLon(entity.building.cy, entity.building.cx, 3.5, 16.0, true, keepZoom);
        break;
      case 'landmark':
        this.flyToLatLon(entity.landmark.lat, entity.landmark.lon, 3.0, 15.6, true, keepZoom);
        break;
      case 'zone':
        this.flyToLatLon(entity.zone.center.lat, entity.zone.center.lon, 2.1, 14.6, true, keepZoom);
        break;
    }
  }

  clearSelection(): void {
    if (this.detailRevealTimer) {
      clearTimeout(this.detailRevealTimer);
      this.detailRevealTimer = null;
    }
    this.detailCardVisible.set(true);
    this.selectedEntity.set(null);
    this.entityHistory.set([]);
    this.focusDetached.set(false);
    this.syncUrlHash(null, false);
  }

  zoomIn(): void {
    this.viewport?.zoomBy(1.45);
    this.maplibreRef()?.zoomIn();
  }

  zoomOut(): void {
    this.viewport?.zoomBy(1 / 1.45);
    this.maplibreRef()?.zoomOut();
  }

  toggleTilt(): void {
    this.maplibreRef()?.toggleTilt();
  }

  isHybridTilted(): boolean {
    return this.maplibreRef()?.isTilted() ?? true;
  }

  mapBearing(): number {
    return this.maplibreRef()?.bearing() ?? 0;
  }

  resetNorth(): void {
    this.maplibreRef()?.resetNorth();
  }

  resetCamera(): void {
    this.clearSelection();
    this.viewport?.resetCamera();
    this.maplibreRef()?.resetCamera();
  }

  createNoteAt(payload: { lat: number; lon: number; event: MouseEvent }): void {
    this.pickGeo.emit({ lat: payload.lat, lon: payload.lon, clientX: payload.event.clientX, clientY: payload.event.clientY });
  }

  private entityKey(entity: VillageSelectedEntity): string {
    switch (entity.kind) {
      case 'archetype': return `archetype:${entity.state.archetype.id}`;
      case 'events-hub': return 'events-hub';
      case 'beach': return `beach:${entity.beach.id}`;
      case 'npc': return `npc:${entity.npc.id}`;
      case 'shop': return `shop:${entity.shop.id}`;
      case 'thematic': return `thematic:${entity.spot.id}`;
      case 'fishing': return `fishing:${entity.spot.id}`;
      case 'herb': return `herb:${entity.herb.id}`;
      case 'minibus': return 'minibus';
      case 'event': return `event:${entity.event.id}`;
      case 'power': return `power:${entity.node.id}`;
      case 'building': return `building:${entity.building.id}`;
      case 'landmark': return `landmark:${entity.landmark.id}`;
      case 'zone': return `zone:${entity.zone.id}`;
    }
  }

  private buildHistoryEntry(entity: VillageSelectedEntity): ModalNavHistoryEntry {
    const key = this.entityKey(entity);
    switch (entity.kind) {
      case 'archetype':
        return {
          key,
          entity,
          label: entity.state.archetype.name,
          icon: entity.state.archetype.emoji,
          threadTab: this.activeThreadTab(),
        };
      case 'events-hub':
        return { key, entity, label: 'События сезона', icon: '🎉' };
      case 'beach':
        return { key, entity, label: entity.beach.name, icon: entity.beach.emoji };
      case 'shop':
        return { key, entity, label: entity.shop.shortLabel, icon: entity.shop.icon };
      case 'building':
        return { key, entity, label: entity.building.name || 'Здание', icon: '🏛️' };
      case 'herb':
        return { key, entity, label: entity.herb.shortLabel, icon: entity.herb.emoji };
      case 'thematic':
        return { key, entity, label: entity.spot.shortLabel, icon: entity.spot.emoji };
      case 'fishing':
        return { key, entity, label: entity.spot.shortLabel, icon: entity.spot.emoji };
      case 'event':
        return { key, entity, label: entity.event.shortLabel ?? entity.event.title, icon: entity.event.emoji };
      case 'minibus':
        return { key, entity, label: 'Маршрутки', icon: '🚐' };
      case 'landmark':
        return { key, entity, label: entity.landmark.title, icon: entity.landmark.emoji };
      case 'zone':
        return { key, entity, label: entity.zone.name, icon: entity.zone.emoji };
      case 'npc':
        return { key, entity, label: entity.npc.name, icon: entity.npc.emoji };
      case 'power':
        return { key, entity, label: entity.node.name, icon: '⚡' };
    }
  }

  private encodeEntityHash(entity: VillageSelectedEntity | null): string {
    if (!entity) return '';
    switch (entity.kind) {
      case 'archetype':
        return `#/collection/${entity.state.archetype.id}/${this.activeThreadTab()}`;
      case 'events-hub':
        return '#/events';
      case 'minibus':
        return '#/minibus';
      case 'shop':
        return `#/shop/${entity.shop.id}`;
      case 'building':
        return `#/building/${entity.building.id}`;
      case 'herb':
        return `#/herb/${entity.herb.id}`;
      case 'beach':
        return `#/beach/${entity.beach.id}`;
      case 'thematic':
        return `#/spot/${entity.spot.id}`;
      case 'fishing':
        return `#/fishing/${entity.spot.id}`;
      case 'event':
        return `#/event/${entity.event.id}`;
      case 'landmark':
        return `#/landmark/${entity.landmark.id}`;
      default:
        return '';
    }
  }

  private syncUrlHash(entity: VillageSelectedEntity | null, replace: boolean): void {
    if (typeof window === 'undefined' || this.applyingHashRoute) return;
    const nextHash = this.encodeEntityHash(entity);
    if (window.location.hash === nextHash) return;
    try {
      const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
      if (replace) window.history.replaceState(null, '', nextUrl);
      else window.history.pushState(null, '', nextUrl);
    } catch {
      // Ignore history API errors in sandboxed iframes
    }
  }

  private applyEntityFromUrlHash(isInitial: boolean): void {
    if (typeof window === 'undefined') return;
    const raw = window.location.hash.replace(/^#\/?/, '').trim();
    if (!raw) {
      if (!isInitial && this.selectedEntity() !== null) {
        this.applyingHashRoute = true;
        this.selectedEntity.set(null);
        this.entityHistory.set([]);
        this.applyingHashRoute = false;
      }
      return;
    }
    const [kind, id, sub] = raw.split('/').map((p) => decodeURIComponent(p || ''));
    this.applyingHashRoute = true;
    try {
      if (kind === 'collection' && id) {
        const st = this.archetypeStates().find((s) => s.archetype.id === id);
        if (st) {
          if (sub === 'comments' || sub === 'places' || sub === 'gallery' || sub === 'articles') {
            this.activeThreadTab.set(sub);
          }
          const thread = ARCHETYPE_THREADS[st.archetype.id];
          const layersToEnable: InfluenceLayerId[] = thread
            ? [...thread.highlightLayers]
            : st.archetype.influenceLayer ? [st.archetype.influenceLayer] : [];
          this.activeLayers.set(new Set(layersToEnable));
          this.handleSelectEntity({ kind: 'archetype', state: st }, { keepZoom: !isInitial, skipUrlSync: true, skipHistoryPush: true });
        }
      } else if (kind === 'events') {
        this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, 'events']));
        this.handleSelectEntity({ kind: 'events-hub' }, { keepZoom: !isInitial, skipUrlSync: true, skipHistoryPush: true });
      } else if (kind === 'minibus') {
        this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, 'minibus']));
        this.handleSelectEntity({ kind: 'minibus', stop: ALEX_MINIBUS_STOP }, { keepZoom: !isInitial, skipUrlSync: true, skipHistoryPush: true });
      } else if (kind === 'shop' && id) {
        const shop = ALEX_SHOPS.find((s) => s.id === id);
        if (shop) this.handleSelectEntity({ kind: 'shop', shop, status: evaluateShopStatus(shop) }, { skipUrlSync: true, skipHistoryPush: true });
      } else if (kind === 'building' && id) {
        const building = ALEX_BUILDING_BY_ID.get(id);
        if (building) this.handleSelectEntity({ kind: 'building', building }, { skipUrlSync: true, skipHistoryPush: true });
      } else if (kind === 'herb' && id) {
        const herb = ALL_NATURE_FORAGING_SPOTS.find((h) => h.id === id);
        if (herb) {
          const layer: InfluenceLayerId =
            herb.parentArchetypeId === 'mushroomer'
              ? 'mushrooms'
              : herb.parentArchetypeId === 'forester'
                ? 'forest-trails'
                : 'herbs';
          this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, layer]));
          this.handleSelectEntity({ kind: 'herb', herb }, { skipUrlSync: true, skipHistoryPush: true });
        }
      } else if (kind === 'beach' && id) {
        const beach = BUZULUK_BEACHES.find((b) => b.id === id);
        if (beach) {
          this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, 'beaches']));
          this.handleSelectEntity({ kind: 'beach', beach }, { skipUrlSync: true, skipHistoryPush: true });
        }
      } else if (kind === 'spot' && id) {
        const spot = ALEX_THEMATIC_SPOTS.find((s) => s.id === id);
        if (spot) {
          this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, spot.layer]));
          this.handleSelectEntity({ kind: 'thematic', spot }, { skipUrlSync: true, skipHistoryPush: true });
        }
      } else if (kind === 'fishing' && id) {
        const spot = ALEX_FISHING_SPOTS.find((f) => f.id === id);
        if (spot) {
          this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, 'fishing']));
          this.handleSelectEntity({ kind: 'fishing', spot }, { skipUrlSync: true, skipHistoryPush: true });
        }
      } else if (kind === 'event' && id) {
        const event = ALEX_SEASONAL_EVENTS.find((ev) => ev.id === id);
        if (event) {
          this.activeLayers.update((p) => new Set<InfluenceLayerId>([...p, 'events']));
          this.handleSelectEntity({ kind: 'event', event }, { skipUrlSync: true, skipHistoryPush: true });
        }
      }
    } finally {
      this.applyingHashRoute = false;
    }
  }

  private flyToLatLon(
    lat: number,
    lon: number,
    canvasZoom = 2.8,
    mapZoom = 15.6,
    withCallout = false,
    keepZoom = false,
  ): void {
    this.viewport?.flyToLatLon(lat, lon, canvasZoom);
    this.maplibreRef()?.flyToLatLon(lat, lon, mapZoom, withCallout, { keepZoom });
  }
}
