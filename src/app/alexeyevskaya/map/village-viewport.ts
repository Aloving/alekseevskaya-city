import {
  ALEX_ZONES,
  VillageLandmarkDef,
  VillageZoneDef,
} from '../data/alexeyevskaya-data';
import { VillageRealBuilding, pointInLonLatRing } from '../data/alexeyevskaya-geometry';
import { EvaluatedArchetypeState } from '../data/archetype-reactions';
import { BeachCardDef, HerbSpotDef, InfluenceLayerId, PowerNodeDef, SeasonalEventDef, ThematicSpotDef } from '../data/archetypes-layers';
import { VillageFishingSpot } from '../data/fishing-spots';
import { ShopOpenStatus, VillageShopDef } from '../data/shops-catalog';
import { SeasonId } from '../data/village-seasons';
import { MinibusStopDef } from '../data/minibus-schedule';
import { AmbientNpcPosition } from '../data/village-traffic';
import {
  GlobusArc as GlobeArcPair,
  GlobusPin as GlobePinItem,
  GlobusThemePalette as GlobeThemePalette,
} from '@lemon/globus-contracts';
import { GlobePinAnchorPos, clampNum, pointInScreenPoly } from '@lemon/globus-core';
import {
  CalloutCardAnchor,
  CalloutTarget,
  resolveDetailCardAnchor,
} from './callout-leader-draw';
import { BuildingDisplayMode, isHeroBuilding } from './village-maplibre-style';
import {
  GlobeVillageRenderer,
  VillageRenderResult,
  computeVillageProjector,
  projectVillageLonLat,
  screenToVillageLonLat,
} from './village-renderer';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';

export type VillageSelectedEntity =
  | { readonly kind: 'archetype'; readonly state: EvaluatedArchetypeState }
  | { readonly kind: 'npc'; readonly npc: AmbientNpcPosition }
  | { readonly kind: 'shop'; readonly shop: VillageShopDef; readonly status: ShopOpenStatus }
  | { readonly kind: 'thematic'; readonly spot: ThematicSpotDef }
  | { readonly kind: 'fishing'; readonly spot: VillageFishingSpot }
  | { readonly kind: 'herb'; readonly herb: HerbSpotDef }
  | { readonly kind: 'minibus'; readonly stop: MinibusStopDef }
  | { readonly kind: 'event'; readonly event: SeasonalEventDef }
  | { readonly kind: 'events-hub' }
  | { readonly kind: 'beach'; readonly beach: BeachCardDef }
  | { readonly kind: 'power'; readonly node: PowerNodeDef }
  | { readonly kind: 'building'; readonly building: VillageRealBuilding }
  | { readonly kind: 'landmark'; readonly landmark: VillageLandmarkDef }
  | { readonly kind: 'zone'; readonly zone: VillageZoneDef };

export interface VillageHoverTip {
  readonly icon: string;
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
}

export interface VillageViewportSnapshot {
  theme: GlobeThemePalette;
  season: SeasonId;
  osmBasemap: boolean;
  weather: VillageWeatherSnapshot;
  activeLayers: ReadonlySet<InfluenceLayerId>;
  showTraffic: boolean;
  showWeatherFx: boolean;
  showZones: boolean;
  showArchetypes: boolean;
  showLandmarkLabels: boolean;
  archetypeStates: readonly EvaluatedArchetypeState[];
  sidebarOpen: boolean;
  isPickMode: boolean;
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  activeLandmarkId: string | null;
  activeBuildingId: string | null;
  activeZoneId: string | null;
  activeArchetypeId: string | null;
  activeEntityId: string | null;
  selectedCallout: CalloutTarget | null;
  minibusReplayStartMs: number | null;
  buildingMode: BuildingDisplayMode;
}

