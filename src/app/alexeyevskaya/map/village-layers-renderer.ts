import { WatercolorVillagePalette } from '@lemon/globus-core';
import {
  ALEX_SHOPS,
  ShopOpenStatus,
  VillageShopDef,
  evaluateShopStatus,
} from '../data/shops-catalog';
import { VillageFishingSpot, getFishingSpotsForSeason } from '../data/fishing-spots';
import {
  CITY_INFLUENCE_LAYERS,
  ELECTRICIAN_POWER_LINES,
  ELECTRICIAN_POWER_NODES,
  HerbSpotDef,
  InfluenceLayerId,
  PowerNodeDef,
  SeasonalEventDef,
  ThematicSpotDef,
  evaluateHarvestWindow,
  getEventsForSeason,
  getHerbsForSeason,
  getInfluenceAreasForSeason,
  getRoutesForActiveLayers,
  getThematicSpotsForActiveLayers,
} from '../data/archetypes-layers';
import { SeasonId } from '../data/village-seasons';
import { AmbientNpcPosition, computeAmbientCityTraffic } from '../data/village-traffic';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';
import { fanOutMarkers } from './map-fan-out';
import {
  ProjectedMinibusHit,
  drawAnimatedMinibusForeground,
  drawMinibusRouteCorridor,
} from './minibus-canvas-draw';
import { measureCachedTextWidth } from './text-measure-cache';
import type { VillageProjector } from './village-renderer';

