-- Idempotent PostgreSQL DDL for Stanitsa Alexeyevskaya (alekseevskaya-city)
-- Mirrors prisma/schema.prisma 1:1.

CREATE TABLE IF NOT EXISTS places (
  id                 TEXT PRIMARY KEY,
  slug               TEXT NOT NULL UNIQUE,
  osm_id             TEXT UNIQUE,
  kind               TEXT NOT NULL,
  building_role      TEXT,
  name               TEXT NOT NULL,
  short_label        TEXT,
  address            TEXT,
  description        TEXT,
  emoji              TEXT NOT NULL DEFAULT '📍',
  accent_color       TEXT NOT NULL DEFAULT '#0ea5e9',
  photo_url          TEXT,
  lat                DOUBLE PRECISION NOT NULL,
  lon                DOUBLE PRECISION NOT NULL,
  footprint_geojson  JSONB,
  levels             DOUBLE PRECISION,
  area_sqm           INTEGER,
  services           TEXT[] NOT NULL DEFAULT '{}',
  tips               TEXT,
  archetype_ids      TEXT[] NOT NULL DEFAULT '{}',
  linked_layers      TEXT[] NOT NULL DEFAULT '{}',
  metadata           JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_featured_on_map BOOLEAN NOT NULL DEFAULT FALSE,
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  external_source    TEXT NOT NULL DEFAULT 'MANUAL',
  external_id        TEXT,
  last_synced_at     TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_places_kind_active ON places (kind, is_active);
CREATE INDEX IF NOT EXISTS idx_places_building_role ON places (building_role);
CREATE INDEX IF NOT EXISTS idx_places_featured ON places (is_featured_on_map);
CREATE INDEX IF NOT EXISTS idx_places_external ON places (external_source, external_id);

CREATE TABLE IF NOT EXISTS place_opening_hours (
  id                 TEXT PRIMARY KEY,
  place_id           TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE,
  day_of_week        INTEGER,
  open_minute        INTEGER,
  close_minute       INTEGER,
  break_start_minute INTEGER,
  break_end_minute   INTEGER,
  is_closed          BOOLEAN NOT NULL DEFAULT FALSE,
  is_24h             BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from     TIMESTAMPTZ,
  effective_until    TIMESTAMPTZ,
  note               TEXT,
  source             TEXT NOT NULL DEFAULT 'MANUAL',
  verified_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opening_hours_place_day ON place_opening_hours (place_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_opening_hours_effective ON place_opening_hours (effective_from, effective_until);

CREATE TABLE IF NOT EXISTS archetypes (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  role                  TEXT NOT NULL,
  emoji                 TEXT NOT NULL,
  accent_color          TEXT NOT NULL,
  bio                   TEXT NOT NULL,
  active_hint           TEXT,
  influence_layer       TEXT,
  highlight_layers      TEXT[] NOT NULL DEFAULT '{}',
  headline              TEXT,
  summary               TEXT,
  default_lat           DOUBLE PRECISION NOT NULL,
  default_lon           DOUBLE PRECISION NOT NULL,
  seasonal_coords       JSONB,
  stealth               BOOLEAN NOT NULL DEFAULT FALSE,
  show_on_map_by_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order            INTEGER NOT NULL DEFAULT 0,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_archetypes_sort ON archetypes (sort_order);

CREATE TABLE IF NOT EXISTS place_media (
  id           TEXT PRIMARY KEY,
  place_id     TEXT REFERENCES places(id) ON DELETE SET NULL,
  archetype_id TEXT REFERENCES archetypes(id) ON DELETE SET NULL,
  url          TEXT NOT NULL,
  caption      TEXT NOT NULL,
  credit       TEXT,
  season       TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_place_media_place ON place_media (place_id);
CREATE INDEX IF NOT EXISTS idx_place_media_arch ON place_media (archetype_id);

CREATE TABLE IF NOT EXISTS seasonal_windows (
  id              TEXT PRIMARY KEY,
  slug            TEXT NOT NULL UNIQUE,
  kind            TEXT NOT NULL,
  title           TEXT NOT NULL,
  short_label     TEXT NOT NULL,
  description     TEXT NOT NULL,
  emoji           TEXT NOT NULL DEFAULT '🌿',
  accent_color    TEXT NOT NULL DEFAULT '#10b981',
  archetype_id    TEXT REFERENCES archetypes(id) ON DELETE SET NULL,
  place_id        TEXT REFERENCES places(id) ON DELETE SET NULL,
  seasons         TEXT[] NOT NULL DEFAULT '{}',
  months          INTEGER[] NOT NULL DEFAULT '{}',
  season_phase    TEXT,
  start_date      TIMESTAMPTZ,
  end_date        TIMESTAMPTZ,
  weather_rule    JSONB,
  status_override TEXT NOT NULL DEFAULT 'AUTO',
  schedule_badge  TEXT,
  photo_url       TEXT,
  lat             DOUBLE PRECISION,
  lon             DOUBLE PRECISION,
  tips            TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seasonal_windows_kind ON seasonal_windows (kind, is_active);
CREATE INDEX IF NOT EXISTS idx_seasonal_windows_arch ON seasonal_windows (archetype_id);
CREATE INDEX IF NOT EXISTS idx_seasonal_windows_place ON seasonal_windows (place_id);

CREATE TABLE IF NOT EXISTS transit_routes (
  id                TEXT PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE,
  route_number      TEXT NOT NULL,
  name              TEXT NOT NULL,
  direction         TEXT NOT NULL DEFAULT 'OUTBOUND',
  origin_place_id   TEXT REFERENCES places(id) ON DELETE SET NULL,
  destination_label TEXT NOT NULL,
  dispatcher_phone  TEXT,
  waypoints_geojson JSONB NOT NULL,
  checkpoints       JSONB NOT NULL DEFAULT '[]'::jsonb,
  accent_color      TEXT NOT NULL DEFAULT '#0ea5e9',
  tips              TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  source            TEXT NOT NULL DEFAULT 'MANUAL',
  last_synced_at    TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transit_routes_num ON transit_routes (route_number, is_active);

CREATE TABLE IF NOT EXISTS transit_departures (
  id                 TEXT PRIMARY KEY,
  route_id           TEXT NOT NULL REFERENCES transit_routes(id) ON DELETE CASCADE,
  boarding_time_min  INTEGER NOT NULL,
  departure_time_min INTEGER NOT NULL,
  arrival_time_min   INTEGER,
  days_of_week       INTEGER[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}',
  seasons            TEXT[] NOT NULL DEFAULT '{}',
  status             TEXT NOT NULL DEFAULT 'SCHEDULED',
  effective_from     TIMESTAMPTZ,
  effective_until    TIMESTAMPTZ,
  note               TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transit_departures_route ON transit_departures (route_id, departure_time_min);

CREATE TABLE IF NOT EXISTS map_routes (
  id             TEXT PRIMARY KEY,
  kind           TEXT NOT NULL,
  layer          TEXT NOT NULL,
  name           TEXT NOT NULL,
  badge_text     TEXT,
  distance_km    DOUBLE PRECISION,
  surface        TEXT,
  voltage_kv     DOUBLE PRECISION,
  accent_color   TEXT NOT NULL DEFAULT '#f97316',
  seasons        TEXT[] NOT NULL DEFAULT '{}',
  points_geojson JSONB NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_map_routes_kind_layer ON map_routes (kind, layer);

CREATE TABLE IF NOT EXISTS articles (
  id               TEXT PRIMARY KEY,
  slug             TEXT NOT NULL UNIQUE,
  archetype_id     TEXT REFERENCES archetypes(id) ON DELETE SET NULL,
  place_id         TEXT REFERENCES places(id) ON DELETE SET NULL,
  title            TEXT NOT NULL,
  subtitle         TEXT,
  excerpt          TEXT NOT NULL,
  sections         JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_markdown TEXT,
  cover_url        TEXT,
  icon             TEXT NOT NULL DEFAULT '📖',
  read_minutes     INTEGER NOT NULL DEFAULT 3,
  author_name      TEXT NOT NULL,
  author_role      TEXT,
  seasons          TEXT[] NOT NULL DEFAULT '{}',
  tags             TEXT[] NOT NULL DEFAULT '{}',
  status           TEXT NOT NULL DEFAULT 'PUBLISHED',
  published_at     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_articles_status_pub ON articles (status, published_at);
CREATE INDEX IF NOT EXISTS idx_articles_arch ON articles (archetype_id);
CREATE INDEX IF NOT EXISTS idx_articles_place ON articles (place_id);

CREATE TABLE IF NOT EXISTS comments (
  id           TEXT PRIMARY KEY,
  thread_key   TEXT NOT NULL,
  archetype_id TEXT REFERENCES archetypes(id) ON DELETE SET NULL,
  place_id     TEXT REFERENCES places(id) ON DELETE SET NULL,
  article_id   TEXT REFERENCES articles(id) ON DELETE SET NULL,
  place_label  TEXT,
  author_name  TEXT NOT NULL,
  role_badge   TEXT NOT NULL DEFAULT 'Станичник',
  avatar       TEXT NOT NULL DEFAULT '🌿',
  body         TEXT NOT NULL,
  likes_count  INTEGER NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'PUBLISHED',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comments_thread ON comments (thread_key, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_place ON comments (place_id);
CREATE INDEX IF NOT EXISTS idx_comments_arch ON comments (archetype_id);
CREATE INDEX IF NOT EXISTS idx_comments_article ON comments (article_id);

CREATE TABLE IF NOT EXISTS bus_messages (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL DEFAULT 'MESSAGE',
  is_pinned    BOOLEAN NOT NULL DEFAULT FALSE,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  icon         TEXT NOT NULL DEFAULT '📢',
  accent_color TEXT NOT NULL DEFAULT '#0ea5e9',
  source       TEXT NOT NULL DEFAULT 'ORGANIZATION',
  source_label TEXT NOT NULL,
  place_id     TEXT REFERENCES places(id) ON DELETE SET NULL,
  archetype_id TEXT REFERENCES archetypes(id) ON DELETE SET NULL,
  seasons      TEXT[] NOT NULL DEFAULT '{}',
  date_label   TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bus_messages_kind ON bus_messages (kind, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bus_messages_place ON bus_messages (place_id);
CREATE INDEX IF NOT EXISTS idx_bus_messages_arch ON bus_messages (archetype_id);

CREATE TABLE IF NOT EXISTS external_sync_jobs (
  id            TEXT PRIMARY KEY,
  source        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'RUNNING',
  items_updated INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sync_jobs_source ON external_sync_jobs (source, entity_type, started_at DESC);