export interface VillageViewportCallbacks {
  getSnapshot: () => VillageViewportSnapshot;
  onHoverTip: (tip: VillageHoverTip | null) => void;
  onForesterState?: (revealed: boolean) => void;
  onSelectPin: (pin: GlobePinItem) => void;
  onSelectEntity: (entity: VillageSelectedEntity) => void;
  onActivePinPosition?: (pos: GlobePinAnchorPos | null) => void;
  onPickGeo: (payload: { lat: number; lon: number; clientX: number; clientY: number }) => void;
  onCameraGeo?: (geo: { lat: number; lon: number }) => void;
  onFps: (fps: number) => void;
}

const DRAG_THRESHOLD_PX = 6;

/** 60 FPS Canvas2D pan/pinch-zoom/hit-test controller for Stanitsa Alexeyevskaya outside NgZone. */
export class GlobeVillageViewportController {
  private readonly renderer = new GlobeVillageRenderer();
  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private width = 800;
  private height = 600;
  private canvasLeft = 0;
  private canvasTop = 0;
  private dpr = 1;
  private rafId = 0;

  private panX = 0;
  private panY = 0;
  private velX = 0;
  private velY = 0;
  private zoom = 1.25;
  private targetZoom = 1.25;
  private zoomAnchorX = 400;
  private zoomAnchorY = 300;
  private flyActive = false;
  private targetPanX = 0;
  private targetPanY = 0;
  private lastFrameMs = 0;
  private lastDrawMs = 0;
  private hoverIntentTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingHoverKey: string | null = null;
  private emittedHoverKey: string | null = null;

  // Multi-touch & pointer tracking (adapted from alekseevskaya-fishing/src/ui/mapGestures.ts)
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private isDragging = false;
  private dragTravel = 0;
  private pinchDist = 0;

