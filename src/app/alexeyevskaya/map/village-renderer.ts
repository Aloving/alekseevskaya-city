import {
  ALEX_LANDMARKS,
  ALEX_VILLAGE_CENTER,
  ALEX_ZONES,
  VillageLandmarkDef,
} from '../data/alexeyevskaya-data';
import {
  ALEX_BUZULUK_RIVER,
  ALEX_CEMETERY_POLY,
  ALEX_FOREST_POLYS,
  ALEX_PARK_POLY,
  ALEX_PITCH_POLYS,
  ALEX_REAL_BUILDINGS,
  ALEX_REAL_ROADS,
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  ALEX_WATER_POLYS,
  VillageLonLat,
  VillageRealBuilding,
} from '../data/alexeyevskaya-geometry';
import { EvaluatedArchetypeState } from '../data/archetype-reactions';
import { InfluenceLayerId } from '../data/archetypes-layers';
import { SeasonId, getSeasonalMapVisuals } from '../data/village-seasons';
import {
  SCHOOL_BUILDING_ID,
  drawSchoolArchitecturalAccent,
} from './architectural-landmarks';
import { GlobusArc as GlobeArcPair, GlobusPin as GlobePinItem, GlobusThemePalette as GlobeThemePalette } from '@lemon/globus-contracts';
import {
  ExtrusionStyleContext,
  GlobeVillageWeatherFx,
  ScreenPt,
  WatercolorVillagePalette,
  drawExtrudedBuilding25D,
  drawRealTrafficSignal,
  drawWatercolorPierAndBoat,
  drawWatercolorTree,
  getWatercolorPaperPattern,
  getWeatherAtmosphereStyle,
} from '@lemon/globus-core';
import { VillageWeatherSnapshot } from '../weather/village-weather.service';
import { BuildingDisplayMode, isHeroBuilding } from './village-maplibre-style';
import {
  CalloutCardAnchor,
  CalloutTarget,
  drawCalloutLeaderLine,
  drawCartographicHaloLabel,
} from './callout-leader-draw';
import { OsmRasterTileLayer } from './osm-tile-layer';
import { measureCachedTextWidth } from './text-measure-cache';
import { ProjectedMinibusHit } from './minibus-canvas-draw';
import {
  ProjectedAmbientNpc,
  ProjectedFishingSpot,
  ProjectedHerbSpot,
  ProjectedPowerNode,
  ProjectedSeasonalEvent,
  ProjectedShop,
  ProjectedThematicSpot,
  VillageLayersRenderer,
} from './village-layers-renderer';

export interface VillageProjector {
  cx: number;
  cy: number;
  scalePxPerDegLat: number;
  cosLat: number;
  centerLon: number;
  centerLat: number;
  zoom: number;
}

export interface ProjectedVillagePin {
  pin: GlobePinItem;
  x: number;
  y: number;
  steadyX: number;
  steadyY: number;
  baseX: number;
  baseY: number;
  radius: number;
}

export interface ProjectedVillageLandmark {
  landmark: VillageLandmarkDef;
  x: number;
  y: number;
  radius: number;
}

export interface ProjectedVillageArchetype {
  state: EvaluatedArchetypeState;
  x: number;
  y: number;
  radius: number;
}

export interface ProjectedRealBuilding {
  building: VillageRealBuilding;
  rooftop: readonly ScreenPt[];
  cx: number;
  cy: number;
}

export interface VillageRenderState {
  width: number;
  height: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
  sidebarOpen: boolean;
  now: number;
  nowDate: Date;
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
  foresterRevealed: boolean;
  archetypeStates: readonly EvaluatedArchetypeState[];
  pins: readonly GlobePinItem[];
  arcs: readonly GlobeArcPair[];
  activePinId: string | null;
  hoveredPinId: string | null;
  activeLandmarkId: string | null;
  hoveredLandmarkId: string | null;
  activeBuildingId: string | null;
  hoveredBuildingId: string | null;
  activeZoneId: string | null;
  hoveredZoneId: string | null;
  activeArchetypeId: string | null;
  hoveredArchetypeId: string | null;
  activeEntityId: string | null;
  hoveredEntityId: string | null;
  selectedCallout: CalloutTarget | null;
  detailCardAnchor: CalloutCardAnchor | null;
  minibusReplayStartMs: number | null;
  suppressActiveLabel?: boolean;
  isZooming?: boolean;
  buildingMode: BuildingDisplayMode;
  pickHover: { sx: number; sy: number; lat: number; lon: number } | null;
}

export interface VillageRenderResult {
  pins: ProjectedVillagePin[];
  landmarks: ProjectedVillageLandmark[];
  archetypes: ProjectedVillageArchetype[];
  buildings: ProjectedRealBuilding[];
  npcs: ProjectedAmbientNpc[];
  shops: ProjectedShop[];
  thematicSpots: ProjectedThematicSpot[];
  fishingSpots: ProjectedFishingSpot[];
  herbSpots: ProjectedHerbSpot[];
  minibusHits: ProjectedMinibusHit[];
  events: ProjectedSeasonalEvent[];
  powerNodes: ProjectedPowerNode[];
}

