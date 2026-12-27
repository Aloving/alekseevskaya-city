import { ALEX_LANDMARKS, VillageLandmarkDef } from './alexeyevskaya-data';
import { ALEX_REAL_BUILDINGS, BuildingRole, VillageRealBuilding } from './alexeyevskaya-geometry';
import {
  ALEX_SHOPS,
  ShopOpenStatus,
  VillageShopDef,
  evaluateShopStatus,
  findShopByBuildingId,
} from './shops-catalog';

export type PlaceListCategory = 'all' | 'civic' | 'social' | 'shop' | 'landmark';

export interface PlaceCategoryTab {
  readonly id: PlaceListCategory;
  readonly label: string;
  readonly icon: string;
}

export const PLACE_CATEGORY_TABS: readonly PlaceCategoryTab[] = [
  { id: 'all', label: 'Все', icon: '📍' },
  { id: 'civic', label: 'Учреждения', icon: '🏛️' },
  { id: 'social', label: 'Медицина и школа', icon: '🏥' },
  { id: 'shop', label: 'Магазины и сервис', icon: '🏪' },
  { id: 'landmark', label: 'Ориентиры', icon: '🧭' },
];

export type VillagePlaceEntryKind = 'building' | 'shop' | 'landmark';

export interface VillagePlaceEntry {
  readonly id: string;
  readonly kind: VillagePlaceEntryKind;
  readonly category: Exclude<PlaceListCategory, 'all'>;
  readonly name: string;
  readonly subtitle: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly building?: VillageRealBuilding;
  readonly shop?: VillageShopDef;
  readonly shopStatus?: ShopOpenStatus;
  readonly landmark?: VillageLandmarkDef;
  readonly searchText: string;
}

const BUILDING_ROLE_META: Record<
  BuildingRole,
  { icon: string; label: string; color: string; category: Exclude<PlaceListCategory, 'all'> }
> = {
  civic: { icon: '🏛️', label: 'Учреждение', color: '#4b6c94', category: 'civic' },
  culture: { icon: '🎭', label: 'Культура', color: '#b84a4a', category: 'civic' },
  school: { icon: '🏫', label: 'Образование', color: '#d99a2e', category: 'social' },
  medical: { icon: '🏥', label: 'Медицина', color: '#2e948c', category: 'social' },
  shop: { icon: '🏪', label: 'Торговля и сервис', color: '#d6673c', category: 'shop' },
  industrial: { icon: '🏭', label: 'Хозяйственное здание', color: '#7d8c9c', category: 'civic' },
  residential: { icon: '🏠', label: 'Здание', color: '#d48b6a', category: 'civic' },
};

function pickBuildingIcon(name: string, role: BuildingRole): string {
  const n = name.toLowerCase();
  if (n.includes('храм') || n.includes('церков')) return '⛪';
  if (n.includes('музей')) return '🏺';
  if (n.includes('пожар')) return '🚒';
  if (n.includes('суд') || n.includes('прокурат')) return '⚖️';
  if (n.includes('мвд') || n.includes('гибдд') || n.includes('миграц')) return '🚓';
  if (n.includes('детский сад')) return '🧸';
  if (n.includes('нотариус')) return '📜';
  if (n.includes('социальн') || n.includes('сфр')) return '🤝';
  return BUILDING_ROLE_META[role].icon;
}

