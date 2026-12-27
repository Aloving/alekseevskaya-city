import type { Map as MaplibreMap } from 'maplibre-gl';
import { GlobusPin, GlobusThemePalette } from '@lemon/globus-contracts';
import {
  GlobeVillageWeatherFx,
  drawRealTrafficSignal,
  drawWatercolorPierAndBoat,
  getWatercolorVillagePalette,
} from '@lemon/globus-core';
import { ALEX_LANDMARKS, VillageLandmarkDef } from '../data/alexeyevskaya-data';
import { ALEX_BUILDING_BY_ID, ALEX_REAL_BUILDINGS } from '../data/alexeyevskaya-geometry';
import { EvaluatedArchetypeState } from '../data/archetype-reactions';
import {
  BUZULUK_BEACHES,
  CITY_INFLUENCE_LAYERS,
  FRIDAY_BAZAAR_ZONE,
  HerbSpotDef,
  InfluenceLayerId,
  evaluateHarvestWindow,
  getEventsForSeason,
  getForestSpotsForSeason,
  getHerbsForSeason,
  getInfluenceAreasForSeason,
  getMushroomSpotsForSeason,
  getRoutesForActiveLayers,
  getThematicSpotsForActiveLayers,
} from '../data/archetypes-layers';
import { VillageFishingSpot, getFishingSpotsForSeason } from '../data/fishing-spots';
import { ALEX_SHOPS, ShopOpenStatus, VillageShopDef, evaluateShopStatus } from '../data/shops-catalog';
import { SeasonId } from '../data/village-seasons';
import { AmbientNpcPosition, computeAmbientCityTraffic } from '../data/village-traffic';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';
import {
  SCHOOL_BUILDING_ID,
  SCHOOL_LANDMARK_ANCHOR,
  drawSchoolArchitecturalAccent,
} from './architectural-landmarks';
import {
  CalloutCardAnchor,
  CalloutTarget,
  drawCalloutLeaderLine,
  drawCartographicHaloLabel,
} from './callout-leader-draw';
import { fanOutMarkers } from './map-fan-out';
import { drawAnimatedMinibusForeground } from './minibus-canvas-draw';
import { measureCachedTextWidth } from './text-measure-cache';
import { VillageHoverTip, VillageSelectedEntity } from './village-viewport';

const NAMED_REAL_BUILDINGS = ALEX_REAL_BUILDINGS.filter((b) => Boolean(b.name?.trim()));
const FAR_ZOOM_NPC_IDS = new Set(['npc-runner-loop', 'npc-cyclist-river', 'npc-electrician-van', 'npc-herd-bridge']);

export interface HybridOverlaySnapshot {
  readonly theme: GlobusThemePalette;
  readonly season: SeasonId;
  readonly weather: VillageWeatherSnapshot;
  readonly activeLayers: ReadonlySet<InfluenceLayerId>;
  readonly showTraffic: boolean;
  readonly showWeatherFx: boolean;
  readonly showArchetypes: boolean;
  readonly showLandmarkLabels: boolean;
  readonly archetypeStates: readonly EvaluatedArchetypeState[];
  readonly pins: readonly GlobusPin[];
  readonly activePinId: string | null;
  readonly activeArchetypeId: string | null;
  readonly activeEntityId: string | null;
  readonly focusedBuildingIds: ReadonlySet<string> | null;
  readonly selectedCallout: CalloutTarget | null;
  readonly detailCardAnchor: CalloutCardAnchor | null;
  readonly minibusReplayStartMs: number | null;
  readonly virtualDate?: Date;
}

interface HitItem {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly tip: Omit<VillageHoverTip, 'x' | 'y'>;
  readonly entity?: VillageSelectedEntity;
  readonly pin?: GlobusPin;
}

interface LeafParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}

const AUTUMN_LEAVES = ['#d97706', '#ea580c', '#ca8a04', '#b45309', '#f59e0b'] as const;
const SPRING_PETALS = ['#fbcfe8', '#fce7f3', '#ffffff', '#f9a8d4'] as const;

/**
 * 60 FPS Canvas2D living-city overlay synchronized 1:1 to MapLibre WebGL projection.
 * Renders moving NPCs, seasonal events, shops, fishing/herb spots, reactive archetypes,
 * animated traffic signal, boat on Tsaplino, and weather/seasonal particles with zero DOM churn.
 */
export class VillageHybridOverlayRenderer {
  private readonly weatherFx = new GlobeVillageWeatherFx();
  private readonly leaves: LeafParticle[] = [];
  private staticHits: HitItem[] = [];
  private dynamicHits: HitItem[] = [];
  private staticCanvas: HTMLCanvasElement | null = null;
  private staticCtx: CanvasRenderingContext2D | null = null;
  private staticCacheKey = '';
  private staticSelectedAnchor: { x: number; y: number } | null = null;
  private lastTick = 0;
  private lastStatusRefresh = 0;
  private lastVirtualTimeKey = '';
  private cachedShopStatuses = new Map<string, ShopOpenStatus>();
  private cachedPalKey = '';
  private cachedPal: ReturnType<typeof getWatercolorVillagePalette> | null = null;
  private cachedShopLayoutKey = '';
  private cachedShopLayout: {
    raw: Array<{ shop: VillageShopDef; status: ShopOpenStatus; highlightColor: string | null; x: number; y: number; r: number }>;
    fanned: Array<{ x: number; y: number }>;
  } | null = null;
  private cachedFishLayoutKey = '';
  private cachedFishLayout: {
    raw: Array<{ spot: VillageFishingSpot; x: number; y: number; r: number }>;
    fanned: Array<{ x: number; y: number }>;
  } | null = null;

