import { GeoLonLat, GeoPoint } from '../contracts/map-pack.contracts';

interface PrecomputedPolyline {
  readonly segLens: readonly number[];
  readonly totalLen: number;
}

const POLYLINE_CACHE = new WeakMap<readonly GeoLonLat[], PrecomputedPolyline>();

function getPrecomputedPolyline(pts: readonly GeoLonLat[]): PrecomputedPolyline {
  let cached = POLYLINE_CACHE.get(pts);
  if (cached) return cached;
  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(d);
    totalLen += d;
  }
  cached = { segLens, totalLen };
  POLYLINE_CACHE.set(pts, cached);
  return cached;
}

/**
 * Zero-allocation cached polyline sampler for both ambient NPC loops and compacted DailyRouteStory playback.
 */
export function sampleGeoPolyline(
  pts: readonly GeoLonLat[],
  progress01: number,
  fallback: GeoPoint = { lon: 42.1847, lat: 50.2906 },
): GeoPoint {
  if (pts.length < 2) {
    return { lon: pts[0]?.[0] ?? fallback.lon, lat: pts[0]?.[1] ?? fallback.lat };
  }
  const { segLens, totalLen } = getPrecomputedPolyline(pts);
  if (totalLen <= 0) return { lon: pts[0][0], lat: pts[0][1] };
  let target = (((progress01 % 1) + 1) % 1) * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (target <= len || i === segLens.length - 1) {
      const t = len > 0 ? target / len : 0;
      return {
        lon: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
        lat: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
      };
    }
    target -= len;
  }
  return { lon: pts[0][0], lat: pts[0][1] };
}
