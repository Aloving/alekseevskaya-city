import {
  CalloutCardAnchor,
  CalloutTarget,
  drawCalloutLeaderLine,
  drawCartographicHaloLabel,
  resolveDetailCardAnchor,
} from '@city-map-core';
import { BuildingRole } from '../data/alexeyevskaya-geometry';
import { VillageSelectedEntity } from './village-viewport';

export type { CalloutCardAnchor, CalloutTarget };
export {
  drawCalloutLeaderLine,
  drawCartographicHaloLabel,
  resolveDetailCardAnchor,
};

const BUILDING_ROLE_COLORS: Record<BuildingRole, string> = {
  residential: '#d48b6a',
  culture: '#b84a4a',
  civic: '#4b6c94',
  school: '#d99a2e',
  medical: '#2e948c',
  shop: '#d6673c',
  industrial: '#7d8c9c',
};

/** Adapter mapping v1 `VillageSelectedEntity` into core `CalloutTarget` with strict `entityKey`. */
export function resolveSelectedCalloutTarget(entity: VillageSelectedEntity | null): CalloutTarget | null {
  if (!entity) return null;
  switch (entity.kind) {
    case 'building':
      return { entityKey: `building:${entity.building.id}`, lat: entity.building.cy, lon: entity.building.cx, color: BUILDING_ROLE_COLORS[entity.building.role] };
    case 'shop':
      return { entityKey: `shop:${entity.shop.id}`, lat: entity.shop.lat, lon: entity.shop.lon, color: entity.status.dotColor };
    case 'landmark':
      return { entityKey: `landmark:${entity.landmark.id}`, lat: entity.landmark.lat, lon: entity.landmark.lon, color: entity.landmark.accentColor };
    case 'archetype':
      return { entityKey: `archetype:${entity.state.archetype.id}`, lat: entity.state.lat, lon: entity.state.lon, color: entity.state.archetype.accentColor };
    case 'npc':
      return { entityKey: `npc:${entity.npc.id}`, lat: entity.npc.lat, lon: entity.npc.lon, color: entity.npc.accentColor, npcId: entity.npc.id };
    case 'thematic':
      return { entityKey: `thematic:${entity.spot.id}`, lat: entity.spot.lat, lon: entity.spot.lon, color: entity.spot.accentColor };
    case 'fishing':
      return { entityKey: `fishing:${entity.spot.id}`, lat: entity.spot.lat, lon: entity.spot.lon, color: entity.spot.accentColor };
    case 'herb':
      return { entityKey: `herb:${entity.herb.id}`, lat: entity.herb.lat, lon: entity.herb.lon, color: entity.herb.accentColor };
    case 'minibus':
      return { entityKey: `minibus:${entity.stop.id}`, lat: entity.stop.lat, lon: entity.stop.lon, color: entity.stop.accentColor };
    case 'event':
      return { entityKey: `event:${entity.event.id}`, lat: entity.event.lat, lon: entity.event.lon, color: entity.event.accentColor };
    case 'events-hub':
      return { entityKey: 'events-hub', lat: 50.29125, lon: 42.18625, color: '#ec4899' };
    case 'beach':
      return { entityKey: `beach:${entity.beach.id}`, lat: entity.beach.lat, lon: entity.beach.lon, color: entity.beach.accentColor };
    case 'power':
      return { entityKey: `power:${entity.node.id}`, lat: entity.node.lat, lon: entity.node.lon, color: '#eab308' };
    case 'zone':
      return { entityKey: `zone:${entity.zone.id}`, lat: entity.zone.center.lat, lon: entity.zone.center.lon, color: entity.zone.accentColor };
  }
}
