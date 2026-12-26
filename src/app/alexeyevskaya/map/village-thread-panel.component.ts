import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import {
  EvaluatedArchetypeThread,
  MediaGalleryItem,
  ThreadArticle,
  ThreadQuickPlace,
} from '../data/archetype-threads.types';
import { CityApiService, mapApiArticle } from '../data/city-api.service';
import { ThreadCommentsService } from '../data/thread-comments.service';

export type ThreadTabId = 'comments' | 'places' | 'gallery' | 'articles';

@Component({
  selector: 'app-village-thread-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-thread-panel.component.html',
})
export class VillageThreadPanelComponent {
  private readonly commentsSvc = inject(ThreadCommentsService);
  private readonly cityApi = inject(CityApiService);

  readonly thread = input.required<EvaluatedArchetypeThread>();
  readonly accentColor = input<string>('#10b981');

  readonly jumpToPlace = output<{ placeId: string; kind: 'herb' | 'area' }>();

  readonly activeTab = signal<ThreadTabId>('comments');
  readonly activeArticleId = signal<string | null>(null);
  readonly selectedGalleryItem = signal<MediaGalleryItem | null>(null);

  readonly authorDraft = signal('');
  readonly commentDraft = signal('');
  readonly attachPlaceId = signal('');

  constructor() {
    // Reset inline article & photo lightbox when switching to another archetype thread
    effect(() => {
      this.thread().config.archetypeId;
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

  readonly herbAttachOptions = computed(() =>
    this.thread().places.filter((p) => p.kind === 'herb'),
  );

  setTab(tab: ThreadTabId): void {
    this.activeTab.set(tab);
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
    );
    this.commentDraft.set('');
    this.attachPlaceId.set('');
  }

  onOpenPlace(place: ThreadQuickPlace): void {
    if (place.kind === 'herb' || place.kind === 'area') {
      this.jumpToPlace.emit({ placeId: place.id, kind: place.kind });
    }
  }

  onJumpById(placeId: string | undefined): void {
    if (!placeId) return;
    const found = this.thread().places.find((p) => p.id === placeId);
    this.jumpToPlace.emit({
      placeId,
      kind: found?.kind === 'area' ? 'area' : 'herb',
    });
  }
}
