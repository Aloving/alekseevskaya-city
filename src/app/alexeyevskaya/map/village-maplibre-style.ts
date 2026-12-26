import type { GeoJSONSourceSpecification, StyleSpecification } from 'maplibre-gl';
import { GlobusArc, GlobusThemeId } from '@lemon/globus-contracts';
import {
  ALEX_REAL_BUILDINGS,
  ALEX_TSAPLINO_POLY,
  ALEX_VILLAGE_OUTLINE,
  BuildingRole,
} from '../data/alexeyevskaya-geometry';
import {
  ALEX_ZONES,
} from '../data/alexeyevskaya-data';
import {
  ELECTRICIAN_POWER_LINES,
  InfluenceLayerId,
  getInfluenceAreasForSeason,
  getRoutesForActiveLayers,
} from '../data/archetypes-layers';
import { MINIBUS_EXIT_ROUTE } from '../data/minibus-schedule';
import { SeasonId } from '../data/village-seasons';

const STYLE_URLS: Record<'liberty' | 'positron', string> = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  positron: 'https://tiles.openfreemap.org/styles/positron',
};

const styleCache = new Map<string, StyleSpecification>();

function pickStyleKey(themeId: GlobusThemeId): 'liberty' | 'positron' {
  return themeId === 'night' || themeId === 'realistic' ? 'positron' : 'liberty';
}

function buildOsmRasterFallbackStyle(themeId: GlobusThemeId, season: SeasonId): StyleSpecification {
  const dark = themeId === 'night' || themeId === 'realistic';
  const bg = dark
    ? '#0f1b2d'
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
  }
  return { style: cloned, offlineFallback };
}

function tuneSeasonalCartoStyle(style: StyleSpecification, themeId: GlobusThemeId, season: SeasonId): void {
  const isDark = themeId === 'night' || themeId === 'realistic';
  const layers = style.layers ?? [];

  const waterColor = isDark
    ? season === 'winter' ? '#2c5475' : '#144468'
    : season === 'winter' ? '#b8dcf2' : season === 'autumn' ? '#70b4d1' : '#6cccf0';
  const parkColor = isDark
    ? season === 'winter' ? '#253c4a' : season === 'autumn' ? '#4a3520' : '#1d4938'
    : season === 'winter' ? '#e1eef7' : season === 'autumn' ? '#e5be78' : season === 'spring' ? '#bae8b0' : '#a7e29e';
  const landColor = isDark
    ? season === 'winter' ? '#1c2b3d' : season === 'autumn' ? '#241e19' : '#15222c'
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
      } else if (id.includes('building')) {
        // Hide flat base CARTO building fills inside village so our 2.5D extruded buildings shine cleanly
        paint['fill-opacity'] = 0.25;
      }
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
  residential: '#8a5948',
  culture: '#994444',
  civic: '#48688c',
  school: '#ad7f2b',
  medical: '#2f7e77',
  shop: '#aa5432',
  industrial: '#556677',
};

const COTTAGE_VARIATIONS_DAY = ['#eba286', '#ecc07d', '#8cc49e', '#8cbce0'] as const;
const COTTAGE_VARIATIONS_DARK = ['#8f5c4a', '#8f7245', '#4a7359', '#4c6d8a'] as const;

export function buildBuildings3dGeoJson(season: SeasonId, isDark: boolean): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: ALEX_REAL_BUILDINGS.map((b, idx) => {
      let color: string;
      if (season === 'winter') {
        color = isDark
          ? (b.role === 'residential' ? '#7b93ab' : ROLE_COLORS_DARK[b.role])
          : (b.role === 'residential' ? '#dce8f5' : '#cddff0');
      } else if (b.role === 'residential') {
        const set = isDark ? COTTAGE_VARIATIONS_DARK : COTTAGE_VARIATIONS_DAY;
        color = set[idx & 3];
      } else {
        color = isDark ? ROLE_COLORS_DARK[b.role] : ROLE_COLORS_DAY[b.role];
      }
      const ring = b.ring.map(([lon, lat]) => [lon, lat]);
      if (ring.length > 0 && (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1])) {
        ring.push(ring[0]);
      }
      return {
        type: 'Feature',
        properties: {
          id: b.id,
          name: b.name ?? '',
          role: b.role,
          height: Math.max(4.5, Math.round(b.levels * 4.8)),
          color,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      };
    }),
  };
}

