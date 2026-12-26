import { Injectable, inject, signal } from '@angular/core';
import { ThreadComment } from './archetype-threads.types';
import { CityApiService, mapApiComment } from './city-api.service';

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
  private readonly userCommentsMap = signal<StoredCommentsMap>(loadStoredComments());
  private readonly likedMap = signal<Record<string, boolean>>(loadStoredLikes());

  constructor() {
    void this.api.ensureLoaded();
  }

  getMergedComments(threadId: string, seed: readonly ThreadComment[]): readonly ThreadComment[] {
    if (this.api.connected()) {
      const dbRows = this.api
        .comments()
        .filter((r) => r.archetype_id === threadId || r.thread_key === `archetype:${threadId}`)
        .map(mapApiComment);
      return dbRows;
    }

    const userList = this.userCommentsMap()[threadId] ?? [];
    const likes = this.likedMap();
    return [...userList, ...seed].map((c) => ({
      ...c,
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
  ): ThreadComment | null {
    const cleanText = text.trim();
    if (!cleanText) return null;
    const cleanAuthor = author.trim() || 'Житель станицы';

    if (this.api.connected()) {
      void this.api.createComment({
        archetypeId: threadId,
        authorName: cleanAuthor,
        body: cleanText,
        placeId,
        placeLabel,
      });
      return null;
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const created: ThreadComment = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      roleBadge: 'Станичник',
      avatar: '🌿',
      text: cleanText,
      createdAtLabel: `Сегодня, ${hh}:${mm}`,
      likes: 0,
      placeId: placeId || undefined,
      placeLabel: placeLabel || undefined,
      isLocalUser: true,
    };

    this.userCommentsMap.update((prev) => {
      const next: StoredCommentsMap = {
        ...prev,
        [threadId]: [created, ...(prev[threadId] ?? [])],
      };
      this.persist(COMMENTS_STORAGE_KEY, next);
      return next;
    });
    return created;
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
