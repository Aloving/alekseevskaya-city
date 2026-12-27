import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef,
  NgZone, effect, inject, input, output, signal, viewChild,
} from '@angular/core';
import { CITY_MAP_PACK } from '@city-map-core';
import { ALEXEYEVSKAYA_MAP_PACK } from '@map-pack-alekseevskaya';
import { GeoJSONSource, Map as MaplibreMap } from 'maplibre-gl';
import {
  ALEX_ZONES,
} from '../data/alexeyevskaya-data';
import { ALEX_BUILDING_BY_ID } from '../data/alexeyevskaya-geometry';
import { EvaluatedArchetypeState } from '../data/archetype-reactions';
import { InfluenceLayerId } from '../data/archetypes-layers';
import { SeasonId } from '../data/village-seasons';
import {
  BuildingDisplayMode,
  EMPTY_GEOJSON,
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
  private readonly mapPack = inject(CITY_MAP_PACK, { optional: true }) ?? ALEXEYEVSKAYA_MAP_PACK;

  private map: MaplibreMap | null = null;
  private styleLoaded = false;
  private currentStyleKey = '';
  private lastBuildingsKey = '';
  private lastResidentialKey = '';
  private lastLayersGeoKey = '';
  private lastFocusedGeoKey = '';
  private lastArchLandmarksKey = '';
  private lastArcsGeoKey = '';
  private lastPaintSyncKey = '';
  private lastCameraGeoEmit = 0;
  private lastCameraGeoKey = '';
  private readonly overlay = new VillageHybridOverlayRenderer();
  private fxRafId = 0;
  private fxIdleTimer: ReturnType<typeof setTimeout> | null = null;
  private overlayScheduleFn: (() => void) | null = null;

  readonly theme = input.required<GlobeThemePalette>();
  readonly season = input<SeasonId>('summer');
  readonly weather = input.required<VillageWeatherSnapshot>();
  readonly activeLayers = input<ReadonlySet<InfluenceLayerId>>(new Set());
  readonly showTraffic = input(false);
  readonly showWeatherFx = input(false);
  readonly archetypeStates = input<readonly EvaluatedArchetypeState[]>([]);
  readonly pins = input<readonly GlobePinItem[]>([]);
  readonly arcs = input<readonly GlobeArcPair[]>([]);
  readonly activePinId = input<string | null>(null);
  readonly activeArchetypeId = input<string | null>(null);
  readonly activeBuildingId = input<string | null>(null);
  readonly activeEntityId = input<string | null>(null);
  readonly focusedBuildingIds = input<ReadonlySet<string> | null>(null);
  readonly selectedCallout = input<CalloutTarget | null>(null);
  readonly minibusReplayStartMs = input<number | null>(null);
  readonly virtualDate = input<Date>(new Date());
  readonly showZones = input(false);
  readonly showArchetypes = input(true);
  readonly showLandmarkLabels = input(false);
  readonly sidebarOpen = input(false);
  readonly isPickMode = input(false);
  readonly buildingMode = input<BuildingDisplayMode>('hero-only');

  readonly selectPin = output<GlobePinItem>();
  readonly selectEntity = output<VillageSelectedEntity>();
  readonly hoverTip = output<VillageHoverTip | null>();
  readonly pickGeo = output<{ lat: number; lon: number; clientX: number; clientY: number }>();
  readonly activePinPosition = output<GlobePinAnchorPos | null>();
  readonly cameraGeo = output<{ lat: number; lon: number }>();
  readonly focusDetachedChange = output<boolean>();
  readonly fallbackToCanvas = output<void>();

  readonly offlineNotice = signal(false);
  readonly webglUnavailable = signal(false);
  readonly mapLoading = signal(true);
  readonly isTilted = signal(false);
  readonly bearing = signal(0);

  private destroyed = false;
  private isProgrammaticMove = false;
  private lastDetachedEmitted = false;
  private hoverIntentTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingHoverKey: string | null = null;
  private emittedHoverKey: string | null = null;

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

    // Reset detached indicator whenever the selected callout changes
    effect(() => {
      this.selectedCallout();
      this.lastDetachedEmitted = false;
    });

    // 1. WebGL GeoJSON & paint sync — ONLY reacts to true map-layer inputs (eliminates sidebar switch WebGL stalls!)
    effect(() => {
      this.activeLayers();
      this.season();
      this.theme();
      this.activeBuildingId();
      this.focusedBuildingIds();
      this.showZones();
      this.buildingMode();
      this.arcs();
      this.activePinId();
      if (this.map && this.styleLoaded) {
        this.syncOverlayLayers();
        this.emitActivePinPos();
      }
      this.overlayScheduleFn?.();
    });

    // 2. Canvas2D overlay redraw trigger — zero WebGL calls on hover/clock/archetype/callout changes!
    effect(() => {
      this.weather();
      this.showTraffic();
      this.showWeatherFx();
      this.showArchetypes();
      this.showLandmarkLabels();
      this.archetypeStates();
      this.pins();
      this.activeArchetypeId();
      this.activeEntityId();
      this.selectedCallout();
      this.minibusReplayStartMs();
      this.virtualDate();
      this.overlayScheduleFn?.();
    });
  }

  ngAfterViewInit(): void {
    void this.initMap();
    this.startSyncedOverlayLoop();
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      if (this.hoverIntentTimer) {
        clearTimeout(this.hoverIntentTimer);
        this.hoverIntentTimer = null;
      }
      if (this.fxIdleTimer) {
        clearTimeout(this.fxIdleTimer);
        this.fxIdleTimer = null;
      }
      cancelAnimationFrame(this.fxRafId);
      this.fxRafId = 0;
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
      pitch: nextTilted ? 42 : 0,
      bearing: nextTilted ? -10 : 0,
      duration: 380,
    });
  }

  resetNorth(): void {
    if (!this.map) return;
    this.map.easeTo({
      bearing: 0,
      pitch: this.isTilted() ? 42 : 0,
      duration: 360,
    });
  }

  resetCamera(): void {
    const cam = this.mapPack.camera;
    this.isTilted.set(false);
    this.map?.flyTo({
      center: [cam.initialCenter[0], cam.initialCenter[1]],
      zoom: cam.initialZoom,
      pitch: 0,
      bearing: 0,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 550,
    });
  }

  private computeCalloutPadding(alignRight: boolean): { top: number; bottom: number; left: number; right: number } {
    const isMobile = window.innerWidth <= 820 || window.innerHeight <= 500;
    if (isMobile) {
      return { top: 20, bottom: alignRight ? 185 : 20, left: 0, right: 0 };
    }
    if (!alignRight) {
      return { top: 0, bottom: 0, left: 24, right: 24 };
    }
    // Mirror `.city-detail-card` desktop placement so wide monitors keep card + marker close & balanced
    const hostW = this.mapHostRef().nativeElement.clientWidth || window.innerWidth;
    const cardRightGap = Math.max(16, Math.min(240, Math.round((hostW - 1140) * 0.45)));
    const cardWidth = 368;
    const leftPad = this.sidebarOpen() ? 276 : 24;
    return { top: 0, bottom: 0, left: leftPad, right: Math.min(Math.round(hostW * 0.56), cardWidth + cardRightGap + 24) };
  }

  flyToLatLon(
    lat: number,
    lon: number,
    zoom = 15.6,
    withCallout = false,
    opts?: { keepZoom?: boolean; duration?: number },
  ): void {
    if (!this.map) return;
    const alignRight = withCallout || this.selectedCallout() !== null;
    const padding = this.computeCalloutPadding(alignRight);
    const currentZoom = this.map.getZoom();
    // Avoid jarring zoom-out/zoom-in bounce: use smooth cubic easeTo and optionally preserve user zoom
    const targetZoom = opts?.keepZoom
      ? currentZoom
      : Math.max(13.2, Math.min(17.2, zoom));
    this.isProgrammaticMove = true;
    this.lastDetachedEmitted = false;
    this.ngZone.run(() => this.focusDetachedChange.emit(false));
    this.map.easeTo({
      center: [lon, lat],
      zoom: targetZoom,
      pitch: this.isTilted() ? 46 : 0,
      padding,
      duration: opts?.duration ?? (opts?.keepZoom ? 560 : 640),
      easing: (t) => 1 - Math.pow(1 - t, 3),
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
        const cam = this.mapPack.camera;
        map = new MaplibreMap({
          container: this.mapHostRef().nativeElement,
          style,
          center: [cam.initialCenter[0], cam.initialCenter[1]],
          zoom: cam.initialZoom,
          minZoom: cam.minZoom,
          maxZoom: cam.maxZoom,
          maxBounds: [
            [cam.maxBounds[0][0], cam.maxBounds[0][1]],
            [cam.maxBounds[1][0], cam.maxBounds[1][1]],
          ],
          pitch: 0,
          bearing: 0,
          canvasContextAttributes: { antialias: true, powerPreference: 'default' },
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          fadeDuration: 120,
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

      map.on('load', () => {
        this.styleLoaded = true;
        const baseKey = `${this.season()}:${this.theme().isDark}`;
        this.lastBuildingsKey = baseKey;
        this.lastResidentialKey = this.buildingMode() === 'hero-only' ? 'empty' : baseKey;
        this.ngZone.run(() => this.mapLoading.set(false));
        this.emitActivePinPos();
        this.emitCameraGeo(true);
        this.overlayScheduleFn?.();
      });
      map.on('dragstart', () => {
        this.isProgrammaticMove = false;
      });
      map.on('movestart', () => {
        this.cancelHoverIntent(true);
        this.overlayScheduleFn?.();
      });
      map.on('move', () => {
        this.overlayScheduleFn?.();
        if (this.activePinId()) this.emitActivePinPos();
        const b = Math.round(map.getBearing());
        if (b !== this.bearing()) {
          this.ngZone.run(() => this.bearing.set(b));
        }
      });
      map.on('moveend', () => {
        this.overlayScheduleFn?.();
        this.emitCameraGeo(true);
        if (this.isProgrammaticMove) {
          this.isProgrammaticMove = false;
          return;
        }
        const callout = this.selectedCallout();
        if (!callout) return;
        const pt = map.project([callout.lon, callout.lat]);
        const el = this.mapHostRef().nativeElement;
        const w = el.clientWidth || window.innerWidth;
        const h = el.clientHeight || window.innerHeight;
        // Consider detached when the focused marker drifts out of the unobstructed map viewport
        const leftBound = this.sidebarOpen() && w > 640 ? 264 : 48;
        const rightBound = w > 820 ? Math.max(leftBound + 120, w - 380) : w - 48;
        const detached = pt.x < leftBound || pt.x > rightBound || pt.y < 48 || pt.y > h - 48;
        if (detached !== this.lastDetachedEmitted) {
          this.lastDetachedEmitted = detached;
          this.ngZone.run(() => this.focusDetachedChange.emit(detached));
        }
      });
      map.on('mouseout', () => {
        this.cancelHoverIntent(true);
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

        // 2. Hero/named buildings always clickable; background residential houses clickable only on detail zoom >= 15.5
        const detailZoom = map.getZoom() >= 15.5;
        const candidateLayers = detailZoom
          ? ['alex-focused-buildings-3d', 'alex-arch-landmarks-3d', 'alex-hero-buildings-3d', 'alex-residential-3d', 'alex-residential-2d']
          : ['alex-focused-buildings-3d', 'alex-arch-landmarks-3d', 'alex-hero-buildings-3d'];
        const buildingLayers = candidateLayers.filter(
          (lid) => Boolean(map.getLayer(lid)) && map.getLayoutProperty(lid, 'visibility') !== 'none',
        );
        if (buildingLayers.length > 0) {
          const bHits = map.queryRenderedFeatures(ev.point, { layers: buildingLayers });
          const bId = bHits[0]?.properties?.['id'] as string | undefined;
          const building = bId ? ALEX_BUILDING_BY_ID.get(bId) ?? null : null;
          if (building) {
            this.cancelHoverIntent(true);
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

      // Smooth zero-lag hover: stable marker-anchored popovers + cursor deadband so moving over dense close-zoom pins triggers ZERO repeated Angular CD
      let lastOverlayHoverMs = 0;
      let lastBuildingHoverMs = 0;
      let lastMoveX = -999;
      let lastMoveY = -999;
      let cachedHostRect: DOMRect | null = null;
      let cachedRectAt = 0;
      const getHostRect = (nowMs: number): DOMRect => {
        if (!cachedHostRect || nowMs - cachedRectAt > 1200) {
          cachedHostRect = this.mapHostRef().nativeElement.getBoundingClientRect();
          cachedRectAt = nowMs;
        }
        return cachedHostRect;
      };
      map.on('mousemove', (ev) => {
        if (map.isMoving() || map.isZooming()) return;
        const nowMs = performance.now();
        if (nowMs - lastOverlayHoverMs < 50) return;
        const dx = ev.point.x - lastMoveX;
        const dy = ev.point.y - lastMoveY;
        if (dx * dx + dy * dy < 9) return;
        lastMoveX = ev.point.x;
        lastMoveY = ev.point.y;
        lastOverlayHoverMs = nowMs;
        if (this.isPickMode()) {
          map.getCanvas().style.cursor = 'crosshair';
          this.cancelHoverIntent(true);
          return;
        }
        const hitOverlay = this.overlay.hitTest(ev.point.x, ev.point.y);
        if (hitOverlay) {
          map.getCanvas().style.cursor = 'pointer';
          const key = `ov:${hitOverlay.tip.title}`;
          // Anchor tooltip directly to the marker's stable screen coordinates so pointer jitter never causes re-renders or lag
          const rect = getHostRect(nowMs);
          this.scheduleHoverTip(key, {
            ...hitOverlay.tip,
            x: Math.round(rect.left + hitOverlay.x),
            y: Math.round(rect.top + hitOverlay.y - hitOverlay.r),
          }, 95);
          return;
        }
        if (nowMs - lastBuildingHoverMs < 130) return;
        lastBuildingHoverMs = nowMs;
        const heroLayers = ['alex-focused-buildings-3d', 'alex-arch-landmarks-3d', 'alex-hero-buildings-3d'].filter(
          (lid) => Boolean(map.getLayer(lid)) && map.getLayoutProperty(lid, 'visibility') !== 'none',
        );
        if (heroLayers.length > 0) {
          const bHits = map.queryRenderedFeatures(ev.point, { layers: heroLayers });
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
              const rect = getHostRect(nowMs);
              const bPt = map.project([b.cx, b.cy]);
              this.scheduleHoverTip(`b:${b.id}`, {
                icon: roleIcon,
                title: b.name || 'Главное здание',
                subtitle: b.addr || `Площадь ~${b.area} м²`,
                x: Math.round(rect.left + bPt.x),
                y: Math.round(rect.top + bPt.y - 12),
              }, 220);
              return;
            }
          }
        }
        map.getCanvas().style.cursor = 'grab';
        this.cancelHoverIntent(true);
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
      const baseKey = `${season}:${this.theme().isDark}`;
      this.lastBuildingsKey = baseKey;
      this.lastResidentialKey = this.buildingMode() === 'hero-only' ? 'empty' : baseKey;
      this.lastLayersGeoKey = '';
      this.lastFocusedGeoKey = '';
      this.lastArchLandmarksKey = '';
      this.lastArcsGeoKey = '';
      this.lastPaintSyncKey = '';
      this.syncOverlayLayers();
      this.overlayScheduleFn?.();
    });
  }

  private syncOverlayLayers(): void {
    const map = this.map;
    if (!map || !this.styleLoaded) return;
    const layers = this.activeLayers();
    const s = this.season();

    const activeId = this.activeBuildingId() ?? '';
    const focusedIds = this.focusedBuildingIds();
    const mode = this.buildingMode();
    const isDark = this.theme().isDark;
    const showZones = this.showZones();
    const focusedSig = focusedIds === null ? 'null' : Array.from(focusedIds).sort().join(',');
    const paintKey = `${activeId}|${focusedIds !== null ? 1 : 0}|${mode}|${isDark ? 1 : 0}|${showZones ? 1 : 0}`;

    if (this.lastPaintSyncKey !== paintKey) {
      this.lastPaintSyncKey = paintKey;
      const colorExpr = ['case', ['==', ['get', 'id'], activeId], '#f59e0b', ['get', 'color']];

      if (map.getLayer('alex-zones-fill')) {
        map.setPaintProperty('alex-zones-fill', 'fill-opacity', showZones ? 0.18 : 0);
        map.setPaintProperty('alex-zones-line', 'line-width', showZones ? 2 : 0);
      }

      if (map.getLayer('alex-collection-veil')) {
        map.setPaintProperty('alex-collection-veil', 'fill-color', isDark ? '#0f172a' : '#ffffff');
        map.setPaintProperty(
          'alex-collection-veil',
          'fill-opacity',
          focusedIds !== null ? (isDark ? 0.44 : 0.48) : 0,
        );
      }

      if (map.getLayer('alex-hero-buildings-3d')) {
        map.setPaintProperty('alex-hero-buildings-3d', 'fill-extrusion-color', colorExpr);
        map.setPaintProperty('alex-hero-buildings-3d', 'fill-extrusion-opacity', isDark ? 0.88 : 0.92);
        map.setPaintProperty('alex-hero-buildings-3d', 'fill-extrusion-height', ['get', 'height']);
      }
      if (map.getLayer('alex-arch-landmarks-3d')) {
        map.setPaintProperty('alex-arch-landmarks-3d', 'fill-extrusion-opacity', 0.97);
      }
      if (map.getLayer('alex-focused-buildings-3d')) {
        map.setPaintProperty('alex-focused-buildings-3d', 'fill-extrusion-color', colorExpr);
      }
      if (map.getLayer('alex-residential-2d')) {
        map.setLayoutProperty('alex-residential-2d', 'visibility', mode === 'all-3d' ? 'none' : 'visible');
        map.setPaintProperty('alex-residential-2d', 'fill-color', colorExpr);
        map.setPaintProperty(
          'alex-residential-2d',
          'fill-opacity',
          mode === 'hero-only'
            ? ['interpolate', ['linear'], ['zoom'], 14.2, 0, 15.2, isDark ? 0.2 : 0.17]
            : ['interpolate', ['linear'], ['zoom'], 13.6, 0.14, 14.6, isDark ? 0.36 : 0.32, 15.4, 0.2, 15.8, 0],
        );
      }
      if (map.getLayer('alex-residential-3d')) {
        map.setLayoutProperty('alex-residential-3d', 'visibility', mode === 'hero-only' ? 'none' : 'visible');
        map.setLayerZoomRange('alex-residential-3d', mode === 'all-3d' ? 12.2 : 15.3, 24);
        map.setPaintProperty('alex-residential-3d', 'fill-extrusion-color', colorExpr);
        map.setPaintProperty(
          'alex-residential-3d',
          'fill-extrusion-height',
          mode === 'all-3d'
            ? ['get', 'height']
            : ['interpolate', ['linear'], ['zoom'], 15.3, 0, 16.1, ['get', 'height']],
        );
      }
    }

    const focusedGeoKey = `${s}|${isDark ? 1 : 0}|${focusedSig}`;
    if (this.lastFocusedGeoKey !== focusedGeoKey) {
      this.lastFocusedGeoKey = focusedGeoKey;
      const focusedSrc = map.getSource('alex-focused-buildings-src') as GeoJSONSource | undefined;
      focusedSrc?.setData(
        (focusedIds !== null && focusedIds.size > 0
          ? buildHeroBuildings3dGeoJson(s, isDark, focusedIds)
          : EMPTY_GEOJSON) as Parameters<GeoJSONSource['setData']>[0],
      );
    }

    const layersGeoKey = `${s}|${Array.from(layers).sort().join(',')}`;
    if (this.lastLayersGeoKey !== layersGeoKey) {
      this.lastLayersGeoKey = layersGeoKey;
      const infSrc = map.getSource('alex-influence-src') as GeoJSONSource | undefined;
      infSrc?.setData(buildInfluenceAreasGeoJson(s, layers) as Parameters<GeoJSONSource['setData']>[0]);
      const pwrSrc = map.getSource('alex-power-src') as GeoJSONSource | undefined;
      pwrSrc?.setData(buildPowerLinesGeoJson(layers.has('power-grid')) as Parameters<GeoJSONSource['setData']>[0]);
      const runSrc = map.getSource('alex-running-src') as GeoJSONSource | undefined;
      runSrc?.setData(buildRunningRoutesGeoJson(s, layers) as Parameters<GeoJSONSource['setData']>[0]);
      const busSrc = map.getSource('alex-minibus-src') as GeoJSONSource | undefined;
      busSrc?.setData(buildMinibusRouteGeoJson(layers.has('minibus')) as Parameters<GeoJSONSource['setData']>[0]);
    }

    const archKey = `${s}|${isDark ? 1 : 0}|${activeId}`;
    if (this.lastArchLandmarksKey !== archKey) {
      this.lastArchLandmarksKey = archKey;
      const archSrc = map.getSource('alex-arch-landmarks-src') as GeoJSONSource | undefined;
      archSrc?.setData(
        buildArchitecturalLandmarksGeoJson(s, isDark, this.activeBuildingId()) as Parameters<GeoJSONSource['setData']>[0],
      );
    }

    const bKey = `${s}:${isDark}`;
    if (this.lastBuildingsKey !== bKey) {
      this.lastBuildingsKey = bKey;
      const heroSrc = map.getSource('alex-hero-buildings-src') as GeoJSONSource | undefined;
      heroSrc?.setData(buildHeroBuildings3dGeoJson(s, isDark) as Parameters<GeoJSONSource['setData']>[0]);
    }
    const desiredResKey = mode === 'hero-only' ? 'empty' : bKey;
    if (this.lastResidentialKey !== desiredResKey) {
      this.lastResidentialKey = desiredResKey;
      const resSrc = map.getSource('alex-residential-src') as GeoJSONSource | undefined;
      resSrc?.setData(
        (mode === 'hero-only' ? EMPTY_GEOJSON : buildResidentialBuildingsGeoJson(s, isDark)) as Parameters<GeoJSONSource['setData']>[0],
      );
    }

    const arcsGeoKey = `${this.arcs().length}|${this.activePinId() ?? ''}`;
    if (this.lastArcsGeoKey !== arcsGeoKey) {
      this.lastArcsGeoKey = arcsGeoKey;
      const arcSrc = map.getSource('alex-arcs-src') as GeoJSONSource | undefined;
      arcSrc?.setData(buildVillageArcsGeoJson(this.arcs(), this.activePinId()) as Parameters<GeoJSONSource['setData']>[0]);
    }
  }

  private startSyncedOverlayLoop(): void {
    this.ngZone.runOutsideAngular(() => {
      const canvas = this.fxCanvasRef().nativeElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      let w = canvas.clientWidth || window.innerWidth;
      let h = canvas.clientHeight || window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      let cachedCardAnchor: CalloutCardAnchor | null = null;
      let cachedCalloutKey: string | null = null;
      let lastCardMeasureMs = 0;

      const scheduleDraw = (): void => {
        if (this.destroyed || this.fxRafId !== 0) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        if (this.fxIdleTimer) {
          clearTimeout(this.fxIdleTimer);
          this.fxIdleTimer = null;
        }
        this.fxRafId = requestAnimationFrame(renderOnce);
      };

      const renderOnce = (now: number): void => {
        this.fxRafId = 0;
        if (this.destroyed) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!this.map) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const callout = this.selectedCallout();
        if (!callout) {
          cachedCardAnchor = null;
          cachedCalloutKey = null;
        } else if (!cachedCardAnchor || cachedCalloutKey !== callout.entityKey || now - lastCardMeasureMs > 1000) {
          lastCardMeasureMs = now;
          cachedCalloutKey = callout.entityKey;
          cachedCardAnchor = resolveDetailCardAnchor(canvas);
        }

        const weather = this.weather();
        const season = this.season();
        const showTraffic = this.showTraffic();
        const showWeatherFx = this.showWeatherFx();

        this.overlay.render(ctx, this.map, w, h, now, {
          theme: this.theme(),
          season,
          weather,
          activeLayers: this.activeLayers(),
          showTraffic,
          showWeatherFx,
          showArchetypes: this.showArchetypes(),
          showLandmarkLabels: this.showLandmarkLabels(),
          archetypeStates: this.archetypeStates(),
          pins: this.pins(),
          activePinId: this.activePinId(),
          activeArchetypeId: this.activeArchetypeId(),
          activeEntityId: this.activeEntityId(),
          focusedBuildingIds: this.focusedBuildingIds(),
          selectedCallout: callout,
          detailCardAnchor: cachedCardAnchor,
          minibusReplayStartMs: this.minibusReplayStartMs(),
          virtualDate: this.virtualDate(),
        });

        // Silky 60 FPS for moving elements (NPCs, minibus, particles, camera) via cached static bitmap (<0.4ms/frame) + true 0-FPS idle rest!
        const minibusActive = this.activeLayers().has('minibus');
        const weatherCond = weather.condition;
        const hasParticles =
          showWeatherFx &&
          (weatherCond === 'drizzle' ||
            weatherCond === 'rain' ||
            weatherCond === 'snow' ||
            weatherCond === 'storm' ||
            season === 'autumn' ||
            (season === 'spring' && weatherCond === 'clear'));
        if (
          this.map.isMoving() ||
          this.map.isZooming() ||
          minibusActive ||
          showTraffic ||
          hasParticles ||
          Boolean(callout?.npcId)
        ) {
          this.fxRafId = requestAnimationFrame(renderOnce);
        }
        // Otherwise: ZERO timers and ZERO RAFs until map moves or user interacts!
      };

      const syncSize = (): void => {
        w = canvas.clientWidth || window.innerWidth;
        h = canvas.clientHeight || window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cachedCardAnchor = null;
        const tw = Math.round(w * dpr);
        const th = Math.round(h * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        scheduleDraw();
      };

      const onVisibility = (): void => {
        if (!document.hidden) scheduleDraw();
      };

      this.overlayScheduleFn = scheduleDraw;
      syncSize();
      const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncSize);
      ro?.observe(canvas);
      document.addEventListener('visibilitychange', onVisibility);
      this.destroyRef.onDestroy(() => {
        ro?.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        this.overlayScheduleFn = null;
      });
    });
  }

  private scheduleHoverTip(key: string, tip: VillageHoverTip, delayMs = 220): void {
    // Already showing tooltip for this exact anchored target — avoid redundant Angular zone CD & DOM thrashing!
    if (this.emittedHoverKey === key) {
      return;
    }
    if (this.pendingHoverKey === key) return;
    if (this.hoverIntentTimer) {
      clearTimeout(this.hoverIntentTimer);
      this.hoverIntentTimer = null;
    }
    this.pendingHoverKey = key;
    this.hoverIntentTimer = setTimeout(() => {
      this.hoverIntentTimer = null;
      if (this.destroyed || this.pendingHoverKey !== key) return;
      this.emittedHoverKey = key;
      this.ngZone.run(() => this.hoverTip.emit(tip));
    }, delayMs);
  }

  private cancelHoverIntent(clearVisible: boolean): void {
    this.pendingHoverKey = null;
    if (this.hoverIntentTimer) {
      clearTimeout(this.hoverIntentTimer);
      this.hoverIntentTimer = null;
    }
    if (clearVisible && this.emittedHoverKey !== null) {
      this.emittedHoverKey = null;
      this.ngZone.run(() => this.hoverTip.emit(null));
    }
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
