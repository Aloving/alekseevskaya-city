import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef,
  NgZone, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import {
  ALEX_VILLAGE_CENTER, ALEX_ZONES,
} from '../data/alexeyevskaya-data';
import { ALEX_BUILDING_BY_ID } from '../data/alexeyevskaya-geometry';
import { EvaluatedArchetypeState } from '../data/archetype-reactions';
import { InfluenceLayerId } from '../data/archetypes-layers';
import { SeasonId } from '../data/village-seasons';
import {
  BuildingDisplayMode,
  appendHybridCityLayersToStyle,
  buildHeroBuildings3dGeoJson,
  buildInfluenceAreasGeoJson,
  buildMinibusRouteGeoJson,
  buildPowerLinesGeoJson,
  buildResidentialBuildingsGeoJson,
  buildRunningRoutesGeoJson,
  buildVillageArcsGeoJson,
  loadMaplibreBasemap,
} from './village-maplibre-style';
import { buildArchitecturalLandmarksGeoJson } from './architectural-landmarks';
import { CalloutCardAnchor, CalloutTarget, resolveDetailCardAnchor } from './callout-leader-draw';
import { VillageHybridOverlayRenderer } from './village-hybrid-overlay';
import { VillageHoverTip, VillageSelectedEntity } from './village-viewport';
import {
  GlobusArc as GlobeArcPair,
  GlobusPin as GlobePinItem,
  GlobusThemePalette as GlobeThemePalette,
} from '@lemon/globus-contracts';
import { GlobePinAnchorPos } from '@lemon/globus-core';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';