/** Pre-sorted north-to-south once at module load (merged OSM + Microsoft 2026 ML buildings). */
const SORTED_BUILDINGS: ReadonlyArray<{ readonly b: VillageRealBuilding; readonly idx: number }> = ALEX_REAL_BUILDINGS
  .map((b, idx) => ({ b, idx }))
  .sort((a, b) => b.b.cy - a.b.cy);

const PARK_AND_YARD_TREES: ReadonlyArray<readonly [number, number, boolean]> = [
  [42.1858, 50.2914, false],
  [42.1862, 50.2912, false],
  [42.1863, 50.2907, false],
  [42.1859, 50.2906, false],
  [42.1854, 50.2907, false],
  [42.1864, 50.2915, true],
  [42.1846, 50.2923, false],
  [42.1835, 50.2922, false],
  [42.1873, 50.2918, false],
  [42.1877, 50.2911, false],
  [42.1844, 50.2895, false],
  [42.1871, 50.2892, false],
  [42.1825, 50.2915, true],
  [42.1822, 50.2901, false],
  [42.1892, 50.2926, false],
  [42.1904, 50.2922, true],
];

export function computeVillageProjector(
  width: number,
  height: number,
  panX: number,
  panY: number,
  zoom: number,
): VillageProjector {
  const availW = Math.max(280, width - 24);
  const availH = Math.max(240, height - 120);
  const centerLat = ALEX_VILLAGE_CENTER.lat + 0.0012;
  const centerLon = ALEX_VILLAGE_CENTER.lon + 0.0018;
  const cosLat = Math.cos((centerLat * Math.PI) / 180);
  const baseScale = Math.min(availW / 0.046, availH / 0.044) * 0.96;
  const cx = width * 0.5 + panX;
  const cy = 62 + availH * 0.52 + panY;
  return { cx, cy, scalePxPerDegLat: baseScale * zoom, cosLat, centerLon, centerLat, zoom };
}

export function projectVillageLonLat(p: VillageProjector, lon: number, lat: number): ScreenPt {
  return {
    x: p.cx + (lon - p.centerLon) * p.cosLat * p.scalePxPerDegLat,
    y: p.cy - (lat - p.centerLat) * p.scalePxPerDegLat,
  };
}

export function screenToVillageLonLat(p: VillageProjector, sx: number, sy: number): { lat: number; lon: number } {
  const lon = p.centerLon + (sx - p.cx) / (p.cosLat * p.scalePxPerDegLat);
  const lat = p.centerLat - (sy - p.cy) / p.scalePxPerDegLat;
  return { lat: Math.round(lat * 100000) / 100000, lon: Math.round(lon * 100000) / 100000 };
}

/** Snap Map × Storybook Watercolor seasonal 2.5D renderer for Stanitsa Alexeyevskaya. */
export class GlobeVillageRenderer {
  private readonly weatherFx = new GlobeVillageWeatherFx();
  private readonly layersRenderer = new VillageLayersRenderer();
  private readonly osmTiles = new OsmRasterTileLayer();

