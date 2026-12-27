import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { ensureSchema, getTableCounts, pool } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'src/app/alexeyevskaya/data');
const BUNDLED_DATA_FILE = path.join(__dirname, 'seed-data.generated.mjs');
const require = createRequire(import.meta.url);

const ROLE_EMOJI = {
  civic: '🏛️',
  culture: '🎭',
  school: '🏫',
  medical: '🏥',
  shop: '🏪',
  industrial: '🏭',
  residential: '🏠',
};

const ROLE_COLOR = {
  civic: '#4b6c94',
  culture: '#b84a4a',
  school: '#d99a2e',
  medical: '#2e948c',
  shop: '#d6673c',
  industrial: '#7d8c9c',
  residential: '#d48b6a',
};

const FEATURED_BUILDING_IDS = new Set([
  'b263385757', // Дом Культуры
  'b263385762', // Администрация
  'b377683099', // Алексеевская ЦРБ
  'b263386937', // Алексеевская СОШ
  'b377683195', // Поликлиника
  'b263385764', // Почта России · Ozon
]);

const FEATURED_LANDMARK_IDS = new Set([
  'traffic-light',
  'lake-tsaplino',
  'poklonovsky-bridge',
]);

function toUpperSeason(s) {
  return String(s).toUpperCase();
}

async function loadStaticVillageData() {
  if (fs.existsSync(BUNDLED_DATA_FILE)) {
    return import(pathToFileURL(BUNDLED_DATA_FILE).href);
  }
  const esbuild = require(path.join(ROOT_DIR, 'node_modules/esbuild/lib/main.js'));
  const entrySource = `
    export { ALEX_REAL_BUILDINGS } from ${JSON.stringify(path.join(DATA_DIR, 'alexeyevskaya-geometry.ts'))};
    export { ALEX_LANDMARKS, ALEX_ZONES } from ${JSON.stringify(path.join(DATA_DIR, 'alexeyevskaya-data.ts'))};
    export { ALEX_SHOPS } from ${JSON.stringify(path.join(DATA_DIR, 'shops-catalog.ts'))};
    export { ALEX_CITY_ARCHETYPES } from ${JSON.stringify(path.join(DATA_DIR, 'archetype-reactions.ts'))};
    export {
      ALEX_HERB_SPOTS,
      ALEX_INFLUENCE_AREAS,
      ALEX_THEMATIC_SPOTS,
      BUZULUK_BEACHES,
      ELECTRICIAN_POWER_NODES,
      ELECTRICIAN_POWER_LINES,
      ALEX_RUNNING_ROUTES,
      ALEX_SEASONAL_EVENTS,
    } from ${JSON.stringify(path.join(DATA_DIR, 'archetypes-layers.ts'))};
    export { ALEX_FISHING_SPOTS } from ${JSON.stringify(path.join(DATA_DIR, 'fishing-spots.ts'))};
    export { ALEX_MINIBUS_STOP, MINIBUS_EXIT_ROUTE } from ${JSON.stringify(path.join(DATA_DIR, 'minibus-schedule.ts'))};
    export { ARCHETYPE_THREADS } from ${JSON.stringify(path.join(DATA_DIR, 'archetype-threads.data.ts'))};
  `;

  const result = await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: DATA_DIR,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    external: ['@lemon/globus-contracts', 'maplibre-gl'],
  });

  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

async function upsertPlace(client, p) {
  await client.query(
    `INSERT INTO places (
       id, slug, osm_id, kind, building_role, name, short_label, address, description,
       emoji, accent_color, photo_url, lat, lon, footprint_geojson, levels, area_sqm,
       services, tips, archetype_ids, linked_layers, metadata, is_featured_on_map,
       is_active, external_source, external_id, last_synced_at, updated_at
     ) VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,
       $10,$11,$12,$13,$14,$15,$16,$17,
       $18,$19,$20,$21,$22,$23,
       TRUE,$24,$25,NOW(),NOW()
     )
     ON CONFLICT (id) DO UPDATE SET
       slug = EXCLUDED.slug,
       osm_id = EXCLUDED.osm_id,
       kind = EXCLUDED.kind,
       building_role = EXCLUDED.building_role,
       name = EXCLUDED.name,
       short_label = EXCLUDED.short_label,
       address = EXCLUDED.address,
       description = EXCLUDED.description,
       emoji = EXCLUDED.emoji,
       accent_color = EXCLUDED.accent_color,
       photo_url = EXCLUDED.photo_url,
       lat = EXCLUDED.lat,
       lon = EXCLUDED.lon,
       footprint_geojson = EXCLUDED.footprint_geojson,
       levels = EXCLUDED.levels,
       area_sqm = EXCLUDED.area_sqm,
       services = EXCLUDED.services,
       tips = EXCLUDED.tips,
       archetype_ids = EXCLUDED.archetype_ids,
       linked_layers = EXCLUDED.linked_layers,
       metadata = EXCLUDED.metadata,
       is_featured_on_map = EXCLUDED.is_featured_on_map,
       external_source = EXCLUDED.external_source,
       external_id = EXCLUDED.external_id,
       last_synced_at = NOW(),
       updated_at = NOW()`,
    [
      p.id,
      p.slug,
      p.osmId ?? null,
      p.kind,
      p.buildingRole ?? null,
      p.name,
      p.shortLabel ?? null,
      p.address ?? null,
      p.description ?? null,
      p.emoji ?? '📍',
      p.accentColor ?? '#0ea5e9',
      p.photoUrl ?? null,
      p.lat,
      p.lon,
      p.footprintGeoJson ? JSON.stringify(p.footprintGeoJson) : null,
      p.levels ?? null,
      p.areaSqm ?? null,
      p.services ?? [],
      p.tips ?? null,
      p.archetypeIds ?? [],
      p.linkedLayers ?? [],
      JSON.stringify(p.metadata ?? {}),
      Boolean(p.isFeaturedOnMap),
      p.externalSource ?? 'MANUAL',
      p.externalId ?? null,
    ],
  );
}

