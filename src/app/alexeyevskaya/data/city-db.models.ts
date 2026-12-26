/**
 * Shared TypeScript domain contracts mirroring `prisma/schema.prisma` for Stanitsa Alexeyevskaya.
 * Used as the contract between Angular UI stores and the PostgreSQL backend API.
 */

export type DbSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'AUTUMN';
export type DbSeasonPhase = 'EARLY' | 'MID' | 'LATE';

export type DbPlaceKind =
  | 'BUILDING'
  | 'SHOP'
  | 'LANDMARK'
  | 'HERB_SPOT'
  | 'FISHING_SPOT'
  | 'POWER_NODE'
  | 'TRANSIT_STOP'
  | 'ZONE';

export type DbBuildingRole =
  | 'RESIDENTIAL'
  | 'CIVIC'
  | 'CULTURE'
  | 'SCHOOL'
  | 'MEDICAL'
  | 'SHOP'
  | 'INDUSTRIAL';

export type DbExternalSource =
  | 'MANUAL'
  | 'OSM'
  | 'YANDEX'
  | 'TWO_GIS'
  | 'OPEN_METEO'
  | 'TRANSIT_FEED'
  | 'COMMUNITY';

export type DbSeasonalWindowKind =
  | 'HARVEST'
  | 'MUSHROOMS'
  | 'FISHING'
  | 'GARDEN'
  | 'EVENT'
  | 'WEATHER_ALERT';

export interface PlaceRecord {
  readonly id: string;
  readonly slug: string;
  readonly osmId: string | null;
  readonly kind: DbPlaceKind;
  readonly buildingRole: DbBuildingRole | null;
  readonly name: string;
  readonly shortLabel: string | null;
  readonly address: string | null;
  readonly description: string | null;
  readonly emoji: string;
  readonly accentColor: string;
  readonly photoUrl: string | null;
  readonly lat: number;
  readonly lon: number;
  readonly levels: number | null;
  readonly areaSqm: number | null;
  readonly services: readonly string[];
  readonly tips: string | null;
  readonly archetypeIds: readonly string[];
  readonly isFeaturedOnMap: boolean;
  readonly isActive: boolean;
  readonly externalSource: DbExternalSource;
  readonly externalId: string | null;
  readonly lastSyncedAt: string | null;
}

export interface PlaceOpeningHoursRecord {
  readonly id: string;
  readonly placeId: string;
  readonly dayOfWeek: number | null;
  readonly openMinute: number | null;
  readonly closeMinute: number | null;
  readonly breakStartMinute: number | null;
  readonly breakEndMinute: number | null;
  readonly isClosed: boolean;
  readonly is24h: boolean;
  readonly effectiveFrom: string | null;
  readonly effectiveUntil: string | null;
  readonly note: string | null;
  readonly source: DbExternalSource;
  readonly verifiedAt: string | null;
}

export interface SeasonalWeatherRule {
  readonly minPast3DaysPrecipMm?: number;
  readonly minTempC?: number;
  readonly maxTempC?: number;
  readonly minWindKmh?: number;
  readonly requireDry?: boolean;
}

export interface SeasonalWindowRecord {
  readonly id: string;
  readonly slug: string;
  readonly kind: DbSeasonalWindowKind;
  readonly title: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly emoji: string;
  readonly accentColor: string;
  readonly archetypeId: string | null;
  readonly placeId: string | null;
  readonly seasons: readonly DbSeason[];
  readonly months: readonly number[];
  readonly seasonPhase: DbSeasonPhase | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly weatherRule: SeasonalWeatherRule | null;
  readonly statusOverride: 'AUTO' | 'OPEN' | 'CLOSED';
  readonly tips: string | null;
  readonly isActive: boolean;
}

export interface TransitRouteRecord {
  readonly id: string;
  readonly slug: string;
  readonly routeNumber: string;
  readonly name: string;
  readonly direction: 'OUTBOUND' | 'INBOUND' | 'LOOP';
  readonly originPlaceId: string | null;
  readonly destinationLabel: string;
  readonly dispatcherPhone: string | null;
  readonly waypointsGeoJson: readonly (readonly [number, number])[];
  readonly checkpoints: readonly { readonly time: string; readonly label: string }[];
  readonly accentColor: string;
  readonly tips: string | null;
  readonly isActive: boolean;
  readonly source: DbExternalSource;
  readonly lastSyncedAt: string | null;
}

export interface TransitDepartureRecord {
  readonly id: string;
  readonly routeId: string;
  readonly boardingTimeMin: number;
  readonly departureTimeMin: number;
  readonly arrivalTimeMin: number | null;
  readonly daysOfWeek: readonly number[];
  readonly seasons: readonly DbSeason[];
  readonly status: 'SCHEDULED' | 'DELAYED' | 'CANCELLED';
  readonly effectiveFrom: string | null;
  readonly effectiveUntil: string | null;
  readonly note: string | null;
}

export interface ArticleSectionRecord {
  readonly heading: string;
  readonly body: string;
}

export interface ArticleRecord {
  readonly id: string;
  readonly slug: string;
  readonly archetypeId: string | null;
  readonly placeId: string | null;
  readonly title: string;
  readonly subtitle: string | null;
  readonly excerpt: string;
  readonly sections: readonly ArticleSectionRecord[];
  readonly contentMarkdown: string | null;
  readonly coverUrl: string | null;
  readonly icon: string;
  readonly readMinutes: number;
  readonly authorName: string;
  readonly authorRole: string | null;
  readonly seasons: readonly DbSeason[];
  readonly tags: readonly string[];
  readonly status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  readonly publishedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CommentRecord {
  readonly id: string;
  readonly threadKey: string;
  readonly archetypeId: string | null;
  readonly placeId: string | null;
  readonly articleId: string | null;
  readonly authorName: string;
  readonly roleBadge: string;
  readonly avatar: string;
  readonly body: string;
  readonly likesCount: number;
  readonly status: 'PUBLISHED' | 'HIDDEN' | 'DELETED';
  readonly createdAt: string;
}