  constructor() {
    for (let i = 0; i < 42; i++) {
      this.leaves.push({
        x: (i * 0.6180339) % 1,
        y: (i * 0.381966) % 1,
        speed: 0.038 + (i % 7) * 0.011,
        size: 3 + (i % 4) * 1.1,
        phase: i * 1.37,
      });
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    map: MaplibreMap,
    width: number,
    height: number,
    now: number,
    snap: HybridOverlaySnapshot,
  ): void {
    const nowDate = snap.virtualDate ?? new Date();
    const virtualTimeKey = `${nowDate.getDay()}:${nowDate.getHours()}:${nowDate.getMinutes()}`;
    if (
      virtualTimeKey !== this.lastVirtualTimeKey ||
      now - this.lastStatusRefresh > 15000 ||
      this.cachedShopStatuses.size === 0
    ) {
      this.lastVirtualTimeKey = virtualTimeKey;
      this.lastStatusRefresh = now;
      this.cachedShopStatuses.clear();
      for (const s of ALEX_SHOPS) {
        this.cachedShopStatuses.set(s.id, evaluateShopStatus(s, nowDate));
      }
    }

    const zoom = map.getZoom();
    const isMoving = map.isMoving() || map.isZooming();
    const fanIters = isMoving ? 3 : 10;
    const center = map.getCenter();
    const camKey = `${zoom.toFixed(3)}|${center.lng.toFixed(5)}|${center.lat.toFixed(5)}|${Math.round(map.getBearing())}|${Math.round(map.getPitch())}|${width}x${height}`;
    const layersKey = Array.from(snap.activeLayers).sort().join(',');
    const isSnowy = snap.season === 'winter' || snap.weather.condition === 'snow';
    const palKey = `${snap.theme.id}:${isSnowy}`;
    if (this.cachedPalKey !== palKey || !this.cachedPal) {
      this.cachedPalKey = palKey;
      this.cachedPal = getWatercolorVillagePalette(snap.theme, isSnowy);
    }
    const pal = this.cachedPal;
    const selectedKey = snap.selectedCallout?.entityKey ?? null;
    const matchesSelected = (key: string): boolean => selectedKey === key;

    const project = (lon: number, lat: number): { x: number; y: number } => {
      const p = map.project([lon, lat]);
      return { x: p.x, y: p.y };
    };
    const inView = (x: number, y: number, pad = 42): boolean =>
      x >= -pad && x <= width + pad && y >= -pad && y <= height + pad;

    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    const archKey = snap.showArchetypes
      ? snap.archetypeStates.map((a) => `${a.archetype.id}:${a.mood}:${a.visibleOnMap ? 1 : 0}`).join(',')
      : 'off';
    const focusedKey = snap.focusedBuildingIds ? String(snap.focusedBuildingIds.size) : 'all';
    const staticKey = `${camKey}|${layersKey}|${palKey}|${snap.season}|${this.lastVirtualTimeKey}|${selectedKey ?? ''}|${snap.activeEntityId ?? ''}|${snap.activeArchetypeId ?? ''}|${snap.activePinId ?? ''}|${snap.showLandmarkLabels ? 1 : 0}|${archKey}|${focusedKey}|${snap.pins.length}|${snap.detailCardAnchor ? Math.round(snap.detailCardAnchor.left) : -1}|${dpr}`;

    if (typeof document !== 'undefined' && !this.staticCanvas) {
      this.staticCanvas = document.createElement('canvas');
      this.staticCtx = this.staticCanvas.getContext('2d');
    }

    const useStaticCache = Boolean(this.staticCanvas && this.staticCtx);
    const cacheNeedsRebuild = !useStaticCache || this.staticCacheKey !== staticKey;

    if (cacheNeedsRebuild) {
      let sCtx = ctx;
      if (useStaticCache && this.staticCanvas && this.staticCtx) {
        const tw = Math.max(1, Math.round(width * dpr));
        const th = Math.max(1, Math.round(height * dpr));
        if (this.staticCanvas.width !== tw || this.staticCanvas.height !== th) {
          this.staticCanvas.width = tw;
          this.staticCanvas.height = th;
        }
        sCtx = this.staticCtx;
        sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sCtx.clearRect(0, 0, width, height);
      }

      const hits: HitItem[] = [];
      let activeRenderedAnchor: { x: number; y: number } | null = null;
      const renderedShopBuildingIds = new Set<string>();
      const occupiedLabelBoxes: Array<{ l: number; r: number; t: number; b: number }> = [];
      const registerLabelBox = (cx: number, cy: number, halfW: number, halfH = 10): void => {
        occupiedLabelBoxes.push({ l: cx - halfW, r: cx + halfW, t: cy - halfH, b: cy + halfH });
      };
      const collidesOccupied = (box: { l: number; r: number; t: number; b: number }): boolean =>
        occupiedLabelBoxes.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);

      // 1. Static storytelling landmarks (Алексеевская СОШ crown + Bridge + landmarks)
      const schoolPt = project(SCHOOL_LANDMARK_ANCHOR.pedimentLon, SCHOOL_LANDMARK_ANCHOR.pedimentLat);
      const schoolRelevant = snap.focusedBuildingIds === null || snap.focusedBuildingIds.has(SCHOOL_BUILDING_ID);
      if (zoom >= 13.4 && inView(schoolPt.x, schoolPt.y)) {
        const schoolScale = Math.max(0.75, Math.min(1.4, (zoom - 12.6) * 0.45));
        const schoolBuilding = ALEX_BUILDING_BY_ID.get(SCHOOL_BUILDING_ID);
        const isSchoolSelected = matchesSelected(`building:${SCHOOL_BUILDING_ID}`);
        sCtx.save();
        if (!schoolRelevant && !isSchoolSelected) sCtx.globalAlpha = 0.35;
        drawSchoolArchitecturalAccent(sCtx, schoolPt.x, schoolPt.y - 16 * schoolScale, schoolScale, now, snap.theme.isDark, isSchoolSelected);
        sCtx.restore();
        if (zoom >= 14.0 && (schoolRelevant || isSchoolSelected)) {
          const schoolLabel = '🏫 Алексеевская СОШ';
          const sw = measureCachedTextWidth(sCtx, '700 10.5px system-ui, sans-serif', schoolLabel) * 0.5 + 8;
          registerLabelBox(schoolPt.x, schoolPt.y + 14, sw, 9);
          drawCartographicHaloLabel(sCtx, schoolLabel, schoolPt.x, schoolPt.y + 14, snap.theme.isDark, isSchoolSelected);
        }
        if (isSchoolSelected) {
          activeRenderedAnchor = { x: schoolPt.x, y: schoolPt.y - 14 * schoolScale };
        }
        if (schoolBuilding) {
          hits.push({
            x: schoolPt.x,
            y: schoolPt.y - 14 * schoolScale,
            r: 14,
            tip: { icon: '🏫', title: schoolBuilding.name ?? 'Алексеевская СОШ', subtitle: schoolBuilding.addr ?? 'ул. Ленина, 44А' },
            entity: { kind: 'building', building: schoolBuilding },
          });
        }
      }

      for (const lm of ALEX_LANDMARKS) {
        if (lm.id === 'traffic-light') continue; // Drawn in dynamic pass so signal lights animate cleanly
        const alwaysShow = lm.id === 'poklonovsky-bridge';
        if (!alwaysShow && !snap.showLandmarkLabels) continue;
        const pt = project(lm.lon, lm.lat);
        if (!inView(pt.x, pt.y)) continue;
        if (lm.id === 'poklonovsky-bridge') {
          const isLmSelected = matchesSelected(`landmark:${lm.id}`);
          if (isLmSelected) activeRenderedAnchor = { x: pt.x, y: pt.y };
          this.drawCircle(sCtx, pt.x, pt.y, 11, lm.emoji, lm.accentColor, pal.pillBg, isLmSelected);
          if (zoom >= 13.0 || isLmSelected || snap.showLandmarkLabels) {
            const bridgeLabel = '🌉 Мост · Бузулук';
            const bw = measureCachedTextWidth(sCtx, '700 10.5px system-ui, sans-serif', bridgeLabel) * 0.5 + 8;
            registerLabelBox(pt.x, pt.y + 17, bw, 9);
            drawCartographicHaloLabel(sCtx, bridgeLabel, pt.x, pt.y + 17, snap.theme.isDark, isLmSelected);
          }
          hits.push({
            x: pt.x, y: pt.y, r: 15,
            tip: { icon: lm.emoji, title: lm.title, subtitle: lm.subtitle },
            entity: { kind: 'landmark', landmark: lm },
          });
        } else {
          if (matchesSelected(`landmark:${lm.id}`)) activeRenderedAnchor = { x: pt.x, y: pt.y };
          this.drawCircle(sCtx, pt.x, pt.y, 10, lm.emoji, lm.accentColor, pal.pillBg, false);
          this.drawPill(sCtx, lm.title, pt.x, pt.y + 18, pal.pillBg, pal.pillInk, lm.accentColor, false);
          registerLabelBox(pt.x, pt.y + 18, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', lm.title) * 0.5 + 8, 10);
          hits.push({
            x: pt.x, y: pt.y, r: 14,
            tip: { icon: lm.emoji, title: lm.title, subtitle: lm.subtitle },
            entity: { kind: 'landmark', landmark: lm },
          });
        }
      }

      // 2. Influence area & route distance pills
      for (const area of getInfluenceAreasForSeason(snap.season)) {
        if (!snap.activeLayers.has(area.layer)) continue;
        const pt = project(area.center.lon, area.center.lat);
        if (!inView(pt.x, pt.y)) continue;
        const nearActiveAnchor = snap.archetypeStates.some((st) => {
          if (snap.activeArchetypeId !== st.archetype.id) return false;
          const ap = project(st.lon, st.lat);
          return Math.hypot(ap.x - pt.x, ap.y - pt.y) < 70;
        });
        if (nearActiveAnchor) continue;
        const txt = `${area.emoji} ${area.name}`;
        this.drawPill(sCtx, txt, pt.x, pt.y, pal.pillBg, pal.pillInk, area.accentColor, false);
        registerLabelBox(pt.x, pt.y, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', txt) * 0.5 + 8, 10);
      }
      const bazaarMarkerRendered = snap.activeLayers.has('events') || snap.activeLayers.has('shops');
      if (!bazaarMarkerRendered && snap.activeLayers.has('gardens') && zoom >= 13.6) {
        const bpt = project(FRIDAY_BAZAAR_ZONE.center.lon, FRIDAY_BAZAAR_ZONE.center.lat);
        if (inView(bpt.x, bpt.y)) {
          drawCartographicHaloLabel(sCtx, '🧺 Базар (Пт)', bpt.x, bpt.y + 18, snap.theme.isDark, false);
          registerLabelBox(bpt.x, bpt.y + 18, 42, 9);
        }
      }
      for (const route of getRoutesForActiveLayers(snap.season, snap.activeLayers)) {
        const mid = route.pts[Math.floor(route.pts.length / 2)];
        const pt = project(mid[0], mid[1]);
        if (inView(pt.x, pt.y)) {
          this.drawPill(sCtx, route.badgeText, pt.x, pt.y - 12, pal.pillBg, pal.pillInk, route.accentColor, false);
          registerLabelBox(pt.x, pt.y - 12, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', route.badgeText) * 0.5 + 8, 10);
        }
      }

      // 4. Shops with live open/closed dots + crisp collision-free labels
      const showAllShops = snap.activeLayers.has('shops');
      const shopCandidates = ALEX_SHOPS.map((shop) => {
        const matchedLayer = shop.linkedLayers.find((lid) => lid !== 'shops' && snap.activeLayers.has(lid as InfluenceLayerId));
        const highlightColor = matchedLayer
          ? (CITY_INFLUENCE_LAYERS.find((l) => l.id === matchedLayer)?.accentColor ?? null)
          : null;
        return { shop, matchedLayer, highlightColor };
      }).filter((entry) => showAllShops || Boolean(entry.matchedLayer));

      if (shopCandidates.length > 0) {
        const shopLayoutKey = `${camKey}|${layersKey}|${this.lastStatusRefresh}`;
        let raw: Array<{ shop: VillageShopDef; status: ShopOpenStatus; highlightColor: string | null; x: number; y: number; r: number }>;
        let fanned: Array<{ x: number; y: number }>;
        if (this.cachedShopLayout && this.cachedShopLayoutKey === shopLayoutKey) {
          raw = this.cachedShopLayout.raw;
          fanned = this.cachedShopLayout.fanned;
        } else {
          raw = shopCandidates.map(({ shop, highlightColor }) => {
            const pt = project(shop.lon, shop.lat);
            const status = this.cachedShopStatuses.get(shop.id) ?? evaluateShopStatus(shop, nowDate);
            return { shop, status, highlightColor, x: pt.x, y: pt.y, r: highlightColor ? 11.5 : 10.5 };
          }).filter((it) => inView(it.x, it.y));
          fanned = fanOutMarkers(raw, { w: width, h: height }, 4, 28, fanIters);
          this.cachedShopLayoutKey = shopLayoutKey;
          this.cachedShopLayout = { raw, fanned };
        }
        const placedLabels: Array<{ l: number; r: number; t: number; b: number }> = [];
        const order = raw
          .map((_, idx) => idx)
          .sort((a, b) => {
            const sa = raw[a];
            const sb = raw[b];
            const pa = (matchesSelected(`shop:${sa.shop.id}`) ? 4 : 0) + (sa.highlightColor ? 2 : 0);
            const pb = (matchesSelected(`shop:${sb.shop.id}`) ? 4 : 0) + (sb.highlightColor ? 2 : 0);
            return pb - pa;
          });

        for (const i of order) {
          const it = raw[i];
          const fp = fanned[i];
          const active = matchesSelected(`shop:${it.shop.id}`);
          if (it.shop.buildingId) renderedShopBuildingIds.add(it.shop.buildingId);
          if (active) activeRenderedAnchor = { x: fp.x, y: fp.y };
          const r = 10.5;
          registerLabelBox(fp.x, fp.y, r + 2, r + 2);
          if (Math.hypot(fp.x - it.x, fp.y - it.y) > 5) {
            sCtx.save();
            sCtx.strokeStyle = 'rgba(120, 113, 108, 0.45)';
            sCtx.lineWidth = 1;
            sCtx.beginPath();
            sCtx.moveTo(it.x, it.y);
            sCtx.lineTo(fp.x, fp.y);
            sCtx.stroke();
            sCtx.restore();
          }
          if (it.highlightColor || active) {
            const auraColor = it.highlightColor ?? it.status.dotColor;
            sCtx.save();
            sCtx.beginPath();
            sCtx.arc(fp.x, fp.y, r + 4, 0, Math.PI * 2);
            sCtx.fillStyle = `${auraColor}28`;
            sCtx.fill();
            sCtx.strokeStyle = auraColor;
            sCtx.lineWidth = active ? 1.8 : 1.2;
            sCtx.stroke();
            sCtx.restore();
          }
          this.drawCircle(sCtx, fp.x, fp.y, r, it.shop.icon, it.highlightColor ?? it.status.dotColor, pal.pillBg, active);
          sCtx.save();
          sCtx.beginPath();
          sCtx.arc(fp.x + r * 0.72, fp.y - r * 0.72, 3.6, 0, Math.PI * 2);
          sCtx.fillStyle = it.status.dotColor;
          sCtx.fill();
          sCtx.strokeStyle = pal.pillBg;
          sCtx.lineWidth = 1.4;
          sCtx.stroke();
          sCtx.restore();

          const label = it.shop.shortLabel;
          const labelFont = '700 10px system-ui, sans-serif';
          const halfW = measureCachedTextWidth(sCtx, labelFont, label) * 0.5 + 8;
          const ly = fp.y - r - 10;
          const box = { l: fp.x - halfW, r: fp.x + halfW, t: ly - 9, b: ly + 9 };
          const collides = placedLabels.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
          if (active || !collides) {
            placedLabels.push(box);
            occupiedLabelBoxes.push(box);
            this.drawPill(sCtx, label, fp.x, ly, pal.pillBg, pal.pillInk, it.highlightColor ?? it.status.dotColor, active || Boolean(it.highlightColor));
          }

          hits.push({
            x: fp.x, y: fp.y, r: r + 5,
            tip: { icon: it.shop.icon, title: it.shop.name, subtitle: it.status.detail },
            entity: { kind: 'shop', shop: it.shop, status: it.status },
          });
        }
      }

      // 4b. Dedicated Thematic Extra Spots
      for (const spot of getThematicSpotsForActiveLayers(snap.season, snap.activeLayers)) {
        const pt = project(spot.lon, spot.lat);
        if (!inView(pt.x, pt.y)) continue;
        const active = matchesSelected(`thematic:${spot.id}`);
        if (active) activeRenderedAnchor = { x: pt.x, y: pt.y };
        const r = 11;
        sCtx.save();
        sCtx.beginPath();
        sCtx.arc(pt.x, pt.y, r + 3.5, 0, Math.PI * 2);
        sCtx.fillStyle = `${spot.accentColor}26`;
        sCtx.fill();
        sCtx.restore();
        this.drawCircle(sCtx, pt.x, pt.y, r, spot.emoji, spot.accentColor, pal.pillBg, active);
        this.drawPill(sCtx, spot.shortLabel, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, spot.accentColor, active);
        registerLabelBox(pt.x, pt.y - r - 10, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', spot.shortLabel) * 0.5 + 8, 10);
        hits.push({
          x: pt.x, y: pt.y, r: r + 5,
          tip: { icon: spot.emoji, title: spot.title, subtitle: spot.hoursText },
          entity: { kind: 'thematic', spot },
        });
      }

      // 5. Seasonal Fishing Spots
      if (snap.activeLayers.has('fishing')) {
        const fishLayoutKey = `${camKey}|${snap.season}`;
        let raw: Array<{ spot: VillageFishingSpot; x: number; y: number; r: number }>;
        let fanned: Array<{ x: number; y: number }>;
        if (this.cachedFishLayout && this.cachedFishLayoutKey === fishLayoutKey) {
          raw = this.cachedFishLayout.raw;
          fanned = this.cachedFishLayout.fanned;
        } else {
          const spots = getFishingSpotsForSeason(snap.season);
          raw = spots.map((spot) => {
            const pt = project(spot.lon, spot.lat);
            return { spot, x: pt.x, y: pt.y, r: 11.5 };
          }).filter((it) => inView(it.x, it.y));
          fanned = fanOutMarkers(raw, { w: width, h: height }, 5, 30, fanIters);
          this.cachedFishLayoutKey = fishLayoutKey;
          this.cachedFishLayout = { raw, fanned };
        }
        const placedFishLabels: Array<{ l: number; r: number; t: number; b: number }> = [];
        const fishOrder = raw
          .map((_, idx) => idx)
          .sort((a, b) => Number(matchesSelected(`fishing:${raw[b].spot.id}`)) - Number(matchesSelected(`fishing:${raw[a].spot.id}`)));

        for (const i of fishOrder) {
          const it = raw[i];
          const fp = fanned[i];
          const active = matchesSelected(`fishing:${it.spot.id}`);
          if (active) activeRenderedAnchor = { x: fp.x, y: fp.y };
          const r = 11.5;
          this.drawCircle(sCtx, fp.x, fp.y, r, it.spot.emoji, it.spot.accentColor, pal.pillBg, active);
          if (active || zoom >= 13.5) {
            const pillText = it.spot.shortLabel;
            const halfW = measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', pillText) * 0.5 + 8;
            const ly = fp.y + r + 10;
            const box = { l: fp.x - halfW, r: fp.x + halfW, t: ly - 9, b: ly + 9 };
            const collides = placedFishLabels.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
            if (active || !collides) {
              placedFishLabels.push(box);
              occupiedLabelBoxes.push(box);
              this.drawPill(sCtx, pillText, fp.x, ly, pal.pillBg, pal.pillInk, it.spot.accentColor, active);
            }
          }
          hits.push({
            x: fp.x, y: fp.y, r: r + 5,
            tip: { icon: it.spot.emoji, title: it.spot.name, subtitle: it.spot.fish.slice(0, 4).join(', ') },
            entity: { kind: 'fishing', spot: it.spot },
          });
        }
      }

      // 6. Herbalist, Mushroomer & Forester Spots
      const foragingSpots: HerbSpotDef[] = [];
      if (snap.activeLayers.has('herbs')) foragingSpots.push(...getHerbsForSeason(snap.season));
      if (snap.activeLayers.has('forest-trails')) {
        foragingSpots.push(...getForestSpotsForSeason(snap.season));
      } else if (snap.activeLayers.has('mushrooms') && !snap.activeLayers.has('herbs')) {
        foragingSpots.push(...getMushroomSpotsForSeason(snap.season));
      }
      if (foragingSpots.length > 0) {
        for (const herb of foragingSpots) {
          const pt = project(herb.lon, herb.lat);
          if (!inView(pt.x, pt.y)) continue;
          const win = evaluateHarvestWindow(herb.months, snap.season);
          const active = matchesSelected(`herb:${herb.id}`);
          if (active) activeRenderedAnchor = { x: pt.x, y: pt.y };
          const r = 11;
          if (win.isOpenNow) {
            sCtx.save();
            sCtx.beginPath();
            sCtx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
            sCtx.fillStyle = `${herb.accentColor}26`;
            sCtx.fill();
            sCtx.restore();
          }
          this.drawCircle(sCtx, pt.x, pt.y, r, herb.emoji, win.isOpenNow ? herb.accentColor : '#94a3b8', pal.pillBg, active);
          if (active || zoom >= 13.0) {
            const openTag = herb.parentArchetypeId === 'forester' ? '🟢 Активно' : '🟢 Сбор';
            const pillText = win.isOpenNow
              ? `${herb.shortLabel} · ${openTag}`
              : `${herb.shortLabel} · ${herb.windowShort}`;
            this.drawPill(sCtx, pillText, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, win.isOpenNow ? herb.accentColor : '#64748b', active);
            registerLabelBox(pt.x, pt.y - r - 10, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', pillText) * 0.5 + 8, 10);
          }
          hits.push({
            x: pt.x, y: pt.y, r: r + 6,
            tip: { icon: herb.emoji, title: herb.name, subtitle: `${win.badge} · ${herb.harvestWindow}` },
            entity: { kind: 'herb', herb },
          });
        }
      }

      // 7. Seasonal & Recurring Weekly Event Objects
      if (snap.activeLayers.has('events')) {
        const evs = getEventsForSeason(snap.season);
        for (let i = 0; i < evs.length; i++) {
          const ev = evs[i];
          if (ev.id === 'event-weekly-friday-bazaar' && snap.activeLayers.has('shops')) continue;
          const pt = project(ev.lon, ev.lat);
          if (!inView(pt.x, pt.y)) continue;
          const active = matchesSelected(`event:${ev.id}`);
          if (active) activeRenderedAnchor = { x: pt.x, y: pt.y };
          const r = 12;
          sCtx.save();
          sCtx.beginPath();
          sCtx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
          sCtx.fillStyle = `${ev.accentColor}22`;
          sCtx.fill();
          sCtx.restore();
          this.drawCircle(sCtx, pt.x, pt.y, r, ev.emoji, ev.accentColor, pal.pillBg, active);
          const evLabel = ev.shortLabel ?? ev.title;
          this.drawPill(sCtx, evLabel, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, ev.accentColor, active);
          registerLabelBox(pt.x, pt.y, r + 2, r + 2);
          registerLabelBox(pt.x, pt.y - r - 10, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', evLabel) * 0.5 + 8, 10);
          hits.push({
            x: pt.x, y: pt.y, r: r + 6,
            tip: { icon: ev.emoji, title: ev.title, subtitle: ev.scheduleBadge },
            entity: { kind: 'event', event: ev },
          });
        }
      }

      // 7b. Buzuluk Beaches layer markers
      if (snap.activeLayers.has('beaches')) {
        for (const b of BUZULUK_BEACHES) {
          const pt = project(b.lon, b.lat);
          if (!inView(pt.x, pt.y)) continue;
          const active = matchesSelected(`beach:${b.id}`);
          if (active) activeRenderedAnchor = { x: pt.x, y: pt.y };
          const r = 11.5;
          sCtx.save();
          sCtx.beginPath();
          sCtx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
          sCtx.fillStyle = `${b.accentColor}26`;
          sCtx.fill();
          sCtx.restore();
          this.drawCircle(sCtx, pt.x, pt.y, r, b.emoji, b.accentColor, pal.pillBg, active);
          this.drawPill(sCtx, b.name, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, b.accentColor, active);
          registerLabelBox(pt.x, pt.y - r - 10, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', b.name) * 0.5 + 8, 10);
          hits.push({
            x: pt.x, y: pt.y, r: r + 5,
            tip: { icon: b.emoji, title: b.name, subtitle: b.waterHint },
            entity: { kind: 'beach', beach: b },
          });
        }
      }

      // 9. Collection Anchors
      if (snap.showArchetypes) {
        for (let i = 0; i < snap.archetypeStates.length; i++) {
          const st = snap.archetypeStates[i];
          const arch = st.archetype;
          const isSelectedArchetype = matchesSelected(`archetype:${arch.id}`);
          const active = isSelectedArchetype || snap.activeArchetypeId === arch.id;
          if (!st.visibleOnMap && !active) continue;
          if (arch.stealth && !active) continue;
          const pt = project(st.lon, st.lat);
          if (!inView(pt.x, pt.y)) continue;
          const excited = st.mood === 'hot' || st.mood === 'alert';
          const y = pt.y - 14;
          const r = 12;
          if (isSelectedArchetype) activeRenderedAnchor = { x: pt.x, y };
          if (active || excited) {
            sCtx.save();
            sCtx.beginPath();
            sCtx.arc(pt.x, y, r + 4.5, 0, Math.PI * 2);
            sCtx.fillStyle = st.mood === 'alert' ? 'rgba(239, 68, 68, 0.22)' : `${arch.accentColor}26`;
            sCtx.fill();
            sCtx.restore();
          }
          sCtx.save();
          sCtx.beginPath();
          sCtx.ellipse(pt.x, pt.y + 1, 7, 3, 0, 0, Math.PI * 2);
          sCtx.fillStyle = 'rgba(15, 23, 42, 0.26)';
          sCtx.fill();
          sCtx.restore();
          const border = st.mood === 'alert' ? '#ef4444' : arch.accentColor;
          this.drawCircle(sCtx, pt.x, y, r, arch.emoji, border, pal.pillBg, active);
          if (active || excited || zoom >= 13.8) {
            const pinName = arch.curatorName ?? arch.name;
            this.drawPill(sCtx, pinName, pt.x, y - r - 10, pal.pillBg, pal.pillInk, border, active);
            registerLabelBox(pt.x, y - r - 10, measureCachedTextWidth(sCtx, '700 10px system-ui, sans-serif', pinName) * 0.5 + 8, 10);
          }
          hits.push({
            x: pt.x, y, r: r + 6,
            tip: {
              icon: arch.emoji,
              title: `${arch.name} · ${st.statusBadge}`,
              subtitle: arch.curatorName ? `Ведёт ${arch.curatorName}: ${st.speech}` : st.speech,
            },
            entity: { kind: 'archetype', state: st },
          });
        }
      }

      // 10. Board/Demo Pins
      for (const pin of snap.pins) {
        const pt = project(pin.lon, pin.lat);
        if (!inView(pt.x, pt.y)) continue;
        const active = snap.activePinId === pin.id;
        const r = 11.5;
        this.drawCircle(sCtx, pt.x, pt.y - 16, r, pin.emoji, pin.color, pin.accentBg, active);
        hits.push({
          x: pt.x, y: pt.y - 16, r: r + 5,
          tip: { icon: pin.emoji, title: pin.placeLabel, subtitle: pin.title },
          pin,
        });
      }

      // 10b. Clean collision-culled cartographic halo labels for named buildings on zoom >= 15.0
      if (zoom >= 15.0) {
        const rightLimit = snap.detailCardAnchor ? snap.detailCardAnchor.left - 18 : width - 16;
        const placedBuildingBoxes: Array<{ l: number; r: number; t: number; b: number }> = [];
        const seenNames = new Set<string>();
        for (const b of NAMED_REAL_BUILDINGS) {
          if (renderedShopBuildingIds.has(b.id)) continue;
          if (snap.focusedBuildingIds !== null && !snap.focusedBuildingIds.has(b.id) && snap.activeEntityId !== b.id) {
            continue;
          }
          const raw = b.name?.trim();
          if (!raw) continue;
          const norm = raw.toLowerCase();
          if (seenNames.has(norm)) continue;
          const pt = project(b.cx, b.cy);
          if (pt.x < 16 || pt.x > rightLimit || pt.y < 16 || pt.y > height - 24) continue;
          const shortName = raw.length > 22 ? `${raw.slice(0, 21)}…` : raw;
          const halfW = measureCachedTextWidth(sCtx, '700 10.5px system-ui, sans-serif', shortName) * 0.5 + 8;
          const ly = pt.y - 12;
          const box = { l: pt.x - halfW, r: pt.x + halfW, t: ly - 9, b: ly + 9 };
          if (
            collidesOccupied(box) ||
            placedBuildingBoxes.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)
          ) {
            continue;
          }
          seenNames.add(norm);
          placedBuildingBoxes.push(box);
          drawCartographicHaloLabel(sCtx, shortName, pt.x, ly, snap.theme.isDark, false);
        }
      }

      this.staticHits = hits;
      this.staticSelectedAnchor = activeRenderedAnchor;
      this.staticCacheKey = staticKey;
    }

    // Fast GPU-accelerated single-blit of all cached static markers & labels (~0.1 ms!)
    if (useStaticCache && this.staticCanvas) {
      ctx.drawImage(this.staticCanvas, 0, 0, width, height);
    }

    // --- DYNAMIC 60 FPS PASS (only animated items: boat, traffic light, minibus, NPCs, leader line, particles) ---
    const dynHits: HitItem[] = [];
    let dynamicSelectedAnchor: { x: number; y: number } | null = null;

    const pierPt = project(42.1932, 50.2881);
    if (inView(pierPt.x, pierPt.y)) {
      drawWatercolorPierAndBoat(ctx, pierPt.x, pierPt.y, Math.max(0.9, (zoom - 11.5) * 0.55), now, isSnowy);
    }

    const tl = ALEX_LANDMARKS[0];
    if (tl && tl.id === 'traffic-light') {
      const pt = project(tl.lon, tl.lat);
      if (inView(pt.x, pt.y)) {
        const isLmSelected = matchesSelected(`landmark:${tl.id}`);
        const { hitR } = drawRealTrafficSignal(ctx, pt.x, pt.y, Math.max(1.0, (zoom - 11.8) * 0.65), now, isLmSelected);
        if (isLmSelected) dynamicSelectedAnchor = { x: pt.x, y: pt.y - 10 };
        dynHits.push({
          x: pt.x, y: pt.y - 10, r: hitR + 3,
          tip: { icon: tl.emoji, title: tl.title, subtitle: tl.subtitle },
          entity: { kind: 'landmark', landmark: tl },
        });
        if (zoom >= 14.8 || snap.showLandmarkLabels) {
          drawCartographicHaloLabel(ctx, '🚦 Светофор', pt.x, pt.y + 15, snap.theme.isDark, isLmSelected);
        }
      }
    }

    if (snap.activeLayers.has('minibus')) {
      const busHits = drawAnimatedMinibusForeground(
        ctx,
        project,
        now,
        snap.minibusReplayStartMs,
        snap.activeEntityId,
        null,
        pal.pillBg,
        (text, x, y, border, bold) => this.drawPill(ctx, text, x, y, pal.pillBg, pal.pillInk, border, bold),
      );
      for (const bh of busHits) {
        dynHits.push({
          x: bh.x,
          y: bh.y,
          r: bh.radius,
          tip: {
            icon: '🚐',
            title: `${bh.stop.name} (${bh.stop.routeNumber})`,
            subtitle: bh.state.statusText,
          },
          entity: { kind: 'minibus', stop: bh.stop },
        });
      }
    }

    let liveSelectedNpcPt: { x: number; y: number } | null = null;
    if (snap.showTraffic || snap.selectedCallout?.npcId) {
      const npcs = computeAmbientCityTraffic(now, snap.season, snap.weather);
      const showCompactOnly = zoom < 13.0;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const npc of npcs) {
        const active = matchesSelected(`npc:${npc.id}`) || snap.selectedCallout?.npcId === npc.id;
        if (!snap.showTraffic && !active) continue;
        if (showCompactOnly && !active && !FAR_ZOOM_NPC_IDS.has(npc.id)) continue;
        const pt = project(npc.lon, npc.lat);
        const y = pt.y - 8;
        if (active) liveSelectedNpcPt = { x: pt.x, y };
        if (!inView(pt.x, pt.y)) continue;
        const r = active ? 10.5 : 9;

        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 1, 5.5, 2.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = pal.pillBg;
        ctx.fill();
        ctx.strokeStyle = npc.accentColor;
        ctx.lineWidth = active ? 2.6 : 1.7;
        ctx.stroke();

        ctx.font = `${Math.round(r * 1.05)}px system-ui, sans-serif`;
        ctx.fillText(npc.emoji, pt.x, y + 0.5);

        if (active) {
          this.drawPill(ctx, npc.name, pt.x, y - r - 10, pal.pillBg, pal.pillInk, npc.accentColor, true);
        }
        dynHits.push({
          x: pt.x, y, r: r + 10,
          tip: { icon: npc.emoji, title: npc.name, subtitle: npc.statusLine },
          entity: { kind: 'npc', npc },
        });
      }
      ctx.restore();
    }

    if (snap.selectedCallout && snap.detailCardAnchor) {
      const anchorPt =
        liveSelectedNpcPt ??
        dynamicSelectedAnchor ??
        this.staticSelectedAnchor ??
        project(snap.selectedCallout.lon, snap.selectedCallout.lat);
      drawCalloutLeaderLine(
        ctx,
        anchorPt.x,
        anchorPt.y,
        snap.detailCardAnchor,
        width,
        height,
        snap.selectedCallout.color,
        now,
      );
    }

    this.dynamicHits = dynHits;

    if (snap.showWeatherFx) {
      const c = snap.weather.condition;
      if (snap.season === 'autumn' && c !== 'snow') {
        this.renderSeasonalParticles(ctx, width, height, now, 'autumn');
      } else if (snap.season === 'spring' && c === 'clear') {
        this.renderSeasonalParticles(ctx, width, height, now, 'spring');
      }
      if (c === 'drizzle' || c === 'rain' || c === 'snow' || c === 'storm') {
        this.weatherFx.render(ctx, width, height, now, snap.weather, snap.theme.isDark);
      }
    }
  }

  /** Hit-tests topmost rendered marker/NPC in screen coordinates relative to canvas (zero-allocation dual-pass). */
  hitTest(sx: number, sy: number): HitItem | null {
    for (let i = this.dynamicHits.length - 1; i >= 0; i--) {
      const h = this.dynamicHits[i];
      if (Math.hypot(h.x - sx, h.y - sy) <= h.r) {
        return h;
      }
    }
    for (let i = this.staticHits.length - 1; i >= 0; i--) {
      const h = this.staticHits[i];
      if (Math.hypot(h.x - sx, h.y - sy) <= h.r) {
        return h;
      }
    }
    return null;
  }

  private renderSeasonalParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
    kind: 'autumn' | 'spring',
  ): void {
    const dt = this.lastTick ? Math.min(0.05, (now - this.lastTick) / 1000) : 0.016;
    this.lastTick = now;
    const palette = kind === 'autumn' ? AUTUMN_LEAVES : SPRING_PETALS;

    ctx.save();
    for (let i = 0; i < this.leaves.length; i++) {
      const p = this.leaves[i];
      p.y += dt * p.speed;
      p.x += dt * (0.02 + Math.sin(now * 0.0014 + p.phase) * 0.016);
      if (p.y > 1.04) {
        p.y = -0.04;
        p.x = (i * 0.618 + now * 0.0001) % 1;
      }
      if (p.x > 1.04) p.x -= 1.08;
      ctx.save();
      ctx.translate(p.x * width, p.y * height);
      ctx.rotate(now * 0.002 + p.phase);
      ctx.fillStyle = palette[i % palette.length];
      ctx.globalAlpha = kind === 'autumn' ? 0.72 : 0.62;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    emoji: string,
    border: string,
    bg: string,
    active: boolean,
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = active ? 2.8 : 2;
    ctx.stroke();
    ctx.font = `${Math.round(r * 1.05)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, x, y + 0.5);
    ctx.restore();
  }

  private drawPill(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    bg: string,
    ink: string,
    border: string,
    bold: boolean,
  ): void {
    ctx.save();
    const label = text.length > 22 ? `${text.slice(0, 21)}…` : text;
    // Constant font weight keeps pill width stable when selecting/hovering markers
    const font = '700 10px system-ui, sans-serif';
    const w = measureCachedTextWidth(ctx, font, label) + 13;
    ctx.font = font;
    const h = 18;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, 9);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = bold ? 1.6 : 0.9;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }
}
