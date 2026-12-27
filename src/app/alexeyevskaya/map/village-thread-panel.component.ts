import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { AdminModeService } from '../data/admin-mode.service';
import {
  EvaluatedArchetypeThread,
  MediaGalleryItem,
  ThreadArticle,
  ThreadQuickPlace,
} from '../data/archetype-threads.types';
import { CityApiService, mapApiArticle } from '../data/city-api.service';
import { ThreadCommentsService } from '../data/thread-comments.service';

export type ThreadTabId = 'comments' | 'places' | 'gallery' | 'articles';

const SLIDE_PAGE_SIZE = 6; // 3 columns x 2 rows per slide

@Component({
  selector: 'app-village-thread-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-thread-panel.component.html',
})
export class VillageThreadPanelComponent {
  private readonly commentsSvc = inject(ThreadCommentsService);
  private readonly cityApi = inject(CityApiService);
  readonly admin = inject(AdminModeService);

  readonly thread = input.required<EvaluatedArchetypeThread>();
  readonly accentColor = input<string>('#10b981');
  readonly requestedTab = input<ThreadTabId>('comments');

  readonly tabChange = output<ThreadTabId>();
  readonly jumpToPlace = output<{ placeId: string; kind: 'herb' | 'area' | 'thematic' | 'beach' }>();

  readonly activeTab = signal<ThreadTabId>('comments');
  readonly placesSlideIndex = signal(0);
  readonly gallerySlideIndex = signal(0);
  readonly articlesSlideIndex = signal(0);
  readonly activeArticleId = signal<string | null>(null);
  readonly selectedGalleryItem = signal<MediaGalleryItem | null>(null);

  readonly authorDraft = signal('');
  readonly roleBadgeDraft = signal('Станичник');
  readonly commentDraft = signal('');
  readonly attachPlaceId = signal('');
  readonly photoUrlDraft = signal('');
  readonly photoCaptionDraft = signal('');

  constructor() {
    // Sync requested tab (e.g. when returning via modal Back stack to 'places' or 'gallery')
    effect(() => {
      const req = this.requestedTab();
      this.activeTab.set(req);
    }, { allowSignalWrites: true });

    // Reset inline article, slide indices & photo lightbox when switching to another archetype thread
    effect(() => {
      this.thread().config.archetypeId;
      this.placesSlideIndex.set(0);
      this.gallerySlideIndex.set(0);
      this.articlesSlideIndex.set(0);
      this.activeArticleId.set(null);
      this.selectedGalleryItem.set(null);
      this.attachPlaceId.set('');
    }, { allowSignalWrites: true });
  }

  readonly comments = computed(() => {
    const t = this.thread();
    return this.commentsSvc.getMergedComments(t.config.archetypeId, t.config.seedComments);
  });

  readonly articles = computed<readonly (ThreadArticle & { readonly isSeasonalNow: boolean })[]>(() => {
    const t = this.thread();
    if (this.cityApi.connected()) {
      const staticById = new Map(t.articles.map((a) => [a.id, a]));
      const fromDb = this.cityApi
        .articles()
        .filter((a) => a.archetype_id === t.config.archetypeId)
        .map((row) => {
          const mapped = mapApiArticle(row);
          const fallback = staticById.get(mapped.id);
          return { ...mapped, isSeasonalNow: fallback?.isSeasonalNow ?? false };
        });
      if (fromDb.length > 0) return fromDb;
    }
    return t.articles;
  });

  readonly activeArticle = computed<ThreadArticle | null>(() => {
    const id = this.activeArticleId();
    if (!id) return null;
    return this.articles().find((a) => a.id === id) ?? null;
  });

  readonly placesSlides = computed(() => this.chunkSlides(this.thread().places));
  readonly placesSlideCount = computed(() => this.placesSlides().length);
  readonly clampedPlacesSlideIndex = computed(() => this.clampSlideIndex(this.placesSlideIndex(), this.placesSlideCount()));
  readonly activePlacesSlide = computed<readonly ThreadQuickPlace[]>(() =>
    this.placesSlides()[this.clampedPlacesSlideIndex()] ?? [],
  );

  readonly mergedGallery = computed<readonly MediaGalleryItem[]>(() => {
    const t = this.thread();
    const ov = this.admin.getOverride(`thread:${t.config.archetypeId}`);
    const removed = new Set(ov?.removedPhotoIds ?? []);
    const extras = ov?.extraPhotos ?? [];
    return [...extras, ...t.gallery].filter((item) => !removed.has(item.id));
  });

  readonly gallerySlides = computed(() => this.chunkSlides(this.mergedGallery()));
  readonly gallerySlideCount = computed(() => this.gallerySlides().length);
  readonly clampedGallerySlideIndex = computed(() => this.clampSlideIndex(this.gallerySlideIndex(), this.gallerySlideCount()));
  readonly activeGallerySlide = computed<readonly MediaGalleryItem[]>(() =>
    this.gallerySlides()[this.clampedGallerySlideIndex()] ?? [],
  );

