import type { GeoJSONSourceSpecification, StyleSpecification } from 'maplibre-gl';
import { GlobusArc, GlobusThemeId } from '@lemon/globus-contracts';
import {
  ALEX_REAL_BUILDINGS,
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  BuildingRole,
  VillageRealBuilding,
} from '../data/alexeyevskaya-geometry';
import {
  ALEX_ZONES,
} from '../data/alexeyevskaya-data';
import {
  FRIDAY_BAZAAR_ZONE,
  InfluenceLayerId,
  getInfluenceAreasForSeason,
  getRoutesForActiveLayers,
} from '../data/archetypes-layers';
import { MINIBUS_ARRIVAL_ROUTE, MINIBUS_EXIT_ROUTE } from '../data/minibus-schedule';
import { SeasonId } from '../data/village-seasons';
import {
  SCHOOL_BUILDING_ID,
  buildArchitecturalLandmarksGeoJson,
  buildSchoolCourtyardGeoJson,
} from './architectural-landmarks';

const STYLE_URLS: Record<'liberty' | 'positron', string> = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  positron: 'https://tiles.openfreemap.org/styles/positron',
};

const styleCache = new Map<string, StyleSpecification>();
const tunedStyleCache = new Map<string, StyleSpecification>();
const heroBuildingsCache = new Map<string, GeoJSONSourceSpecification['data']>();
const residentialBuildingsCache = new Map<string, GeoJSONSourceSpecification['data']>();
let cachedOutlineGeoJson: GeoJSONSourceSpecification['data'] | null = null;
let cachedTsaplinoIceGeoJson: GeoJSONSourceSpecification['data'] | null = null;
let cachedZonesGeoJson: GeoJSONSourceSpecification['data'] | null = null;
let cachedCollectionVeilGeoJson: GeoJSONSourceSpecification['data'] | null = null;

function pickStyleKey(themeId: GlobusThemeId): 'liberty' | 'positron' {
  return themeId === 'night' || themeId === 'realistic' ? 'positron' : 'liberty';
}

function buildOsmRasterFallbackStyle(themeId: GlobusThemeId, season: SeasonId): StyleSpecification {
  const dark = themeId === 'night' || themeId === 'realistic';
  const bg = dark
    ? '#253244'
    : season === 'winter'
      ? '#e8f1fa'
      : season === 'autumn'
        ? '#efe2c6'
        : season === 'spring'
          ? '#dff2d5'
          : '#e2f1d4';
  return {
    version: 8,
    sources: {
      'osm-raster': {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'fallback-bg', type: 'background', paint: { 'background-color': bg } },
      {
        id: 'osm-raster-layer',
        type: 'raster',
        source: 'osm-raster',
        paint: {
          'raster-opacity': dark ? 0.55 : 0.92,
          'raster-saturation': season === 'winter' ? -0.45 : season === 'autumn' ? 0.1 : 0,
        },
      },
    ],
  };
}

