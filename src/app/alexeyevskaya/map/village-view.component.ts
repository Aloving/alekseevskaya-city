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
  ALEX_HERB_SPOTS,
  ALEX_INFLUENCE_AREAS,
  ALEX_SEASONAL_EVENTS,
  CITY_INFLUENCE_LAYERS,
  InfluenceLayerId,
  getEventsForSeason,
} from '../data/archetypes-layers';
import { getFishingSpotsForSeason } from '../data/fishing-spots';
import { ALEX_MINIBUS_STOP } from '../data/minibus-schedule';
import { ALEX_SHOPS, evaluateShopStatus } from '../data/shops-catalog';
import { CityApiService } from '../data/city-api.service';
import { VillageBusItem, VillageBusService } from '../data/village-bus.service';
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

@Component({
  selector: 'app-globe-village-view',
  standalone: true,
  imports: [GlobeVillageMaplibreComponent, VillageDetailCardComponent, VillageBusPanelComponent],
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

  readonly activeLayers = signal<ReadonlySet<InfluenceLayerId>>(new Set<InfluenceLayerId>(['events']));
  readonly showTraffic = signal(false);
  readonly showWeatherFx = signal(false);
  readonly showAllArchetypesOnMap = signal(false);
  readonly railOpen = signal(true);
  readonly focusDetached = signal(false);
  readonly weatherOpen = signal(false);
  readonly buildingMode = signal<BuildingDisplayMode>('hero-only');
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
  readonly resolvedSelectedEntity = computed<VillageSelectedEntity | null>(() => {
    const sel = this.selectedEntity();
    if (!sel) return null;
    if (sel.kind === 'archetype') {
      const live = this.archetypeStates().find((s) => s.archetype.id === sel.state.archetype.id);
      return live ? { kind: 'archetype', state: live } : sel;
    }
    return sel;
  });
  readonly hoveredTip = signal<VillageHoverTip | null>(null);
  readonly foresterSpotted = signal(false);

  readonly weather = this.weatherService.activeWeather;
  readonly selectedWeatherPreset = computed<WeatherPresetId>(
    () => this.weatherService.simulatedCondition() ?? 'live',
  );
  readonly busItems = computed<readonly VillageBusItem[]>(() =>
    this.busSvc.buildFeed(this.season(), this.weather()),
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

  /** Total collections count: Магазины + Маршрутки + События сезона + themed collections. */
  readonly totalCollectionsCount = computed(() => 3 + this.archetypeStates().length);

  /**
   * By default archetypes (Грибник, Лесник, Травник, etc.) stay off the map until selected
   * from the Archetypes list, keeping the village map clean and focused on actual buildings/points.
   */
  readonly mapArchetypeStates = computed<readonly EvaluatedArchetypeState[]>(() => {
    const all = this.archetypeStates();
    if (this.showAllArchetypesOnMap()) return all;
    const activeId = this.activeArchetypeId();
    return activeId ? all.filter((st) => st.archetype.id === activeId) : [];
  });

  readonly placesCatalog = computed<readonly VillagePlaceEntry[]>(() => {
    // Re-evaluate shop statuses when season/weather updates
    this.weather();
    return buildVillagePlacesCatalog(new Date());
  });

  readonly filteredPlaces = computed<readonly VillagePlaceEntry[]>(() =>
    filterVillagePlaces(this.placesCatalog(), this.placeCategory(), this.placeQuery()),
  );

  readonly shopStatuses = computed(() => {
    const now = new Date();
    return ALEX_SHOPS.map((shop) => ({ shop, status: evaluateShopStatus(shop, now) }));
  });

  readonly openShopsCount = computed(
    () => this.shopStatuses().filter((x) => x.status.state !== 'closed').length,
  );

  readonly seasonFishingCount = computed(() => getFishingSpotsForSeason(this.season()).length);
  readonly seasonEventsCount = computed(() => getEventsForSeason(this.season()).length);

  readonly activeArchetypeId = computed(() => {
    const e = this.selectedEntity();
    return e?.kind === 'archetype' ? e.state.archetype.id : null;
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
      case 'npc': return e.npc.id;
      case 'shop': return e.shop.id;
      case 'thematic': return e.spot.id;
      case 'fishing': return e.spot.id;
      case 'herb': return e.herb.id;
      case 'minibus': return e.stop.id;
      case 'event': return e.event.id;
      case 'power': return e.node.id;
      case 'landmark': return e.landmark.id;
      default: return null;
    }
  });

  constructor() {
    void this.cityApi.ensureLoaded();
    const stopPolling = this.weatherService.startPolling();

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

  selectArchetypeFromList(st: EvaluatedArchetypeState): void {
    if (this.activeArchetypeId() === st.archetype.id) {
      this.clearSelection();
      this.activeLayers.set(new Set());
      return;
    }
    const thread = ARCHETYPE_THREADS[st.archetype.id];
    const layersToEnable: InfluenceLayerId[] = thread
      ? [...thread.highlightLayers]
      : st.archetype.influenceLayer
        ? [st.archetype.influenceLayer]
        : [];
    // Focus cleanly on the selected archetype's layers instead of piling all previous layers up
    this.activeLayers.set(new Set(layersToEnable));
    this.handleSelectEntity({ kind: 'archetype', state: st });
  }

  selectPlaceFromList(entry: VillagePlaceEntry): void {
    // Clear transient archetype foraging layers while keeping seasonal events if active
    this.activeLayers.update((prev) => (prev.has('events') ? new Set<InfluenceLayerId>(['events']) : new Set<InfluenceLayerId>()));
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
      const herb = ALEX_HERB_SPOTS.find((h) => h.id === item.placeId);
      if (herb) {
        this.activeLayers.update((prev) => new Set<InfluenceLayerId>([...prev, 'herbs']));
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
    if (sel) this.handleSelectEntity(sel);
  }

  isPlaceSelected(entry: VillagePlaceEntry): boolean {
    if (entry.kind === 'building' && entry.building) {
      return this.activeBuildingId() === entry.building.id;
    }
    return this.activeEntityId() === entry.id;
  }

  clearMapOverlays(): void {
    this.activeLayers.set(new Set());
    this.showAllArchetypesOnMap.set(false);
    if (this.selectedEntity()?.kind === 'archetype') {
      this.selectedEntity.set(null);
    }
  }

  openArchetypeById(archetypeId: string): void {
    const st = this.archetypeStates().find((s) => s.archetype.id === archetypeId);
    if (st) this.selectArchetypeFromList(st);
  }

  jumpToThreadPlace(payload: { placeId: string; kind: 'herb' | 'area' }): void {
    if (payload.kind === 'herb') {
      const herb = ALEX_HERB_SPOTS.find((h) => h.id === payload.placeId);
      if (!herb) return;
      if (!this.activeLayers().has('herbs')) this.toggleLayer('herbs');
      this.handleSelectEntity({ kind: 'herb', herb });
      return;
    }
    const area = ALEX_INFLUENCE_AREAS.find((a) => a.id === payload.placeId);
    if (!area) return;
    if (!this.activeLayers().has(area.layer)) this.toggleLayer(area.layer);
    this.flyToLatLon(area.center.lat, area.center.lon, 2.2, 14.8);
  }

  triggerMinibusDeparture(): void {
    if (!this.activeLayers().has('minibus')) {
      this.toggleLayer('minibus');
    }
    this.minibusReplayStartMs.set(performance.now());
    this.selectedEntity.set({ kind: 'minibus', stop: ALEX_MINIBUS_STOP });
    // Frame the full departure corridor: Поликлиника → пер. Васильева → АЗС «Лукойл» → выезд
    this.flyToLatLon(50.3005, 42.2015, 1.5, 13.9);
  }

  selectShopFromList(item: { shop: (typeof ALEX_SHOPS)[number]; status: ReturnType<typeof evaluateShopStatus> }): void {
    if (!this.activeLayers().has('shops')) this.toggleLayer('shops');
    this.handleSelectEntity({ kind: 'shop', shop: item.shop, status: item.status });
  }

  handleSelectEntity(entity: VillageSelectedEntity): void {
    if (this.detailRevealTimer) {
      clearTimeout(this.detailRevealTimer);
      this.detailRevealTimer = null;
    }
    const prevWasOpen = this.selectedEntity() !== null && this.detailCardVisible();
    this.selectedEntity.set(entity);
    this.focusDetached.set(false);
    // Gentle ~170ms lag before mounting the popup card on building click so camera flyTo starts jitter-free
    if (entity.kind === 'building' && !prevWasOpen) {
      this.detailCardVisible.set(false);
      this.detailRevealTimer = setTimeout(() => {
        this.detailRevealTimer = null;
        if (!this.destroyed && this.selectedEntity() !== null) {
          this.detailCardVisible.set(true);
        }
      }, 170);
    } else {
      this.detailCardVisible.set(true);
    }
    switch (entity.kind) {
      case 'archetype':
        this.flyToLatLon(entity.state.lat, entity.state.lon, 2.4, 15.3, true);
        break;
      case 'npc':
        this.flyToLatLon(entity.npc.lat, entity.npc.lon, 2.8, 15.8, true);
        break;
      case 'shop':
        this.flyToLatLon(entity.shop.lat, entity.shop.lon, 3.2, 16.2, true);
        break;
      case 'thematic':
        this.flyToLatLon(entity.spot.lat, entity.spot.lon, 3.0, 16.0, true);
        break;
      case 'fishing':
        this.flyToLatLon(entity.spot.lat, entity.spot.lon, 2.3, 14.8, true);
        break;
      case 'herb':
        this.flyToLatLon(entity.herb.lat, entity.herb.lon, 2.5, 15.2, true);
        break;
      case 'minibus':
        this.flyToLatLon(50.3005, 42.2015, 1.5, 13.9, true);
        break;
      case 'event':
        this.flyToLatLon(entity.event.lat, entity.event.lon, 2.8, 15.8, true);
        break;
      case 'power':
        this.flyToLatLon(entity.node.lat, entity.node.lon, 2.6, 15.6, true);
        break;
      case 'building':
        this.flyToLatLon(entity.building.cy, entity.building.cx, 3.5, 16.2, true);
        break;
      case 'landmark':
        this.flyToLatLon(entity.landmark.lat, entity.landmark.lon, 3.0, 15.8, true);
        break;
      case 'zone':
        this.flyToLatLon(entity.zone.center.lat, entity.zone.center.lon, 2.1, 14.6, true);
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
    this.focusDetached.set(false);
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

  resetCamera(): void {
    this.clearSelection();
    this.viewport?.resetCamera();
    this.maplibreRef()?.resetCamera();
  }

  createNoteAt(payload: { lat: number; lon: number; event: MouseEvent }): void {
    this.pickGeo.emit({ lat: payload.lat, lon: payload.lon, clientX: payload.event.clientX, clientY: payload.event.clientY });
  }

  private flyToLatLon(lat: number, lon: number, canvasZoom = 2.8, mapZoom = 15.6, withCallout = false): void {
    this.viewport?.flyToLatLon(lat, lon, canvasZoom);
    this.maplibreRef()?.flyToLatLon(lat, lon, mapZoom, withCallout);
  }
}