  readonly articlesSlides = computed(() => this.chunkSlides(this.articles()));
  readonly articlesSlideCount = computed(() => this.articlesSlides().length);
  readonly clampedArticlesSlideIndex = computed(() => this.clampSlideIndex(this.articlesSlideIndex(), this.articlesSlideCount()));
  readonly activeArticlesSlide = computed(() =>
    this.articlesSlides()[this.clampedArticlesSlideIndex()] ?? [],
  );

  stepPlacesSlide(delta: number): void {
    const total = this.placesSlideCount();
    if (total <= 1) return;
    this.placesSlideIndex.update((i) => (i + delta + total) % total);
  }

  selectPlacesSlide(idx: number): void {
    this.placesSlideIndex.set(idx);
  }

  stepGallerySlide(delta: number): void {
    const total = this.gallerySlideCount();
    if (total <= 1) return;
    this.gallerySlideIndex.update((i) => (i + delta + total) % total);
  }

  selectGallerySlide(idx: number): void {
    this.gallerySlideIndex.set(idx);
  }

  stepArticlesSlide(delta: number): void {
    const total = this.articlesSlideCount();
    if (total <= 1) return;
    this.articlesSlideIndex.update((i) => (i + delta + total) % total);
  }

  selectArticlesSlide(idx: number): void {
    this.articlesSlideIndex.set(idx);
  }

  private chunkSlides<T>(items: readonly T[]): readonly (readonly T[])[] {
    if (items.length === 0) return [];
    const slides: T[][] = [];
    for (let i = 0; i < items.length; i += SLIDE_PAGE_SIZE) {
      slides.push(items.slice(i, i + SLIDE_PAGE_SIZE));
    }
    return slides;
  }

  private clampSlideIndex(raw: number, total: number): number {
    if (total <= 0) return 0;
    return ((raw % total) + total) % total;
  }

  readonly herbAttachOptions = computed(() =>
    this.thread().places.filter((p) => p.kind === 'herb' || p.kind === 'thematic' || p.kind === 'beach' || p.kind === 'area'),
  );

  setTab(tab: ThreadTabId): void {
    this.activeTab.set(tab);
    this.tabChange.emit(tab);
    if (tab !== 'articles') this.activeArticleId.set(null);
    if (tab !== 'gallery') this.selectedGalleryItem.set(null);
  }

  isLiked(commentId: string): boolean {
    return this.commentsSvc.isLiked(commentId);
  }

  toggleLike(commentId: string): void {
    this.commentsSvc.toggleLike(commentId);
  }

  submitComment(event: Event): void {
    event.preventDefault();
    if (!this.admin.isAdmin()) return;
    const text = this.commentDraft().trim();
    if (!text) return;
    const t = this.thread();
    const pid = this.attachPlaceId();
    const place = pid ? t.places.find((p) => p.id === pid) : undefined;
    this.commentsSvc.addComment(
      t.config.archetypeId,
      this.authorDraft(),
      text,
      place?.id,
      place?.title,
      this.roleBadgeDraft(),
    );
    this.commentDraft.set('');
    this.attachPlaceId.set('');
  }

  removeComment(commentId: string): void {
    if (!this.admin.isAdmin()) return;
    this.commentsSvc.removeComment(this.thread().config.archetypeId, commentId);
  }

  addGalleryPhoto(event: Event): void {
    event.preventDefault();
    if (!this.admin.isAdmin()) return;
    const url = this.photoUrlDraft().trim();
    const caption = this.photoCaptionDraft().trim();
    if (!url || !caption) return;
    const key = `thread:${this.thread().config.archetypeId}`;
    const existing = this.admin.getOverride(key);
    const added: MediaGalleryItem = {
      id: `admin-ph-${Date.now()}`,
      url,
      caption,
      credit: 'Админ · Редакция',
      placeName: caption.slice(0, 24),
    };
    this.admin.saveOverride(key, {
      extraPhotos: [added, ...(existing?.extraPhotos ?? [])],
    });
    this.photoUrlDraft.set('');
    this.photoCaptionDraft.set('');
  }

  removeGalleryPhoto(item: MediaGalleryItem): void {
    if (!this.admin.isAdmin()) return;
    const key = `thread:${this.thread().config.archetypeId}`;
    const existing = this.admin.getOverride(key);
    const prevRemoved = existing?.removedPhotoIds ?? [];
    const prevExtras = existing?.extraPhotos ?? [];
    this.admin.saveOverride(key, {
      extraPhotos: prevExtras.filter((p) => p.id !== item.id),
      removedPhotoIds: prevRemoved.includes(item.id) ? prevRemoved : [...prevRemoved, item.id],
    });
    if (this.selectedGalleryItem()?.id === item.id) {
      this.selectedGalleryItem.set(null);
    }
  }

  onOpenPlace(place: ThreadQuickPlace): void {
    if (place.kind === 'herb' || place.kind === 'area' || place.kind === 'thematic' || place.kind === 'beach') {
      this.jumpToPlace.emit({ placeId: place.id, kind: place.kind });
    }
  }

  onJumpById(placeId: string | undefined): void {
    if (!placeId) return;
    const found = this.thread().places.find((p) => p.id === placeId);
    const kind =
      found?.kind === 'area' || found?.kind === 'thematic' || found?.kind === 'beach'
        ? found.kind
        : 'herb';
    this.jumpToPlace.emit({
      placeId,
      kind,
    });
  }
}