/** Fetches and caches a keyless OpenFreeMap vector style (fallback to OSM raster), tuned to theme + 4 seasons. */
export async function loadMaplibreBasemap(
  themeId: GlobusThemeId,
  season: SeasonId = 'summer',
): Promise<{
  style: StyleSpecification;
  offlineFallback: boolean;
}> {
  const tunedKey = `${themeId}:${season}`;
  const cachedTuned = tunedStyleCache.get(tunedKey);
  if (cachedTuned) {
    return { style: structuredClone(cachedTuned), offlineFallback: false };
  }

  const key = pickStyleKey(themeId);
  let base = styleCache.get(key);
  let offlineFallback = false;
  if (!base) {
    try {
      const res = await fetch(STYLE_URLS[key], { signal: AbortSignal.timeout(7000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      base = (await res.json()) as StyleSpecification;
      styleCache.set(key, base);
    } catch {
      offlineFallback = true;
      base = buildOsmRasterFallbackStyle(themeId, season);
    }
  }
  const cloned = structuredClone(base);
  if (!offlineFallback) {
    tuneSeasonalCartoStyle(cloned, themeId, season);
    tunedStyleCache.set(tunedKey, structuredClone(cloned));
  }
  return { style: cloned, offlineFallback };
}

const PRUNED_BASEMAP_LAYER_PATTERNS = [
  'building',
  'aeroway',
  'airport',
  'tunnel_',
  'rail',
  'transit',
  'motorway',
  'one_way',
  'shield',
  'poi_',
  'boundary_',
  'natural_earth',
  'landcover_ice',
  'label_country',
  'label_state',
  'label_city_capital',
] as const;

function tuneSeasonalCartoStyle(style: StyleSpecification, themeId: GlobusThemeId, season: SeasonId): void {
  const isDark = themeId === 'night' || themeId === 'realistic';
  // Drop ~75 unused layers (airports, subways, tunnels, US shields, POIs, duplicate OSM buildings) for >60% lighter WebGL
  style.layers = (style.layers ?? []).filter((layer) => {
    const id = layer.id.toLowerCase();
    return !PRUNED_BASEMAP_LAYER_PATTERNS.some((pat) => id.includes(pat));
  });
  const layers = style.layers;

  const waterColor = isDark
    ? season === 'winter' ? '#406a8a' : '#2e5575'
    : season === 'winter' ? '#b8dcf2' : season === 'autumn' ? '#70b4d1' : '#6cccf0';
  const parkColor = isDark
    ? season === 'winter' ? '#314758' : season === 'autumn' ? '#493c2f' : '#2a4a43'
    : season === 'winter' ? '#e1eef7' : season === 'autumn' ? '#e5be78' : season === 'spring' ? '#bae8b0' : '#a7e29e';
  const landColor = isDark
    ? season === 'winter' ? '#2a394b' : season === 'autumn' ? '#312c2b' : '#243242'
    : season === 'winter' ? '#f2f7fc' : season === 'autumn' ? '#f5ebd6' : season === 'spring' ? '#eff7e8' : '#f4f2e6';

  for (const layer of layers) {
    if (!layer.paint || typeof layer.paint !== 'object') continue;
    const paint = layer.paint as Record<string, unknown>;
    const id = layer.id.toLowerCase();

    if (layer.type === 'background') {
      paint['background-color'] = landColor;
    } else if (layer.type === 'fill') {
      if (id.includes('water')) {
        paint['fill-color'] = waterColor;
      } else if (id.includes('park') || id.includes('wood') || id.includes('forest') || id.includes('landcover') || id.includes('grass')) {
        paint['fill-color'] = parkColor;
      } else if (isDark && (id.includes('residential') || id.includes('landuse') || id.includes('urban'))) {
        paint['fill-color'] = '#2a394c';
      }
    } else if (isDark && layer.type === 'line') {
      if (id.includes('water')) {
        paint['line-color'] = waterColor;
      } else if (id.includes('casing')) {
        paint['line-color'] = '#1f2b3a';
      } else if (id.includes('trunk') || id.includes('primary') || id.includes('secondary') || id.includes('major')) {
        paint['line-color'] = '#556a86';
      } else if (id.includes('road') || id.includes('highway') || id.includes('street') || id.includes('minor') || id.includes('service') || id.includes('path')) {
        paint['line-color'] = '#41536b';
      }
    } else if (isDark && layer.type === 'symbol') {
      paint['text-color'] = '#dce7f3';
      paint['text-halo-color'] = 'rgba(28, 39, 54, 0.88)';
      paint['text-halo-width'] = 1.4;
    }
  }
}

const ROLE_COLORS_DAY: Record<BuildingRole, string> = {
  residential: '#e8a287',
  culture: '#d9726e',
  civic: '#7094c2',
  school: '#ecc063',
  medical: '#5dbcb3',
  shop: '#ec8d64',
  industrial: '#97a9ba',
};

const ROLE_COLORS_DARK: Record<BuildingRole, string> = {
  residential: '#987265',
  culture: '#a86568',
  civic: '#6482a6',
  school: '#ba9754',
  medical: '#4d968f',
  shop: '#b67457',
  industrial: '#6e7f91',
};

export type BuildingDisplayMode = 'auto-lod' | 'hero-only' | 'all-3d';

export function isHeroBuilding(b: VillageRealBuilding): boolean {
  return Boolean(b.name?.trim()) || b.role !== 'residential';
}

const HERO_BUILDINGS: readonly VillageRealBuilding[] = ALEX_REAL_BUILDINGS.filter(
  (b) => b.id !== SCHOOL_BUILDING_ID && isHeroBuilding(b),
);

const RESIDENTIAL_BUILDINGS: readonly VillageRealBuilding[] = ALEX_REAL_BUILDINGS.filter(
  (b) => b.id !== SCHOOL_BUILDING_ID && !isHeroBuilding(b),
);

const COTTAGE_CALM_DAY = ['#d8c1a6', '#cfb597', '#dfcab0', '#c7ab8c'] as const;
const COTTAGE_CALM_WINTER_DAY = ['#b8d1ea', '#aec9e5', '#c4daf0', '#a4c2e0'] as const;
const COTTAGE_CALM_DARK = ['#5c6f85', '#65788f', '#54667b', '#6c8096'] as const;

function closeRing(ring: readonly (readonly [number, number])[]): number[][] {
  const pts = ring.map(([lon, lat]) => [lon, lat]);
  if (pts.length > 0 && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1])) {
    pts.push(pts[0]);
  }
  return pts;
}

export function buildHeroBuildings3dGeoJson(
  season: SeasonId,
  isDark: boolean,
  onlyIds?: ReadonlySet<string> | null,
): GeoJSONSourceSpecification['data'] {
  if (!onlyIds) {
    const cacheKey = `${season}:${isDark ? 1 : 0}`;
    const cached = heroBuildingsCache.get(cacheKey);
    if (cached) return cached;
  }
  const list = onlyIds
    ? ALEX_REAL_BUILDINGS.filter((b) => onlyIds.has(b.id))
    : HERO_BUILDINGS;
  const fc: GeoJSONSourceSpecification['data'] = {
    type: 'FeatureCollection',
    features: list.map((b) => {
      const color =
        season === 'winter'
          ? (isDark ? ROLE_COLORS_DARK[b.role] : '#9cc2e6')
          : (isDark ? ROLE_COLORS_DARK[b.role] : ROLE_COLORS_DAY[b.role]);
      return {
        type: 'Feature',
        properties: {
          id: b.id,
          name: b.name ?? '',
          role: b.role,
          height: Math.max(5.5, Math.round(b.levels * 4.8)),
          color,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [closeRing(b.ring)],
        },
      };
    }),
  };
  if (!onlyIds) {
    heroBuildingsCache.set(`${season}:${isDark ? 1 : 0}`, fc);
  }
  return fc;
}

/** Full-area scrim polygon for washing the basemap in a calm white/night veil when a collection is active (Note 27). */
export function buildCollectionVeilGeoJson(): GeoJSONSourceSpecification['data'] {
  if (cachedCollectionVeilGeoJson) return cachedCollectionVeilGeoJson;
  cachedCollectionVeilGeoJson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: 'collection-veil' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [42.0, 50.1],
              [42.45, 50.1],
              [42.45, 50.5],
              [42.0, 50.5],
              [42.0, 50.1],
            ],
          ],
        },
      },
    ],
  };
  return cachedCollectionVeilGeoJson;
}

