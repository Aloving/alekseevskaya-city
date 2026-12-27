/**
 * Pluggable geographic settlement pack contracts for `@city-map-core`.
 * Keeps map rendering, camera, weather, and overlays decoupled from any single city's raw data.
 */

export type GeoLonLat = readonly [lon: number, lat: number];

export interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
}

export type GeoBounds = readonly [southWest: GeoLonLat, northEast: GeoLonLat];

export type CoreBuildingRole =
  | 'residential'
  | 'culture'
  | 'civic'
  | 'school'
  | 'medical'
  | 'shop'
  | 'industrial';

export interface CoreBuildingFootprint {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
  readonly levels: number;
  readonly role: CoreBuildingRole;
  readonly area: number;
  readonly ring: readonly GeoLonLat[];
  readonly name?: string;
  readonly addr?: string;
  readonly source?: string;
}

export interface CoreLandmark {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly lat: number;
  readonly lon: number;
  readonly accentColor: string;
  readonly description: string;
}

export interface CoreZone {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly center: GeoPoint;
  readonly ring: readonly GeoLonLat[];
  readonly description: string;
}

export interface CityMapCameraPreset {
  /** Default camera center [lon, lat] when map initializes or resets. */
  readonly initialCenter: GeoLonLat;
  readonly initialZoom: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly maxBounds: GeoBounds;
}

/**
 * Self-contained geographic module for one settlement (e.g. St. Alexeyevskaya).
 * Can be supplied to `@city-map-core` via `CITY_MAP_PACK` DI token in both v1 and v2 apps.
 */
export interface CityMapPack {
  readonly id: string;
  readonly name: string;
  readonly regionLabel: string;
  readonly center: GeoPoint;
  readonly camera: CityMapCameraPreset;
  readonly buildings: readonly CoreBuildingFootprint[];
  readonly buildingById: ReadonlyMap<string, CoreBuildingFootprint>;
  readonly landmarks: readonly CoreLandmark[];
  readonly zones: readonly CoreZone[];
}
