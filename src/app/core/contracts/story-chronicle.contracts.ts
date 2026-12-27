import { GeoLonLat, GeoPoint } from './map-pack.contracts';

/**
 * Forward-looking contracts for v2 (Lemon Heroes live map sandbox & chronicles).
 * Designed to be co-authored by the user and AI agents (REST / MCP) on top of `@city-map-core`.
 */

export interface ChronicleMediaItem {
  readonly id: string;
  readonly url: string;
  readonly caption: string;
  readonly credit?: string;
  readonly createdAtIso?: string;
}

/**
 * Hybrid map pin: can be placed anywhere on the map while optionally linking to a thematic zone/thread.
 * Carries hashtags & revisit inputs ("входные данные на следующий визит").
 */
export interface ChroniclePin {
  readonly id: string;
  readonly authorHeroId: string;
  readonly title: string;
  readonly message: string;
  readonly coords: GeoPoint;
  readonly createdAtIso: string;
  readonly hashtags: readonly string[];
  /** Key observations / inputs persisted for future visits to this spot. */
  readonly revisitInputs?: readonly string[];
  /** Optional link to a shared topic/zone thread (e.g. 'thread-forest', 'thread-river', 'thread-fishing'). */
  readonly threadId?: string;
  readonly zoneId?: string;
  /** Optional photo/illustration gallery attached directly to this point. */
  readonly gallery?: readonly ChronicleMediaItem[];
}

export type RouteWaypointKind = 'story' | 'gallery' | 'activity' | 'note' | 'rest';

export interface DailyRouteWaypoint {
  readonly id: string;
  readonly order: number;
  readonly coords: GeoPoint;
  readonly timeLabel: string;
  readonly kind: RouteWaypointKind;
  readonly title: string;
  readonly summary: string;
  readonly heroIds: readonly string[];
  readonly hashtags?: readonly string[];
  readonly gallery?: readonly ChronicleMediaItem[];
  readonly linkedSessionId?: string;
  readonly linkedPinId?: string;
}

/**
 * Compacted daily route chronicle: collapses all raw exploration paths of a day into one story polyline
 * with rich interactive waypoints (stories, galleries, social "движ").
 */
export interface DailyRouteStory {
  readonly id: string;
  readonly dateIso: string; // YYYY-MM-DD
  readonly title: string;
  readonly summary: string;
  readonly heroIds: readonly string[];
  readonly accentColor: string;
  readonly distanceKm?: number;
  /** Compacted polyline representing the day's combined path. */
  readonly path: readonly GeoLonLat[];
  /** Meaningful stops along the route where stories, galleries, or activities happened. */
  readonly waypoints: readonly DailyRouteWaypoint[];
  readonly hashtags: readonly string[];
}

export type ActivitySessionPhase = 'planned' | 'gathering' | 'active' | 'completed';

export interface SessionParticipant {
  readonly heroId: string;
  /** What this character took responsibility for (e.g. "приготовила еду", "собрал удочки", "поддержал гимнастику"). */
  readonly roleNote: string;
  readonly joinedAtIso?: string;
}

export interface SessionFeedEntry {
  readonly id: string;
  readonly heroId: string;
  readonly text: string;
  readonly createdAtIso: string;
  readonly hashtags?: readonly string[];
  readonly mediaUrl?: string;
}

export interface SessionResultMetric {
  readonly label: string;
  readonly value: string;
  readonly emoji?: string;
}

export interface SessionResourceDelta {
  readonly heroId: string;
  readonly resource: 'inspiration' | 'creativity' | 'energy' | 'mood' | 'health' | 'social';
  readonly delta: number;
  readonly note?: string;
}

/**
 * Structured outcome ("результирующая часть") of a completed session:
 * e.g. fish catch log curated by Alisa, post-workout takeaways by StarLeader, inspiration gain for Lemon Coder.
 */
export interface SessionResultSummary {
  readonly headline: string;
  readonly recorderHeroId?: string;
  readonly metrics: readonly SessionResultMetric[];
  readonly itemizedLog?: readonly string[];
  readonly conclusions: readonly string[];
  readonly resourceDeltas?: readonly SessionResourceDelta[];
  readonly gallery?: readonly ChronicleMediaItem[];
}

export interface ActivitySession {
  readonly id: string;
  readonly threadId: string;
  readonly title: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly phase: ActivitySessionPhase;
  readonly coords: GeoPoint;
  readonly initiatorHeroId: string;
  readonly participants: readonly SessionParticipant[];
  readonly startedAtIso: string;
  readonly completedAtIso?: string;
  readonly feed: readonly SessionFeedEntry[];
  readonly result?: SessionResultSummary;
}

export interface HeroBehaviorWeights {
  readonly homebody: number;     // 0..1 (e.g. Easy = 0.95)
  readonly socialInitiator: number; // 0..1 (e.g. Nick/Shugart)
  readonly natureExplorer: number;  // 0..1 (e.g. Alisa)
  readonly movementSeeker: number;  // 0..1 (e.g. Ganesh/Poseidon drawn to active events)
  readonly selectiveJoiner: number; // 0..1 (e.g. Ginny joins when "worth it")
  readonly wellnessFocus: number;   // 0..1 (e.g. Alexey, StarLeader)
}

export interface HeroSimulationProfile {
  /** Matches `actorId` from `@lemon/heroes-sdk` (e.g. 'actor-alisa', 'actor-easy'). */
  readonly heroId: string;
  readonly homeCoords: GeoPoint;
  readonly homeLabel: string;
  readonly favoriteZoneIds: readonly string[];
  readonly frequentCompanionIds: readonly string[];
  readonly weights: HeroBehaviorWeights;
  readonly currentStatus?: string;
}

/** Agent-friendly command contract for user + AI co-authored stories (REST / MCP ready). */
export type AgentStoryCommand =
  | { readonly type: 'place_pin'; readonly pin: ChroniclePin }
  | { readonly type: 'start_session'; readonly session: ActivitySession }
  | { readonly type: 'append_session_feed'; readonly sessionId: string; readonly entry: SessionFeedEntry }
  | { readonly type: 'complete_session'; readonly sessionId: string; readonly result: SessionResultSummary }
  | { readonly type: 'compact_daily_route'; readonly story: DailyRouteStory };