export const EMPTY_GEOJSON: GeoJSONSourceSpecification['data'] = {
  type: 'FeatureCollection',
  features: [],
};

export function buildResidentialBuildingsGeoJson(season: SeasonId, isDark: boolean): GeoJSONSourceSpecification['data'] {
  const cacheKey = `${season}:${isDark ? 1 : 0}`;
  const cached = residentialBuildingsCache.get(cacheKey);
  if (cached) return cached;
  const palette = isDark
    ? COTTAGE_CALM_DARK
    : season === 'winter'
      ? COTTAGE_CALM_WINTER_DAY
      : COTTAGE_CALM_DAY;
  const fc: GeoJSONSourceSpecification['data'] = {
    type: 'FeatureCollection',
    features: RESIDENTIAL_BUILDINGS.map((b, idx) => ({
      type: 'Feature',
      properties: {
        id: b.id,
        height: Math.max(3.2, Math.min(5.4, Math.round(b.levels * 3.4 * 10) / 10)),
        color: palette[idx & 3],
      },
      geometry: {
        type: 'Polygon',
        coordinates: [closeRing(b.ring)],
      },
    })),
  };
  residentialBuildingsCache.set(cacheKey, fc);
  return fc;
}

export function buildOutlineGeoJson(): GeoJSONSourceSpecification['data'] {
  if (cachedOutlineGeoJson) return cachedOutlineGeoJson;
  cachedOutlineGeoJson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Станица Алексеевская' },
        geometry: {
          type: 'Polygon',
          coordinates: [ALEX_VILLAGE_OUTLINE.map(([lon, lat]) => [lon, lat])],
        },
      },
    ],
  };
  return cachedOutlineGeoJson;
}