export interface ProjectedAmbientNpc {
  readonly npc: AmbientNpcPosition;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedShop {
  readonly shop: VillageShopDef;
  readonly status: ShopOpenStatus;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedFishingSpot {
  readonly spot: VillageFishingSpot;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedHerbSpot {
  readonly herb: HerbSpotDef;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedSeasonalEvent {
  readonly event: SeasonalEventDef;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedPowerNode {
  readonly node: PowerNodeDef;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectedThematicSpot {
  readonly spot: ThematicSpotDef;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface LayersRenderInput {
  readonly width: number;
  readonly height: number;
  readonly now: number;
  readonly nowDate: Date;
  readonly season: SeasonId;
  readonly weather: VillageWeatherSnapshot;
  readonly activeLayers: ReadonlySet<InfluenceLayerId>;
  readonly showTraffic: boolean;
  readonly activeEntityId: string | null;
  readonly hoveredEntityId: string | null;
  readonly minibusReplayStartMs?: number | null;
  readonly isZooming?: boolean;
}

export interface LayersRenderResult {
  readonly npcs: ProjectedAmbientNpc[];
  readonly shops: ProjectedShop[];
  readonly thematicSpots: ProjectedThematicSpot[];
  readonly fishingSpots: ProjectedFishingSpot[];
  readonly herbSpots: ProjectedHerbSpot[];
  readonly minibusHits: ProjectedMinibusHit[];
  readonly events: ProjectedSeasonalEvent[];
  readonly powerNodes: ProjectedPowerNode[];
}

export type ProjectFn = (proj: VillageProjector, lon: number, lat: number) => { x: number; y: number };
export type PillFn = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  pal: WatercolorVillagePalette,
  border: string,
  bold: boolean,
) => void;

interface LeafParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
  color: string;
}

const AUTUMN_LEAF_COLORS = ['#d97706', '#ea580c', '#ca8a04', '#b45309', '#f59e0b'] as const;
const SPRING_BLOSSOM_COLORS = ['#fbcfe8', '#fce7f3', '#ffffff', '#f9a8d4'] as const;

/** Renders seasonal influence areas, power lines, running tracks, shops, fishing, herbs, events & live NPCs. */
export class VillageLayersRenderer {
  private readonly leaves: LeafParticle[] = [];
  private lastTick = 0;
  private lastStatusRefresh = 0;
  private readonly cachedShopStatuses = new Map<string, ShopOpenStatus>();

  constructor() {
    for (let i = 0; i < 48; i++) {
      this.leaves.push({
        x: (i * 0.6180339) % 1,
        y: (i * 0.381966) % 1,
        speed: 0.04 + (i % 7) * 0.012,
        size: 3 + (i % 4) * 1.1,
        phase: i * 1.37,
        color: AUTUMN_LEAF_COLORS[i % AUTUMN_LEAF_COLORS.length],
      });
    }
  }

  /** Draws ground-level influence polygons & routes underneath buildings/markers. */
  renderGroundLayers(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    input: LayersRenderInput,
    pal: WatercolorVillagePalette,
    project: ProjectFn,
    drawPill: PillFn,
  ): void {
    const { activeLayers, season, now } = input;

    // 1. Mushroom / Garden / Farm influence zones
    const areas = getInfluenceAreasForSeason(season);
    ctx.save();
    for (const area of areas) {
      if (!activeLayers.has(area.layer)) continue;
      ctx.beginPath();
      for (let i = 0; i < area.ring.length; i++) {
        const pt = project(proj, area.ring[i][0], area.ring[i][1]);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = `${area.accentColor}24`;
      ctx.fill();
      ctx.strokeStyle = `${area.accentColor}bb`;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();

      const c = project(proj, area.center.lon, area.center.lat);
      drawPill(ctx, `${area.emoji} ${area.name}`, c.x, c.y, pal, area.accentColor, false);
    }
    ctx.restore();

    // 1b. Minibus exit corridor (Поликлиника → АЗС «Лукойл» → выезд)
    if (activeLayers.has('minibus')) {
      drawMinibusRouteCorridor(ctx, (lon, lat) => project(proj, lon, lat), now);
    }

    // 2. Electrician power-grid lines
    if (activeLayers.has('power-grid')) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const storm = input.weather.condition === 'storm' || input.weather.windSpeedKmh >= 22;
      for (const line of ELECTRICIAN_POWER_LINES) {
        ctx.beginPath();
        for (let i = 0; i < line.pts.length; i++) {
          const pt = project(proj, line.pts[i][0], line.pts[i][1]);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = storm ? 'rgba(239, 68, 68, 0.32)' : 'rgba(234, 179, 8, 0.28)';
        ctx.lineWidth = line.voltageKv >= 10 ? 7 : 5;
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.strokeStyle = storm ? '#f59e0b' : '#eab308';
        ctx.lineWidth = line.voltageKv >= 10 ? 2.6 : 1.9;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -(now * (storm ? 0.04 : 0.018));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Thematic routes (Runner jogging tracks + Tech & Repair center route)
    const activeRoutes = getRoutesForActiveLayers(season, activeLayers);
    if (activeRoutes.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const route of activeRoutes) {
        ctx.beginPath();
        for (let i = 0; i < route.pts.length; i++) {
          const pt = project(proj, route.pts[i][0], route.pts[i][1]);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = `${route.accentColor}30`;
        ctx.lineWidth = 8;
        ctx.setLineDash([]);
        ctx.stroke();

        ctx.strokeStyle = route.accentColor;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -(now * 0.02);
        ctx.stroke();

        const mid = route.pts[Math.floor(route.pts.length / 2)];
        const mp = project(proj, mid[0], mid[1]);
        drawPill(ctx, route.badgeText, mp.x, mp.y - 12, pal, route.accentColor, false);
      }
      ctx.restore();
    }
  }

  /** Draws interactive point markers for shops, fishing, herbs, power nodes, seasonal events & ambient NPCs. */
  renderForegroundLayers(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    input: LayersRenderInput,
    pal: WatercolorVillagePalette,
    project: ProjectFn,
    drawPill: PillFn,
  ): LayersRenderResult {
    const { activeLayers, season, now, nowDate, width, height } = input;
    const fanIters = input.isZooming ? 6 : 18;
    if (now - this.lastStatusRefresh > 15000 || this.cachedShopStatuses.size === 0) {
      this.lastStatusRefresh = now;
      this.cachedShopStatuses.clear();
      for (const s of ALEX_SHOPS) {
        this.cachedShopStatuses.set(s.id, evaluateShopStatus(s, nowDate));
      }
    }
    const npcs: ProjectedAmbientNpc[] = [];
    const shops: ProjectedShop[] = [];
    const thematicSpots: ProjectedThematicSpot[] = [];
    const fishingSpots: ProjectedFishingSpot[] = [];
    const herbSpots: ProjectedHerbSpot[] = [];
    let minibusHits: ProjectedMinibusHit[] = [];
    const events: ProjectedSeasonalEvent[] = [];
    const powerNodes: ProjectedPowerNode[] = [];

    // 1. Live ambient NPC traffic along real OSM streets (clickable!)
    if (input.showTraffic) {
      const liveNpcs = computeAmbientCityTraffic(now, season, input.weather);
      ctx.save();
      for (const npc of liveNpcs) {
        const pt = project(proj, npc.lon, npc.lat);
        if (pt.x < -30 || pt.x > width + 30 || pt.y < -30 || pt.y > height + 30) continue;
        const active = input.activeEntityId === npc.id || input.hoveredEntityId === npc.id;
        const bob = Math.abs(Math.sin(now * 0.008 + pt.x * 0.05)) * 2.2;
        const y = pt.y - 8 - bob;
        const r = active ? 12.5 : 9.5;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 1, 5.5, 2.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.24)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pt.x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = pal.pillBg;
        ctx.fill();
        ctx.strokeStyle = npc.accentColor;
        ctx.lineWidth = active ? 2.4 : 1.7;
        ctx.stroke();

        ctx.font = '10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(npc.emoji, pt.x, y + 0.5);
        if (active) {
          drawPill(ctx, npc.name, pt.x, pt.y - 8 - r - 10, pal, npc.accentColor, true);
        }
        npcs.push({ npc, x: pt.x, y, radius: r + 6 });
      }
      ctx.restore();
    }

    // 2. Power substations (when power-grid is active)
    if (activeLayers.has('power-grid')) {
      for (const node of ELECTRICIAN_POWER_NODES) {
        const pt = project(proj, node.lon, node.lat);
        const active = input.activeEntityId === node.id || input.hoveredEntityId === node.id;
        const r = active ? 13 : 10.5;
        this.drawCircleMarker(ctx, pt.x, pt.y, r, '⚡', '#eab308', pal.pillBg, active);
        powerNodes.push({ node, x: pt.x, y: pt.y, radius: r + 4 });
        if (active || proj.zoom >= 1.5) {
          drawPill(ctx, node.name, pt.x, pt.y - r - 9, pal, '#eab308', active);
        }
      }
    }

    // 3. Shops & opening-hours badges (shown when 'shops' is ON, OR when linked to an active thematic layer!)
    const showAllShops = activeLayers.has('shops');
    const shopCandidates = ALEX_SHOPS.map((shop) => {
      const matchedLayer = shop.linkedLayers.find((lid) => lid !== 'shops' && activeLayers.has(lid as InfluenceLayerId));
      const highlightColor = matchedLayer
        ? (CITY_INFLUENCE_LAYERS.find((l) => l.id === matchedLayer)?.accentColor ?? null)
        : null;
      return { shop, matchedLayer, highlightColor };
    }).filter((entry) => showAllShops || Boolean(entry.matchedLayer));

    if (shopCandidates.length > 0) {
      const rawShops = shopCandidates.map(({ shop, highlightColor }) => {
        const pt = project(proj, shop.lon, shop.lat);
        const status = this.cachedShopStatuses.get(shop.id) ?? evaluateShopStatus(shop, nowDate);
        return { shop, status, highlightColor, x: pt.x, y: pt.y, r: highlightColor ? 11.5 : 10.5 };
      });
      const fanned = fanOutMarkers(rawShops, { w: width, h: height }, 4, 34, fanIters);
      const placedLabels: Array<{ l: number; r: number; t: number; b: number }> = [];

      // Prioritize active/selected and theme-linked shops first for crisp collision-free labels
      const order = rawShops
        .map((_, idx) => idx)
        .sort((a, b) => {
          const sa = rawShops[a];
          const sb = rawShops[b];
          const pa = (input.activeEntityId === sa.shop.id || input.hoveredEntityId === sa.shop.id ? 4 : 0) + (sa.highlightColor ? 2 : 0);
          const pb = (input.activeEntityId === sb.shop.id || input.hoveredEntityId === sb.shop.id ? 4 : 0) + (sb.highlightColor ? 2 : 0);
          return pb - pa;
        });

      for (const i of order) {
        const item = rawShops[i];
        const fp = fanned[i];
        const active = input.activeEntityId === item.shop.id || input.hoveredEntityId === item.shop.id;
        const r = active ? 13.5 : item.highlightColor ? 11.5 : 10;

        if (Math.hypot(fp.x - item.x, fp.y - item.y) > 6) {
          ctx.save();
          ctx.strokeStyle = 'rgba(120, 113, 108, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(item.x, item.y);
          ctx.lineTo(fp.x, fp.y);
          ctx.stroke();
          ctx.restore();
        }

        // Theme-linked aura when an archetype/layer includes this shared village shop
        if (item.highlightColor) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, r + 5, 0, Math.PI * 2);
          ctx.fillStyle = `${item.highlightColor}2e`;
          ctx.fill();
          ctx.strokeStyle = item.highlightColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }

        this.drawCircleMarker(ctx, fp.x, fp.y, r, item.shop.icon, item.highlightColor ?? item.status.dotColor, pal.pillBg, active);

        // Live open/closed status dot
        ctx.save();
        ctx.beginPath();
        ctx.arc(fp.x + r * 0.72, fp.y - r * 0.72, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = item.status.dotColor;
        ctx.fill();
        ctx.strokeStyle = pal.pillBg;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();

        shops.push({ shop: item.shop, status: item.status, x: fp.x, y: fp.y, radius: r + 5 });

        // Crisp collision-free label (Fix Price, Почта · Ozon, Ремонт телефонов, Матрица · ПК, etc.)
        const label = active ? `${item.shop.shortLabel} · ${item.status.badge}` : item.shop.shortLabel;
        const labelFont = `${active || item.highlightColor ? '800' : '700'} 10px system-ui, sans-serif`;
        const halfW = measureCachedTextWidth(ctx, labelFont, label) * 0.5 + 8;
        const ly = fp.y - r - 10;
        const box = { l: fp.x - halfW, r: fp.x + halfW, t: ly - 9, b: ly + 9 };
        const collides = placedLabels.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
        if (active || !collides) {
          placedLabels.push(box);
          drawPill(ctx, label, fp.x, ly, pal, item.highlightColor ?? item.status.dotColor, active || Boolean(item.highlightColor));
        }
      }
    }

    // 3b. Extra thematic spots (e.g. Computers & Repair print/Wi-Fi/PC workshop, Sport workout/court/alley)
    const activeThematic = getThematicSpotsForActiveLayers(season, activeLayers);
    if (activeThematic.length > 0) {
      for (const spot of activeThematic) {
        const pt = project(proj, spot.lon, spot.lat);
        if (pt.x < -30 || pt.x > width + 30 || pt.y < -30 || pt.y > height + 30) continue;
        const active = input.activeEntityId === spot.id || input.hoveredEntityId === spot.id;
        const r = active ? 14 : 11.5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
        ctx.fillStyle = `${spot.accentColor}26`;
        ctx.fill();
        ctx.restore();
        this.drawCircleMarker(ctx, pt.x, pt.y, r, spot.emoji, spot.accentColor, pal.pillBg, active);
        drawPill(ctx, spot.shortLabel, pt.x, pt.y - r - 10, pal, spot.accentColor, true);
        thematicSpots.push({ spot, x: pt.x, y: pt.y, radius: r + 5 });
      }
    }

    // 4. Seasonal Fishing Spots (summer open-water from alekseevskaya-fishing vs winter ice spots)
    if (activeLayers.has('fishing')) {
      const seasonSpots = getFishingSpotsForSeason(season);
      const raw = seasonSpots.map((spot) => {
        const pt = project(proj, spot.lon, spot.lat);
        return { spot, x: pt.x, y: pt.y, r: 12 };
      });
      const fanned = fanOutMarkers(raw, { w: width, h: height }, 5, 36, fanIters);
      for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        const fp = fanned[i];
        const active = input.activeEntityId === item.spot.id || input.hoveredEntityId === item.spot.id;
        const r = active ? 14 : 11.5;
        this.drawCircleMarker(ctx, fp.x, fp.y, r, item.spot.emoji, item.spot.accentColor, pal.pillBg, active);
        fishingSpots.push({ spot: item.spot, x: fp.x, y: fp.y, radius: r + 5 });
        if (active || proj.zoom >= 1.35) {
          drawPill(ctx, item.spot.name, fp.x, fp.y + r + 10, pal, item.spot.accentColor, active);
        }
      }
    }

    // 5. Herbalist foraging points with live harvest window indicator
    if (activeLayers.has('herbs')) {
      for (const herb of getHerbsForSeason(season)) {
        const pt = project(proj, herb.lon, herb.lat);
        const win = evaluateHarvestWindow(herb.months, season);
        const active = input.activeEntityId === herb.id || input.hoveredEntityId === herb.id;
        const r = active ? 14 : win.isOpenNow ? 12 : 10.5;
        if (win.isOpenNow) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r + 5, 0, Math.PI * 2);
          ctx.fillStyle = `${herb.accentColor}2b`;
          ctx.fill();
          ctx.restore();
        }
        this.drawCircleMarker(ctx, pt.x, pt.y, r, herb.emoji, win.isOpenNow ? herb.accentColor : '#94a3b8', pal.pillBg, active);
        herbSpots.push({ herb, x: pt.x, y: pt.y, radius: r + 5 });
        if (active || proj.zoom >= 1.15) {
          const pillText = win.isOpenNow
            ? `${herb.shortLabel} · 🟢 Сбор`
            : `${herb.shortLabel} · ${herb.windowShort}`;
          drawPill(ctx, pillText, pt.x, pt.y - r - 10, pal, win.isOpenNow ? herb.accentColor : '#64748b', active || win.isOpenNow);
        }
      }
    }

    // 5b. Minibus stop (05:45) + animated 06:00 departure to Lukoil & highway exit
    if (activeLayers.has('minibus')) {
      minibusHits = drawAnimatedMinibusForeground(
        ctx,
        (lon, lat) => project(proj, lon, lat),
        now,
        input.minibusReplayStartMs ?? null,
        input.activeEntityId,
        input.hoveredEntityId,
        pal.pillBg,
        (text, x, y, border, bold) => drawPill(ctx, text, x, y, pal, border, bold),
      );
    }

    // 6. Temporary Seasonal Event NPCs & Objects (Santa in winter, Beaches in summer, Fairs in spring/autumn)
    if (activeLayers.has('events')) {
      for (let i = 0; i < getEventsForSeason(season).length; i++) {
        const ev = getEventsForSeason(season)[i];
        const pt = project(proj, ev.lon, ev.lat);
        const active = input.activeEntityId === ev.id || input.hoveredEntityId === ev.id;
        const r = active ? 15.5 : 13.5;
        const haloPulse = 4 + (0.5 + 0.5 * Math.sin(now * 0.0032 + i)) * 5;

        // Calm breathing aura ring (steady marker & label)
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + haloPulse, 0, Math.PI * 2);
        ctx.fillStyle = `${ev.accentColor}26`;
        ctx.fill();
        ctx.restore();

        this.drawCircleMarker(ctx, pt.x, pt.y, r, ev.emoji, ev.accentColor, pal.pillBg, active);
        events.push({ event: ev, x: pt.x, y: pt.y, radius: r + 6 });
        if (active || proj.zoom >= 1.05) {
          drawPill(ctx, ev.title, pt.x, pt.y - r - 10, pal, ev.accentColor, true);
        }
      }
    }

    return { npcs, shops, thematicSpots, fishingSpots, herbSpots, minibusHits, events, powerNodes };
  }

  /** Renders subtle seasonal ambient particles (autumn drifting leaves or spring petals). */
  renderSeasonalParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
    kind: 'autumn-leaves' | 'spring-petals',
  ): void {
    const dt = this.lastTick ? Math.min(0.05, (now - this.lastTick) / 1000) : 0.016;
    this.lastTick = now;
    const palette = kind === 'autumn-leaves' ? AUTUMN_LEAF_COLORS : SPRING_BLOSSOM_COLORS;

    ctx.save();
    for (let i = 0; i < this.leaves.length; i++) {
      const p = this.leaves[i];
      p.y += dt * p.speed;
      p.x += dt * (0.022 + Math.sin(now * 0.0014 + p.phase) * 0.018);
      if (p.y > 1.04) {
        p.y = -0.04;
        p.x = ((i * 0.618 + now * 0.0001) % 1);
      }
      if (p.x > 1.04) p.x -= 1.08;

      const sx = p.x * width;
      const sy = p.y * height;
      const rot = now * 0.002 + p.phase;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = palette[i % palette.length];
      ctx.globalAlpha = kind === 'autumn-leaves' ? 0.72 : 0.65;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawCircleMarker(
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
}