  private hoveredPinId: string | null = null;
  private hoveredLandmarkId: string | null = null;
  private hoveredBuildingId: string | null = null;
  private hoveredZoneId: string | null = null;
  private hoveredArchetypeId: string | null = null;
  private hoveredEntityId: string | null = null;
  private foresterRevealed = false;
  private pickHover: { sx: number; sy: number; lat: number; lon: number } | null = null;
  private cachedCardAnchor: CalloutCardAnchor | null = null;
  private lastCardMeasureMs = 0;
  private lastRender: VillageRenderResult = {
    pins: [],
    landmarks: [],
    archetypes: [],
    buildings: [],
    npcs: [],
    shops: [],
    thematicSpots: [],
    fishingSpots: [],
    herbSpots: [],
    minibusHits: [],
    events: [],
    powerNodes: [],
  };
  private frameCount = 0;
  private lastFpsUpdate = performance.now();
  private lastCoordsUpdate = 0;
  private lastDateRefresh = 0;
  private cachedNowDate = new Date();

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: VillageViewportCallbacks,
  ) {}

  start(): void {
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.handleResize();
    this.resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.handleResize);
    this.resizeObserver?.observe(this.host);
    window.addEventListener('resize', this.handleResize, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.rafId = requestAnimationFrame(this.renderLoop);
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    if (this.hoverIntentTimer) {
      clearTimeout(this.hoverIntentTimer);
      this.hoverIntentTimer = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.callbacks.onActivePinPosition?.(null);
  }

  resetCamera(immediate = false): void {
    this.velX = 0;
    this.velY = 0;
    const defaultZoom = this.isMobileViewport() ? 1.08 : 1.25;
    if (immediate) {
      this.panX = 0;
      this.panY = 0;
      this.zoom = defaultZoom;
      this.targetZoom = defaultZoom;
      this.flyActive = false;
      return;
    }
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.targetZoom = defaultZoom;
    this.flyActive = true;
  }

  zoomBy(factor: number): void {
    this.flyActive = false;
    this.zoomAnchorX = this.width * 0.5;
    this.zoomAnchorY = this.height * 0.5;
    this.targetZoom = clampNum(this.targetZoom * factor, 0.72, 8.0);
  }

  flyToLatLon(lat: number, lon: number, targetZoom = 2.8): void {
    const snap = this.callbacks.getSnapshot();
    const z = clampNum(targetZoom, 0.72, 8.0);
    const baseProj = computeVillageProjector(this.width, this.height, 0, 0, z);
    const pt = projectVillageLonLat(baseProj, lon, lat);
    const neutral = computeVillageProjector(this.width, this.height, 0, 0, 1);
    const isMobile = this.isMobileViewport();
    // Mobile compensation for bottom-docked detail card; desktop framing between floating rail and detail card
    const mobileOffsetY = isMobile ? -Math.min(90, this.height * 0.16) : 0;
    const leftInset = !isMobile && snap.sidebarOpen ? 264 : 0;
    const rightInset = !isMobile && snap.selectedCallout !== null ? 360 : 0;
    const desktopOffsetX = (leftInset - rightInset) * 0.5;
    this.targetPanX = neutral.cx + desktopOffsetX - pt.x;
    this.targetPanY = neutral.cy + mobileOffsetY - pt.y;
    this.targetZoom = z;
    this.flyActive = true;
  }

  clearPickHover(): void {
    this.pickHover = null;
  }

  private isMobileViewport(): boolean {
    return this.width <= 820 || this.height <= 500;
  }

  private readonly handleResize = (): void => {
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(300, rect.width || window.innerWidth);
    this.height = Math.max(260, rect.height || window.innerHeight);
    this.canvasLeft = rect.left;
    this.canvasTop = rect.top;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  };

  private localCoords(e: PointerEvent | WheelEvent): { sx: number; sy: number } {
    return { sx: e.clientX - this.canvasLeft, sy: e.clientY - this.canvasTop };
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const { sx, sy } = this.localCoords(e);
    if (this.pointers.size === 0) {
      this.dragTravel = 0;
      this.isDragging = true;
    }
    this.pointers.set(e.pointerId, { x: sx, y: sy });
    this.flyActive = false;
    this.velX = 0;
    this.velY = 0;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      this.dragTravel = DRAG_THRESHOLD_PX + 1;
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const { sx, sy } = this.localCoords(e);
    const snap = this.callbacks.getSnapshot();

    if (this.pointers.has(e.pointerId)) {
      const prev = this.pointers.get(e.pointerId)!;
      if (this.pointers.size === 1) {
        const dx = sx - prev.x;
        const dy = sy - prev.y;
        this.dragTravel += Math.hypot(dx, dy);
        if (this.dragTravel > DRAG_THRESHOLD_PX) {
          this.panX += dx;
          this.panY += dy;
          this.velX = dx * 0.65;
          this.velY = dy * 0.65;
          this.canvas.style.cursor = 'grabbing';
        }
        this.pointers.set(e.pointerId, { x: sx, y: sy });
        return;
      }
      if (this.pointers.size === 2) {
        this.pointers.set(e.pointerId, { x: sx, y: sy });
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchDist > 0 && dist > 0) {
          const factor = dist / this.pinchDist;
          const nextZoom = clampNum(this.targetZoom * factor, 0.72, 8.0);
          const ratio = nextZoom / this.targetZoom;
          const midX = (a.x + b.x) * 0.5;
          const midY = (a.y + b.y) * 0.5;
          const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom);
          this.panX -= (midX - proj.cx) * (ratio - 1);
          this.panY -= (midY - proj.cy) * (ratio - 1);
          this.targetZoom = nextZoom;
          this.zoom = nextZoom;
        }
        this.pinchDist = dist;
        return;
      }
    }

    if (e.pointerType === 'touch') return;

    if (e.target !== this.canvas) {
      this.clearHover();
      return;
    }

    const inside = sx >= 0 && sy >= 0 && sx <= this.width && sy <= this.height;
    if (!inside) {
      this.clearHover();
      return;
    }

    const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom);
    const geo = screenToVillageLonLat(proj, sx, sy);

    const forestZone = this.findZoneAt(geo.lon, geo.lat);
    const activeZone = ALEX_ZONES.find((z) => z.id === snap.activeZoneId) ?? null;
    const inForest = forestZone?.kind === 'forest' || activeZone?.kind === 'forest';
    if (inForest !== this.foresterRevealed) {
      this.foresterRevealed = inForest;
      this.callbacks.onForesterState?.(inForest);
    }

    if (snap.isPickMode) {
      this.pickHover = { sx, sy, lat: geo.lat, lon: geo.lon };
      this.canvas.style.cursor = 'crosshair';
      this.clearHover();
      return;
    }
    this.pickHover = null;

    this.evaluateHover(sx, sy, e.clientX, e.clientY, snap, forestZone);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const hadPointer = this.pointers.delete(e.pointerId);
    if (!hadPointer) return;
    if (this.pointers.size < 2) this.pinchDist = 0;
    if (this.pointers.size > 0) return;

    this.isDragging = false;
    this.canvas.style.cursor = 'grab';
    if (this.dragTravel > DRAG_THRESHOLD_PX) return;

    const { sx, sy } = this.localCoords(e);
    if (sx < 0 || sy < 0 || sx > this.width || sy > this.height) return;

    const snap = this.callbacks.getSnapshot();
    const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom);
    const geo = screenToVillageLonLat(proj, sx, sy);

    if (snap.isPickMode) {
      this.callbacks.onPickGeo({ lat: geo.lat, lon: geo.lon, clientX: e.clientX, clientY: e.clientY });
      return;
    }

    // Hit priority: Pins → Archetypes → Seasonal Events → Fishing → Herbs → Power → Shops → Landmarks → Buildings → Zones
    const hitPin = this.lastRender.pins.find((p) => Math.hypot(p.x - sx, p.y - sy) <= p.radius);
    if (hitPin) {
      this.callbacks.onSelectPin(hitPin.pin);
      return;
    }
    const hitArch = this.lastRender.archetypes.find((a) => Math.hypot(a.x - sx, a.y - sy) <= a.radius);
    if (hitArch) {
      this.callbacks.onSelectEntity({ kind: 'archetype', state: hitArch.state });
      return;
    }
    const hitNpc = this.lastRender.npcs.find((n) => Math.hypot(n.x - sx, n.y - sy) <= n.radius);
    if (hitNpc) {
      this.callbacks.onSelectEntity({ kind: 'npc', npc: hitNpc.npc });
      return;
    }
    const hitEv = this.lastRender.events.find((ev) => Math.hypot(ev.x - sx, ev.y - sy) <= ev.radius);
    if (hitEv) {
      this.callbacks.onSelectEntity({ kind: 'event', event: hitEv.event });
      return;
    }
    const hitFish = this.lastRender.fishingSpots.find((f) => Math.hypot(f.x - sx, f.y - sy) <= f.radius);
    if (hitFish) {
      this.callbacks.onSelectEntity({ kind: 'fishing', spot: hitFish.spot });
      return;
    }
    const hitHerb = this.lastRender.herbSpots.find((h) => Math.hypot(h.x - sx, h.y - sy) <= h.radius);
    if (hitHerb) {
      this.callbacks.onSelectEntity({ kind: 'herb', herb: hitHerb.herb });
      return;
    }
    const hitBus = this.lastRender.minibusHits.find((m) => Math.hypot(m.x - sx, m.y - sy) <= m.radius);
    if (hitBus) {
      this.callbacks.onSelectEntity({ kind: 'minibus', stop: hitBus.stop });
      return;
    }
    const hitPower = this.lastRender.powerNodes.find((n) => Math.hypot(n.x - sx, n.y - sy) <= n.radius);
    if (hitPower) {
      this.callbacks.onSelectEntity({ kind: 'power', node: hitPower.node });
      return;
    }
    const hitShop = this.lastRender.shops.find((s) => Math.hypot(s.x - sx, s.y - sy) <= s.radius);
    if (hitShop) {
      this.callbacks.onSelectEntity({ kind: 'shop', shop: hitShop.shop, status: hitShop.status });
      return;
    }
    const hitThematic = this.lastRender.thematicSpots.find((t) => Math.hypot(t.x - sx, t.y - sy) <= t.radius);
    if (hitThematic) {
      this.callbacks.onSelectEntity({ kind: 'thematic', spot: hitThematic.spot });
      return;
    }
    const hitLm = this.lastRender.landmarks.find((l) => Math.hypot(l.x - sx, l.y - sy) <= l.radius);
    if (hitLm) {
      this.callbacks.onSelectEntity({ kind: 'landmark', landmark: hitLm.landmark });
      return;
    }
    const hitB = this.findBuildingAt(sx, sy);
    if (hitB && (isHeroBuilding(hitB) || this.zoom >= 2.0)) {
      this.clearHover();
      this.callbacks.onSelectEntity({ kind: 'building', building: hitB });
      return;
    }
    if (snap.showZones) {
      const zone = this.findZoneAt(geo.lon, geo.lat);
      if (zone) this.callbacks.onSelectEntity({ kind: 'zone', zone });
    }
  };

  private evaluateHover(
    sx: number,
    sy: number,
    clientX: number,
    clientY: number,
    snap: VillageViewportSnapshot,
    forestZone: VillageZoneDef | null,
  ): void {
    const hitPin = this.lastRender.pins.find((p) => Math.hypot(p.x - sx, p.y - sy) <= p.radius);
    if (hitPin) {
      this.setHovered(hitPin.pin.id, null, null, null, null, null);
      this.callbacks.onHoverTip({ icon: hitPin.pin.emoji, title: hitPin.pin.placeLabel, subtitle: hitPin.pin.title, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitArch = this.lastRender.archetypes.find((a) => Math.hypot(a.x - sx, a.y - sy) <= a.radius);
    if (hitArch) {
      this.setHovered(null, hitArch.state.archetype.id, null, null, null, null);
      this.callbacks.onHoverTip({
        icon: hitArch.state.archetype.emoji,
        title: `${hitArch.state.archetype.name} · ${hitArch.state.statusBadge}`,
        subtitle: hitArch.state.archetype.curatorName
          ? `Ведёт ${hitArch.state.archetype.curatorName}: ${hitArch.state.speech}`
          : hitArch.state.speech,
        x: clientX,
        y: clientY,
      });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitNpc = this.lastRender.npcs.find((n) => Math.hypot(n.x - sx, n.y - sy) <= n.radius);
    if (hitNpc) {
      this.setHovered(null, null, null, null, null, hitNpc.npc.id);
      this.callbacks.onHoverTip({
        icon: hitNpc.npc.emoji,
        title: hitNpc.npc.name,
        subtitle: hitNpc.npc.statusLine,
        x: clientX,
        y: clientY,
      });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitEv = this.lastRender.events.find((ev) => Math.hypot(ev.x - sx, ev.y - sy) <= ev.radius);
    if (hitEv) {
      this.setHovered(null, null, null, null, null, hitEv.event.id);
      this.callbacks.onHoverTip({ icon: hitEv.event.emoji, title: hitEv.event.title, subtitle: hitEv.event.scheduleBadge, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitFish = this.lastRender.fishingSpots.find((f) => Math.hypot(f.x - sx, f.y - sy) <= f.radius);
    if (hitFish) {
      this.setHovered(null, null, null, null, null, hitFish.spot.id);
      this.callbacks.onHoverTip({ icon: hitFish.spot.emoji, title: hitFish.spot.name, subtitle: hitFish.spot.fish.slice(0, 4).join(', '), x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitHerb = this.lastRender.herbSpots.find((h) => Math.hypot(h.x - sx, h.y - sy) <= h.radius);
    if (hitHerb) {
      this.setHovered(null, null, null, null, null, hitHerb.herb.id);
      this.callbacks.onHoverTip({ icon: hitHerb.herb.emoji, title: hitHerb.herb.name, subtitle: hitHerb.herb.harvestWindow, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitBus = this.lastRender.minibusHits.find((m) => Math.hypot(m.x - sx, m.y - sy) <= m.radius);
    if (hitBus) {
      this.setHovered(null, null, null, null, null, hitBus.stop.id);
      this.callbacks.onHoverTip({
        icon: '🚐',
        title: `${hitBus.stop.name} (${hitBus.stop.routeNumber})`,
        subtitle: hitBus.state.statusText,
        x: clientX,
        y: clientY,
      });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitPower = this.lastRender.powerNodes.find((n) => Math.hypot(n.x - sx, n.y - sy) <= n.radius);
    if (hitPower) {
      this.setHovered(null, null, null, null, null, hitPower.node.id);
      this.callbacks.onHoverTip({ icon: '⚡', title: hitPower.node.name, subtitle: hitPower.node.sector, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitShop = this.lastRender.shops.find((s) => Math.hypot(s.x - sx, s.y - sy) <= s.radius);
    if (hitShop) {
      this.setHovered(null, null, null, null, null, hitShop.shop.id);
      this.callbacks.onHoverTip({ icon: hitShop.shop.icon, title: hitShop.shop.name, subtitle: `${hitShop.status.detail}`, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitThematic = this.lastRender.thematicSpots.find((t) => Math.hypot(t.x - sx, t.y - sy) <= t.radius);
    if (hitThematic) {
      this.setHovered(null, null, null, null, null, hitThematic.spot.id);
      this.callbacks.onHoverTip({ icon: hitThematic.spot.emoji, title: hitThematic.spot.title, subtitle: hitThematic.spot.hoursText, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitLm = this.lastRender.landmarks.find((l) => Math.hypot(l.x - sx, l.y - sy) <= l.radius);
    if (hitLm) {
      this.setHovered(null, null, hitLm.landmark.id, null, null, null);
      this.callbacks.onHoverTip({ icon: hitLm.landmark.emoji, title: hitLm.landmark.title, subtitle: hitLm.landmark.subtitle, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    const hitB = this.findBuildingAt(sx, sy);
    // Hover reacts ONLY to hero/named buildings (never ~3,180 unnamed background houses) + 220ms hover-intent lag
    if (hitB && isHeroBuilding(hitB)) {
      this.setHovered(null, null, null, hitB.id, null, null);
      this.scheduleHoverTip(`b:${hitB.id}`, {
        icon: hitB.role === 'school' ? '🏫' : hitB.role === 'medical' ? '🏥' : hitB.role === 'civic' ? '🏛️' : hitB.role === 'culture' ? '🎭' : hitB.role === 'shop' ? '🏪' : '🏠',
        title: hitB.name || 'Главное здание',
        subtitle: hitB.addr || `Площадь ~${hitB.area} м²`,
        x: clientX,
        y: clientY,
      });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    if (snap.showZones && forestZone) {
      this.setHovered(null, null, null, null, forestZone.id, null);
      this.callbacks.onHoverTip({ icon: forestZone.emoji, title: forestZone.name, subtitle: forestZone.subtitle, x: clientX, y: clientY });
      this.canvas.style.cursor = 'pointer';
      return;
    }
    this.clearHover();
    this.canvas.style.cursor = 'grab';
  }

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.flyActive = false;
    // Continuous exponential zoom factor (smooth for both mouse wheels and trackpad pinch/scroll)
    const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
    const factor = Math.exp(-clampedDelta * 0.0018);
    const { sx, sy } = this.localCoords(e);
    this.zoomAnchorX = sx;
    this.zoomAnchorY = sy;
    this.targetZoom = clampNum(this.targetZoom * factor, 0.72, 8.0);
  };

  private readonly renderLoop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.renderLoop);
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.ctx) return;

    const dt = this.lastFrameMs ? Math.min(0.05, (now - this.lastFrameMs) / 1000) : 0.016;
    this.lastFrameMs = now;

    if (now - this.lastDateRefresh > 15000) {
      this.lastDateRefresh = now;
      this.cachedNowDate = new Date();
    }

    const snap = this.callbacks.getSnapshot();
    const isZooming = Math.abs(this.targetZoom - this.zoom) > 0.008 || this.pointers.size >= 2;
    const isMoving =
      this.flyActive ||
      this.isDragging ||
      isZooming ||
      Math.abs(this.velX) >= 0.05 ||
      Math.abs(this.velY) >= 0.05;
    const weatherCond = snap.weather.condition;
    const isCameraActive = isMoving || snap.minibusReplayStartMs !== null;
    if (!isCameraActive && this.lastDrawMs > 0) {
      const hasPrecip =
        snap.showWeatherFx &&
        (weatherCond === 'drizzle' || weatherCond === 'rain' || weatherCond === 'snow' || weatherCond === 'storm');
      const minInterval = hasPrecip ? 42 : snap.showTraffic ? 140 : 250;
      if (now - this.lastDrawMs < minInterval) {
        return;
      }
    }
    this.lastDrawMs = now;

    if (this.flyActive) {
      const k = 1 - Math.exp(-dt * 9.5);
      this.panX += (this.targetPanX - this.panX) * k;
      this.panY += (this.targetPanY - this.panY) * k;
      this.zoom += (this.targetZoom - this.zoom) * k;
      if (
        Math.abs(this.targetPanX - this.panX) < 0.6 &&
        Math.abs(this.targetPanY - this.panY) < 0.6 &&
        Math.abs(this.targetZoom - this.zoom) < 0.008
      ) {
        this.flyActive = false;
      }
    } else {
      // Smooth cursor-locked zoom easing (eliminates instant pan jump / micro-stutter on wheel)
      if (Math.abs(this.targetZoom - this.zoom) > 0.001) {
        const prevZoom = this.zoom;
        const k = 1 - Math.exp(-dt * 15);
        const nextZoom = prevZoom + (this.targetZoom - prevZoom) * k;
        const ratio = nextZoom / prevZoom;
        const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, prevZoom);
        this.panX -= (this.zoomAnchorX - proj.cx) * (ratio - 1);
        this.panY -= (this.zoomAnchorY - proj.cy) * (ratio - 1);
        this.zoom = nextZoom;
      }
      if (!this.isDragging) {
        this.panX += this.velX;
        this.panY += this.velY;
        const damp = Math.pow(0.88, dt * 60);
        this.velX *= damp;
        this.velY *= damp;
        if (Math.abs(this.velX) < 0.05) this.velX = 0;
        if (Math.abs(this.velY) < 0.05) this.velY = 0;
      }
    }

    const activeZone = ALEX_ZONES.find((z) => z.id === snap.activeZoneId) ?? null;
    const revealForester = this.foresterRevealed || activeZone?.kind === 'forest' || snap.activeArchetypeId === 'forester';
    if (!snap.selectedCallout) {
      this.cachedCardAnchor = null;
    } else if (!this.cachedCardAnchor || now - this.lastCardMeasureMs > 120) {
      this.lastCardMeasureMs = now;
      this.cachedCardAnchor = resolveDetailCardAnchor(this.canvas);
    }
    const detailCardAnchor = this.cachedCardAnchor;

    this.lastRender = this.renderer.render(this.ctx, {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      panX: this.panX,
      panY: this.panY,
      zoom: this.zoom,
      sidebarOpen: snap.sidebarOpen,
      now,
      nowDate: this.cachedNowDate,
      theme: snap.theme,
      season: snap.season,
      osmBasemap: snap.osmBasemap,
      weather: snap.weather,
      activeLayers: snap.activeLayers,
      showTraffic: snap.showTraffic,
      showWeatherFx: snap.showWeatherFx,
      showZones: snap.showZones,
      showArchetypes: snap.showArchetypes,
      showLandmarkLabels: snap.showLandmarkLabels,
      foresterRevealed: revealForester,
      archetypeStates: snap.archetypeStates,
      pins: snap.pins,
      arcs: snap.arcs,
      activePinId: snap.activePinId,
      hoveredPinId: this.hoveredPinId,
      activeLandmarkId: snap.activeLandmarkId,
      hoveredLandmarkId: this.hoveredLandmarkId,
      activeBuildingId: snap.activeBuildingId,
      hoveredBuildingId: this.hoveredBuildingId,
      activeZoneId: snap.activeZoneId,
      hoveredZoneId: this.hoveredZoneId,
      activeArchetypeId: snap.activeArchetypeId,
      hoveredArchetypeId: this.hoveredArchetypeId,
      activeEntityId: snap.activeEntityId,
      hoveredEntityId: this.hoveredEntityId,
      selectedCallout: snap.selectedCallout,
      detailCardAnchor,
      minibusReplayStartMs: snap.minibusReplayStartMs,
      suppressActiveLabel: true,
      isZooming,
      buildingMode: snap.buildingMode,
      pickHover: this.pickHover,
    });

    if (snap.activePinId) {
      this.emitActivePinAnchor(snap.activePinId);
    }

    // Never trigger Angular Change Detection callbacks mid-zoom or mid-drag!
    const interacting = this.isDragging || isZooming || this.flyActive;
    if (!interacting && now - this.lastCoordsUpdate > 260) {
      this.lastCoordsUpdate = now;
      const proj = computeVillageProjector(this.width, this.height, this.panX, this.panY, this.zoom);
      const centerGeo = screenToVillageLonLat(proj, this.width * 0.5, this.height * 0.5);
      this.callbacks.onCameraGeo?.({
        lat: Math.round(centerGeo.lat * 1000) / 1000,
        lon: Math.round(centerGeo.lon * 1000) / 1000,
      });
    }

    this.frameCount++;
    if (!interacting && now - this.lastFpsUpdate >= 800) {
      const fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = now;
      this.callbacks.onFps(fps);
    }
  };

  private findBuildingAt(sx: number, sy: number): VillageRealBuilding | null {
    const list = this.lastRender.buildings;
    for (let i = list.length - 1; i >= 0; i--) {
      if (pointInScreenPoly(sx, sy, list[i].rooftop)) {
        return list[i].building;
      }
    }
    return null;
  }

  private emitActivePinAnchor(activePinId: string | null): void {
    if (!activePinId) {
      this.callbacks.onActivePinPosition?.(null);
      return;
    }
    const found = this.lastRender.pins.find((p) => p.pin.id === activePinId);
    if (!found) {
      this.callbacks.onActivePinPosition?.(null);
      return;
    }
    this.callbacks.onActivePinPosition?.({
      x: found.steadyX,
      y: found.steadyY,
      baseX: found.baseX,
      baseY: found.baseY,
      stageWidth: this.width,
      stageHeight: this.height,
    });
  }

  private findZoneAt(lon: number, lat: number): VillageZoneDef | null {
    for (const z of ALEX_ZONES) {
      if (z.ring.length >= 3 && pointInLonLatRing(lon, lat, z.ring)) {
        return z;
      }
    }
    return null;
  }

  private setHovered(
    pinId: string | null,
    archId: string | null,
    lmId: string | null,
    bId: string | null,
    zoneId: string | null,
    entityId: string | null,
  ): void {
    this.hoveredPinId = pinId;
    this.hoveredArchetypeId = archId;
    this.hoveredLandmarkId = lmId;
    this.hoveredBuildingId = bId;
    this.hoveredZoneId = zoneId;
    this.hoveredEntityId = entityId;
  }

  private scheduleHoverTip(key: string, tip: VillageHoverTip): void {
    if (this.emittedHoverKey === key) {
      this.callbacks.onHoverTip(tip);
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
      if (this.pendingHoverKey !== key) return;
      this.emittedHoverKey = key;
      this.callbacks.onHoverTip(tip);
    }, 220);
  }

  private clearHover(): void {
    this.pendingHoverKey = null;
    if (this.hoverIntentTimer) {
      clearTimeout(this.hoverIntentTimer);
      this.hoverIntentTimer = null;
    }
    if (
      this.emittedHoverKey !== null ||
      this.hoveredPinId ||
      this.hoveredArchetypeId ||
      this.hoveredLandmarkId ||
      this.hoveredBuildingId ||
      this.hoveredZoneId ||
      this.hoveredEntityId
    ) {
      this.emittedHoverKey = null;
      this.setHovered(null, null, null, null, null, null);
      this.callbacks.onHoverTip(null);
    }
  }
}