export function buildTsaplinoIceGeoJson(): GeoJSONSourceSpecification['data'] {
  if (cachedTsaplinoIceGeoJson) return cachedTsaplinoIceGeoJson;
  cachedTsaplinoIceGeoJson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Озеро Цаплино' },
        geometry: {
          type: 'Polygon',
          coordinates: [ALEX_TSAPLINO_POLY.map(([lon, lat]) => [lon, lat])],
        },
      },
    ],
  };
  return cachedTsaplinoIceGeoJson;
}

export function buildZonesGeoJson(): GeoJSONSourceSpecification['data'] {
  if (cachedZonesGeoJson) return cachedZonesGeoJson;
  cachedZonesGeoJson = {
    type: 'FeatureCollection',
    features: ALEX_ZONES.map((z) => ({
      type: 'Feature',
      properties: { id: z.id, name: z.name, kind: z.kind, color: z.accentColor },
      geometry: {
        type: 'Polygon',
        coordinates: [z.ring.map(([lon, lat]) => [lon, lat])],
      },
    })),
  };
  return cachedZonesGeoJson;
}

export function buildInfluenceAreasGeoJson(
  season: SeasonId,
  activeLayers: ReadonlySet<InfluenceLayerId>,
): GeoJSONSourceSpecification['data'] {
  const areas = getInfluenceAreasForSeason(season).filter((a) => activeLayers.has(a.layer));
  const features = areas.map((a) => ({
    type: 'Feature' as const,
    properties: { id: a.id, name: `${a.emoji} ${a.name}`, color: a.accentColor },
    geometry: {
      type: 'Polygon' as const,
      coordinates: [a.ring.map(([lon, lat]) => [lon, lat])],
    },
  }));

  if (activeLayers.has('events') || activeLayers.has('shops')) {
    features.push({
      type: 'Feature' as const,
      properties: {
        id: FRIDAY_BAZAAR_ZONE.id,
        name: `🧺 ${FRIDAY_BAZAAR_ZONE.name}`,
        color: FRIDAY_BAZAAR_ZONE.accentColor,
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [FRIDAY_BAZAAR_ZONE.ring.map(([lon, lat]) => [lon, lat])],
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export function buildPowerLinesGeoJson(_show: boolean): GeoJSONSourceSpecification['data'] {
  // Power lines intentionally disabled: replaced by practical RES office & local electricians directory
  return {
    type: 'FeatureCollection',
    features: [],
  };
}

export function buildRunningRoutesGeoJson(
  season: SeasonId,
  activeLayers: ReadonlySet<InfluenceLayerId>,
): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: getRoutesForActiveLayers(season, activeLayers).map((r) => ({
      type: 'Feature',
      properties: { id: r.id, name: `${r.name} · ${r.distanceKm} км`, color: r.accentColor },
      geometry: {
        type: 'LineString',
        coordinates: r.pts.map(([lon, lat]) => [lon, lat]),
      },
    })),
  };
}

export function buildMinibusRouteGeoJson(show: boolean): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: show
      ? [
          {
            type: 'Feature',
            properties: { id: 'minibus-arrival-route', name: 'Заезд 05:45 со стороны Усть-Бузулука → Поликлиника' },
            geometry: {
              type: 'LineString',
              coordinates: MINIBUS_ARRIVAL_ROUTE.map(([lon, lat]) => [lon, lat]),
            },
          },
          {
            type: 'Feature',
            properties: { id: 'minibus-exit-route', name: 'Выезд маршрутки 06:00 → АЗС Лукойл' },
            geometry: {
              type: 'LineString',
              coordinates: MINIBUS_EXIT_ROUTE.map(([lon, lat]) => [lon, lat]),
            },
          },
        ]
      : [],
  };
}

export function buildVillageArcsGeoJson(
  arcs: readonly GlobusArc[],
  activePinId: string | null = null,
): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: arcs.map((a) => ({
      type: 'Feature',
      properties: { active: a.from.id === activePinId || a.to.id === activePinId ? 1 : 0 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.from.lon, a.from.lat],
          [a.to.lon, a.to.lat],
        ],
      },
    })),
  };
}

export interface HybridStyleOverlayOpts {
  readonly season: SeasonId;
  readonly isDark: boolean;
  readonly showZones: boolean;
  readonly activeLayers: ReadonlySet<InfluenceLayerId>;
  readonly activeBuildingId: string | null;
  readonly buildingMode: BuildingDisplayMode;
  readonly arcsGeoJson: GeoJSONSourceSpecification['data'];
}