function normalizePlaceName(name: string): string {
  return name.toLowerCase().replace(/[«»"„“']/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Builds the unified, deduplicated catalog of named OSM buildings, shops (with live open/closed hours),
 * and non-building village landmarks so buildings work independently of archetypes.
 */
export function buildVillagePlacesCatalog(nowDate = new Date()): readonly VillagePlaceEntry[] {
  const entries: VillagePlaceEntry[] = [];
  const usedShopIds = new Set<string>();

  // Deduplicate OSM buildings that share the exact same name (e.g. twin polygons for МВД or Лукойл),
  // keeping the larger primary footprint.
  const primaryNamedBuildings = new Map<string, VillageRealBuilding>();
  for (const b of ALEX_REAL_BUILDINGS) {
    const rawName = b.name?.trim();
    if (!rawName) continue;
    const key = normalizePlaceName(rawName);
    const existing = primaryNamedBuildings.get(key);
    if (!existing || b.area > existing.area) {
      primaryNamedBuildings.set(key, b);
    }
  }

  for (const b of primaryNamedBuildings.values()) {
    const linkedShop = findShopByBuildingId(b.id);
    if (linkedShop) {
      usedShopIds.add(linkedShop.id);
      const status = evaluateShopStatus(linkedShop, nowDate);
      entries.push({
        id: linkedShop.id,
        kind: 'shop',
        category: linkedShop.category === 'pharmacy' || linkedShop.category === 'medical' || linkedShop.category === 'vet' ? 'social' : 'shop',
        name: linkedShop.name,
        subtitle: `${status.badge} · ${linkedShop.addr}`,
        icon: linkedShop.icon,
        accentColor: status.dotColor,
        lat: linkedShop.lat,
        lon: linkedShop.lon,
        building: b,
        shop: linkedShop,
        shopStatus: status,
        searchText: `${linkedShop.name} ${linkedShop.shortLabel} ${linkedShop.addr} ${b.name ?? ''} ${linkedShop.services.join(' ')}`.toLowerCase(),
      });
      continue;
    }

    const meta = BUILDING_ROLE_META[b.role];
    const cleanName = b.name!.trim();
    const icon = pickBuildingIcon(cleanName, b.role);
    entries.push({
      id: b.id,
      kind: 'building',
      category: meta.category,
      name: cleanName,
      subtitle: b.addr || meta.label,
      icon,
      accentColor: meta.color,
      lat: b.cy,
      lon: b.cx,
      building: b,
      searchText: `${cleanName} ${b.addr ?? ''} ${meta.label}`.toLowerCase(),
    });
  }

  // Standalone shops not linked to a named OSM building polygon (e.g. «Клёвый»)
  for (const shop of ALEX_SHOPS) {
    if (usedShopIds.has(shop.id)) continue;
    const status = evaluateShopStatus(shop, nowDate);
    entries.push({
      id: shop.id,
      kind: 'shop',
      category: shop.category === 'pharmacy' || shop.category === 'medical' || shop.category === 'vet' ? 'social' : 'shop',
      name: shop.name,
      subtitle: `${status.badge} · ${shop.addr}`,
      icon: shop.icon,
      accentColor: status.dotColor,
      lat: shop.lat,
      lon: shop.lon,
      shop,
      shopStatus: status,
      searchText: `${shop.name} ${shop.shortLabel} ${shop.addr} ${shop.services.join(' ')}`.toLowerCase(),
    });
  }

  // Verified OSM point landmarks (traffic light, bridge, monument, stadium, lake, forest)
  for (const lm of ALEX_LANDMARKS) {
    entries.push({
      id: lm.id,
      kind: 'landmark',
      category: 'landmark',
      name: lm.title,
      subtitle: lm.subtitle,
      icon: lm.emoji,
      accentColor: lm.accentColor,
      lat: lm.lat,
      lon: lm.lon,
      landmark: lm,
      searchText: `${lm.title} ${lm.subtitle} ${lm.description}`.toLowerCase(),
    });
  }

  const categoryRank: Record<Exclude<PlaceListCategory, 'all'>, number> = {
    civic: 0,
    social: 1,
    shop: 2,
    landmark: 3,
  };

  return entries.sort(
    (a, b) => categoryRank[a.category] - categoryRank[b.category] || a.name.localeCompare(b.name, 'ru'),
  );
}

export function filterVillagePlaces(
  entries: readonly VillagePlaceEntry[],
  category: PlaceListCategory,
  query: string,
): readonly VillagePlaceEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (q && !item.searchText.includes(q)) return false;
    return true;
  });
}