export async function runSeed() {
  await ensureSchema();
  const data = await loadStaticVillageData();
  const client = await pool.connect();
  const jobId = `seed-${Date.now()}`;
  let totalUpserts = 0;

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO external_sync_jobs (id, source, entity_type, status, metadata)
       VALUES ($1, 'MANUAL', 'FULL_STATIC_MIGRATION', 'RUNNING', '{"script":"server/src/seed.mjs"}'::jsonb)`,
      [jobId],
    );

    // 1. All OSM Buildings + all named Microsoft 2026 ML buildings (keeps /api/bootstrap lean while storing every named & OSM structure)
    for (const b of data.ALEX_REAL_BUILDINGS) {
      const hasName = Boolean(b.name?.trim());
      if (b.source === 'ms-ml' && !hasName) continue;
      await upsertPlace(client, {
        id: b.id,
        slug: `building-${b.id}`,
        osmId: b.source === 'osm' ? b.id : null,
        kind: 'BUILDING',
        buildingRole: b.role.toUpperCase(),
        name: hasName ? b.name.trim() : `Здание ${b.id}`,
        shortLabel: hasName ? b.name.trim() : null,
        address: b.addr ?? null,
        emoji: ROLE_EMOJI[b.role] ?? '🏠',
        accentColor: ROLE_COLOR[b.role] ?? '#d48b6a',
        lat: b.cy,
        lon: b.cx,
        footprintGeoJson: { type: 'Polygon', coordinates: [b.ring] },
        levels: b.levels,
        areaSqm: Math.round(b.area),
        metadata: { isNamed: hasName, buildingSource: b.source ?? 'osm' },
        isFeaturedOnMap: FEATURED_BUILDING_IDS.has(b.id),
        externalSource: b.source === 'ms-ml' ? 'MANUAL' : 'OSM',
        externalId: b.id,
      });
      totalUpserts++;
    }

    // Retire obsolete shop records replaced during 2026 refresh (e.g. Покупочка -> Пятёрочка)
    await client.query(`UPDATE places SET is_active = FALSE, updated_at = NOW() WHERE id IN ('shop-pokupochka')`);

    // 2. Shops & Essential Services + Opening Hours
    for (const s of data.ALEX_SHOPS) {
      await upsertPlace(client, {
        id: s.id,
        slug: s.id,
        kind: 'SHOP',
        buildingRole: 'SHOP',
        name: s.name,
        shortLabel: s.shortLabel,
        address: s.addr,
        description: s.note,
        emoji: s.icon,
        accentColor: '#d97706',
        photoUrl: s.photoUrl,
        lat: s.lat,
        lon: s.lon,
        services: [...s.services],
        tips: s.tips,
        linkedLayers: [...s.linkedLayers],
        metadata: {
          category: s.category,
          buildingId: s.buildingId ?? null,
          is24h: Boolean(s.is24h),
          scheduleText: s.scheduleText,
        },
        isFeaturedOnMap: ['shop-magnit', 'shop-post-ozon', 'shop-pharmacy'].includes(s.id),
        externalSource: 'MANUAL',
      });
      totalUpserts++;

      await client.query(`DELETE FROM place_opening_hours WHERE place_id = $1`, [s.id]);
      if (s.is24h) {
        await client.query(
          `INSERT INTO place_opening_hours (id, place_id, day_of_week, open_minute, close_minute, is_24h, is_closed, note, source, verified_at)
           VALUES ($1, $2, NULL, 0, 1440, TRUE, FALSE, $3, 'MANUAL', NOW())`,
          [`${s.id}-24h`, s.id, s.scheduleText],
        );
        totalUpserts++;
      } else {
        const daySpecs = [
          ...[1, 2, 3, 4, 5].map((d) => ({ d, range: s.weekdays })),
          { d: 6, range: s.saturday },
          { d: 0, range: s.sunday },
        ];
        for (const { d, range } of daySpecs) {
          await client.query(
            `INSERT INTO place_opening_hours (id, place_id, day_of_week, open_minute, close_minute, is_24h, is_closed, note, source, verified_at)
             VALUES ($1, $2, $3, $4, $5, FALSE, $6, $7, 'MANUAL', NOW())`,
            [
              `${s.id}-d${d}`,
              s.id,
              d,
              range ? range.openMin : null,
              range ? range.closeMin : null,
              !range,
              s.scheduleText,
            ],
          );
          totalUpserts++;
        }
      }
    }

    // 3. Landmarks
    for (const lm of data.ALEX_LANDMARKS) {
      await upsertPlace(client, {
        id: lm.id,
        slug: `landmark-${lm.id}`,
        kind: 'LANDMARK',
        name: lm.title,
        shortLabel: lm.title,
        address: lm.subtitle,
        description: lm.description,
        emoji: lm.emoji,
        accentColor: lm.accentColor,
        lat: lm.lat,
        lon: lm.lon,
        metadata: {
          category: lm.category,
          minZoom: lm.minZoom ?? 1.0,
          fish: lm.fish ?? [],
        },
        isFeaturedOnMap: FEATURED_LANDMARK_IDS.has(lm.id),
        externalSource: 'OSM',
      });
      totalUpserts++;
    }

    // 4. Zones
    for (const z of data.ALEX_ZONES) {
      await upsertPlace(client, {
        id: `zone-${z.id}`,
        slug: `zone-${z.id}`,
        kind: 'ZONE',
        name: z.name,
        shortLabel: z.name,
        address: z.subtitle,
        description: z.description,
        emoji: z.emoji,
        accentColor: z.accentColor,
        lat: z.center.lat,
        lon: z.center.lon,
        footprintGeoJson: { type: 'Polygon', coordinates: [z.ring] },
        archetypeIds: [...z.archetypeIds],
        metadata: { zoneKind: z.kind, fish: z.fish ?? [] },
        externalSource: 'OSM',
      });
      totalUpserts++;
    }

    // 5. Influence Areas
    for (const a of data.ALEX_INFLUENCE_AREAS) {
      await upsertPlace(client, {
        id: a.id,
        slug: a.id,
        kind: 'INFLUENCE_AREA',
        name: a.name,
        shortLabel: a.name,
        address: a.subtitle,
        description: a.description,
        emoji: a.emoji,
        accentColor: a.accentColor,
        lat: a.center.lat,
        lon: a.center.lon,
        footprintGeoJson: { type: 'Polygon', coordinates: [a.ring] },
        linkedLayers: [a.layer],
        metadata: { layer: a.layer, seasons: a.seasons.map(toUpperSeason) },
        externalSource: 'MANUAL',
      });
      totalUpserts++;
    }

    // 5b. Buzuluk Beaches
    for (const b of data.BUZULUK_BEACHES ?? []) {
      await upsertPlace(client, {
        id: b.id,
        slug: b.id,
        kind: 'THEMATIC_SPOT',
        name: b.name,
        shortLabel: b.name,
        address: b.subtitle,
        description: b.description,
        emoji: b.emoji,
        accentColor: b.accentColor,
        photoUrl: b.photoUrl,
        lat: b.lat,
        lon: b.lon,
        services: [...b.tags],
        tips: b.bestTime,
        archetypeIds: ['beachgoer'],
        linkedLayers: ['beaches'],
        metadata: { waterHint: b.waterHint, shoreType: b.shoreType },
        externalSource: 'MANUAL',
      });
      totalUpserts++;
    }

    // 6. Herb, Mushroom & Forest Trail Spots
    for (const h of data.ALL_NATURE_FORAGING_SPOTS ?? data.ALEX_HERB_SPOTS) {
      const parentArch = h.parentArchetypeId ?? 'herbalist';
      const layer =
        parentArch === 'mushroomer'
          ? 'mushrooms'
          : parentArch === 'forester'
            ? 'forest-trails'
            : 'herbs';
      await upsertPlace(client, {
        id: h.id,
        slug: h.id,
        kind: 'HERB_SPOT',
        name: h.name,
        shortLabel: h.shortLabel,
        description: h.description,
        emoji: h.emoji,
        accentColor: h.accentColor,
        photoUrl: h.gallery[0]?.url ?? null,
        lat: h.lat,
        lon: h.lon,
        tips: h.tips,
        archetypeIds: [parentArch],
        linkedLayers: [layer],
        metadata: {
          herb: h.herb,
          months: [...h.months],
          seasons: h.seasons.map(toUpperSeason),
          windowShort: h.windowShort,
          harvestWindow: h.harvestWindow,
        },
        externalSource: 'COMMUNITY',
      });
      totalUpserts++;
    }

    // 7. Fishing Spots (summer + winter)
    for (const f of data.ALEX_FISHING_SPOTS) {
      await upsertPlace(client, {
        id: f.id,
        slug: f.id,
        kind: 'FISHING_SPOT',
        name: f.name,
        shortLabel: f.name,
        address: f.subtitle,
        description: f.description,
        emoji: f.emoji,
        accentColor: f.accentColor,
        lat: f.lat,
        lon: f.lon,
        tips: f.safetyNote ?? null,
        archetypeIds: ['fisher'],
        linkedLayers: ['fishing'],
        metadata: {
          mode: f.mode,
          depthHint: f.depthHint,
          fish: [...f.fish],
          seasons: f.seasons.map(toUpperSeason),
        },
        externalSource: 'COMMUNITY',
      });
      totalUpserts++;
    }

    // 8. Thematic Extra Spots (Tech & Repair / Sport)
    for (const sp of data.ALEX_THEMATIC_SPOTS) {
      await upsertPlace(client, {
        id: sp.id,
        slug: sp.id,
        kind: 'THEMATIC_SPOT',
        name: sp.title,
        shortLabel: sp.shortLabel,
        address: sp.subtitle,
        description: sp.description,
        emoji: sp.emoji,
        accentColor: sp.accentColor,
        photoUrl: sp.photoUrl,
        lat: sp.lat,
        lon: sp.lon,
        services: [...sp.services],
        tips: sp.tips,
        linkedLayers: [sp.layer],
        metadata: {
          layer: sp.layer,
          hoursText: sp.hoursText,
          seasons: sp.seasons.map(toUpperSeason),
        },
        externalSource: 'MANUAL',
      });
      totalUpserts++;
    }

    // 9. Power Substations
    for (const node of data.ELECTRICIAN_POWER_NODES) {
      await upsertPlace(client, {
        id: node.id,
        slug: node.id,
        kind: 'POWER_NODE',
        name: node.name,
        shortLabel: node.name,
        address: node.sector,
        description: node.note,
        emoji: '⚡',
        accentColor: '#eab308',
        lat: node.lat,
        lon: node.lon,
        archetypeIds: ['electrician'],
        linkedLayers: ['power-grid'],
        externalSource: 'MANUAL',
      });
      totalUpserts++;
    }

    // 10. Minibus Boarding Stop
    const stop = data.ALEX_MINIBUS_STOP;
    await upsertPlace(client, {
      id: stop.id,
      slug: stop.id,
      kind: 'TRANSIT_STOP',
      name: stop.name,
      shortLabel: stop.shortLabel,
      address: stop.addr,
      description: stop.destination,
      emoji: '🚏',
      accentColor: stop.accentColor,
      photoUrl: stop.photoUrl,
      lat: stop.lat,
      lon: stop.lon,
      tips: stop.tips,
      linkedLayers: ['minibus'],
      metadata: {
        routeNumber: stop.routeNumber,
        boardingTime: stop.boardingTime,
        departureTime: stop.departureTime,
      },
      externalSource: 'MANUAL',
    });
    totalUpserts++;

    // 11. Archetypes (all 10, hidden from map by default)
    for (let i = 0; i < data.ALEX_CITY_ARCHETYPES.length; i++) {
      const arch = data.ALEX_CITY_ARCHETYPES[i];
      const thread = data.ARCHETYPE_THREADS[arch.id] ?? null;
      await client.query(
        `INSERT INTO archetypes (
           id, name, role, emoji, accent_color, bio, active_hint, influence_layer,
           highlight_layers, headline, summary, default_lat, default_lon,
           seasonal_coords, stealth, show_on_map_by_default, sort_order, updated_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,
           $9,$10,$11,$12,$13,
           $14,$15,FALSE,$16,NOW()
         )
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           emoji = EXCLUDED.emoji,
           accent_color = EXCLUDED.accent_color,
           bio = EXCLUDED.bio,
           active_hint = EXCLUDED.active_hint,
           influence_layer = EXCLUDED.influence_layer,
           highlight_layers = EXCLUDED.highlight_layers,
           headline = EXCLUDED.headline,
           summary = EXCLUDED.summary,
           default_lat = EXCLUDED.default_lat,
           default_lon = EXCLUDED.default_lon,
           seasonal_coords = EXCLUDED.seasonal_coords,
           stealth = EXCLUDED.stealth,
           sort_order = EXCLUDED.sort_order,
           updated_at = NOW()`,
        [
          arch.id,
          arch.name,
          arch.role,
          arch.emoji,
          arch.accentColor,
          arch.bio,
          arch.activeHint ?? null,
          arch.influenceLayer ?? null,
          thread ? [...thread.highlightLayers] : arch.influenceLayer ? [arch.influenceLayer] : [],
          thread?.headline ?? null,
          thread?.summary ?? null,
          arch.lat,
          arch.lon,
          arch.seasonalCoords ? JSON.stringify(arch.seasonalCoords) : null,
          Boolean(arch.stealth),
          i,
        ],
      );
      totalUpserts++;
    }

    // 12. Place & Thread Media Galleries
    let mediaOrder = 0;
    for (const h of data.ALL_NATURE_FORAGING_SPOTS ?? data.ALEX_HERB_SPOTS) {
      const parentArch = h.parentArchetypeId ?? 'herbalist';
      for (const item of h.gallery) {
        await client.query(
          `INSERT INTO place_media (id, place_id, archetype_id, url, caption, credit, season, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO UPDATE SET
             url = EXCLUDED.url, caption = EXCLUDED.caption, credit = EXCLUDED.credit, season = EXCLUDED.season`,
          [item.id, h.id, parentArch, item.url, item.caption, item.credit ?? null, item.season ? toUpperSeason(item.season) : null, mediaOrder++],
        );
        totalUpserts++;
      }
    }
    const forestGallery = [
      { id: 'gf-1', url: 'places/forest-mushrooms.svg', caption: 'Южный сосновый бор после дождя', credit: 'Грибники станицы', archetypeId: 'mushroomer', placeId: 'area-mushrooms-south' },
      { id: 'gf-2', url: 'places/herb-ivanchai.svg', caption: 'Солнечная опушка на границе леса', credit: 'Лесник Пётр', archetypeId: 'forester', placeId: 'area-mushrooms-south' },
      { id: 'gf-3', url: 'places/nature-event.svg', caption: 'Лесная тропа к озеру Цаплино', credit: 'Станичный альбом', archetypeId: 'mushroomer', placeId: 'area-mushrooms-east' },
    ];
    for (const g of forestGallery) {
      await client.query(
        `INSERT INTO place_media (id, place_id, archetype_id, url, caption, credit, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET url = EXCLUDED.url, caption = EXCLUDED.caption, credit = EXCLUDED.credit`,
        [g.id, g.placeId, g.archetypeId, g.url, g.caption, g.credit, mediaOrder++],
      );
      totalUpserts++;
    }

    // 13. Seasonal Windows (Herbs + Seasonal Events + Thread Upcoming Events + Influence Areas)
    for (const h of data.ALEX_HERB_SPOTS) {
      await client.query(
        `INSERT INTO seasonal_windows (
           id, slug, kind, title, short_label, description, emoji, accent_color,
           archetype_id, place_id, seasons, months, weather_rule, schedule_badge,
           photo_url, lat, lon, tips, updated_at
         ) VALUES (
           $1,$2,'HARVEST',$3,$4,$5,$6,$7,
           'herbalist',$8,$9,$10,$11,$12,
           $13,$14,$15,$16,NOW()
         )
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title, description = EXCLUDED.description,
           seasons = EXCLUDED.seasons, months = EXCLUDED.months, updated_at = NOW()`,
        [
          `win-${h.id}`,
          `win-${h.id}`,
          `${h.herb} · окно сбора`,
          h.shortLabel,
          h.description,
          h.emoji,
          h.accentColor,
          h.id,
          h.seasons.map(toUpperSeason),
          [...h.months],
          JSON.stringify({ requireDry: true }),
          h.harvestWindow,
          h.gallery[0]?.url ?? null,
          h.lat,
          h.lon,
          h.tips,
        ],
      );
      totalUpserts++;
    }

    for (const ev of data.ALEX_SEASONAL_EVENTS) {
      await client.query(
        `INSERT INTO seasonal_windows (
           id, slug, kind, title, short_label, description, emoji, accent_color,
           seasons, schedule_badge, photo_url, lat, lon, metadata, updated_at
         ) VALUES (
           $1,$2,'EVENT',$3,$4,$5,$6,$7,
           $8,$9,$10,$11,$12,$13,NOW()
         )
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title, description = EXCLUDED.description,
           schedule_badge = EXCLUDED.schedule_badge, updated_at = NOW()`,
        [
          ev.id,
          ev.id,
          ev.title,
          ev.title,
          ev.description,
          ev.emoji,
          ev.accentColor,
          [toUpperSeason(ev.season)],
          ev.scheduleBadge,
          ev.photoUrl,
          ev.lat,
          ev.lon,
          JSON.stringify({ eventKind: ev.kind, subtitle: ev.subtitle }),
        ],
      );
      totalUpserts++;
    }

    for (const [archId, thread] of Object.entries(data.ARCHETYPE_THREADS)) {
      for (const ev of thread.upcomingEvents) {
        await client.query(
          `INSERT INTO seasonal_windows (
             id, slug, kind, title, short_label, description, emoji, accent_color,
             archetype_id, place_id, seasons, schedule_badge, updated_at
           ) VALUES (
             $1,$2,'THREAD_EVENT',$3,$4,$5,$6,$7,
             $8,$9,$10,$11,NOW()
           )
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title, description = EXCLUDED.description,
             seasons = EXCLUDED.seasons, schedule_badge = EXCLUDED.schedule_badge, updated_at = NOW()`,
          [
            ev.id,
            ev.id,
            ev.title,
            ev.title,
            ev.description,
            ev.icon,
            ev.accentColor,
            archId,
            ev.placeId ?? null,
            ev.seasons.map(toUpperSeason),
            ev.dateLabel,
          ],
        );
        totalUpserts++;
      }
    }

    // 14. Transit Route & Scheduled Departure (Маршрутка 05:45 / 06:00)
    await client.query(
      `INSERT INTO transit_routes (
         id, slug, route_number, name, direction, origin_place_id, destination_label,
         dispatcher_phone, waypoints_geojson, checkpoints, accent_color, tips, source, last_synced_at, updated_at
       ) VALUES (
         'route-minibus-105', 'minibus-105', $1, $2, 'OUTBOUND', $3, $4,
         $5, $6, $7, $8, $9, 'MANUAL', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, destination_label = EXCLUDED.destination_label,
         waypoints_geojson = EXCLUDED.waypoints_geojson, checkpoints = EXCLUDED.checkpoints,
         updated_at = NOW()`,
      [
        stop.routeNumber,
        stop.name,
        stop.id,
        stop.destination,
        stop.phonePlaceholder,
        JSON.stringify({ type: 'LineString', coordinates: data.MINIBUS_EXIT_ROUTE }),
        JSON.stringify(stop.checkpoints),
        stop.accentColor,
        stop.tips,
      ],
    );
    await client.query(
      `INSERT INTO transit_departures (
         id, route_id, boarding_time_min, departure_time_min, arrival_time_min,
         days_of_week, seasons, status, note, updated_at
       ) VALUES (
         'dep-minibus-105-0600', 'route-minibus-105', 345, 360, 368,
         '{0,1,2,3,4,5,6}', '{WINTER,SPRING,SUMMER,AUTUMN}', 'SCHEDULED',
         'Посадка с 05:45 у Поликлиники, отправление в 06:00 через Светофор и АЗС Лукойл', NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         boarding_time_min = EXCLUDED.boarding_time_min,
         departure_time_min = EXCLUDED.departure_time_min,
         updated_at = NOW()`,
    );
    totalUpserts += 2;

    // 15. Map Routes (Running tracks, Tech-repair route, Power lines)
    for (const r of data.ALEX_RUNNING_ROUTES) {
      await client.query(
        `INSERT INTO map_routes (
           id, kind, layer, name, badge_text, distance_km, surface, accent_color, seasons, points_geojson, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name, badge_text = EXCLUDED.badge_text, points_geojson = EXCLUDED.points_geojson, updated_at = NOW()`,
        [
          r.id,
          r.layer === 'tech-repair'
            ? 'TECH_REPAIR'
            : r.layer === 'grazing'
              ? 'GRAZING'
              : r.layer === 'construction'
                ? 'CONSTRUCTION'
                : 'RUNNING',
          r.layer,
          r.name,
          r.badgeText,
          r.distanceKm,
          r.surface,
          r.accentColor,
          r.seasons.map(toUpperSeason),
          JSON.stringify(r.pts),
        ],
      );
      totalUpserts++;
    }
    for (const line of data.ELECTRICIAN_POWER_LINES) {
      await client.query(
        `INSERT INTO map_routes (
           id, kind, layer, name, voltage_kv, accent_color, seasons, points_geojson, updated_at
         ) VALUES ($1,'POWER_LINE','power-grid',$2,$3,'#eab308','{WINTER,SPRING,SUMMER,AUTUMN}',$4,NOW())
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name, voltage_kv = EXCLUDED.voltage_kv, points_geojson = EXCLUDED.points_geojson, updated_at = NOW()`,
        [line.id, line.name, line.voltageKv, JSON.stringify(line.pts)],
      );
      totalUpserts++;
    }

    // 16. Articles & Seed Comments from Archetype Threads
    for (const [archId, thread] of Object.entries(data.ARCHETYPE_THREADS)) {
      const archMeta = data.ALEX_CITY_ARCHETYPES.find((a) => a.id === archId);
      for (const art of thread.articles) {
        await client.query(
          `INSERT INTO articles (
             id, slug, archetype_id, title, subtitle, excerpt, sections, cover_url,
             icon, read_minutes, author_name, author_role, seasons, tags, status, published_at, updated_at
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,$8,
             $9,$10,$11,$12,$13,$14,'PUBLISHED',NOW(),NOW()
           )
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, excerpt = EXCLUDED.excerpt,
             cover_url = EXCLUDED.cover_url, sections = EXCLUDED.sections, seasons = EXCLUDED.seasons, updated_at = NOW()`,
          [
            art.id,
            art.id,
            archId,
            art.title,
            art.subtitle,
            art.excerpt,
            JSON.stringify(art.sections),
            art.coverUrl,
            art.icon,
            art.readMinutes,
            archMeta?.name ?? 'Станичник',
            archMeta?.role ?? null,
            art.seasons.map(toUpperSeason),
            art.herbTag ? [art.herbTag] : [],
          ],
        );
        totalUpserts++;
      }

      for (const c of thread.seedComments) {
        await client.query(
          `INSERT INTO comments (
             id, thread_key, archetype_id, place_id, place_label,
             author_name, role_badge, avatar, body, likes_count, status, updated_at
           ) VALUES (
             $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'PUBLISHED',NOW()
           )
           ON CONFLICT (id) DO UPDATE SET
             body = EXCLUDED.body, place_label = EXCLUDED.place_label, updated_at = NOW()`,
          [
            c.id,
            `archetype:${archId}`,
            archId,
            c.placeId ?? null,
            c.placeLabel ?? null,
            c.author,
            c.roleBadge,
            c.avatar,
            c.text,
            c.likes,
          ],
        );
        totalUpserts++;
      }
    }

    // 17. New Year Festive Articles (Оливье, правила праздничного стола, Новогодняя ночь у ёлки)
    const newYearArticles = [
      {
        id: 'art-ny-olivier',
        title: 'Классический станичный Оливье: пропорции и 2 секрета вкуса',
        subtitle: 'Проверенный рецепт к новогоднему столу',
        icon: '🥗',
        readMinutes: 3,
        coverUrl: 'places/nature-event.svg',
        excerpt: 'Как добиться нежного вкуса без лишней влаги: баланс солёных и свежих огурцов, температура нарезки и чек-лист продуктов в центре станицы.',
        sections: [
          {
            heading: 'Золотые пропорции на 6–8 порций',
            body: '4 средних картофелины в мундире, 2 сладкие моркови, 5 яиц, 350 г отварной говядины или докторской колбасы, 1 банка нежного зелёного горошка, 3 бочковых огурца и 1 свежий для хруста.',
          },
          {
            heading: 'Два секрета идеального Оливье',
            body: '1) Овощи обязательно полностью остудите в холодильнике 2–3 часа перед нарезкой — кубики останутся ровными и не превратятся в пюре. 2) Заправляйте майонезом со щепоткой чёрного перца и каплей лимонного сока только ту часть, которую сразу ставите на стол.',
          },
          {
            heading: 'Где докупить всё в станице',
            body: 'Горошек, свежую зелень и огурцы удобно взять в «Магните» или «Пятёрочке» на Советском переулке (31 декабря работают до вечера).',
          },
        ],
      },
      {
        id: 'art-ny-table',
        title: 'Правила праздничного стола: как успеть всё без суеты 31 декабря',
        subtitle: 'Удобный тайминг подготовки и сервировки',
        icon: '🍽️',
        readMinutes: 3,
        coverUrl: 'places/nature-event.svg',
        excerpt: 'Что лучше отварить вечером 30 декабря, сколько горячих блюд реально нужно и почему станичный чай с чабрецом спасает после полуночи.',
        sections: [
          {
            heading: 'Вечер 30 декабря — 60% дела',
            body: 'Отварите овощи для салатов и яйца, замаринуйте горячее и поставьте напитки охлаждаться. Тогда 31-го останется только спокойная нарезка, музыка и прогулка.',
          },
          {
            heading: 'Правило трёх акцентов на столе',
            body: 'Не перегружайте стол десятком тяжёлых салатов: достаточно 2–3 любимых (Оливье, Сельдь под шубой, лёгкий овощной), одной красивой мясной/сырной нарезки, мандаринов и одного коронного горячего.',
          },
          {
            heading: 'Чай с чабрецом и шиповником к десерту',
            body: 'После курантов и прогулки к Главной ёлке идеально заходит горячий заварник с нашим степным чёбром, шиповником и лимоном — согревает и возвращает бодрость.',
          },
        ],
      },
      {
        id: 'art-ny-tree-night',
        title: 'Новогодняя ночь у Главной ёлки: программа и традиции станицы',
        subtitle: 'Площадь у Дома Культуры · Центральный парк',
        icon: '🎄',
        readMinutes: 2,
        coverUrl: 'places/nature-event.svg',
        excerpt: 'Во сколько собираемся у ёлки, когда Дед Мороз и Снегурочка поздравляют станицу и куда сходить всей семьёй с 1 по 7 января.',
        sections: [
          {
            heading: '31 декабря у Дома Культуры',
            body: 'С 22:00 на площади включается праздничная музыка и гирлянды, в 23:00 — поздравление Деда Мороза и Снегурочки, а в 00:15 станичники собираются у ёлки на общий хоровод и тёплые пожелания.',
          },
          {
            heading: 'Праздничная неделя 1–7 января',
            body: 'При устойчивом минусе работает каток и горка у стадиона, а в Центральном парке каждый вечер с 16:30 горит новогодняя иллюминация.',
          },
        ],
      },
    ];

    for (const art of newYearArticles) {
      await client.query(
        `INSERT INTO articles (
           id, slug, place_id, title, subtitle, excerpt, sections, cover_url,
           icon, read_minutes, author_name, author_role, seasons, tags, status, published_at, updated_at
         ) VALUES (
           $1,$2,'b263385757',$3,$4,$5,$6,$7,
           $8,$9,'Дед Мороз и ДК','Новогодняя редакция','{WINTER}','{new-year,holiday}','PUBLISHED',NOW(),NOW()
         )
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, excerpt = EXCLUDED.excerpt,
           sections = EXCLUDED.sections, updated_at = NOW()`,
        [art.id, art.id, art.title, art.subtitle, art.excerpt, JSON.stringify(art.sections), art.coverUrl, art.icon, art.readMinutes],
      );
      totalUpserts++;
    }

    // 18. Organization & Village Signal Bus Messages (linked directly to real buildings/places!)
    const busSeed = [
      {
        id: 'bus-ny-tree-event',
        kind: 'EVENT',
        isPinned: true,
        title: 'Новогодняя ночь у Главной ёлки и поздравления',
        body: '31 декабря с 22:00 на площади у ДК — Дед Мороз, Снегурочка, подарки, пожелания и праздничный хоровод всей станицы!',
        icon: '🎄',
        accentColor: '#16a34a',
        source: 'ORGANIZATION',
        sourceLabel: 'Дом Культуры',
        placeId: 'b263385757',
        seasons: ['WINTER'],
        dateLabel: '31 дек · 22:00',
      },
      {
        id: 'bus-admin-holidays',
        kind: 'MESSAGE',
        isPinned: true,
        title: 'График работы учреждений в новогодние праздники',
        body: 'С 1 по 8 января работают дежурные службы; обычный приём граждан и ЗАГС возобновляются 9 января с 08:00.',
        icon: '🏛️',
        accentColor: '#4b6c94',
        source: 'ORGANIZATION',
        sourceLabel: 'Администрация района',
        placeId: 'b263385762',
        seasons: ['WINTER'],
        dateLabel: '1–8 янв',
      },
      {
        id: 'bus-winter-school-holidays',
        kind: 'EVENT',
        isPinned: true,
        title: 'Зимние школьные каникулы: 31 дек – 10 янв',
        body: 'По графику Минпросвещения РФ: 11 дней отдыха (последний учебный день — 30 декабря, выход в Алексеевскую СОШ — 11 января). Доп. каникулы первоклассников: 15–21 февраля.',
        icon: '🎒',
        accentColor: '#8b5cf6',
        source: 'ORGANIZATION',
        sourceLabel: 'Алексеевская СОШ · Каникулы',
        placeId: 'b263386937',
        seasons: ['WINTER'],
        dateLabel: '31 дек – 10 янв',
      },
      {
        id: 'bus-crb-duty',
        kind: 'MESSAGE',
        isPinned: false,
        title: 'Дежурный приём врачей в праздничные дни',
        body: 'Поликлиника принимает 3 и 6 января с 09:00 до 13:00. Приёмный покой ЦРБ и скорая работают круглосуточно.',
        icon: '🏥',
        accentColor: '#0d9488',
        source: 'ORGANIZATION',
        sourceLabel: 'Алексеевская ЦРБ',
        placeId: 'b377683195',
        seasons: ['WINTER'],
        dateLabel: '3 и 6 янв',
      },
      {
        id: 'bus-post-ozon-hours',
        kind: 'MESSAGE',
        isPinned: false,
        title: 'Изменение режима выдачи заказов Ozon и почты',
        body: '31 декабря отделение работает до 17:00, 1–2 января — выходной, с 3 января выдача по обычному графику.',
        icon: '📦',
        accentColor: '#2563eb',
        source: 'ORGANIZATION',
        sourceLabel: 'Почта России · Ozon',
        placeId: 'shop-post-ozon',
        seasons: ['WINTER'],
        dateLabel: '31 дек · до 17:00',
      },
      {
        id: 'bus-magnit-hours',
        kind: 'MESSAGE',
        isPinned: false,
        title: 'Предновогодний график до 22:00 и свежая выпечка',
        body: 'Завезли мандарины, горошек и свежую выпечку к праздничному столу — успейте заглянуть без очередей до 19:00.',
        icon: '🛒',
        accentColor: '#ef4444',
        source: 'ORGANIZATION',
        sourceLabel: 'Магнит · Центр',
        placeId: 'shop-magnit',
        seasons: ['WINTER'],
        dateLabel: 'До 22:00',
      },
      {
        id: 'bus-stadium-rink',
        kind: 'EVENT',
        isPinned: false,
        title: 'Зимний каток и снежная горка у стадиона',
        body: 'При устойчивом минусе залит лёд и работает вечернее освещение — берите коньки и термос с чаем!',
        icon: '⛸️',
        accentColor: '#38bdf8',
        source: 'ORGANIZATION',
        sourceLabel: 'Стадион',
        placeId: 'stadium',
        seasons: ['WINTER'],
        dateLabel: 'Январские каникулы',
      },
      {
        id: 'bus-minibus-daily',
        kind: 'MESSAGE',
        isPinned: false,
        title: 'Утренняя маршрутка №105 по расписанию',
        body: 'Посадка у Поликлиники в 05:45, отправление в 06:00 через Светофор и АЗС «Лукойл».',
        icon: '🚐',
        accentColor: '#0ea5e9',
        source: 'SCHEDULE',
        sourceLabel: 'Маршрутки · 05:45',
        placeId: 'minibus-polyclinic',
        seasons: ['WINTER', 'SPRING', 'SUMMER', 'AUTUMN'],
        dateLabel: 'Ежедневно · 05:45',
      },
    ];

    for (const m of busSeed) {
      await client.query(
        `INSERT INTO bus_messages (
           id, kind, is_pinned, title, body, icon, accent_color,
           source, source_label, place_id, seasons, date_label, is_active, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE,NOW())
         ON CONFLICT (id) DO UPDATE SET
           kind = EXCLUDED.kind, is_pinned = EXCLUDED.is_pinned, title = EXCLUDED.title,
           body = EXCLUDED.body, source_label = EXCLUDED.source_label, place_id = EXCLUDED.place_id,
           date_label = EXCLUDED.date_label, updated_at = NOW()`,
        [m.id, m.kind, m.isPinned, m.title, m.body, m.icon, m.accentColor, m.source, m.sourceLabel, m.placeId, m.seasons, m.dateLabel],
      );
      totalUpserts++;
    }

    await client.query(
      `UPDATE external_sync_jobs SET status = 'SUCCESS', items_updated = $2, finished_at = NOW() WHERE id = $1`,
      [jobId, totalUpserts],
    );
    await client.query('COMMIT');

    const counts = await getTableCounts();
    return { totalUpserts, counts };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeed()
    .then(({ totalUpserts, counts }) => {
      console.log(`Seed complete (${totalUpserts} upserts):`);
      console.table(counts);
      return pool.end();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