/** Appends 2.5D GPU-extruded hero buildings + zoom-adaptive 2D->3D residential buildings to MapLibre style. */
export function appendHybridCityLayersToStyle(style: StyleSpecification, opts: HybridStyleOverlayOpts): void {
  const mode = opts.buildingMode;
  style.sources = {
    ...style.sources,
    'alex-outline-src': { type: 'geojson', data: buildOutlineGeoJson() },
    'alex-tsaplino-src': { type: 'geojson', data: buildTsaplinoIceGeoJson() },
    'alex-zones-src': { type: 'geojson', data: buildZonesGeoJson() },
    'alex-influence-src': { type: 'geojson', data: buildInfluenceAreasGeoJson(opts.season, opts.activeLayers) },
    'alex-power-src': { type: 'geojson', data: buildPowerLinesGeoJson(opts.activeLayers.has('power-grid')) },
    'alex-running-src': { type: 'geojson', data: buildRunningRoutesGeoJson(opts.season, opts.activeLayers) },
    'alex-minibus-src': { type: 'geojson', data: buildMinibusRouteGeoJson(opts.activeLayers.has('minibus')) },
    'alex-hero-buildings-src': { type: 'geojson', data: buildHeroBuildings3dGeoJson(opts.season, opts.isDark) },
    'alex-veil-src': { type: 'geojson', data: buildCollectionVeilGeoJson() },
    'alex-focused-buildings-src': { type: 'geojson', data: EMPTY_GEOJSON },
    'alex-residential-src': {
      type: 'geojson',
      // Always populate all 3,180+ real OSM + Microsoft 2026 residential footprints so houses never disappear!
      // (Rendered as lightweight flat 2D fills in hero-only & far auto-lod, and 3D extrusions on close zoom / all-3d.)
      data: buildResidentialBuildingsGeoJson(opts.season, opts.isDark),
      tolerance: 0.35,
      buffer: 32,
    },
    'alex-school-courtyard-src': { type: 'geojson', data: buildSchoolCourtyardGeoJson() },
    'alex-arch-landmarks-src': {
      type: 'geojson',
      data: buildArchitecturalLandmarksGeoJson(opts.season, opts.isDark, opts.activeBuildingId),
    },
    'alex-arcs-src': { type: 'geojson', data: opts.arcsGeoJson },
  };

  style.layers = [
    ...(style.layers ?? []),
    {
      id: 'alex-tsaplino-ice',
      type: 'fill',
      source: 'alex-tsaplino-src',
      paint: {
        'fill-color': '#e0f2fe',
        'fill-opacity': opts.season === 'winter' ? 0.45 : 0,
      },
    },
    {
      id: 'alex-outline-line',
      type: 'line',
      source: 'alex-outline-src',
      paint: {
        'line-color': opts.season === 'winter' ? '#60a5fa' : opts.season === 'autumn' ? '#d97706' : '#16a34a',
        'line-width': 2.2,
        'line-dasharray': [5, 4],
        'line-opacity': 0.75,
      },
    },
    {
      id: 'alex-zones-fill',
      type: 'fill',
      source: 'alex-zones-src',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': opts.showZones ? 0.16 : 0 },
    },
    {
      id: 'alex-zones-line',
      type: 'line',
      source: 'alex-zones-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': opts.showZones ? 2 : 0 },
    },
    {
      id: 'alex-school-courtyard-fill',
      type: 'fill',
      source: 'alex-school-courtyard-src',
      paint: {
        'fill-color': opts.isDark ? '#4b5563' : opts.season === 'winter' ? '#dbeafe' : '#efe3c6',
        'fill-opacity': 0.85,
      },
    },
    {
      id: 'alex-school-courtyard-line',
      type: 'line',
      source: 'alex-school-courtyard-src',
      paint: {
        'line-color': opts.isDark ? '#94a3b8' : '#b4533c',
        'line-width': 1.2,
        'line-opacity': 0.65,
      },
    },
    {
      id: 'alex-residential-2d',
      type: 'fill',
      source: 'alex-residential-src',
      minzoom: 12.0,
      layout: {
        visibility: mode === 'all-3d' ? 'none' : 'visible',
      },
      paint: {
        'fill-color': [
          'case',
          ['==', ['get', 'id'], opts.activeBuildingId ?? ''],
          '#f59e0b',
          ['get', 'color'],
        ],
        'fill-outline-color': opts.isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(71, 85, 105, 0.32)',
        'fill-opacity':
          mode === 'hero-only'
            ? ['interpolate', ['linear'], ['zoom'], 12.0, 0.45, 13.8, opts.isDark ? 0.62 : 0.68]
            : ['interpolate', ['linear'], ['zoom'], 12.0, 0.48, 14.0, opts.isDark ? 0.68 : 0.74, 15.2, 0.45, 15.7, 0],
      },
    },
    {
      id: 'alex-residential-3d',
      type: 'fill-extrusion',
      source: 'alex-residential-src',
      minzoom: mode === 'all-3d' ? 12.0 : 15.1,
      layout: {
        visibility: mode === 'hero-only' ? 'none' : 'visible',
      },
      paint: {
        'fill-extrusion-color': [
          'case',
          ['==', ['get', 'id'], opts.activeBuildingId ?? ''],
          '#f59e0b',
          ['get', 'color'],
        ],
        'fill-extrusion-height':
          mode === 'all-3d'
            ? ['get', 'height']
            : ['interpolate', ['linear'], ['zoom'], 15.1, 0, 15.9, ['get', 'height']],
        'fill-extrusion-base': 0,
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': opts.isDark ? 0.8 : 0.86,
      },
    },
    {
      id: 'alex-hero-buildings-3d',
      type: 'fill-extrusion',
      source: 'alex-hero-buildings-src',
      minzoom: 12.2,
      paint: {
        'fill-extrusion-color': [
          'case',
          ['==', ['get', 'id'], opts.activeBuildingId ?? ''],
          '#f59e0b',
          ['get', 'color'],
        ],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': opts.isDark ? 0.9 : 0.94,
      },
    },
    {
      id: 'alex-arch-landmarks-3d',
      type: 'fill-extrusion',
      source: 'alex-arch-landmarks-src',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': 0.97,
      },
    },
    // Soft white/night scrim veil over basemap & background buildings when a collection is focused (Note 27)
    {
      id: 'alex-collection-veil',
      type: 'fill',
      source: 'alex-veil-src',
      paint: {
        'fill-color': opts.isDark ? '#1e2c3f' : '#ffffff',
        'fill-opacity': 0,
      },
    },
    // Active collection zones, routes & highlighted buildings render CRISP above the white veil!
    {
      id: 'alex-influence-fill',
      type: 'fill',
      source: 'alex-influence-src',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.08 },
    },
    {
      id: 'alex-influence-line',
      type: 'line',
      source: 'alex-influence-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': 0.48, 'line-dasharray': [5, 4] },
    },
    {
      id: 'alex-power-glow',
      type: 'line',
      source: 'alex-power-src',
      paint: { 'line-color': '#facc15', 'line-width': 7, 'line-opacity': 0.28 },
    },
    {
      id: 'alex-power-line',
      type: 'line',
      source: 'alex-power-src',
      paint: { 'line-color': '#eab308', 'line-width': 2.8, 'line-dasharray': [3, 2] },
    },
    {
      id: 'alex-running-glow',
      type: 'line',
      source: 'alex-running-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': 8, 'line-opacity': 0.24 },
    },
    {
      id: 'alex-running-line',
      type: 'line',
      source: 'alex-running-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': 3.4, 'line-dasharray': [2.5, 2] },
    },
    {
      id: 'alex-minibus-glow',
      type: 'line',
      source: 'alex-minibus-src',
      paint: { 'line-color': '#38bdf8', 'line-width': 8, 'line-opacity': 0.24 },
    },
    {
      id: 'alex-minibus-line',
      type: 'line',
      source: 'alex-minibus-src',
      paint: { 'line-color': '#0284c7', 'line-width': 3, 'line-dasharray': [3, 2] },
    },
    {
      id: 'alex-focused-buildings-3d',
      type: 'fill-extrusion',
      source: 'alex-focused-buildings-src',
      minzoom: 12.2,
      paint: {
        'fill-extrusion-color': [
          'case',
          ['==', ['get', 'id'], opts.activeBuildingId ?? ''],
          '#f59e0b',
          ['get', 'color'],
        ],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-opacity': 0.97,
      },
    },
    {
      id: 'alex-arcs-line',
      type: 'line',
      source: 'alex-arcs-src',
      paint: {
        'line-color': ['case', ['==', ['get', 'active'], 1], '#f59e0b', '#0ea5e9'],
        'line-width': ['case', ['==', ['get', 'active'], 1], 3, 2],
        'line-dasharray': [2, 2],
      },
    },
  ];
}
