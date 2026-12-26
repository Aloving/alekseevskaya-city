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
  CITY_INFLUENCE_LAYERS,
  FRIDAY_BAZAAR_ZONE,
  InfluenceLayerId,
  evaluateHarvestWindow,
  getEventsForSeason,
  getHerbsForSeason,
  getInfluenceAreasForSeason,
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
  readonly selectedCallout: CalloutTarget | null;
  readonly detailCardAnchor: CalloutCardAnchor | null;
  readonly minibusReplayStartMs: number | null;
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
  private hitList: HitItem[] = [];
  private lastTick = 0;
  private lastStatusRefresh = 0;
  private cachedShopStatuses = new Map<string, ShopOpenStatus>();
  private cachedPalKey = '';
  private cachedPal: ReturnType<typeof getWatercolorVillagePalette> | null = null;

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
    if (now - this.lastStatusRefresh > 15000 || this.cachedShopStatuses.size === 0) {
      this.lastStatusRefresh = now;
      const nowDate = new Date();
      this.cachedShopStatuses.clear();
      for (const s of ALEX_SHOPS) {
        this.cachedShopStatuses.set(s.id, evaluateShopStatus(s, nowDate));
      }
    }

    const zoom = map.getZoom();
    const fanIters = 14;
    const isSnowy = snap.season === 'winter' || snap.weather.condition === 'snow';
    const palKey = `${snap.theme.id}:${isSnowy}`;
    if (this.cachedPalKey !== palKey || !this.cachedPal) {
      this.cachedPalKey = palKey;
      this.cachedPal = getWatercolorVillagePalette(snap.theme, isSnowy);
    }
    const pal = this.cachedPal;
    const hits: HitItem[] = [];
    const project = (lon: number, lat: number): { x: number; y: number } => {
      const p = map.project([lon, lat]);
      return { x: p.x, y: p.y };
    };
    const inView = (x: number, y: number, pad = 42): boolean =>
      x >= -pad && x <= width + pad && y >= -pad && y <= height + pad;

    // 1. Cozy 2.5D storytelling landmarks: animated traffic light, Tsaplino pier & boat, and Алексеевская СОШ architectural crown
    const pierPt = project(42.1932, 50.2881);
    if (inView(pierPt.x, pierPt.y)) {
      drawWatercolorPierAndBoat(ctx, pierPt.x, pierPt.y, Math.max(0.9, (zoom - 11.5) * 0.55), now, isSnowy);
    }

    const schoolPt = project(SCHOOL_LANDMARK_ANCHOR.pedimentLon, SCHOOL_LANDMARK_ANCHOR.pedimentLat);
    if (zoom >= 13.4 && inView(schoolPt.x, schoolPt.y)) {
      const schoolScale = Math.max(0.75, Math.min(1.4, (zoom - 12.6) * 0.45));
      const schoolBuilding = ALEX_BUILDING_BY_ID.get(SCHOOL_BUILDING_ID);
      const isSchoolSelected = snap.activeEntityId === SCHOOL_BUILDING_ID;
      drawSchoolArchitecturalAccent(ctx, schoolPt.x, schoolPt.y - 16 * schoolScale, schoolScale, now, snap.theme.isDark, isSchoolSelected);
      if (zoom >= 14.0) {
        drawCartographicHaloLabel(ctx, '🏫 Алексеевская СОШ', schoolPt.x, schoolPt.y + 14, snap.theme.isDark, isSchoolSelected);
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
      if (lm.id !== 'traffic-light' && !snap.showLandmarkLabels) continue;
      const pt = project(lm.lon, lm.lat);
      if (!inView(pt.x, pt.y)) continue;
      if (lm.id === 'traffic-light') {
        const { hitR } = drawRealTrafficSignal(ctx, pt.x, pt.y, Math.max(1.0, (zoom - 11.8) * 0.65), now, snap.activeEntityId === lm.id);
        hits.push({
          x: pt.x, y: pt.y - 10, r: hitR + 3,
          tip: { icon: lm.emoji, title: lm.title, subtitle: lm.subtitle },
          entity: { kind: 'landmark', landmark: lm },
        });
        if (zoom >= 14.8 || snap.showLandmarkLabels) {
          drawCartographicHaloLabel(ctx, '🚦 Светофор', pt.x, pt.y + 15, snap.theme.isDark, snap.activeEntityId === lm.id);
        }
      } else {
        this.drawCircle(ctx, pt.x, pt.y, 10, lm.emoji, lm.accentColor, pal.pillBg, false);
        this.drawPill(ctx, lm.title, pt.x, pt.y + 18, pal.pillBg, pal.pillInk, lm.accentColor, false);
        hits.push({
          x: pt.x, y: pt.y, r: 14,
          tip: { icon: lm.emoji, title: lm.title, subtitle: lm.subtitle },
          entity: { kind: 'landmark', landmark: lm },
        });
      }
    }

    // 2. Influence area & route distance pills (running + tech-repair + Friday bazaar highlight)
    for (const area of getInfluenceAreasForSeason(snap.season)) {
      if (!snap.activeLayers.has(area.layer)) continue;
      const pt = project(area.center.lon, area.center.lat);
      if (inView(pt.x, pt.y)) {
        this.drawPill(ctx, `${area.emoji} ${area.name}`, pt.x, pt.y, pal.pillBg, pal.pillInk, area.accentColor, false);
      }
    }
    if ((snap.activeLayers.has('events') || snap.activeLayers.has('shops')) && zoom >= 13.6) {
      const bpt = project(FRIDAY_BAZAAR_ZONE.center.lon, FRIDAY_BAZAAR_ZONE.center.lat);
      if (inView(bpt.x, bpt.y)) {
        drawCartographicHaloLabel(ctx, '🧺 Базар (Пт)', bpt.x, bpt.y + 18, snap.theme.isDark, false);
      }
    }
    for (const route of getRoutesForActiveLayers(snap.season, snap.activeLayers)) {
      const mid = route.pts[Math.floor(route.pts.length / 2)];
      const pt = project(mid[0], mid[1]);
      if (inView(pt.x, pt.y)) {
        this.drawPill(ctx, route.badgeText, pt.x, pt.y - 12, pal.pillBg, pal.pillInk, route.accentColor, false);
      }
    }

    // 4. Shops with live open/closed dots + crisp collision-free labels + theme-linked highlights
    const showAllShops = snap.activeLayers.has('shops');
    const shopCandidates = ALEX_SHOPS.map((shop) => {
      const matchedLayer = shop.linkedLayers.find((lid) => lid !== 'shops' && snap.activeLayers.has(lid as InfluenceLayerId));
      const highlightColor = matchedLayer
        ? (CITY_INFLUENCE_LAYERS.find((l) => l.id === matchedLayer)?.accentColor ?? null)
        : null;
      return { shop, matchedLayer, highlightColor };
    }).filter((entry) => showAllShops || Boolean(entry.matchedLayer));

    if (shopCandidates.length > 0) {
      const raw = shopCandidates.map(({ shop, highlightColor }) => {
        const pt = project(shop.lon, shop.lat);
        const status = this.cachedShopStatuses.get(shop.id) ?? evaluateShopStatus(shop);
        return { shop, status, highlightColor, x: pt.x, y: pt.y, r: highlightColor ? 11.5 : 10.5 };
      }).filter((it) => inView(it.x, it.y));
      const fanned = fanOutMarkers(raw, { w: width, h: height }, 4, 28, fanIters);
      const placedLabels: Array<{ l: number; r: number; t: number; b: number }> = [];
      const order = raw
        .map((_, idx) => idx)
        .sort((a, b) => {
          const sa = raw[a];
          const sb = raw[b];
          const pa = (snap.activeEntityId === sa.shop.id ? 4 : 0) + (sa.highlightColor ? 2 : 0);
          const pb = (snap.activeEntityId === sb.shop.id ? 4 : 0) + (sb.highlightColor ? 2 : 0);
          return pb - pa;
        });

      for (const i of order) {
        const it = raw[i];
        const fp = fanned[i];
        const active = snap.activeEntityId === it.shop.id;
        const r = 10.5;
        if (Math.hypot(fp.x - it.x, fp.y - it.y) > 5) {
          ctx.save();
          ctx.strokeStyle = 'rgba(120, 113, 108, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(it.x, it.y);
          ctx.lineTo(fp.x, fp.y);
          ctx.stroke();
          ctx.restore();
        }
        if (it.highlightColor || active) {
          const auraColor = it.highlightColor ?? it.status.dotColor;
          ctx.save();
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, r + 4, 0, Math.PI * 2);
          ctx.fillStyle = `${auraColor}28`;
          ctx.fill();
          ctx.strokeStyle = auraColor;
          ctx.lineWidth = active ? 1.8 : 1.2;
          ctx.stroke();
          ctx.restore();
        }
        this.drawCircle(ctx, fp.x, fp.y, r, it.shop.icon, it.highlightColor ?? it.status.dotColor, pal.pillBg, active);
        ctx.save();
        ctx.beginPath();
        ctx.arc(fp.x + r * 0.72, fp.y - r * 0.72, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = it.status.dotColor;
        ctx.fill();
        ctx.strokeStyle = pal.pillBg;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();

        const label = it.shop.shortLabel;
        const labelFont = '700 10px system-ui, sans-serif';
        const halfW = measureCachedTextWidth(ctx, labelFont, label) * 0.5 + 8;
        const ly = fp.y - r - 10;
        const box = { l: fp.x - halfW, r: fp.x + halfW, t: ly - 9, b: ly + 9 };
        const collides = placedLabels.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
        if (active || !collides) {
          placedLabels.push(box);
          this.drawPill(ctx, label, fp.x, ly, pal.pillBg, pal.pillInk, it.highlightColor ?? it.status.dotColor, active || Boolean(it.highlightColor));
        }

        hits.push({
          x: fp.x, y: fp.y, r: r + 5,
          tip: { icon: it.shop.icon, title: it.shop.name, subtitle: it.status.detail },
          entity: { kind: 'shop', shop: it.shop, status: it.status },
        });
      }
    }

    // 4b. Dedicated Thematic Extra Spots (Computers & Repair / Sport)
    for (const spot of getThematicSpotsForActiveLayers(snap.season, snap.activeLayers)) {
      const pt = project(spot.lon, spot.lat);
      if (!inView(pt.x, pt.y)) continue;
      const active = snap.activeEntityId === spot.id;
      const r = 11;
      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = `${spot.accentColor}26`;
      ctx.fill();
      ctx.restore();
      this.drawCircle(ctx, pt.x, pt.y, r, spot.emoji, spot.accentColor, pal.pillBg, active);
      this.drawPill(ctx, spot.shortLabel, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, spot.accentColor, active);
      hits.push({
        x: pt.x, y: pt.y, r: r + 5,
        tip: { icon: spot.emoji, title: spot.title, subtitle: spot.hoursText },
        entity: { kind: 'thematic', spot },
      });
    }

    // 5. Seasonal Fishing Spots (7 summer / 4 winter) — steady radius + compact shortLabel + collision culling
    if (snap.activeLayers.has('fishing')) {
      const spots = getFishingSpotsForSeason(snap.season);
      const raw = spots.map((spot) => {
        const pt = project(spot.lon, spot.lat);
        return { spot, x: pt.x, y: pt.y, r: 11.5 };
      }).filter((it) => inView(it.x, it.y));
      const fanned = fanOutMarkers(raw, { w: width, h: height }, 5, 30, fanIters);
      const placedFishLabels: Array<{ l: number; r: number; t: number; b: number }> = [];
      const fishOrder = raw
        .map((_, idx) => idx)
        .sort((a, b) => Number(snap.activeEntityId === raw[b].spot.id) - Number(snap.activeEntityId === raw[a].spot.id));

      for (const i of fishOrder) {
        const it = raw[i];
        const fp = fanned[i];
        const active = snap.activeEntityId === it.spot.id;
        const r = 11.5;
        this.drawCircle(ctx, fp.x, fp.y, r, it.spot.emoji, it.spot.accentColor, pal.pillBg, active);
        if (active || zoom >= 13.5) {
          const pillText = it.spot.shortLabel;
          const halfW = measureCachedTextWidth(ctx, '700 10px system-ui, sans-serif', pillText) * 0.5 + 8;
          const ly = fp.y + r + 10;
          const box = { l: fp.x - halfW, r: fp.x + halfW, t: ly - 9, b: ly + 9 };
          const collides = placedFishLabels.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
          if (active || !collides) {
            placedFishLabels.push(box);
            this.drawPill(ctx, pillText, fp.x, ly, pal.pillBg, pal.pillInk, it.spot.accentColor, active);
          }
        }
        hits.push({
          x: fp.x, y: fp.y, r: r + 5,
          tip: { icon: it.spot.emoji, title: it.spot.name, subtitle: it.spot.fish.slice(0, 4).join(', ') },
          entity: { kind: 'fishing', spot: it.spot },
        });
      }
    }

    // 6. Herb Spots with live harvest windows (steady non-expanding markers)
    if (snap.activeLayers.has('herbs')) {
      for (const herb of getHerbsForSeason(snap.season)) {
        const pt = project(herb.lon, herb.lat);
        if (!inView(pt.x, pt.y)) continue;
        const win = evaluateHarvestWindow(herb.months, snap.season);
        const active = snap.activeEntityId === herb.id;
        const r = 11;
        if (win.isOpenNow) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
          ctx.fillStyle = `${herb.accentColor}26`;
          ctx.fill();
          ctx.restore();
        }
        this.drawCircle(ctx, pt.x, pt.y, r, herb.emoji, win.isOpenNow ? herb.accentColor : '#94a3b8', pal.pillBg, active);
        if (active || zoom >= 13.0) {
          const pillText = win.isOpenNow
            ? `${herb.shortLabel} · 🟢 Сбор`
            : `${herb.shortLabel} · ${herb.windowShort}`;
          this.drawPill(ctx, pillText, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, win.isOpenNow ? herb.accentColor : '#64748b', active);
        }
        hits.push({
          x: pt.x, y: pt.y, r: r + 5,
          tip: { icon: herb.emoji, title: herb.name, subtitle: `${win.badge} · ${herb.harvestWindow}` },
          entity: { kind: 'herb', herb },
        });
      }
    }

    // 6b. Minibus stop (05:45) + animated 06:00 departure to Lukoil & exit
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
        hits.push({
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

    // 7. Seasonal & Recurring Weekly Event Objects (Friday Bazaar, Santa, Tree, Rink, Beaches, Fairs)
    if (snap.activeLayers.has('events')) {
      const evs = getEventsForSeason(snap.season);
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        const pt = project(ev.lon, ev.lat);
        if (!inView(pt.x, pt.y)) continue;
        const active = snap.activeEntityId === ev.id;
        const r = 12;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
        ctx.fillStyle = `${ev.accentColor}22`;
        ctx.fill();
        ctx.restore();
        this.drawCircle(ctx, pt.x, pt.y, r, ev.emoji, ev.accentColor, pal.pillBg, active);
        this.drawPill(ctx, ev.shortLabel ?? ev.title, pt.x, pt.y - r - 10, pal.pillBg, pal.pillInk, ev.accentColor, active);
        hits.push({
          x: pt.x, y: pt.y, r: r + 6,
          tip: { icon: ev.emoji, title: ev.title, subtitle: ev.scheduleBadge },
          entity: { kind: 'event', event: ev },
        });
      }
    }

    // 8. Live Moving City NPCs (clickable, steady marker radius)
    if (snap.showTraffic) {
      const npcs = computeAmbientCityTraffic(now, snap.season, snap.weather);
      for (const npc of npcs) {
        const pt = project(npc.lon, npc.lat);
        if (!inView(pt.x, pt.y)) continue;
        const active = snap.activeEntityId === npc.id;
        const bob = Math.abs(Math.sin(now * 0.0085 + pt.x * 0.04)) * 2.5;
        const y = pt.y - 9 - bob;
        const r = 10;

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 1, 6.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.fill();
        ctx.restore();

        this.drawCircle(ctx, pt.x, y, r, npc.emoji, npc.accentColor, pal.pillBg, active);
        if (active) {
          this.drawPill(ctx, npc.name, pt.x, pt.y - 9 - r - 10, pal.pillBg, pal.pillInk, npc.accentColor, true);
        }
        hits.push({
          x: pt.x, y, r: r + 6,
          tip: { icon: npc.emoji, title: npc.name, subtitle: npc.statusLine },
          entity: { kind: 'npc', npc },
        });
      }
    }

    // 9. Collection Anchors (steady radius, zero pulsing expansion)
    if (snap.showArchetypes) {
      for (let i = 0; i < snap.archetypeStates.length; i++) {
        const st = snap.archetypeStates[i];
        const arch = st.archetype;
        const active = snap.activeArchetypeId === arch.id;
        if (!st.visibleOnMap && !active) continue;
        if (arch.stealth && !active) continue;
        const pt = project(st.lon, st.lat);
        if (!inView(pt.x, pt.y)) continue;

        const excited = st.mood === 'hot' || st.mood === 'alert';
        const y = pt.y - 14;
        const r = 12;

        if (active || excited) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, y, r + 4.5, 0, Math.PI * 2);
          ctx.fillStyle = st.mood === 'alert' ? 'rgba(239, 68, 68, 0.22)' : `${arch.accentColor}26`;
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 1, 7, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
        ctx.fill();
        ctx.restore();

        const border = st.mood === 'alert' ? '#ef4444' : arch.accentColor;
        this.drawCircle(ctx, pt.x, y, r, arch.emoji, border, pal.pillBg, active);
        if (active || excited || zoom >= 13.8) {
          const pinName = arch.curatorName ?? arch.name;
          this.drawPill(ctx, pinName, pt.x, y - r - 10, pal.pillBg, pal.pillInk, border, active);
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
      this.drawCircle(ctx, pt.x, pt.y - 16, r, pin.emoji, pin.color, pin.accentBg, active);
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
        const raw = b.name?.trim();
        if (!raw) continue;
        const norm = raw.toLowerCase();
        if (seenNames.has(norm)) continue;
        const pt = project(b.cx, b.cy);
        if (pt.x < 16 || pt.x > rightLimit || pt.y < 16 || pt.y > height - 24) continue;
        const shortName = raw.length > 22 ? `${raw.slice(0, 21)}…` : raw;
        const halfW = measureCachedTextWidth(ctx, '700 10.5px system-ui, sans-serif', shortName) * 0.5 + 8;
        const ly = pt.y - 12;
        const box = { l: pt.x - halfW, r: pt.x + halfW, t: ly - 9, b: ly + 9 };
        if (placedBuildingBoxes.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) {
          continue;
        }
        seenNames.add(norm);
        placedBuildingBoxes.push(box);
        drawCartographicHaloLabel(ctx, shortName, pt.x, ly, snap.theme.isDark, false);
      }
    }

    // 10c. Variant A Atlas Callout leader line from selected entity to fixed right detail card
    if (snap.selectedCallout && snap.detailCardAnchor) {
      const anchorPt = project(snap.selectedCallout.lon, snap.selectedCallout.lat);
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

    this.hitList = hits;

    // 11. Seasonal particles & falling precipitation FX (clouds/fog/sun are GPU-composited in CSS for 0% CPU cost)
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

  /** Hit-tests topmost rendered marker/NPC in screen coordinates relative to canvas. */
  hitTest(sx: number, sy: number): HitItem | null {
    for (let i = this.hitList.length - 1; i >= 0; i--) {
      const h = this.hitList[i];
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
