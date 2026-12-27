import { Injectable, inject, signal } from '@angular/core';
import { ThreadArticle, ThreadArticleSection, ThreadComment } from './archetype-threads.types';
import { FeatureFlagsService } from './feature-flags.service';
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
  readonly features?: Partial<Record<'devTools' | 'seasonOverride' | 'weatherOverride' | 'dayWalkthrough' | 'adminControls', boolean>>;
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

const AUTHOR_AVATAR_MAP: Readonly<Record<string, string>> = {
  денис: 'avatars/av-denis.svg',
  ольга: 'avatars/av-olga.svg',
  баба: 'avatars/av-nina.svg',
  нина: 'avatars/av-nina.svg',
  сергей: 'avatars/av-sergey.svg',
  анна: 'avatars/av-anna.svg',
  лесник: 'avatars/av-petr.svg',
  пётр: 'avatars/av-petr.svg',
  артём: 'avatars/av-artem.svg',
  мария: 'avatars/av-maria.svg',
  илья: 'avatars/av-ilya.svg',
  елена: 'avatars/av-elena.svg',
  максим: 'avatars/av-viktor.svg',
  николай: 'avatars/av-nikolay.svg',
  владимир: 'avatars/av-sergey.svg',
  галина: 'avatars/av-galina.svg',
  виктор: 'avatars/av-viktor.svg',
  пастух: 'avatars/av-vasily.svg',
  василий: 'avatars/av-vasily.svg',
  александр: 'avatars/av-denis.svg',
};

const FALLBACK_AVATARS = [
  'avatars/av-guest-1.svg',
  'avatars/av-guest-2.svg',
  'avatars/av-anna.svg',
  'avatars/av-viktor.svg',
  'avatars/av-maria.svg',
  'avatars/av-artem.svg',
] as const;

/** Resolves a crisp illustrated villager portrait SVG for any comment author (Notes 33 & 35). */
export function resolveCommentAvatarUrl(author: string, explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl;
  const firstWord = author.trim().toLowerCase().split(/[\s·,]+/)[0] || '';
  if (AUTHOR_AVATAR_MAP[firstWord]) return AUTHOR_AVATAR_MAP[firstWord];
  let hash = 0;
  for (let i = 0; i < author.length; i++) hash = (hash * 31 + author.charCodeAt(i)) | 0;
  return FALLBACK_AVATARS[Math.abs(hash) % FALLBACK_AVATARS.length];
}

export function mapApiComment(row: ApiCommentRow): ThreadComment {
  return {
    id: row.id,
    author: row.author_name,
    roleBadge: row.role_badge,
    avatar: row.avatar,
    avatarUrl: resolveCommentAvatarUrl(row.author_name),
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
  private readonly featureFlags = inject(FeatureFlagsService);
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
      if (payload.features) {
        this.featureFlags.applyServerFlags(payload.features);
      }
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
      const data = (await res.json()) as { item: ApiCommentRow; moderationStatus?: 'pending' | 'published' };
      if (data.item && data.moderationStatus !== 'pending') {
        this.comments.update((prev) => [data.item, ...prev]);
      }
      return data.item ?? null;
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
      const data = (await res.json()) as { item: ApiBusMessageRow; moderationStatus?: 'pending' | 'published' };
      if (data.item && data.moderationStatus !== 'pending') {
        this.busMessages.update((prev) => [data.item, ...prev]);
      }
      return data.item ?? null;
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
