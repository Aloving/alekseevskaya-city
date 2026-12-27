import { InjectionToken, Provider } from '@angular/core';
import { CityMapPack } from '../contracts/map-pack.contracts';

/**
 * DI token supplying the active settlement map pack (center, camera bounds, buildings, landmarks, zones).
 * Allows core map/weather components to stay settlement-agnostic while defaulting to a provided pack.
 */
export const CITY_MAP_PACK = new InjectionToken<CityMapPack>('CITY_MAP_PACK');

export function provideCityMapPack(pack: CityMapPack): Provider {
  return {
    provide: CITY_MAP_PACK,
    useValue: pack,
  };
}
