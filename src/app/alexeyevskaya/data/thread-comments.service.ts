import { Injectable, inject, signal } from '@angular/core';
import { AdminModeService } from './admin-mode.service';
import { ThreadComment } from './archetype-threads.types';
import { CityApiService, mapApiComment, resolveCommentAvatarUrl } from './city-api.service';

const COMMENTS_STORAGE_KEY = 'alex_city_thread_comments_v1';
const LIKES_STORAGE_KEY = 'alex_city_thread_likes_v1';

type StoredCommentsMap = Record<string, ThreadComment[]>;

function loadStoredComments(): StoredCommentsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COMMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as StoredCommentsMap) : {};
  } catch {
    return {};
  }
}

function loadStoredLikes(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LIKES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

/** Community comments store backed by PostgreSQL API with graceful localStorage offline fallback. */
@Injectable({ providedIn: 'root' })
export class ThreadCommentsService {
  private readonly api = inject(CityApiService);
  private readonly admin = inject(AdminModeService);
  private readonly userCommentsMap = signal<StoredCommentsMap>(loadStoredComments());
  private readonly likedMap = signal<Record<string, boolean>>(loadStoredLikes());

  constructor() {
    void this.api.ensureLoaded();
  }

  getMergedComments(threadId: string, seed: readonly ThreadComment[]): readonly ThreadComment[] {
    const userPending = this.userCommentsMap()[threadId] ?? [];
    const likes = this.likedMap();
    const hidden = new Set(this.admin.hiddenCommentIds());

    if (this.api.connected()) {
      const dbRows = this.api
        .comments()
        .filter((r) => r.archetype_id === threadId || r.thread_key === `archetype:${threadId}`)
        .map(mapApiComment);
      const publishedIds = new Set(dbRows.map((c) => c.id));
      const publishedTexts = new Set(dbRows.map((c) => `${c.author}:${c.text}`));
      const stillPending = userPending.filter(
        (p) => !publishedIds.has(p.id) && !publishedTexts.has(`${p.author}:${p.text}`),
      );
      const base = dbRows.length > 0 ? dbRows : seed;
      return [...stillPending, ...base]
        .filter((c) => !hidden.has(c.id))
        .map((c) => ({
          ...c,
          avatarUrl: resolveCommentAvatarUrl(c.author, c.avatarUrl),
          likes: c.likes + (likes[c.id] ? 1 : 0),
        }));
    }

    return [...userPending, ...seed]
      .filter((c) => !hidden.has(c.id))
      .map((c) => ({
        ...c,
        avatarUrl: resolveCommentAvatarUrl(c.author, c.avatarUrl),
        likes: c.likes + (likes[c.id] ? 1 : 0),
      }));
  }

  isLiked(commentId: string): boolean {
    return Boolean(this.likedMap()[commentId]);
  }

  addComment(
    threadId: string,
    author: string,
    text: string,
    placeId?: string,
    placeLabel?: string,
    roleBadge?: string,
  ): ThreadComment | null {
    if (!this.admin.isAdmin()) return null;
    const cleanText = text.trim();
    if (!cleanText) return null;
    const cleanAuthor = author.trim() || 'Житель станицы';

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const created: ThreadComment = {
      id: `admin-c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      roleBadge: roleBadge?.trim() || 'Станичник',
      avatar: '🌿',
      avatarUrl: resolveCommentAvatarUrl(cleanAuthor),
      text: cleanText,
      createdAtLabel: `Сегодня, ${hh}:${mm}`,
      likes: 0,
      placeId: placeId || undefined,
      placeLabel: placeLabel || undefined,
      isLocalUser: true,
      moderationStatus: 'published',
    };

    this.userCommentsMap.update((prev) => {
      const next: StoredCommentsMap = {
        ...prev,
        [threadId]: [created, ...(prev[threadId] ?? [])],
      };
      this.persist(COMMENTS_STORAGE_KEY, next);
      return next;
    });

    if (this.api.connected()) {
      void this.api.createComment({
        archetypeId: threadId,
        authorName: cleanAuthor,
        body: cleanText,
        placeId,
        placeLabel,
      });
    }
    return created;
  }

  removeComment(threadId: string, commentId: string): void {
    if (!this.admin.isAdmin()) return;
    const existing = this.userCommentsMap()[threadId] ?? [];
    if (existing.some((c) => c.id === commentId)) {
      this.userCommentsMap.update((prev) => {
        const next: StoredCommentsMap = {
          ...prev,
          [threadId]: (prev[threadId] ?? []).filter((c) => c.id !== commentId),
        };
        this.persist(COMMENTS_STORAGE_KEY, next);
        return next;
      });
    } else {
      this.admin.hideComment(commentId);
    }
  }

  toggleLike(commentId: string): void {
    const wasLiked = Boolean(this.likedMap()[commentId]);
    this.likedMap.update((prev) => {
      const next = { ...prev, [commentId]: !wasLiked };
      this.persist(LIKES_STORAGE_KEY, next);
      return next;
    });
    if (this.api.connected()) {
      void this.api.toggleCommentLike(commentId, wasLiked ? -1 : 1);
    }
  }

  private persist(key: string, value: unknown): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }
}
