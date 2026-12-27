import { Provider } from '@angular/core';
import { CityMapPack, provideCityMapPack } from '@city-map-core';
import { ALEX_LANDMARKS, ALEX_VILLAGE_CENTER, ALEX_ZONES } from '../../alexeyevskaya/data/alexeyevskaya-data';
import { ALEX_BUILDING_BY_ID, ALEX_REAL_BUILDINGS } from '../../alexeyevskaya/data/alexeyevskaya-geometry';

/**
 * Pluggable settlement map pack for Stanitsa Alexeyevskaya (Volgograd Oblast).
 * Supplied to `@city-map-core` via DI so both v1 (village directory) and v2 (lemon-heroes sandbox)
 * can share the exact same underlying settlement map while layering completely different content on top.
 */
export const ALEXEYEVSKAYA_MAP_PACK: CityMapPack = {
  id: 'alekseevskaya',
  name: 'Станица Алексеевская',
  regionLabel: 'Волгоградская область · р. Бузулук',
  center: { lat: ALEX_VILLAGE_CENTER.lat, lon: ALEX_VILLAGE_CENTER.lon },
  camera: {
    initialCenter: [ALEX_VILLAGE_CENTER.lon + 0.001, ALEX_VILLAGE_CENTER.lat + 0.0008],
    initialZoom: 14.1,
    minZoom: 12.1,
    maxZoom: 18.2,
    maxBounds: [
      [42.11, 50.235],
      [42.265, 50.345],
    ],
  },
  buildings: ALEX_REAL_BUILDINGS,
  buildingById: ALEX_BUILDING_BY_ID,
  landmarks: ALEX_LANDMARKS,
  zones: ALEX_ZONES,
};

export function provideAlexeyevskayaMapPack(): Provider {
  return provideCityMapPack(ALEXEYEVSKAYA_MAP_PACK);
}