  render(ctx: CanvasRenderingContext2D, state: VillageRenderState): VillageRenderResult {
    const { width, height, dpr, now } = state;
    const atmo = getWeatherAtmosphereStyle(state.weather);
    const seasonal = getSeasonalMapVisuals(state.theme, state.season, atmo.isSnowy, atmo.iceSheenAlpha);
    const pal = seasonal.palette;
    const proj = computeVillageProjector(width, height, state.panX, state.panY, state.zoom);
    const bStyle: ExtrusionStyleContext = { isDark: pal.isDark, snowy: seasonal.isSnowy, zoom: proj.zoom, now };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1–4. Either crisp OSM raster tiles basemap (Hybrid 2.5D × OSM) OR pure watercolor base layers
    const drewOsm = state.osmBasemap
      ? this.osmTiles.draw(ctx, proj, width, height, pal.isDark, state.season, Boolean(state.isZooming))
      : false;

    if (!drewOsm) {
      this.drawWatercolorBackdrop(ctx, width, height, proj, pal);
      this.drawVillageBase(ctx, proj, pal);
      this.drawWatercolorForests(ctx, proj, pal, seasonal.isSnowy, state.season);
      this.drawSpecialGrounds(ctx, proj, pal, seasonal.isSnowy);
      this.drawWatercolorWater(ctx, proj, pal, seasonal.iceSheenAlpha, seasonal.isSnowy, seasonal.riverWidthScale, now);
      this.drawSoftRoads(ctx, proj, pal, width, height);
    } else {
      // Subtle village contour + winter ice sheen on Tsaplino + cozy boat over OSM basemap
      this.drawVillageBaseOutlineOnly(ctx, proj, pal);
      if (seasonal.iceSheenAlpha > 0 && ALEX_TSAPLINO_POLY.length >= 3) {
        this.traceRing(ctx, proj, ALEX_TSAPLINO_POLY);
        ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.55, seasonal.iceSheenAlpha)})`;
        ctx.fill();
      }
      const pierPt = projectVillageLonLat(proj, 42.1932, 50.2881);
      drawWatercolorPierAndBoat(ctx, pierPt.x, pierPt.y, proj.zoom, now, seasonal.isSnowy);
    }

    // 5. Optional base zones & archetype ground influence layers (power lines, running tracks, forests/farms)
    if (state.showZones) {
      this.drawZonePolygons(ctx, proj, state);
    }
    this.layersRenderer.renderGroundLayers(
      ctx,
      proj,
      {
        width,
        height,
        now,
        nowDate: state.nowDate,
        season: state.season,
        weather: state.weather,
        activeLayers: state.activeLayers,
        showTraffic: state.showTraffic,
        activeEntityId: state.activeEntityId,
        hoveredEntityId: state.hoveredEntityId,
      },
      pal,
      projectVillageLonLat,
      this.drawPillLabel,
    );

    // 6. Merged OSM + Microsoft 2026 real buildings in 2.5D (with zoom-adaptive LOD) + seasonal park/yard trees
    const buildings = this.drawRealBuildingsAndTrees(ctx, proj, state, pal, bStyle, seasonal.isSnowy, now);

    // 7. Watercolor paper grain (in watercolor mode only)
    if (!drewOsm) {
      this.drawWatercolorPaperGrain(ctx, width, height, pal);
    }

    // 8. Atmospheric ground tint (rain/snow/fog)
    if (atmo.landTint) {
      ctx.fillStyle = atmo.landTint;
      ctx.fillRect(0, 0, width, height);
    }

    // 9. Landmarks, optional zone labels, arcs, foreground influence layers (shops, fishing, herbs, events, live NPCs), archetypes & pins
    const landmarks = this.drawVerifiedLandmarks(ctx, proj, state, pal, now);
    if (state.showZones) {
      this.drawZoneLabels(ctx, proj, state, pal);
    }
    this.drawArcs(ctx, proj, state);

    const layerHits = this.layersRenderer.renderForegroundLayers(
      ctx,
      proj,
      {
        width,
        height,
        now,
        nowDate: state.nowDate,
        season: state.season,
        weather: state.weather,
        activeLayers: state.activeLayers,
        showTraffic: state.showTraffic,
        activeEntityId: state.activeEntityId,
        hoveredEntityId: state.hoveredEntityId,
        minibusReplayStartMs: state.minibusReplayStartMs,
        isZooming: state.isZooming,
      },
      pal,
      projectVillageLonLat,
      this.drawPillLabel,
    );

    const archetypes = state.showArchetypes ? this.drawArchetypes(ctx, proj, state, pal, now) : [];
    const pins = this.drawPins(ctx, proj, state, pal, now);

    if (state.pickHover) {
      this.drawPickCrosshair(ctx, state.pickHover, pal);
    }

    // 9b. Variant A Atlas Callout leader line from selected entity to fixed right detail card
    if (state.selectedCallout && state.detailCardAnchor) {
      const anchorPt = projectVillageLonLat(proj, state.selectedCallout.lon, state.selectedCallout.lat);
      drawCalloutLeaderLine(
        ctx,
        anchorPt.x,
        anchorPt.y,
        state.detailCardAnchor,
        width,
        height,
        state.selectedCallout.color,
        now,
      );
    }

    // 10. Falling precipitation & seasonal particles (clouds/fog/sun are GPU-composited in CSS for silky 60 FPS)
    if (state.showWeatherFx) {
      const c = state.weather.condition;
      if (seasonal.fallingLeaves && c !== 'snow') {
        this.layersRenderer.renderSeasonalParticles(ctx, width, height, now, 'autumn-leaves');
      } else if (seasonal.springBlossoms && c === 'clear') {
        this.layersRenderer.renderSeasonalParticles(ctx, width, height, now, 'spring-petals');
      }
      if (c === 'drizzle' || c === 'rain' || c === 'snow' || c === 'storm') {
        this.weatherFx.render(ctx, width, height, now, state.weather, pal.isDark);
      }
    }

    ctx.restore();
    return {
      pins,
      landmarks,
      archetypes,
      buildings,
      npcs: layerHits.npcs,
      shops: layerHits.shops,
      thematicSpots: layerHits.thematicSpots,
      fishingSpots: layerHits.fishingSpots,
      herbSpots: layerHits.herbSpots,
      minibusHits: layerHits.minibusHits,
      events: layerHits.events,
      powerNodes: layerHits.powerNodes,
    };
  }

  private drawVillageBaseOutlineOnly(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: WatercolorVillagePalette): void {
    if (ALEX_VILLAGE_OUTLINE.length < 3) return;
    ctx.save();
    this.traceRing(ctx, proj, ALEX_VILLAGE_OUTLINE);
    ctx.strokeStyle = pal.villageBorder;
    ctx.lineWidth = Math.max(1.6, 2.2 * Math.sqrt(proj.zoom));
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.restore();
  }

  private drawWatercolorBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
  ): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, pal.meadowStops[0]);
    grad.addColorStop(0.55, pal.meadowStops[1]);
    grad.addColorStop(1, pal.meadowStops[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const steppePt = projectVillageLonLat(proj, 42.212, 50.284);
    const r = Math.max(220, 340 * proj.zoom);
    const sg = ctx.createRadialGradient(steppePt.x, steppePt.y, r * 0.1, steppePt.x, steppePt.y, r);
    sg.addColorStop(0, pal.steppeWash);
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  }

  private drawVillageBase(ctx: CanvasRenderingContext2D, proj: VillageProjector, pal: WatercolorVillagePalette): void {
    if (ALEX_VILLAGE_OUTLINE.length < 3) return;
    ctx.save();
    this.traceRing(ctx, proj, ALEX_VILLAGE_OUTLINE);
    ctx.fillStyle = pal.villageLand;
    ctx.fill();
    ctx.strokeStyle = pal.villageBorder;
    ctx.lineWidth = Math.max(1.5, 2.2 * Math.sqrt(proj.zoom));
    ctx.setLineDash([7, 6]);
    ctx.stroke();
    ctx.restore();
  }

  private drawWatercolorForests(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    snowy: boolean,
    season: SeasonId,
  ): void {
    ctx.save();
    for (const f of ALEX_FOREST_POLYS) {
      this.traceRing(ctx, proj, f.ring);
      ctx.fillStyle = f.pine ? pal.forestPineBase : pal.forestLeafBase;
      ctx.fill();

      const pts = f.ring.map(([lon, lat]) => projectVillageLonLat(proj, lon, lat));
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= pts.length;
      cy /= pts.length;

      const treeS = Math.max(5.5, Math.min(14, 5.8 * Math.sqrt(proj.zoom)));
      const offsets: ReadonlyArray<[number, number]> = [
        [-treeS * 2.1, -treeS * 0.9],
        [treeS * 1.9, -treeS * 0.7],
        [-treeS * 0.6, -treeS * 0.3],
        [treeS * 0.5, treeS * 0.2],
        [-treeS * 1.4, treeS * 1.15],
        [treeS * 1.45, treeS * 1.1],
      ];
      for (const [ox, oy] of offsets) {
        this.drawSeasonalTree(ctx, cx + ox, cy + oy, treeS, f.pine, snowy, pal.isDark, season);
      }
    }
    ctx.restore();
  }

  private drawSeasonalTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    pine: boolean,
    snowy: boolean,
    isDark: boolean,
    season: SeasonId,
  ): void {
    if (pine || season === 'summer' || season === 'winter' || snowy) {
      drawWatercolorTree(ctx, x, y, size, pine, snowy, isDark);
      return;
    }
    // Autumn golden/amber or Spring blossom broadleaf crown
    ctx.beginPath();
    ctx.ellipse(x + size * 0.42, y + size * 0.2, size * 0.82, size * 0.4, 0.15, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? 'rgba(2, 6, 23, 0.3)' : 'rgba(72, 64, 48, 0.14)';
    ctx.fill();

    ctx.fillStyle = isDark ? '#5c4234' : '#8b6343';
    ctx.fillRect(x - size * 0.12, y - size * 0.32, size * 0.24, size * 0.48);

    const deep = season === 'autumn' ? (isDark ? '#8a4419' : '#c25e1e') : (isDark ? '#2a6b48' : '#58a864');
    const mid = season === 'autumn' ? (isDark ? '#b86220' : '#e5922e') : (isDark ? '#3a845a' : '#7ec97a');
    const accent = season === 'autumn' ? 'rgba(253, 224, 71, 0.65)' : 'rgba(252, 231, 243, 0.82)';

    ctx.beginPath();
    ctx.arc(x + size * 0.24, y - size * 0.78, size * 0.54, 0, Math.PI * 2);
    ctx.fillStyle = deep;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x - size * 0.22, y - size * 0.84, size * 0.56, 0, Math.PI * 2);
    ctx.arc(x, y - size * 1.12, size * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = mid;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x - size * 0.2, y - size * 1.16, size * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
  }

  private drawSpecialGrounds(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    snowy: boolean,
  ): void {
    if (ALEX_PARK_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_PARK_POLY);
      ctx.fillStyle = pal.parkFill;
      ctx.fill();
      ctx.strokeStyle = pal.parkAccent;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (const pitch of ALEX_PITCH_POLYS) {
      if (pitch.length < 3) continue;
      this.traceRing(ctx, proj, pitch);
      ctx.strokeStyle = snowy ? '#cbd5e1' : pal.pitchTrack;
      ctx.lineWidth = Math.max(3, 5 * Math.sqrt(proj.zoom));
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fillStyle = snowy ? '#ddeef8' : pal.pitchGrass;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    if (ALEX_CEMETERY_POLY.length >= 3) {
      this.traceRing(ctx, proj, ALEX_CEMETERY_POLY);
      ctx.fillStyle = pal.cemeteryFill;
      ctx.fill();
    }
  }

  private drawWatercolorWater(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    iceSheenAlpha: number,
    snowy: boolean,
    riverWidthScale: number,
    now: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const riverW = Math.max(6.5, 10 * Math.sqrt(proj.zoom)) * riverWidthScale;

    for (const seg of ALEX_BUZULUK_RIVER) {
      this.traceLine(ctx, proj, seg);
      ctx.strokeStyle = pal.waterSandRim;
      ctx.lineWidth = riverW + 7 * Math.sqrt(proj.zoom);
      ctx.stroke();
      ctx.strokeStyle = pal.waterShallow;
      ctx.lineWidth = riverW + 2.5;
      ctx.stroke();
      ctx.strokeStyle = pal.waterDeep;
      ctx.lineWidth = riverW * 0.72;
      ctx.stroke();

      if (iceSheenAlpha > 0) {
        ctx.strokeStyle = `rgba(235, 248, 255, ${iceSheenAlpha})`;
        ctx.lineWidth = riverW * 0.72;
        ctx.stroke();
      } else {
        ctx.save();
        ctx.setLineDash([12, 16]);
        ctx.lineDashOffset = -(now * 0.011);
        ctx.strokeStyle = pal.waterGlint;
        ctx.lineWidth = Math.max(1.2, riverW * 0.18);
        ctx.stroke();
        ctx.restore();
      }
    }

    const allWater = [
      ...(ALEX_TSAPLINO_POLY.length >= 3 ? [{ id: 'tsaplino', ring: ALEX_TSAPLINO_POLY }] : []),
      ...ALEX_WATER_POLYS,
    ];
    for (const w of allWater) {
      this.traceRing(ctx, proj, w.ring);
      ctx.strokeStyle = pal.waterSandRim;
      ctx.lineWidth = Math.max(4, 6 * Math.sqrt(proj.zoom));
      ctx.stroke();
      ctx.fillStyle = pal.waterShallow;
      ctx.fill();
      ctx.save();
      ctx.clip();
      const c = w.ring.reduce(
        (acc, [lon, lat]) => {
          const p = projectVillageLonLat(proj, lon, lat);
          return { x: acc.x + p.x / w.ring.length, y: acc.y + p.y / w.ring.length };
        },
        { x: 0, y: 0 },
      );
      const rg = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, 44 * Math.sqrt(proj.zoom));
      rg.addColorStop(0, pal.waterDeep);
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(c.x - 160, c.y - 160, 320, 320);
      if (iceSheenAlpha > 0) {
        ctx.fillStyle = `rgba(232, 246, 255, ${iceSheenAlpha})`;
        ctx.fill();
      }
      ctx.restore();
    }

    const pierPt = projectVillageLonLat(proj, 42.1932, 50.2881);
    drawWatercolorPierAndBoat(ctx, pierPt.x, pierPt.y, proj.zoom, now, snowy);
    ctx.restore();
  }

  private drawSoftRoads(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    pal: WatercolorVillagePalette,
    width: number,
    height: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (proj.zoom >= 1.55) {
      ctx.strokeStyle = pal.roadService;
      ctx.lineWidth = Math.max(1.2, 1.8 * Math.sqrt(proj.zoom));
      for (const rd of ALEX_REAL_ROADS) {
        if (rd.tier !== 1) continue;
        this.traceLine(ctx, proj, rd.pts);
        ctx.stroke();
      }
    }

    const w2 = Math.max(2.0, 3.6 * Math.pow(proj.zoom, 0.72));
    for (const rd of ALEX_REAL_ROADS) {
      if (rd.tier !== 2) continue;
      this.traceLine(ctx, proj, rd.pts);
      ctx.strokeStyle = pal.roadSecondaryCasing;
      ctx.lineWidth = w2 + 1.8;
      ctx.stroke();
      ctx.strokeStyle = pal.roadSecondary;
      ctx.lineWidth = w2;
      ctx.stroke();
    }

    const w3 = Math.max(4.0, 6.2 * Math.pow(proj.zoom, 0.75));
    for (const rd of ALEX_REAL_ROADS) {
      if (rd.tier !== 3) continue;
      this.traceLine(ctx, proj, rd.pts);
      ctx.strokeStyle = rd.bridge ? '#9c6e44' : pal.roadPrimaryCasing;
      ctx.lineWidth = w3 + (rd.bridge ? 4.4 : 2.6);
      ctx.stroke();
      ctx.strokeStyle = pal.roadPrimary;
      ctx.lineWidth = w3;
      ctx.stroke();
    }

    if (proj.zoom >= 2.0) {
      const labeledStreets = new Set<string>();
      ctx.font = '700 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const rd of ALEX_REAL_ROADS) {
        if (!rd.name || rd.tier < 2 || labeledStreets.has(rd.name) || rd.pts.length < 2) continue;
        const midIdx = Math.floor(rd.pts.length / 2);
        const mid = rd.pts[midIdx];
        const next = rd.pts[Math.min(rd.pts.length - 1, midIdx + 1)];
        const p1 = projectVillageLonLat(proj, mid[0], mid[1]);
        const p2 = projectVillageLonLat(proj, next[0], next[1]);
        if (p1.x < 44 || p1.x > width - 44 || p1.y < 100 || p1.y > height - 90) continue;
        labeledStreets.add(rd.name);
        let angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (angle > Math.PI * 0.5 || angle < -Math.PI * 0.5) angle += Math.PI;
        ctx.save();
        ctx.translate(p1.x, p1.y);
        ctx.rotate(angle);
        ctx.strokeStyle = pal.streetHalo;
        ctx.lineWidth = 3.4;
        ctx.strokeText(rd.name, 0, 0);
        ctx.fillStyle = pal.streetInk;
        ctx.fillText(rd.name, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawRealBuildingsAndTrees(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    bStyle: ExtrusionStyleContext,
    snowy: boolean,
    now: number,
  ): ProjectedRealBuilding[] {
    const out: ProjectedRealBuilding[] = [];
    const labelQueue: Array<{ b: VillageRealBuilding; x: number; y: number; active: boolean }> = [];
    const pad = 48;

    // Buildings are already pre-sorted north-to-south; only draw yard trees at closer zoom
    const yardTreeSize = Math.max(4.6, Math.min(11.5, 4.2 * Math.sqrt(proj.zoom)));
    if (proj.zoom >= 1.25 && !state.osmBasemap) {
      for (const [lon, lat, pine] of PARK_AND_YARD_TREES) {
        const p = projectVillageLonLat(proj, lon, lat);
        if (p.x < -pad || p.x > state.width + pad || p.y < -pad || p.y > state.height + pad) continue;
        this.drawSeasonalTree(ctx, p.x, p.y, yardTreeSize, pine, snowy, pal.isDark, state.season);
      }
    }

    // Fast batched flat 2D pass for background residential buildings in 'auto-lod' (overview) or 'hero-only'
    const extrudeResidential =
      state.buildingMode === 'all-3d' ||
      (state.buildingMode === 'auto-lod' && proj.zoom >= 1.65);

    if (!extrudeResidential) {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < SORTED_BUILDINGS.length; i++) {
        const { b } = SORTED_BUILDINGS[i];
        if (isHeroBuilding(b) || state.activeBuildingId === b.id || state.hoveredBuildingId === b.id) continue;
        const center = projectVillageLonLat(proj, b.cx, b.cy);
        if (center.x < -pad || center.x > state.width + pad || center.y < -pad || center.y > state.height + pad) {
          continue;
        }
        const first = projectVillageLonLat(proj, b.ring[0][0], b.ring[0][1]);
        ctx.moveTo(first.x, first.y);
        for (let k = 1; k < b.ring.length; k++) {
          const pt = projectVillageLonLat(proj, b.ring[k][0], b.ring[k][1]);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
      }
      ctx.fillStyle = pal.isDark
        ? state.buildingMode === 'hero-only'
          ? 'rgba(122, 146, 176, 0.44)'
          : 'rgba(130, 155, 188, 0.62)'
        : snowy
          ? state.buildingMode === 'hero-only'
            ? 'rgba(176, 198, 220, 0.52)'
            : 'rgba(172, 196, 222, 0.68)'
          : state.buildingMode === 'hero-only'
            ? 'rgba(202, 172, 138, 0.48)'
            : 'rgba(204, 170, 134, 0.68)';
      ctx.fill();
      ctx.strokeStyle = pal.isDark
        ? 'rgba(168, 192, 220, 0.34)'
        : snowy
          ? 'rgba(126, 152, 182, 0.48)'
          : 'rgba(154, 120, 88, 0.48)';
      ctx.lineWidth = proj.zoom >= 1.2 ? 0.85 : 0.6;
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < SORTED_BUILDINGS.length; i++) {
      const { b, idx } = SORTED_BUILDINGS[i];
      const active = state.activeBuildingId === b.id;
      const hovered = state.hoveredBuildingId === b.id;
      const hero = isHeroBuilding(b);
      if (!extrudeResidential && !hero && !active && !hovered) {
        continue;
      }
      const center = projectVillageLonLat(proj, b.cx, b.cy);
      if (center.x < -pad || center.x > state.width + pad || center.y < -pad || center.y > state.height + pad) {
        continue;
      }
      const basePts: ScreenPt[] = new Array(b.ring.length);
      for (let k = 0; k < b.ring.length; k++) {
        basePts[k] = projectVillageLonLat(proj, b.ring[k][0], b.ring[k][1]);
      }
      const rooftop = drawExtrudedBuilding25D(ctx, basePts, b, bStyle, { active, hovered, colorSeed: idx });

      let rcx = 0;
      let rcy = 0;
      for (let k = 0; k < rooftop.length; k++) {
        rcx += rooftop[k].x;
        rcy += rooftop[k].y;
      }
      rcx /= rooftop.length;
      rcy /= rooftop.length;
      if (b.id === SCHOOL_BUILDING_ID && proj.zoom >= 0.95) {
        drawSchoolArchitecturalAccent(
          ctx,
          rcx,
          rcy,
          Math.max(0.75, Math.min(1.4, proj.zoom * 0.55)),
          now,
          pal.isDark,
          active || hovered,
        );
      }
      out.push({ building: b, rooftop, cx: rcx, cy: rcy });

      if (b.name) {
        const showLabel =
          active ||
          hovered ||
          (state.showLandmarkLabels && proj.zoom >= 1.45) ||
          (proj.zoom >= 2.75 && b.role !== 'residential');
        if (showLabel) {
          labelQueue.push({ b, x: rcx, y: rcy - 11, active: active || hovered });
        }
      }
    }

    labelQueue.sort((a, b) => Number(b.active) - Number(a.active) || b.b.area - a.b.area);
    const placed: Array<{ l: number; r: number; t: number; b: number }> = [];
    for (const lbl of labelQueue) {
      const shortName = lbl.b.name!.length > 26 ? `${lbl.b.name!.slice(0, 25)}…` : lbl.b.name!;
      const font = `${lbl.active ? '800' : '700'} 10px system-ui, sans-serif`;
      const halfW = measureCachedTextWidth(ctx, font, shortName) * 0.5 + 9;
      const box = { l: lbl.x - halfW, r: lbl.x + halfW, t: lbl.y - 10, b: lbl.y + 10 };
      if (!lbl.active && placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t)) {
        continue;
      }
      placed.push(box);
      if (lbl.active) {
        this.drawPillLabel(ctx, shortName, lbl.x, lbl.y, pal, '#f59e0b', true);
      } else {
        drawCartographicHaloLabel(ctx, shortName, lbl.x, lbl.y, pal.isDark, false);
      }
    }

    return out;
  }

  private drawWatercolorPaperGrain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pal: WatercolorVillagePalette,
  ): void {
    const pattern = getWatercolorPaperPattern(ctx);
    if (!pattern) return;
    ctx.save();
    ctx.globalAlpha = pal.paperAlpha;
    ctx.globalCompositeOperation = pal.isDark ? 'soft-light' : 'multiply';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private drawVerifiedLandmarks(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillageLandmark[] {
    const out: ProjectedVillageLandmark[] = [];
    ctx.save();
    for (const lm of ALEX_LANDMARKS) {
      const active = state.activeLandmarkId === lm.id;
      const hovered = state.hoveredLandmarkId === lm.id;
      const minZ = lm.minZoom ?? 1.0;
      if (!active && !hovered && !state.showLandmarkLabels && proj.zoom < minZ) continue;
      const pt = projectVillageLonLat(proj, lm.lon, lm.lat);

      if (lm.id === 'traffic-light') {
        const { hitR } = drawRealTrafficSignal(ctx, pt.x, pt.y, proj.zoom, now, active || hovered);
        out.push({ landmark: lm, x: pt.x, y: pt.y - 10, radius: hitR });
        if (active || hovered || state.showLandmarkLabels || proj.zoom >= 2.2) {
          drawCartographicHaloLabel(ctx, '🚦 Светофор', pt.x, pt.y + 15, pal.isDark, active || hovered);
        }
        continue;
      }

      const r = active ? 11.5 : hovered ? 10.5 : 9;
      out.push({ landmark: lm, x: pt.x, y: pt.y, radius: r + 4 });
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = lm.accentColor;
      ctx.lineWidth = active || hovered ? 2.2 : 1.4;
      ctx.stroke();
      ctx.font = '10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.emoji, pt.x, pt.y + 0.5);

      if (active || hovered || state.showLandmarkLabels) {
        this.drawPillLabel(ctx, lm.title, pt.x, pt.y + r + 10, pal, lm.accentColor, active || hovered);
      }
    }
    ctx.restore();
    return out;
  }

  private drawZonePolygons(ctx: CanvasRenderingContext2D, proj: VillageProjector, state: VillageRenderState): void {
    ctx.save();
    for (const zone of ALEX_ZONES) {
      const isSelected = state.activeZoneId === zone.id;
      const isHovered = state.hoveredZoneId === zone.id;
      this.traceRing(ctx, proj, zone.ring);
      ctx.fillStyle = zone.accentColor + (isSelected ? '26' : isHovered ? '1c' : '0c');
      ctx.fill();
      ctx.strokeStyle = zone.accentColor + (isSelected ? 'dd' : isHovered ? 'bb' : '55');
      ctx.lineWidth = isSelected ? 2.2 : isHovered ? 1.6 : 1;
      ctx.setLineDash(isSelected ? [] : [5, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawZoneLabels(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
  ): void {
    ctx.save();
    for (const zone of ALEX_ZONES) {
      const isSelected = state.activeZoneId === zone.id;
      const isHovered = state.hoveredZoneId === zone.id;
      if (isSelected || isHovered || proj.zoom <= 1.35) {
        const c = projectVillageLonLat(proj, zone.center.lon, zone.center.lat);
        this.drawPillLabel(ctx, `${zone.emoji} ${zone.name}`, c.x, c.y, pal, zone.accentColor, isSelected || isHovered);
      }
    }
    ctx.restore();
  }

  private drawArcs(ctx: CanvasRenderingContext2D, proj: VillageProjector, state: VillageRenderState): void {
    if (!state.arcs.length) return;
    ctx.save();
    for (const arc of state.arcs) {
      const a = projectVillageLonLat(proj, arc.from.lon, arc.from.lat);
      const b = projectVillageLonLat(proj, arc.to.lon, arc.to.lat);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 - Math.min(48, Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.from.id === state.activePinId || arc.to.id === state.activePinId ? 2.8 : 1.8;
      ctx.setLineDash(arc.dashed ? [5, 5] : []);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawArchetypes(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillageArchetype[] {
    const out: ProjectedVillageArchetype[] = [];
    ctx.save();
    for (let i = 0; i < state.archetypeStates.length; i++) {
      const st = state.archetypeStates[i];
      const arch = st.archetype;
      const active = state.activeArchetypeId === arch.id;
      const hovered = state.hoveredArchetypeId === arch.id;
      if (!st.visibleOnMap && !active) continue;
      if (arch.stealth && !state.foresterRevealed && !active && !hovered) continue;

      const pt = projectVillageLonLat(proj, st.lon, st.lat);
      const excited = st.mood === 'hot' || st.mood === 'alert';
      const y = pt.y - 14;
      const r = 12;
      out.push({ state: st, x: pt.x, y, radius: r + 5 });

      if (active || excited) {
        ctx.beginPath();
        ctx.arc(pt.x, y, r + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = st.mood === 'alert' ? 'rgba(239, 68, 68, 0.22)' : `${arch.accentColor}26`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 1, 6.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 72, 54, 0.2)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pt.x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = st.mood === 'alert' ? '#ef4444' : arch.accentColor;
      ctx.lineWidth = active || hovered || excited ? 2.6 : 2;
      ctx.stroke();

      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arch.emoji, pt.x, y + 0.5);

      if (active || hovered || excited || proj.zoom <= 1.75) {
        const pinName = arch.curatorName ?? arch.name;
        this.drawPillLabel(ctx, pinName, pt.x, y - r - 9, pal, st.mood === 'alert' ? '#ef4444' : arch.accentColor, active || hovered);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPins(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    state: VillageRenderState,
    pal: WatercolorVillagePalette,
    now: number,
  ): ProjectedVillagePin[] {
    const out: ProjectedVillagePin[] = [];
    ctx.save();
    for (let i = 0; i < state.pins.length; i++) {
      const pin = state.pins[i];
      const base = projectVillageLonLat(proj, pin.lon, pin.lat);
      const active = state.activePinId === pin.id;
      const hovered = state.hoveredPinId === pin.id;
      const headY = base.y - 24;
      const r = 11.5;
      out.push({
        pin,
        x: base.x,
        y: headY,
        steadyX: base.x,
        steadyY: base.y - 24,
        baseX: base.x,
        baseY: base.y,
        radius: r + 4,
      });

      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 6, 2.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(54, 72, 54, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x, headY + r * 0.7);
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(base.x, headY, r, 0, Math.PI * 2);
      ctx.fillStyle = pin.accentBg;
      ctx.fill();
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = active || hovered ? 2.8 : 2;
      ctx.stroke();

      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pin.emoji, base.x, headY + 0.5);

      if ((hovered || (active && !state.suppressActiveLabel)) && pin.placeLabel) {
        this.drawPillLabel(ctx, pin.placeLabel, base.x, headY - r - 10, pal, pin.color, true);
      }
    }
    ctx.restore();
    return out;
  }

  private drawPickCrosshair(
    ctx: CanvasRenderingContext2D,
    pick: { sx: number; sy: number; lat: number; lon: number },
    pal: WatercolorVillagePalette,
  ): void {
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pick.sx, pick.sy, 11, 0, Math.PI * 2);
    ctx.moveTo(pick.sx - 16, pick.sy);
    ctx.lineTo(pick.sx + 16, pick.sy);
    ctx.moveTo(pick.sx, pick.sy - 16);
    ctx.lineTo(pick.sx, pick.sy + 16);
    ctx.stroke();
    this.drawPillLabel(ctx, `${pick.lat.toFixed(5)}°, ${pick.lon.toFixed(5)}°`, pick.sx, pick.sy - 20, pal, '#ef4444', true);
    ctx.restore();
  }

  private readonly drawPillLabel = (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    pal: WatercolorVillagePalette,
    border: string,
    bold: boolean,
  ): void => {
    ctx.save();
    const label = text.length > 22 ? `${text.slice(0, 21)}…` : text;
    const font = '700 10px system-ui, sans-serif';
    const w = measureCachedTextWidth(ctx, font, label) + 13;
    ctx.font = font;
    const h = 18;
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;
    ctx.beginPath();
    ctx.roundRect(rx, ry, w, h, 9);
    ctx.fillStyle = pal.pillBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = bold ? 1.6 : 0.9;
    ctx.stroke();
    ctx.fillStyle = pal.pillInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  };

  private traceRing(ctx: CanvasRenderingContext2D, proj: VillageProjector, ring: readonly VillageLonLat[]): void {
    ctx.beginPath();
    for (let i = 0; i < ring.length; i++) {
      const pt = projectVillageLonLat(proj, ring[i][0], ring[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
  }

  private traceLine(ctx: CanvasRenderingContext2D, proj: VillageProjector, pts: readonly VillageLonLat[]): void {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const pt = projectVillageLonLat(proj, pts[i][0], pts[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
  }
}
