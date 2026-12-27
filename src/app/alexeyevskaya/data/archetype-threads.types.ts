import { InfluenceLayerId } from './archetypes-layers';
import { SeasonId } from './village-seasons';

export interface MediaGalleryItem {
  readonly id: string;
  readonly url: string;
  readonly caption: string;
  readonly credit?: string;
  readonly season?: SeasonId;
  readonly placeId?: string;
  readonly placeName?: string;
}

export interface HarvestWindowStatus {
  readonly isOpenNow: boolean;
  readonly badge: string;
  readonly detail: string;
  readonly accentColor: string;
}

export interface ThreadEventItem {
  readonly id: string;
  readonly title: string;
  readonly dateLabel: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly seasons: readonly SeasonId[];
  readonly placeId?: string;
  readonly description: string;
}

export interface ThreadComment {
  readonly id: string;
  readonly author: string;
  readonly roleBadge: string;
  readonly avatar: string;
  readonly avatarUrl?: string;
  readonly text: string;
  readonly createdAtLabel: string;
  readonly likes: number;
  readonly placeId?: string;
  readonly placeLabel?: string;
  readonly isLocalUser?: boolean;
  readonly moderationStatus?: 'published' | 'pending';
}

export interface ThreadArticleSection {
  readonly heading: string;
  readonly body: string;
}

export interface ThreadArticle {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly icon: string;
  readonly readMinutes: number;
  readonly seasons: readonly SeasonId[];
  readonly herbTag?: string;
  readonly excerpt: string;
  readonly coverUrl: string;
  readonly sections: readonly ThreadArticleSection[];
}

export interface ThreadQuickPlace {
  readonly id: string;
  readonly kind: 'herb' | 'area' | 'minibus' | 'thematic' | 'beach';
  readonly title: string;
  readonly subtitle: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly lat: number;
  readonly lon: number;
  readonly windowBadge?: string;
  readonly windowOpen?: boolean;
  readonly thumbnailUrl?: string;
}

export interface ArchetypeThreadConfig {
  readonly archetypeId: string;
  readonly headline: string;
  readonly summary: string;
  readonly defaultTab?: 'comments' | 'places' | 'gallery' | 'articles';
  readonly highlightLayers: readonly InfluenceLayerId[];
  readonly upcomingEvents: readonly ThreadEventItem[];
  readonly seedComments: readonly ThreadComment[];
  readonly articles: readonly ThreadArticle[];
}

export interface EvaluatedArchetypeThread {
  readonly config: ArchetypeThreadConfig;
  readonly openWindowsCount: number;
  readonly totalPlacesCount: number;
  readonly events: readonly (ThreadEventItem & { readonly isNow: boolean })[];
  readonly articles: readonly (ThreadArticle & { readonly isSeasonalNow: boolean })[];
  readonly places: readonly ThreadQuickPlace[];
  readonly gallery: readonly MediaGalleryItem[];
}
