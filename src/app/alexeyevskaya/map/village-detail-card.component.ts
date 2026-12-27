import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { formatGeoCoords } from '@lemon/globus-contracts';
import { AdminModeService } from '../data/admin-mode.service';
import { BuildingRole } from '../data/alexeyevskaya-geometry';
import { evaluateArchetypeThread } from '../data/archetype-threads.data';
import {
  ALEX_RUNNING_ROUTES,
  ALEX_SEASONAL_EVENTS,
  ALEX_THEMATIC_SPOTS,
  BUZULUK_BEACHES,
  BeachCardDef,
  CATTLE_HERDS,
  ELECTRICITY_SERVICE_INFO,
  GARDENER_PRODUCTS_GALLERY,
  HUNTING_SEASONS,
  InfluenceLayerId,
  MONTH_SHORT_RU,
  RunningRouteDef,
  SeasonalEventDef,
  ThematicSpotDef,
  evaluateHarvestWindow,
  evaluateHerdLiveStatus,
} from '../data/archetypes-layers';
import {
  findEnrichedBuilding,
  resolveChurchCalendarState,
} from '../data/building-directory';
import {
  VillageShopDef,
  evaluateShopStatus,
  findShopByBuildingId,
  getLinkedShopsForLayer,
} from '../data/shops-catalog';
import { SeasonId } from '../data/village-seasons';
import { VillageBusItem } from '../data/village-bus.service';
import { VillageClockService } from '../data/village-clock.service';
import { VillageNewyearCardComponent } from './village-newyear-card.component';
import { ThreadTabId, VillageThreadPanelComponent } from './village-thread-panel.component';
import { ModalNavHistoryEntry } from './village-view.component';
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

const SEASON_ORDER: readonly SeasonId[] = ['winter', 'spring', 'summer', 'autumn'];
const SEASON_NAMES_RU: Record<SeasonId, string> = {
  winter: 'Зима',
  spring: 'Весна',
  summer: 'Лето',
  autumn: 'Осень',
};

const CURATOR_AVATAR_MAP: Readonly<Record<string, string>> = {
  herbalist: 'avatars/av-denis.svg',
  mushroomer: 'avatars/av-sergey.svg',
  forester: 'avatars/av-petr.svg',
  runner: 'avatars/av-artem.svg',
  beachgoer: 'avatars/av-elena.svg',
  hunter: 'avatars/av-nikolay.svg',
  gardener: 'avatars/av-galina.svg',
  shepherd: 'avatars/av-vasily.svg',
  fisher: 'avatars/av-viktor.svg',
  farmer: 'avatars/av-ilya.svg',
};