@Component({
  selector: 'app-globe-village-maplibre',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-maplibre.component.html',
})
export class GlobeVillageMaplibreComponent implements AfterViewInit {
  private readonly mapHostRef = viewChild.required<ElementRef<HTMLDivElement>>('mapHost');
  private readonly fxCanvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('weatherFxCanvas');
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);

  private map: MaplibreMap | null = null;
  private styleLoaded = false;
  private currentStyleKey = '';
  private lastBuildingsKey = '';
  private lastCameraGeoEmit = 0;
  private lastCameraGeoKey = '';
  private readonly overlay = new VillageHybridOverlayRenderer();
  private fxRafId = 0;

  readonly theme = input.required<GlobeThemePalette>();
  readonly season = input<SeasonId>('summer');
  readonly weather = input.required<VillageWeatherSnapshot>();
  readonly activeLayers = input<ReadonlySet<InfluenceLayerId>>(new Set());
  readonly showTraffic = input(true);
  readonly archetypeStates = input<readonly EvaluatedArchetypeState[]>([]);
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly activeArchetypeId = input<string | null>(null);
  readonly activeBuildingId = input<string | null>(null);
  readonly activeEntityId = input<string | null>(null);
  readonly selectedCallout = input<CalloutTarget | null>(null);
  readonly minibusReplayStartMs = input<number | null>(null);
  readonly showZones = input(false);
  readonly showArchetypes = input(true);
  readonly showLandmarkLabels = input(false);
  readonly sidebarOpen = input(false);
  readonly isPickMode = input(false);
  readonly buildingMode = input<BuildingDisplayMode>('auto-lod');

  readonly selectPin = output<GlobePinItem>();
  readonly selectEntity = output<VillageSelectedEntity>();
  readonly hoverTip = output<VillageHoverTip | null>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly focusDetached = output<void>();
  readonly fallbackToCanvas = output<void>();

  readonly offlineNotice = signal(false);
  readonly webglUnavailable = signal(false);
  readonly mapLoading = signal(true);
  readonly isTilted = signal(true);

  private focusLocked = false;
  private dragGuardStart: { x: number; y: number } | null = null;
  private dragGuardUnlocked = false;
  private destroyed = false;

  constructor() {
    // Reload tuned seasonal CARTO style when theme OR season changes
    effect(() => {
      const tId = this.theme().id;
      const s = this.season();
      const key = `${tId}:${s}`;
      if (this.map && this.currentStyleKey !== key) {
        this.currentStyleKey = key;
        void this.applyThemeAndSeasonStyle(tId, s);
      }
    });

    // Lock gentle magnetic focus whenever a callout is opened
    effect(() => {
      const hasCallout = this.selectedCallout() !== null;
      this.focusLocked = hasCallout;
      this.dragGuardStart = null;
      this.dragGuardUnlocked = false;
    });

    // Update live GeoJSON sources immediately when layers/building selection/arcs/mode change
    effect(() => {
      this.activeLayers();
      this.season();
      this.arcs();
      this.activePinId();
      this.activeBuildingId();
      this.showZones();
      this.buildingMode();
      if (this.map && this.styleLoaded) {
        this.syncOverlayLayers();
        this.emitActivePinPos();
      }
    });
  }

  ngAfterViewInit(): void {
    void this.initMap();
    this.startSyncedOverlayLoop();
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      cancelAnimationFrame(this.fxRafId);
      this.map?.remove();
      this.map = null;
    });
  }

  zoomIn(): void {
    this.map?.zoomIn({ duration: 240 });
  }

  zoomOut(): void {
    this.map?.zoomOut({ duration: 240 });
  }

  toggleTilt(): void {
    if (!this.map) return;
    const nextTilted = !this.isTilted();
    this.isTilted.set(nextTilted);
    this.map.easeTo({
      pitch: nextTilted ? 46 : 0,
      bearing: nextTilted ? -10 : 0,
      duration: 420,
    });
  }

  resetCamera(): void {
    this.isTilted.set(true);
    this.map?.flyTo({
      center: [ALEX_VILLAGE_CENTER.lon + 0.001, ALEX_VILLAGE_CENTER.lat + 0.0008],
      zoom: 14.1,
      pitch: 46,
      bearing: -10,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 650,
    });
  }

  flyToLatLon(lat: number, lon: number, zoom = 15.6, withCallout = false): void {
    if (!this.map) return;
    const isMobile = window.innerWidth <= 820 || window.innerHeight <= 500;
    const alignRight = withCallout || this.selectedCallout() !== null;
    this.focusLocked = alignRight;
    this.dragGuardUnlocked = false;
    this.map.flyTo({
      center: [lon, lat],
      zoom,
      pitch: this.isTilted() ? 48 : 0,
      padding: isMobile
        ? { top: 20, bottom: 180, left: 0, right: 0 }
        : { top: 0, bottom: 0, left: 24, right: alignRight ? 378 : 24 },
      duration: 580,
    });
  }

  private async initMap(): Promise<void> {
    const tId = this.theme().id;
    const s = this.season();
    this.currentStyleKey = `${tId}:${s}`;
    const { style, offlineFallback } = await loadMaplibreBasemap(tId, s);
    if (this.destroyed) return;
    this.offlineNotice.set(offlineFallback);
    appendHybridCityLayersToStyle(style, {
      season: s,
      isDark: this.theme().isDark,
      showZones: this.showZones(),
      activeLayers: this.activeLayers(),
      activeBuildingId: this.activeBuildingId(),
      buildingMode: this.buildingMode(),
      arcsGeoJson: buildVillageArcsGeoJson(this.arcs(), this.activePinId()),
    });

    this.ngZone.runOutsideAngular(() => {
      let map: MaplibreMap;
      try {
        map = new MaplibreMap({
          container: this.mapHostRef().nativeElement,
          style,
          center: [ALEX_VILLAGE_CENTER.lon + 0.001, ALEX_VILLAGE_CENTER.lat + 0.0008],
          zoom: 14.1,
          minZoom: 12.1,
          maxZoom: 18.2,
          maxBounds: [
            [42.11, 50.235],
            [42.265, 50.345],
          ],
          pitch: 46,
          bearing: -10,
          attributionControl: false,
        });
      } catch {
        if (this.destroyed) return;
        this.ngZone.run(() => {
          this.webglUnavailable.set(true);
          this.mapLoading.set(false);
          this.fallbackToCanvas.emit();
        });
        return;
      }
      this.map = map;

      // Magnetic focus lock: require deliberate >36px drag effort to detach from the focused callout point
      const hostEl = this.mapHostRef().nativeElement;
      const MAGNET_THRESHOLD_PX = 36;
      const onCaptureDown = (ev: PointerEvent): void => {
        if (!this.focusLocked || ev.button !== 0) return;
        this.dragGuardStart = { x: ev.clientX, y: ev.clientY };
        this.dragGuardUnlocked = false;
      };
      const onCaptureMove = (ev: PointerEvent): void => {
        if (!this.focusLocked || !this.dragGuardStart || this.dragGuardUnlocked) return;
        const dist = Math.hypot(ev.clientX - this.dragGuardStart.x, ev.clientY - this.dragGuardStart.y);
        if (dist < MAGNET_THRESHOLD_PX) {
          ev.stopPropagation();
        } else {
          this.dragGuardUnlocked = true;
          this.focusLocked = false;
          this.ngZone.run(() => this.focusDetached.emit());
        }
      };
      const onCaptureUp = (): void => {
        this.dragGuardStart = null;
      };
      hostEl.addEventListener('pointerdown', onCaptureDown, true);
      window.addEventListener('pointermove', onCaptureMove, true);
      window.addEventListener('pointerup', onCaptureUp, true);
      this.destroyRef.onDestroy(() => {
        hostEl.removeEventListener('pointerdown', onCaptureDown, true);
        window.removeEventListener('pointermove', onCaptureMove, true);
        window.removeEventListener('pointerup', onCaptureUp, true);
      });

      map.on('load', () => {
        this.styleLoaded = true;
        this.lastBuildingsKey = `${this.season()}:${this.theme().isDark}`;
        this.ngZone.run(() => this.mapLoading.set(false));
        this.emitActivePinPos();
        this.emitCameraGeo(true);
      });
      map.on('move', () => {
        if (this.activePinId()) this.emitActivePinPos();
      });
      map.on('moveend', () => {
        this.emitCameraGeo(true);
      });
      map.on('click', (ev) => {
        if (this.isPickMode()) {
          const oe = ev.originalEvent;
          this.ngZone.run(() =>
            this.pickGeo.emit({
              lat: Math.round(ev.lngLat.lat * 100000) / 100000,
              lon: Math.round(ev.lngLat.lng * 100000) / 100000,
              clientX: oe.clientX,
              clientY: oe.clientY,
            }),
          );
          return;
        }

        // 1. Synced 2.5D overlay markers & moving NPCs first
        const hitOverlay = this.overlay.hitTest(ev.point.x, ev.point.y);
        if (hitOverlay?.pin) {
          this.ngZone.run(() => this.selectPin.emit(hitOverlay.pin!));
          return;
        }
        if (hitOverlay?.entity) {
          this.ngZone.run(() => this.selectEntity.emit(hitOverlay.entity!));
          return;
        }

        // 2. Real 3D/2D extruded buildings & architectural hero landmarks (e.g. Алексеевская СОШ)
        const buildingLayers = [
          'alex-arch-landmarks-3d',
          'alex-hero-buildings-3d',
          'alex-residential-3d',
          'alex-residential-2d',
        ].filter((lid) => Boolean(map.getLayer(lid)) && map.getLayoutProperty(lid, 'visibility') !== 'none');
        if (buildingLayers.length > 0) {
          const bHits = map.queryRenderedFeatures(ev.point, { layers: buildingLayers });
          const bId = bHits[0]?.properties?.['id'] as string | undefined;
          const building = bId ? ALEX_BUILDING_BY_ID.get(bId) ?? null : null;
          if (building) {
            this.ngZone.run(() => this.selectEntity.emit({ kind: 'building', building }));
            return;
          }
        }

        // 3. Optional zones
        if (this.showZones() && map.getLayer('alex-zones-fill')) {
          const zHits = map.queryRenderedFeatures(ev.point, { layers: ['alex-zones-fill'] });
          const zone = ALEX_ZONES.find((z) => z.id === (zHits[0]?.properties?.['id'] as string | undefined));
          if (zone) this.ngZone.run(() => this.selectEntity.emit({ kind: 'zone', zone }));
        }
      });

      let lastHoverQueryMs = 0;
      map.on('mousemove', (ev) => {
        if (map.isMoving() || map.isZooming()) return;
        const nowMs = performance.now();
        if (nowMs - lastHoverQueryMs < 45) return;
        lastHoverQueryMs = nowMs;
        if (this.isPickMode()) {
          map.getCanvas().style.cursor = 'crosshair';
          return;
        }
        const hitOverlay = this.overlay.hitTest(ev.point.x, ev.point.y);
        if (hitOverlay) {
          map.getCanvas().style.cursor = 'pointer';
          this.ngZone.run(() =>
            this.hoverTip.emit({
              ...hitOverlay.tip,
              x: ev.originalEvent.clientX,
              y: ev.originalEvent.clientY,
            }),
          );
          return;
        }
        const buildingLayers = [
          'alex-arch-landmarks-3d',
          'alex-hero-buildings-3d',
          'alex-residential-3d',
          'alex-residential-2d',
        ].filter((lid) => Boolean(map.getLayer(lid)) && map.getLayoutProperty(lid, 'visibility') !== 'none');
        if (buildingLayers.length > 0) {
          const bHits = map.queryRenderedFeatures(ev.point, { layers: buildingLayers });
          if (bHits.length > 0) {
            const bId = bHits[0]?.properties?.['id'] as string | undefined;
            const b = bId ? ALEX_BUILDING_BY_ID.get(bId) ?? null : null;
            if (b) {
              map.getCanvas().style.cursor = 'pointer';
              const roleIcon =
                b.role === 'school' ? '🏫' :
                b.role === 'medical' ? '🏥' :
                b.role === 'civic' ? '🏛️' :
                b.role === 'culture' ? '🎭' :
                b.role === 'shop' ? '🏪' : '🏠';
              this.ngZone.run(() =>
                this.hoverTip.emit({
                  icon: roleIcon,
                  title: b.name || (b.source === 'ms-ml' ? 'Строение (спутник 2026)' : 'Здание OSM (3D)'),
                  subtitle: b.addr || `Площадь ~${b.area} м²`,
                  x: ev.originalEvent.clientX,
                  y: ev.originalEvent.clientY,
                }),
              );
              return;
            }
          }
        }
        map.getCanvas().style.cursor = 'grab';
        this.ngZone.run(() => this.hoverTip.emit(null));
      });
    });
  }

  private async applyThemeAndSeasonStyle(themeId: GlobeThemePalette['id'], season: SeasonId): Promise<void> {
    if (!this.map) return;
    this.styleLoaded = false;
    const { style, offlineFallback } = await loadMaplibreBasemap(themeId, season);
    this.offlineNotice.set(offlineFallback);
    appendHybridCityLayersToStyle(style, {
      season,
      isDark: this.theme().isDark,
      showZones: this.showZones(),
      activeLayers: this.activeLayers(),
      activeBuildingId: this.activeBuildingId(),
      buildingMode: this.buildingMode(),
      arcsGeoJson: buildVillageArcsGeoJson(this.arcs(), this.activePinId()),
    });
    this.map.setStyle(style);
    this.map.once('style.load', () => {
      this.styleLoaded = true;
      this.syncOverlayLayers();
    });
  }

  private syncOverlayLayers(): void {
    const map = this.map;
    if (!map || !this.styleLoaded) return;
    const layers = this.activeLayers();
    const s = this.season();

    if (map.getLayer('alex-zones-fill')) {
      map.setPaintProperty('alex-zones-fill', 'fill-opacity', this.showZones() ? 0.18 : 0);
      map.setPaintProperty('alex-zones-line', 'line-width', this.showZones() ? 2 : 0);
    }
    const activeId = this.activeBuildingId() ?? '';
    const mode = this.buildingMode();
    const isDark = this.theme().isDark;
    const colorExpr = ['case', ['==', ['get', 'id'], activeId], '#f59e0b', ['get', 'color']];

    if (map.getLayer('alex-hero-buildings-3d')) {
      map.setPaintProperty('alex-hero-buildings-3d', 'fill-extrusion-color', colorExpr);
    }
    if (map.getLayer('alex-residential-2d')) {
      map.setLayoutProperty('alex-residential-2d', 'visibility', mode === 'all-3d' ? 'none' : 'visible');
      map.setPaintProperty('alex-residential-2d', 'fill-color', colorExpr);
      map.setPaintProperty(
        'alex-residential-2d',
        'fill-opacity',
        mode === 'hero-only'
          ? ['interpolate', ['linear'], ['zoom'], 13.8, 0, 14.8, isDark ? 0.24 : 0.2]
          : ['interpolate', ['linear'], ['zoom'], 13.0, 0.16, 14.2, isDark ? 0.42 : 0.36, 15.1, 0.24, 15.5, 0],
      );
    }
    if (map.getLayer('alex-residential-3d')) {
      map.setLayoutProperty('alex-residential-3d', 'visibility', mode === 'hero-only' ? 'none' : 'visible');
      map.setLayerZoomRange('alex-residential-3d', mode === 'all-3d' ? 12.2 : 14.9, 24);
      map.setPaintProperty('alex-residential-3d', 'fill-extrusion-color', colorExpr);
      map.setPaintProperty(
        'alex-residential-3d',
        'fill-extrusion-height',
        mode === 'all-3d'
          ? ['get', 'height']
          : ['interpolate', ['linear'], ['zoom'], 14.9, 0, 15.75, ['get', 'height']],
      );
    }
    const infSrc = map.getSource('alex-influence-src') as GeoJSONSource | undefined;
    infSrc?.setData(buildInfluenceAreasGeoJson(s, layers) as Parameters<GeoJSONSource['setData']>[0]);
    const pwrSrc = map.getSource('alex-power-src') as GeoJSONSource | undefined;
    pwrSrc?.setData(buildPowerLinesGeoJson(layers.has('power-grid')) as Parameters<GeoJSONSource['setData']>[0]);
    const runSrc = map.getSource('alex-running-src') as GeoJSONSource | undefined;
    runSrc?.setData(buildRunningRoutesGeoJson(s, layers) as Parameters<GeoJSONSource['setData']>[0]);
    const busSrc = map.getSource('alex-minibus-src') as GeoJSONSource | undefined;
    busSrc?.setData(buildMinibusRouteGeoJson(layers.has('minibus')) as Parameters<GeoJSONSource['setData']>[0]);
    const archSrc = map.getSource('alex-arch-landmarks-src') as GeoJSONSource | undefined;
    archSrc?.setData(
      buildArchitecturalLandmarksGeoJson(s, isDark, this.activeBuildingId()) as Parameters<GeoJSONSource['setData']>[0],
    );
    const bKey = `${s}:${isDark}`;
    if (this.lastBuildingsKey !== bKey) {
      this.lastBuildingsKey = bKey;
      const heroSrc = map.getSource('alex-hero-buildings-src') as GeoJSONSource | undefined;
      heroSrc?.setData(buildHeroBuildings3dGeoJson(s, isDark) as Parameters<GeoJSONSource['setData']>[0]);
      const resSrc = map.getSource('alex-residential-src') as GeoJSONSource | undefined;
      resSrc?.setData(buildResidentialBuildingsGeoJson(s, isDark) as Parameters<GeoJSONSource['setData']>[0]);
    }
    const arcSrc = map.getSource('alex-arcs-src') as GeoJSONSource | undefined;
    arcSrc?.setData(buildVillageArcsGeoJson(this.arcs(), this.activePinId()) as Parameters<GeoJSONSource['setData']>[0]);
  }

  private startSyncedOverlayLoop(): void {
    this.ngZone.runOutsideAngular(() => {
      const canvas = this.fxCanvasRef().nativeElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      let w = canvas.clientWidth || window.innerWidth;
      let h = canvas.clientHeight || window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      const syncSize = (): void => {
        w = canvas.clientWidth || window.innerWidth;
        h = canvas.clientHeight || window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        const tw = Math.round(w * dpr);
        const th = Math.round(h * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
      };
      syncSize();
      const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncSize);
      ro?.observe(canvas);
      this.destroyRef.onDestroy(() => ro?.disconnect());

      let cachedCardAnchor: CalloutCardAnchor | null = null;
      let lastCardMeasureMs = 0;
      let lastDrawMs = 0;

      const loop = (now: number): void => {
        this.fxRafId = requestAnimationFrame(loop);
        // Zero CPU/GPU draw when tab is hidden
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!this.map) return;

        // Adaptive FPS: full 60 FPS during pan/zoom/weather/minibus, ~14 FPS when resting
        const weatherCond = this.weather().condition;
        const needsHighFps =
          this.map.isMoving() ||
          this.map.isZooming() ||
          this.minibusReplayStartMs() !== null ||
          weatherCond === 'rain' ||
          weatherCond === 'snow' ||
          weatherCond === 'storm';
        if (!needsHighFps && now - lastDrawMs < 68) return;
        lastDrawMs = now;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const callout = this.selectedCallout();
        if (!callout) {
          cachedCardAnchor = null;
        } else if (!cachedCardAnchor || now - lastCardMeasureMs > 120) {
          lastCardMeasureMs = now;
          cachedCardAnchor = resolveDetailCardAnchor(canvas);
        }

        this.overlay.render(ctx, this.map, w, h, now, {
          theme: this.theme(),
          season: this.season(),
          weather: this.weather(),
          activeLayers: this.activeLayers(),
          showTraffic: this.showTraffic(),
          showArchetypes: this.showArchetypes(),
          showLandmarkLabels: this.showLandmarkLabels(),
          archetypeStates: this.archetypeStates(),
          pins: this.pins(),
          activePinId: this.activePinId(),
          activeArchetypeId: this.activeArchetypeId(),
          activeEntityId: this.activeEntityId(),
          selectedCallout: callout,
          detailCardAnchor: cachedCardAnchor,
          minibusReplayStartMs: this.minibusReplayStartMs(),
        });
      };
      this.fxRafId = requestAnimationFrame(loop);
    });
  }

  private emitActivePinPos(): void {
    const map = this.map;
    const id = this.activePinId();
    const pin = id ? this.pins().find((p) => p.id === id) : null;
    if (!map || !pin) {
      this.activePinPosition.emit(null);
      return;
    }
    const pt = map.project([pin.lon, pin.lat]);
    const el = this.mapHostRef().nativeElement;
    this.activePinPosition.emit({
      x: pt.x, y: pt.y - 20, baseX: pt.x, baseY: pt.y,
      stageWidth: el.clientWidth || window.innerWidth,
      stageHeight: el.clientHeight || window.innerHeight,
    });
  }

  private emitCameraGeo(force = false): void {
    if (!this.map) return;
    const now = performance.now();
    if (!force && now - this.lastCameraGeoEmit < 260) return;
    const c = this.map.getCenter();
    const lat = Math.round(c.lat * 1000) / 1000;
    const lon = Math.round(c.lng * 1000) / 1000;
    const key = `${lat},${lon}`;
    if (key === this.lastCameraGeoKey) return;
    this.lastCameraGeoKey = key;
    this.lastCameraGeoEmit = now;
    this.ngZone.run(() => this.cameraGeo.emit({ lat, lon }));
  }
}
