import { Injectable, signal } from '@angular/core';
import { ThreadArticle, ThreadArticleSection, ThreadComment } from './archetype-threads.types';
import { SeasonId } from './village-seasons';

export interface ApiCommentRow {
  readonly id: string;
  readonly thread_key: string;
  readonly archetype_id: string | null;
  readonly place_id: string | null;
  readonly place_label: string | null;
  readonly author_name: string;
  readonly role_badge: string;
  readonly avatar: string;
  readonly body: string;
  readonly likes_count: number;
  readonly created_at: string;
}

export interface ApiArticleRow {
  readonly id: string;
  readonly slug: string;
  readonly archetype_id: string | null;
  readonly title: string;
  readonly subtitle: string | null;
  readonly excerpt: string;
  readonly sections: readonly ThreadArticleSection[];
  readonly cover_url: string | null;
  readonly icon: string;
  readonly read_minutes: number;
  readonly seasons: readonly string[];
  readonly tags: readonly string[];
}

export interface ApiBusMessageRow {
  readonly id: string;
  readonly kind: 'ALERT' | 'MESSAGE' | 'EVENT';
  readonly is_pinned: boolean;
  readonly title: string;
  readonly body: string;
  readonly icon: string;
  readonly accent_color: string;
  readonly source: 'ORGANIZATION' | 'WEATHER' | 'ARCHETYPE' | 'COMMUNITY' | 'SCHEDULE';
  readonly source_label: string;
  readonly place_id: string | null;
  readonly archetype_id: string | null;
  readonly seasons: readonly string[];
  readonly date_label: string | null;
  readonly created_at: string;
}

export interface ApiBootstrapPayload {
  readonly places: readonly Record<string, unknown>[];
  readonly openingHours: readonly Record<string, unknown>[];
  readonly archetypes: readonly Record<string, unknown>[];
  readonly seasonalWindows: readonly Record<string, unknown>[];
  readonly transitRoutes: readonly Record<string, unknown>[];
  readonly transitDepartures: readonly Record<string, unknown>[];
  readonly mapRoutes: readonly Record<string, unknown>[];
  readonly articles: readonly ApiArticleRow[];
  readonly comments: readonly ApiCommentRow[];
  readonly media: readonly Record<string, unknown>[];
  readonly busMessages?: readonly ApiBusMessageRow[];
}

function formatCreatedLabel(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Недавно';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const today = new Date();
  const sameDay =
    dt.getFullYear() === today.getFullYear() &&
    dt.getMonth() === today.getMonth() &&
    dt.getDate() === today.getDate();
  if (sameDay) return `Сегодня, ${hh}:${mm}`;
  const dd = String(dt.getDate()).padStart(2, '0');
  const mo = String(dt.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mo}, ${hh}:${mm}`;
}

export function mapApiComment(row: ApiCommentRow): ThreadComment {
  return {
    id: row.id,
    author: row.author_name,
    roleBadge: row.role_badge,
    avatar: row.avatar,
    text: row.body,
    createdAtLabel: formatCreatedLabel(row.created_at),
    likes: row.likes_count,
    placeId: row.place_id ?? undefined,
    placeLabel: row.place_label ?? undefined,
  };
}

export function mapApiArticle(row: ApiArticleRow): ThreadArticle {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? '',
    icon: row.icon || '📖',
    readMinutes: row.read_minutes || 3,
    seasons: (row.seasons ?? []).map((s) => s.toLowerCase() as SeasonId),
    herbTag: row.tags?.[0],
    excerpt: row.excerpt,
    coverUrl: row.cover_url ?? 'places/forest-mushrooms.svg',
    sections: Array.isArray(row.sections) ? row.sections : [],
  };
}

/** Connects the Angular village map to the PostgreSQL API (`/api/*`) with transparent offline fallback. */
@Injectable({ providedIn: 'root' })
export class CityApiService {
  readonly connected = signal(false);
  readonly loading = signal(false);
  readonly bootstrap = signal<ApiBootstrapPayload | null>(null);
  readonly comments = signal<readonly ApiCommentRow[]>([]);
  readonly articles = signal<readonly ApiArticleRow[]>([]);
  readonly busMessages = signal<readonly ApiBusMessageRow[]>([]);

  private initPromise: Promise<void> | null = null;

  ensureLoaded(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.loadBootstrap();
    }
    return this.initPromise;
  }

  async loadBootstrap(): Promise<void> {
    if (typeof fetch === 'undefined') return;
    this.loading.set(true);
    try {
      const res = await fetch('/api/bootstrap', { signal: AbortSignal.timeout(3500) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as ApiBootstrapPayload;
      this.bootstrap.set(payload);
      this.comments.set(payload.comments ?? []);
      this.articles.set(payload.articles ?? []);
      this.busMessages.set(payload.busMessages ?? []);
      this.connected.set(true);
    } catch {
      this.connected.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  async createComment(input: {
    archetypeId: string;
    authorName: string;
    body: string;
    placeId?: string;
    placeLabel?: string;
  }): Promise<ApiCommentRow | null> {
    if (!this.connected()) return null;
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadKey: `archetype:${input.archetypeId}`,
          archetypeId: input.archetypeId,
          authorName: input.authorName,
          body: input.body,
          placeId: input.placeId ?? null,
          placeLabel: input.placeLabel ?? null,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { item: ApiCommentRow };
      if (data.item) {
        this.comments.update((prev) => [data.item, ...prev]);
        return data.item;
      }
      return null;
    } catch {
      return null;
    }
  }

  async postBusMessage(input: {
    kind: 'ALERT' | 'MESSAGE' | 'EVENT';
    isPinned?: boolean;
    title: string;
    body: string;
    icon?: string;
    accentColor?: string;
    source?: 'ORGANIZATION' | 'WEATHER' | 'ARCHETYPE' | 'COMMUNITY' | 'SCHEDULE';
    sourceLabel: string;
    placeId?: string | null;
    archetypeId?: string | null;
    dateLabel?: string;
  }): Promise<ApiBusMessageRow | null> {
    if (!this.connected()) return null;
    try {
      const res = await fetch('/api/bus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { item: ApiBusMessageRow };
      if (data.item) {
        this.busMessages.update((prev) => [data.item, ...prev]);
        return data.item;
      }
      return null;
    } catch {
      return null;
    }
  }

  async toggleCommentLike(commentId: string, delta: 1 | -1): Promise<void> {
    if (!this.connected()) return;
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta }),
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { item: ApiCommentRow };
      if (data.item) {
        this.comments.update((prev) => prev.map((c) => (c.id === commentId ? data.item : c)));
      }
    } catch {
      // Offline / transient network error — local optimistic state remains intact
    }
  }
}