@Component({
  selector: 'app-village-detail-card',
  standalone: true,
  imports: [NgTemplateOutlet, VillageThreadPanelComponent, VillageNewyearCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-detail-card.component.html',
})
export class VillageDetailCardComponent {
  readonly admin = inject(AdminModeService);
  readonly clock = inject(VillageClockService);
  readonly monthsShort = MONTH_SHORT_RU;
  readonly electricityService = ELECTRICITY_SERVICE_INFO;
  readonly beaches = BUZULUK_BEACHES;
  readonly huntingSeasons = HUNTING_SEASONS;
  readonly gardenerProducts = GARDENER_PRODUCTS_GALLERY;
  readonly cattleHerds = CATTLE_HERDS;

  readonly entity = input.required<VillageSelectedEntity>();
  readonly season = input<SeasonId>('summer');
  readonly isDark = input(false);
  readonly canPost = input(false);
  readonly activeLayers = input<ReadonlySet<InfluenceLayerId>>(new Set());
  readonly busItems = input<readonly VillageBusItem[]>([]);
  readonly focusDetached = input(false);
  readonly parentNav = input<ModalNavHistoryEntry | null>(null);
  readonly siblingCarousel = input<{ readonly index: number; readonly total: number } | null>(null);
  readonly threadTab = input<ThreadTabId>('comments');

  readonly closed = output<void>();
  readonly goBack = output<void>();
  readonly stepCarousel = output<number>();
  readonly focusPoint = output<{ lat: number; lon: number; zoom?: number }>();
  readonly recenterFocus = output<void>();
  readonly toggleLayer = output<InfluenceLayerId>();
  readonly selectEntity = output<VillageSelectedEntity>();
  readonly openRelatedPlace = output<{ buildingId?: string; shopId?: string }>();
  readonly openArchetypeById = output<string>();
  readonly threadTabChange = output<ThreadTabId>();
  readonly jumpToThreadPlace = output<{ placeId: string; kind: 'herb' | 'area' | 'thematic' | 'beach' }>();
  readonly replayMinibus = output<void>();
  readonly createNoteAt = output<{ lat: number; lon: number; event: MouseEvent }>();

  readonly herbGalleryIndex = signal(0);
  readonly activeShowcaseCatId = signal<string | null>(null);
  readonly churchLeafOffset = signal(0);
  readonly activeHerdId = signal<string>('herd-bridge');

  // Inline Admin Content Editor state
  readonly adminEditorOpen = signal(false);
  readonly editScheduleDraft = signal('');
  readonly editDescriptionDraft = signal('');
  readonly editTipsDraft = signal('');
  readonly editPhotoUrlDraft = signal('');
  readonly editPhotoCapDraft = signal('');

  readonly activeHerd = computed(() => {
    const id = this.activeHerdId();
    const herd = CATTLE_HERDS.find((h) => h.id === id) ?? CATTLE_HERDS[0];
    return {
      herd,
      status: evaluateHerdLiveStatus(herd, this.season(), this.clock.virtualDate()),
    };
  });

  readonly entityOverrideKey = computed<string>(() => {
    const e = this.entity();
    switch (e.kind) {
      case 'shop': return `shop:${e.shop.id}`;
      case 'building': return `building:${e.building.id}`;
      case 'thematic': return `thematic:${e.spot.id}`;
      case 'fishing': return `fishing:${e.spot.id}`;
      case 'herb': return `herb:${e.herb.id}`;
      case 'beach': return `beach:${e.beach.id}`;
      case 'event': return `event:${e.event.id}`;
      case 'landmark': return `landmark:${e.landmark.id}`;
      case 'archetype': return `archetype:${e.state.archetype.id}`;
      case 'minibus': return `minibus:${e.stop.id}`;
      case 'zone': return `zone:${e.zone.id}`;
      case 'power': return `power:${e.node.id}`;
      case 'npc': return `npc:${e.npc.id}`;
      case 'events-hub': return 'events-hub';
    }
  });

  readonly activeOverride = computed(() => this.admin.getOverride(this.entityOverrideKey()));

  constructor() {
    effect(() => {
      this.entity();
      this.herbGalleryIndex.set(0);
      this.activeShowcaseCatId.set(null);
      this.churchLeafOffset.set(0);
      this.adminEditorOpen.set(false);
    }, { allowSignalWrites: true });
  }

  ovSchedule(fallback: string): string {
    return this.activeOverride()?.scheduleText ?? fallback;
  }

  ovDescription(fallback: string): string {
    return this.activeOverride()?.description ?? fallback;
  }

  ovTips(fallback: string): string {
    return this.activeOverride()?.tips ?? fallback;
  }

  toggleAdminEditor(): void {
    if (!this.admin.isAdmin()) return;
    if (this.adminEditorOpen()) {
      this.adminEditorOpen.set(false);
      return;
    }
    const ov = this.activeOverride();
    const defaults = this.extractEditableDefaults();
    this.editScheduleDraft.set(ov?.scheduleText ?? defaults.scheduleText);
    this.editDescriptionDraft.set(ov?.description ?? defaults.description);
    this.editTipsDraft.set(ov?.tips ?? defaults.tips);
    this.editPhotoUrlDraft.set('');
    this.editPhotoCapDraft.set('');
    this.adminEditorOpen.set(true);
  }

  saveAdminEdits(event: Event): void {
    event.preventDefault();
    if (!this.admin.isAdmin()) return;
    const key = this.entityOverrideKey();
    const existing = this.admin.getOverride(key);
    const photoUrl = this.editPhotoUrlDraft().trim();
    const photoCap = this.editPhotoCapDraft().trim();
    const nextPhotos =
      photoUrl
        ? [
            {
              id: `admin-ent-ph-${Date.now()}`,
              url: photoUrl,
              caption: photoCap || 'Фото редакции',
              credit: 'Админ',
            },
            ...(existing?.extraPhotos ?? []),
          ]
        : existing?.extraPhotos;
    this.admin.saveOverride(key, {
      scheduleText: this.editScheduleDraft().trim() || undefined,
      description: this.editDescriptionDraft().trim() || undefined,
      tips: this.editTipsDraft().trim() || undefined,
      extraPhotos: nextPhotos,
    });
    this.editPhotoUrlDraft.set('');
    this.editPhotoCapDraft.set('');
    this.adminEditorOpen.set(false);
  }

  resetAdminEdits(): void {
    this.admin.clearOverride(this.entityOverrideKey());
    this.adminEditorOpen.set(false);
  }

  private extractEditableDefaults(): { scheduleText: string; description: string; tips: string } {
    const e = this.entity();
    switch (e.kind) {
      case 'shop':
        return { scheduleText: e.shop.scheduleText, description: e.shop.note, tips: e.shop.tips };
      case 'building': {
        const linked = this.linkedBuildingShop();
        if (linked) return { scheduleText: linked.shop.scheduleText, description: linked.shop.note, tips: linked.shop.tips };
        const prof = this.enrichedBuilding();
        if (prof) return { scheduleText: prof.scheduleText, description: prof.description, tips: prof.tips ?? '' };
        return { scheduleText: '', description: e.building.addr ?? '', tips: '' };
      }
      case 'thematic':
        return { scheduleText: e.spot.hoursText, description: e.spot.description, tips: e.spot.tips };
      case 'fishing':
        return { scheduleText: e.spot.depthHint, description: e.spot.description, tips: e.spot.safetyNote ?? '' };
      case 'herb':
        return { scheduleText: e.herb.harvestWindow, description: e.herb.description, tips: e.herb.tips };
      case 'beach':
        return { scheduleText: e.beach.bestTime, description: e.beach.description, tips: e.beach.waterHint };
      case 'event':
        return { scheduleText: e.event.scheduleBadge, description: e.event.description, tips: '' };
      case 'landmark':
        return { scheduleText: e.landmark.hours ?? '', description: e.landmark.description, tips: '' };
      case 'archetype':
        return { scheduleText: e.state.statusBadge, description: e.state.speech, tips: e.state.archetype.activeHint };
      case 'minibus':
        return { scheduleText: `${e.stop.boardingTime} → ${e.stop.departureTime}`, description: e.stop.destination, tips: e.stop.tips };
      default:
        return { scheduleText: '', description: '', tips: '' };
    }
  }

  readonly borderColor = computed(() => {
    const e = this.entity();
    switch (e.kind) {
      case 'archetype':
        return `${e.state.archetype.accentColor}88`;
      case 'events-hub':
        return '#ec489999';
      case 'beach':
        return `${e.beach.accentColor}99`;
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

  readonly isRichTabbedModal = computed(() => {
    const e = this.entity();
    if (e.kind === 'events-hub') return true;
    if (e.kind === 'archetype') {
      return Boolean(this.archetypeThread()) || e.state.archetype.id === 'electrician' || e.state.archetype.id === 'beachgoer' || e.state.archetype.id === 'hunter';
    }
    return false;
  });

  readonly linkedBuildingShop = computed(() => {
    const e = this.entity();
    if (e.kind !== 'building') return null;
    const shop = findShopByBuildingId(e.building.id);
    if (!shop) return null;
    return { shop, status: evaluateShopStatus(shop, this.clock.virtualDate()) };
  });

  readonly enrichedBuilding = computed(() => {
    const e = this.entity();
    if (e.kind !== 'building') return null;
    return findEnrichedBuilding(e.building.id);
  });

  readonly churchCalendar = computed(() =>
    resolveChurchCalendarState(new Date(), this.churchLeafOffset()),
  );

  readonly activeShopForShowcase = computed<VillageShopDef | null>(() => {
    const e = this.entity();
    if (e.kind === 'shop') return e.shop;
    if (e.kind === 'building') return this.linkedBuildingShop()?.shop ?? null;
    return null;
  });

  readonly selectedShowcaseCategory = computed(() => {
    const shop = this.activeShopForShowcase();
    const cats = shop?.showcase;
    if (!cats || cats.length === 0) return null;
    const pickedId = this.activeShowcaseCatId();
    return cats.find((c) => c.id === pickedId) ?? cats[0];
  });

  /** Events Hub modal data: current season events + upcoming next-season events (Note 4). */
  readonly eventsHubData = computed(() => {
    const s = this.season();
    const nextSeason = SEASON_ORDER[(SEASON_ORDER.indexOf(s) + 1) % SEASON_ORDER.length];
    const activeNow = ALEX_SEASONAL_EVENTS.filter((ev) => ev.season === 'all' || ev.season === s);
    const upcomingNext = ALEX_SEASONAL_EVENTS.filter((ev) => ev.season === nextSeason);
    const later = ALEX_SEASONAL_EVENTS.filter(
      (ev) => ev.season !== 'all' && ev.season !== s && ev.season !== nextSeason,
    );
    return {
      seasonName: SEASON_NAMES_RU[s],
      nextSeasonName: SEASON_NAMES_RU[nextSeason],
      activeNow,
      upcomingNext,
      later,
    };
  });

  /** Hunting seasons with live open/upcoming status for the Hunting modal (Note 18). */
  readonly evaluatedHuntingSeasons = computed(() => {
    const s = this.season();
    return HUNTING_SEASONS.map((hs) => ({
      ...hs,
      window: evaluateHarvestWindow(hs.months, s),
    }));
  });

  /** Shared village shops + extra thematic spots & routes belonging to the selected archetype. */
  readonly archetypeBundle = computed(() => {
    const e = this.entity();
    if (e.kind !== 'archetype') return null;
    const layer = e.state.archetype.influenceLayer;
    if (!layer) return null;
    const now = this.clock.virtualDate();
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

  tearChurchCalendarLeaf(delta: number): void {
    this.churchLeafOffset.update((n) => n + delta);
  }

  openShop(shop: VillageShopDef): void {
    this.selectEntity.emit({ kind: 'shop', shop, status: evaluateShopStatus(shop, this.clock.virtualDate()) });
  }

  openThematicSpot(spot: ThematicSpotDef): void {
    this.selectEntity.emit({ kind: 'thematic', spot });
  }

  openEvent(event: SeasonalEventDef): void {
    this.selectEntity.emit({ kind: 'event', event });
  }

  openBeach(beach: BeachCardDef): void {
    this.selectEntity.emit({ kind: 'beach', beach });
  }

  focusRoute(rt: RunningRouteDef): void {
    if (!rt.pts.length) return;
    const mid = rt.pts[Math.floor(rt.pts.length / 2)];
    this.focusPoint.emit({ lat: mid[1], lon: mid[0], zoom: 14.8 });
  }

  roleMeta(role: BuildingRole): { icon: string; label: string; color: string } {
    return ROLE_LABELS[role];
  }

  curatorAvatarUrl(archetypeId: string): string | null {
    return CURATOR_AVATAR_MAP[archetypeId] ?? null;
  }

  coords(lat: number, lon: number): string {
    return formatGeoCoords({ lat, lon });
  }
}