export function buildOutlineGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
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
}

export function buildTsaplinoIceGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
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
}

export function buildZonesGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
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
}

export function buildInfluenceAreasGeoJson(
  season: SeasonId,
  activeLayers: ReadonlySet<InfluenceLayerId>,
): GeoJSONSourceSpecification['data'] {
  const areas = getInfluenceAreasForSeason(season).filter((a) => activeLayers.has(a.layer));
  return {
    type: 'FeatureCollection',
    features: areas.map((a) => ({
      type: 'Feature',
      properties: { id: a.id, name: `${a.emoji} ${a.name}`, color: a.accentColor },
      geometry: {
        type: 'Polygon',
        coordinates: [a.ring.map(([lon, lat]) => [lon, lat])],
      },
    })),
  };
}

export function buildPowerLinesGeoJson(show: boolean): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: show
      ? ELECTRICIAN_POWER_LINES.map((l) => ({
          type: 'Feature',
          properties: { id: l.id, name: l.name, voltage: l.voltageKv },
          geometry: {
            type: 'LineString',
            coordinates: l.pts.map(([lon, lat]) => [lon, lat]),
          },
        }))
      : [],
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
  readonly arcsGeoJson: GeoJSONSourceSpecification['data'];
}

/** Appends 2.5D GPU-extruded OSM buildings + seasonal influence GeoJSON layers to MapLibre style. */
export function appendHybridCityLayersToStyle(style: StyleSpecification, opts: HybridStyleOverlayOpts): void {
  style.sources = {
    ...style.sources,
    'alex-outline-src': { type: 'geojson', data: buildOutlineGeoJson() },
    'alex-tsaplino-src': { type: 'geojson', data: buildTsaplinoIceGeoJson() },
    'alex-zones-src': { type: 'geojson', data: buildZonesGeoJson() },
    'alex-influence-src': { type: 'geojson', data: buildInfluenceAreasGeoJson(opts.season, opts.activeLayers) },
    'alex-power-src': { type: 'geojson', data: buildPowerLinesGeoJson(opts.activeLayers.has('power-grid')) },
    'alex-running-src': { type: 'geojson', data: buildRunningRoutesGeoJson(opts.season, opts.activeLayers) },
    'alex-minibus-src': { type: 'geojson', data: buildMinibusRouteGeoJson(opts.activeLayers.has('minibus')) },
    'alex-buildings-src': { type: 'geojson', data: buildBuildings3dGeoJson(opts.season, opts.isDark) },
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
      id: 'alex-influence-fill',
      type: 'fill',
      source: 'alex-influence-src',
      paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.2 },
    },
    {
      id: 'alex-influence-line',
      type: 'line',
      source: 'alex-influence-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': 2.2, 'line-dasharray': [4, 3] },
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
      paint: { 'line-color': '#fb923c', 'line-width': 8, 'line-opacity': 0.25 },
    },
    {
      id: 'alex-running-line',
      type: 'line',
      source: 'alex-running-src',
      paint: { 'line-color': ['get', 'color'], 'line-width': 3.2, 'line-dasharray': [2.5, 2] },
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
      id: 'alex-buildings-3d',
      type: 'fill-extrusion',
      source: 'alex-buildings-src',
      paint: {
        'fill-extrusion-color': [
          'case',
          ['==', ['get', 'id'], opts.activeBuildingId ?? ''],
          '#f59e0b',
          ['get', 'color'],
        ],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': opts.isDark ? 0.88 : 0.92,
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
