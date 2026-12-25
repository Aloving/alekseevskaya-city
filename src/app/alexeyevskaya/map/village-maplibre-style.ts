import type { GeoJSONSourceSpecification, StyleSpecification } from 'maplibre-gl';
import { GlobusArc, GlobusThemeId } from '@lemon/globus-contracts';

const STYLE_URLS: Record<'voyager' | 'positron' | 'dark', string> = {
  voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  positron: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
};

const styleCache = new Map<string, StyleSpecification>();

function pickStyleKey(themeId: GlobusThemeId): 'voyager' | 'positron' | 'dark' {
  if (themeId === 'night') return 'dark';
  if (themeId === 'realistic') return 'positron';
  return 'voyager';
}

function buildFallbackStyle(themeId: GlobusThemeId): StyleSpecification {
  const dark = themeId === 'night' || themeId === 'realistic';
  return {
    version: 8,
    sources: {},
    layers: [
      {
        id: 'fallback-bg',
        type: 'background',
        paint: { 'background-color': dark ? '#0b182e' : '#cfefff' },
      },
    ],
  };
}

/** Fetches and caches a CARTO vector style with graceful offline fallback. */
export async function loadMaplibreBasemap(themeId: GlobusThemeId): Promise<{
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
      base = buildFallbackStyle(themeId);
    }
  }
  const cloned = structuredClone(base);
  if (!offlineFallback) {
    tuneCartoThemeLayers(cloned, themeId);
  }
  return { style: cloned, offlineFallback };
}

function tuneCartoThemeLayers(style: StyleSpecification, themeId: GlobusThemeId): void {
  const layers = style.layers ?? [];
  for (const layer of layers) {
    if (!layer.paint || typeof layer.paint !== 'object') continue;
    const paint = layer.paint as Record<string, unknown>;
    if (themeId === 'cartoon' || themeId === 'pastel') {
      if (layer.id === 'water' && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#63ccf4' : '#9ee2f7';
      }
      if ((layer.id.includes('park') || layer.id.includes('landcover')) && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#a6e89b' : '#cdeed6';
      }
      if (layer.id === 'building-top' && layer.type === 'fill') {
        paint['fill-color'] = themeId === 'cartoon' ? '#f5e4c8' : '#f4eee8';
      }
    } else if (themeId === 'realistic') {
      if (layer.id === 'water' && layer.type === 'fill') {
        paint['fill-color'] = '#8dc3e6';
      }
      if (layer.id === 'building-top' && layer.type === 'fill') {
        paint['fill-color'] = '#d5dde8';
      }
    }
  }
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
