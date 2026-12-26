import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { formatGeoCoords } from '@lemon/globus-contracts';
import { BuildingRole } from '../data/alexeyevskaya-geometry';
import { evaluateArchetypeThread } from '../data/archetype-threads.data';
import {
  ALEX_RUNNING_ROUTES,
  ALEX_THEMATIC_SPOTS,
  ELECTRICITY_SERVICE_INFO,
  InfluenceLayerId,
  MONTH_SHORT_RU,
  ThematicSpotDef,
  evaluateHarvestWindow,
} from '../data/archetypes-layers';
import {
  VillageShopDef,
  evaluateShopStatus,
  findShopByBuildingId,
  getLinkedShopsForLayer,
} from '../data/shops-catalog';
import { SeasonId } from '../data/village-seasons';
import { VillageBusItem } from '../data/village-bus.service';
import { VillageNewyearCardComponent } from './village-newyear-card.component';
import { VillageThreadPanelComponent } from './village-thread-panel.component';
import { VillageSelectedEntity } from './village-viewport';

const ROLE_LABELS: Record<BuildingRole, { icon: string; label: string; color: string }> = {
  residential: { icon: '🏠', label: 'Жилое здание', color: '#d48b6a' },
  culture: { icon: '🎭', label: 'Культура', color: '#b84a4a' },
  civic: { icon: '🏛️', label: 'Муниципальное здание', color: '#4b6c94' },
  school: { icon: '🏫', label: 'Образование', color: '#d99a2e' },
  medical: { icon: '🏥', label: 'Медицина', color: '#2e948c' },
  shop: { icon: '🏪', label: 'Торговля и сервис', color: '#d6673c' },
  industrial: { icon: '🏭', label: 'Хозяйственное здание', color: '#7d8c9c' },
};

@Component({
  selector: 'app-village-detail-card',
  standalone: true,
  imports: [VillageThreadPanelComponent, VillageNewyearCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-detail-card.component.html',
})
export class VillageDetailCardComponent {
  readonly monthsShort = MONTH_SHORT_RU;
  readonly electricityService = ELECTRICITY_SERVICE_INFO;

  readonly entity = input.required<VillageSelectedEntity>();
  readonly season = input<SeasonId>('summer');
  readonly isDark = input(false);
  readonly canPost = input(false);
  readonly activeLayers = input<ReadonlySet<InfluenceLayerId>>(new Set());
  readonly busItems = input<readonly VillageBusItem[]>([]);
  readonly focusDetached = input(false);

  readonly closed = output<void>();
  readonly recenterFocus = output<void>();
  readonly toggleLayer = output<InfluenceLayerId>();
  readonly selectEntity = output<VillageSelectedEntity>();
  readonly openArchetypeById = output<string>();
  readonly jumpToThreadPlace = output<{ placeId: string; kind: 'herb' | 'area' }>();
  readonly replayMinibus = output<void>();
  readonly createNoteAt = output<{ lat: number; lon: number; event: MouseEvent }>();

  readonly herbGalleryIndex = signal(0);

  constructor() {
    effect(() => {
      this.entity();
      this.herbGalleryIndex.set(0);
    }, { allowSignalWrites: true });
  }

  readonly borderColor = computed(() => {
    const e = this.entity();
    switch (e.kind) {
      case 'archetype':
        return `${e.state.archetype.accentColor}88`;
      case 'npc':
        return `${e.npc.accentColor}88`;
      case 'shop':
        return `${e.status.dotColor}99`;
      case 'thematic':
        return `${e.spot.accentColor}99`;
      case 'fishing':
        return `${e.spot.accentColor}88`;
      case 'herb':
        return `${e.herb.accentColor}88`;
      case 'minibus':
        return `${e.stop.accentColor}99`;
      case 'event':
        return `${e.event.accentColor}88`;
      case 'power':
        return '#eab30899';
      case 'building':
        return `${ROLE_LABELS[e.building.role].color}99`;
      case 'landmark':
        return `${e.landmark.accentColor}88`;
      case 'zone':
        return `${e.zone.accentColor}88`;
    }
  });

  readonly linkedBuildingShop = computed(() => {
    const e = this.entity();
    if (e.kind !== 'building') return null;
    const shop = findShopByBuildingId(e.building.id);
    if (!shop) return null;
    return { shop, status: evaluateShopStatus(shop) };
  });

  /** Shared village shops + extra thematic spots & routes belonging to the selected archetype. */
  readonly archetypeBundle = computed(() => {
    const e = this.entity();
    if (e.kind !== 'archetype') return null;
    const layer = e.state.archetype.influenceLayer;
    if (!layer) return null;
    const now = new Date();
    const sharedShops = getLinkedShopsForLayer(layer).map((shop) => ({
      shop,
      status: evaluateShopStatus(shop, now),
    }));
    const extraSpots = ALEX_THEMATIC_SPOTS.filter(
      (s) => s.layer === layer && s.seasons.includes(this.season()),
    );
    const routes = ALEX_RUNNING_ROUTES.filter(
      (r) => r.layer === layer && r.seasons.includes(this.season()),
    );
    if (!sharedShops.length && !extraSpots.length && !routes.length) return null;
    return { sharedShops, extraSpots, routes };
  });

  readonly archetypeThread = computed(() => {
    const e = this.entity();
    if (e.kind !== 'archetype') return null;
    return evaluateArchetypeThread(e.state.archetype.id, this.season());
  });

  readonly herbWindowStatus = computed(() => {
    const e = this.entity();
    if (e.kind !== 'herb') return null;
    return evaluateHarvestWindow(e.herb.months, this.season());
  });

  readonly isNewYearEvent = computed(() => {
    const e = this.entity();
    return e.kind === 'event' && (e.event.id === 'event-winter-santa' || e.event.id === 'event-winter-tree');
  });

  readonly linkedBusItems = computed<readonly VillageBusItem[]>(() => {
    const e = this.entity();
    const all = this.busItems();
    if (!all.length) return [];
    if (e.kind === 'building') {
      const shop = findShopByBuildingId(e.building.id);
      return all.filter((m) => m.placeId === e.building.id || (shop && m.placeId === shop.id)).slice(0, 3);
    }
    if (e.kind === 'shop') {
      return all.filter((m) => m.placeId === e.shop.id || (e.shop.buildingId && m.placeId === e.shop.buildingId)).slice(0, 3);
    }
    if (e.kind === 'landmark') {
      return all.filter((m) => m.placeId === e.landmark.id).slice(0, 3);
    }
    return [];
  });

  readonly activeHerbPhoto = computed(() => {
    const e = this.entity();
    if (e.kind !== 'herb' || e.herb.gallery.length === 0) return null;
    const idx = this.herbGalleryIndex() % e.herb.gallery.length;
    return e.herb.gallery[idx];
  });

  stepHerbGallery(delta: number, total: number): void {
    if (total <= 1) return;
    this.herbGalleryIndex.update((i) => (i + delta + total) % total);
  }

  openShop(shop: VillageShopDef): void {
    this.selectEntity.emit({ kind: 'shop', shop, status: evaluateShopStatus(shop) });
  }

  openThematicSpot(spot: ThematicSpotDef): void {
    this.selectEntity.emit({ kind: 'thematic', spot });
  }

  roleMeta(role: BuildingRole): { icon: string; label: string; color: string } {
    return ROLE_LABELS[role];
  }

  coords(lat: number, lon: number): string {
    return formatGeoCoords({ lat, lon });
  }
}
