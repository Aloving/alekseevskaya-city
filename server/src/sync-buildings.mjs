#!/usr/bin/env node
/**
 * Merges live OpenStreetMap building polygons with Microsoft Global ML Building Footprints (2026)
 * for Stanitsa Alexeyevskaya (50.2906° N, 42.1847° E), applies verified 2026 POI/civic metadata,
 * deduplicates overlapping footprints, and emits compact TypeScript data to:
 *   src/app/alexeyevskaya/data/alexeyevskaya-buildings.generated.ts
 *
 * Usage:
 *   node server/src/sync-buildings.mjs
 *   node server/src/sync-buildings.mjs --cache-dir=/path/to/cache
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const GEOM_FILE = path.join(ROOT_DIR, 'src/app/alexeyevskaya/data/alexeyevskaya-geometry.ts');
const OUT_FILE = path.join(ROOT_DIR, 'src/app/alexeyevskaya/data/alexeyevskaya-buildings.generated.ts');

const BOUNDS = { minLat: 50.264, maxLat: 50.318, minLon: 42.150, maxLon: 42.228 };
const MIN_MS_AREA_SQM = 35; // Filter out tiny sheds/outbuildings while keeping all houses, shops & civic structures

const MS_QUADKEY_URLS = [
  'https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Russia/quadkey=120313211/part-00183-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz',
  'https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Russia/quadkey=120313213/part-00007-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz',
  'https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Russia/quadkey=120313300/part-00081-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz',
  'https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Russia/quadkey=120313302/part-00008-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz',
];

// OSM non-building campus polygons (hospital buildings & kindergarten) retained for 100% ID compatibility
const EXTRA_OSM_AMENITY_WAY_IDS = new Set([
  'b377683099', // Алексеевская ЦРБ
  'b377683060', // Стоматологическое отделение
  'b377683213', // Роддом
  'b377683195', // Поликлиника
  'b332672528', // Детский сад «Сказка»
]);

/**
 * Verified 2026 semantic overrides for OSM buildings (fixes outdated OSM names like Покупочка -> Пятёрочка,
 * УФМС -> ОВМ ОМВД, typos, and enriches unnamed OSM polygons with verified 2026 organizations).
 */
const VERIFIED_OSM_OVERRIDES = {
  // Outdated OSM tags fixed
  b263385760: {
    name: 'Пятёрочка (Советский пер.)',
    addr: 'Советский переулок, 15',
    role: 'shop',
    levels: 1.6,
  },
  b263386940: {
    name: 'ТЦ «Сафари» · Пятёрочка · Fix Price · СберБанк',
    addr: 'улица Ленина, 32',
    role: 'shop',
    levels: 2.0,
  },
  b263386938: {
    name: 'Магнит',
    addr: 'улица Ленина, 32Б',
    role: 'shop',
    levels: 1.6,
  },
  b263385764: {
    name: 'Почта России · Ozon · Wildberries',
    addr: 'Советский переулок, 22',
    role: 'civic',
    levels: 1.8,
  },
  b263385759: {
    name: 'Хозтовары · Банк «Пойдём»',
    addr: 'Советский переулок, 35',
    role: 'shop',
    levels: 1.5,
  },
  b377578393: {
    name: 'Фирма «Матрица» · Компьютеры',
    addr: 'переулок Калинина, 27',
    role: 'shop',
    levels: 1.4,
  },
  b263924457: {
    name: 'Нотариус',
    addr: 'улица Ленина, центр',
    role: 'civic',
    levels: 1.2,
  },
  b377682027: {
    name: 'Отделение по вопросам миграции ОМВД',
    addr: 'Советский переулок, 20',
    role: 'civic',
    levels: 1.6,
  },
  b377681805: {
    name: 'МО МВД России «Алексеевский»',
    role: 'civic',
    levels: 2.0,
  },
  b377681897: {
    name: 'МО МВД России «Алексеевский»',
    role: 'civic',
    levels: 2.0,
  },
  b377681986: {
    name: 'Магазин «Металдонстрой»',
    addr: 'Советский переулок',
    role: 'shop',
    levels: 1.4,
  },
  b332672528: {
    name: 'Детский сад «Сказка»',
    addr: 'Крестьянская улица, 77',
    role: 'school',
    levels: 2.0,
  },
  b332672529: {
    name: 'Детский сад «Сказка»',
    addr: 'Крестьянская улица, 77',
    role: 'school',
    levels: 2.0,
  },
  b263386937: {
    name: 'Алексеевская СОШ',
    addr: 'улица Ленина, 44А',
    role: 'school',
    levels: 3.0,
  },
  b263385757: {
    name: 'Дом Культуры',
    addr: 'улица Ленина, 37',
    role: 'culture',
    levels: 2.4,
  },
  b263385762: {
    name: 'Администрация Алексеевского муниципального района',
    addr: 'улица Ленина, 39',
    role: 'civic',
    levels: 2.5,
  },
  b263924131: {
    name: 'ЗАГС, Библиотека, Комитет молодёжи',
    addr: 'улица Ленина, 43',
    role: 'culture',
    levels: 2.0,
  },
  b263386181: {
    name: 'Аптека «Алексеевская ЦРА»',
    addr: 'Красногвардейская улица, 87А',
    role: 'medical',
    levels: 1.4,
  },
  b377683099: { name: 'Алексеевская ЦРБ', role: 'medical', levels: 2.5 },
  b377683060: { name: 'Стоматологическое отделение', role: 'medical', levels: 1.8 },
  b377683213: { name: 'Роддом', role: 'medical', levels: 2.0 },
  b377683195: { name: 'Поликлиника', role: 'medical', levels: 2.2 },
  b554536146: { name: 'Домотехника', addr: 'улица Ленина, центр', role: 'shop', levels: 1.5 },
  b263924600: { name: 'Ремонт телефонов', addr: 'Красногвардейская улица, 72', role: 'shop', levels: 1.4 },
  b263924598: { name: 'Алексеевская автостанция', addr: 'Красногвардейская улица', role: 'civic', levels: 1.5 },
  b230720759: { name: 'АЗС «Лукойл»', addr: 'Трасса Новоаннинский — Алексеевская', role: 'industrial', levels: 1.5 },
  b377925575: { name: 'Автомагазин «Форсаж»', addr: 'Коммунальная улица, 95В', role: 'shop', levels: 1.4 },

  // Newly verified 2026 organizations matched to existing unnamed OSM polygons
  b263386184: {
    name: 'Алексеевский краеведческий музей',
    addr: 'переулок Калинина, 19',
    role: 'culture',
    levels: 1.8,
  },
  b263386943: {
    name: 'Алексеевский районный суд',
    addr: 'улица Ленина, 38',
    role: 'civic',
    levels: 2.0,
  },
  b263386942: {
    name: 'Отдел образования администрации района',
    addr: 'улица Ленина, 36',
    role: 'civic',
    levels: 2.0,
  },
  b263453994: {
    name: 'Пожарно-спасательная часть № 26',
    addr: 'Коммунальная улица, 38В',
    role: 'civic',
    levels: 2.0,
  },
  b263386169: {
    name: 'МФЦ «Мои документы»',
    addr: 'Красногвардейская улица, 69',
    role: 'civic',
    levels: 1.8,
  },
  b263386172: {
    name: 'Социальный фонд России (СФР)',
    addr: 'Красногвардейская улица, 73',
    role: 'civic',
    levels: 2.0,
  },
  b263385773: {
    name: 'Отдел социальной защиты населения',
    addr: 'Советский переулок, 26',
    role: 'civic',
    levels: 1.8,
  },
  b1304795556: {
    name: 'Wildberries (ПВЗ)',
    addr: 'Красногвардейская улица, 75А',
    role: 'shop',
    levels: 1.3,
  },
  b1566859762: {
    name: 'Ozon (ПВЗ · Советский 22В)',
    addr: 'Советский переулок, 22В',
    role: 'shop',
    levels: 1.3,
  },
  b263385756: {
    name: 'Аптека в центре',
    addr: 'Советский переулок, центр',
    role: 'medical',
    levels: 1.4,
  },
  b263386177: {
    name: 'Центральный рынок · «Grass»',
    addr: 'Красногвардейская улица, 79',
    role: 'shop',
    levels: 1.5,
  },
  b554536147: {
    name: 'Кафе «Достоевский»',
    addr: 'Красногвардейская улица, 79А',
    role: 'shop',
    levels: 1.5,
  },
};

/**
 * Verified 2026 organizations whose building polygon exists in Microsoft 2026 ML Footprints
 * (missing in OSM) — matched by closest polygon within maxDistM.
 */
const VERIFIED_MS_ENRICHMENTS = [
  {
    id: 'ms-church-michael',
    lat: 50.28580,
    lon: 42.18783,
    minArea: 120,
    maxDistM: 25,
    name: 'Храм Михаила Архангела',
    addr: 'Красногвардейская улица, 37',
    role: 'culture',
    levels: 2.8,
  },
  {
    id: 'ms-prosecutor-oktyabrskaya',
    lat: 50.28981,
    lon: 42.18255,
    minArea: 90,
    maxDistM: 20,
    name: 'Прокуратура · Мировой судья',
    addr: 'Октябрьская улица, 32А',
    role: 'civic',
    levels: 1.8,
  },
  {
    id: 'ms-shop-klevy',
    lat: 50.29189,
    lon: 42.18241,
    minArea: 50,
    maxDistM: 20,
    name: 'Рыболовный «Клёвый»',
    addr: 'переулок Калинина (у школы)',
    role: 'shop',
    levels: 1.3,
  },
];

const ROLE_TO_INDEX = {
  residential: 0,
  civic: 1,
  culture: 2,
  school: 3,
  medical: 4,
  shop: 5,
  industrial: 6,
};

function parseArgs() {
  const args = { cacheDir: null, forceFetch: false };
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--cache-dir=')) args.cacheDir = arg.slice('--cache-dir='.length);
    if (arg === '--force-fetch') args.forceFetch = true;
  }
  return args;
}

function polygonAreaSqm(ring) {
  if (!ring || ring.length < 3) return 0;
  let area = 0;
  const latRef = (ring[0][1] * Math.PI) / 180;
  const mPerDegLat = 111132;
  const mPerDegLon = 111320 * Math.cos(latRef);
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const x1 = ring[i][0] * mPerDegLon;
    const y1 = ring[i][1] * mPerDegLat;
    const x2 = ring[j][0] * mPerDegLon;
    const y2 = ring[j][1] * mPerDegLat;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

function ringCentroid(ring) {
  let sx = 0;
  let sy = 0;
  for (const [lon, lat] of ring) {
    sx += lon;
    sy += lat;
  }
  return [sx / ring.length, sy / ring.length];
}

function ringBBox(ring) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { minLon, maxLon, minLat, maxLat };
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const hit = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function bboxOverlapRatio(a, b) {
  const ix = Math.max(0, Math.min(a.maxLon, b.maxLon) - Math.max(a.minLon, b.minLon));
  const iy = Math.max(0, Math.min(a.maxLat, b.maxLat) - Math.max(a.minLat, b.minLat));
  if (ix <= 0 || iy <= 0) return 0;
  const inter = ix * iy;
  const areaA = Math.max(1e-12, (a.maxLon - a.minLon) * (a.maxLat - a.minLat));
  const areaB = Math.max(1e-12, (b.maxLon - b.minLon) * (b.maxLat - b.minLat));
  return inter / Math.min(areaA, areaB);
}

function cleanRing(rawRing) {
  let pts = rawRing.map(([lon, lat]) => [+lon.toFixed(5), +lat.toFixed(5)]);
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
    pts = pts.slice(0, -1);
  }
  // Remove consecutive duplicate points
  const dedup = [];
  for (const pt of pts) {
    const prev = dedup[dedup.length - 1];
    if (!prev || prev[0] !== pt[0] || prev[1] !== pt[1]) dedup.push(pt);
  }
  return dedup;
}

function inferOsmRole(tags) {
  const b = (tags.building || '').toLowerCase();
  const a = (tags.amenity || '').toLowerCase();
  const s = (tags.shop || '').toLowerCase();
  if (b === 'school' || b === 'kindergarten' || a === 'school' || a === 'kindergarten') return 'school';
  if (a === 'hospital' || a === 'clinic' || a === 'pharmacy' || a === 'doctors') return 'medical';
  if (a === 'community_centre' || a === 'theatre' || a === 'library' || a === 'place_of_worship') return 'culture';
  if (a === 'townhall' || a === 'police' || a === 'post_office' || a === 'courthouse' || a === 'fire_station' || a === 'bus_station') return 'civic';
  if (s || a === 'bank' || a === 'cafe' || a === 'restaurant') return 'shop';
  if (b === 'roof' || b === 'industrial' || b === 'warehouse' || a === 'fuel') return 'industrial';
  return 'residential';
}

function inferLevels(area, role, osmLevelsTag) {
  const parsed = Number.parseFloat(osmLevelsTag);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 12) return +parsed.toFixed(1);
  if (role === 'school') return 2.2;
  if (role === 'culture') return 2.0;
  if (role === 'civic') return 1.8;
  if (role === 'medical') return 1.8;
  if (role === 'shop') return area >= 300 ? 1.6 : 1.3;
  if (role === 'industrial') return 1.4;
  if (area >= 450) return 1.8;
  if (area >= 200) return 1.3;
  return 1.0;
}

function loadWaterPolysFromGeometryTs() {
  const src = fs.readFileSync(GEOM_FILE, 'utf8');
  const rings = [];
  const tsaplinoMatch = src.match(/export const ALEX_TSAPLINO_POLY[^=]*=\s*(\[\[[\s\S]*?\]\]);/);
  if (tsaplinoMatch) rings.push(JSON.parse(tsaplinoMatch[1]));
  const waterSection = src.match(/export const ALEX_WATER_POLYS[\s\S]*?\n\];/);
  if (waterSection) {
    for (const m of waterSection[0].matchAll(/ring:\s*(\[\[[\s\S]*?\]\])/g)) {
      rings.push(JSON.parse(m[1]));
    }
  }
  return rings;
}

async function loadOsmLive(cacheDir, forceFetch) {
  const cacheFile = cacheDir ? path.join(cacheDir, 'osm-live.json') : null;
  if (cacheFile && !forceFetch && fs.existsSync(cacheFile)) {
    console.log('Using cached OSM data:', cacheFile);
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  }
  const bbox = `${BOUNDS.minLat},${BOUNDS.minLon},${BOUNDS.maxLat},${BOUNDS.maxLon}`;
  const query = `[out:json][timeout:45];
(
  way["building"](${bbox});
  way["name"]["amenity"](${bbox});
);
out body geom;`;
  console.log('Fetching live OpenStreetMap data via Overpass API...');
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: 'data=' + encodeURIComponent(query),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'application/json',
      'User-Agent': 'AlekseevskayaCitySync/1.0',
    },
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const data = await res.json();
  if (cacheFile) {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(data));
  }
  return data;
}

async function loadMicrosoft2026(cacheDir, forceFetch) {
  const cacheFile = cacheDir ? path.join(cacheDir, 'ms-2026-bounds.json') : null;
  if (cacheFile && !forceFetch && fs.existsSync(cacheFile)) {
    console.log('Using cached Microsoft 2026 footprints:', cacheFile);
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  }
  console.log('Downloading Microsoft Global ML Building Footprints (2026-02-03, 4 quadkeys)...');
  const results = [];
  for (const url of MS_QUADKEY_URLS) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`MS Footprints HTTP ${res.status} for ${url}`);
    const stream = Readable.fromWeb(res.body).pipe(zlib.createGunzip());
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.trim()) continue;
      const feat = JSON.parse(line);
      const rawRing = feat.geometry?.coordinates?.[0];
      if (!rawRing || rawRing.length < 4) continue;
      const ring = cleanRing(rawRing);
      if (ring.length < 3) continue;
      const [cx, cy] = ringCentroid(ring);
      if (cy >= BOUNDS.minLat && cy <= BOUNDS.maxLat && cx >= BOUNDS.minLon && cx <= BOUNDS.maxLon) {
        results.push({
          cx: +cx.toFixed(5),
          cy: +cy.toFixed(5),
          area: Math.round(polygonAreaSqm(ring)),
          ring,
        });
      }
    }
  }
  if (cacheFile) {
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(results));
  }
  return results;
}

async function main() {
  const { cacheDir, forceFetch } = parseArgs();
  const waterRings = loadWaterPolysFromGeometryTs();
  const osmData = await loadOsmLive(cacheDir, forceFetch);
  const msRaw = await loadMicrosoft2026(cacheDir, forceFetch);

  // 1. Build OSM base set (392 way[building] + 5 hospital/kindergarten campus polygons)
  const osmBuildings = [];
  const seenOsm = new Set();

  for (const el of osmData.elements || []) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 3) continue;
    const id = `b${el.id}`;
    if (seenOsm.has(id)) continue;
    const isBuilding = Boolean(el.tags?.building);
    const isExtraAmenity = EXTRA_OSM_AMENITY_WAY_IDS.has(id);
    if (!isBuilding && !isExtraAmenity) continue;

    const ring = cleanRing(el.geometry.map((p) => [p.lon, p.lat]));
    if (ring.length < 3) continue;
    const [cxRaw, cyRaw] = ringCentroid(ring);
    const cx = +cxRaw.toFixed(5);
    const cy = +cyRaw.toFixed(5);
    if (cy < BOUNDS.minLat || cy > BOUNDS.maxLat || cx < BOUNDS.minLon || cx > BOUNDS.maxLon) continue;

    const area = Math.max(8, Math.round(polygonAreaSqm(ring)));
    const override = VERIFIED_OSM_OVERRIDES[id];
    const role = override?.role ?? inferOsmRole(el.tags || {});
    const levels = override?.levels ?? inferLevels(area, role, el.tags?.['building:levels']);
    const osmAddr = [el.tags?.['addr:street'], el.tags?.['addr:housenumber']].filter(Boolean).join(', ');
    const name = override?.name ?? el.tags?.name?.trim() ?? undefined;
    const addr = override?.addr ?? (osmAddr || undefined);

    seenOsm.add(id);
    osmBuildings.push({
      id,
      cx,
      cy,
      levels,
      role,
      area,
      name,
      addr,
      source: 'osm',
      ring,
      bbox: ringBBox(ring),
    });
  }

  // 2. Match verified MS-only enrichments first so they are never accidentally filtered out
  const enrichmentMatches = new Map(); // ms index -> enrichment spec
  for (const spec of VERIFIED_MS_ENRICHMENTS) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < msRaw.length; i++) {
      const m = msRaw[i];
      if (m.area < (spec.minArea ?? 0)) continue;
      const dist = Math.hypot((m.cy - spec.lat) * 111132, (m.cx - spec.lon) * 71100);
      if (dist <= spec.maxDistM && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      enrichmentMatches.set(bestIdx, spec);
      console.log(`Matched MS enrichment "${spec.name}" -> dist=${Math.round(bestDist)}m, area=${msRaw[bestIdx].area}m²`);
    } else {
      console.warn(`WARNING: Could not match MS enrichment "${spec.name}"`);
    }
  }

  // 3. Merge Microsoft 2026 polygons with strict deduplication against OSM & water
  const msBuildings = [];
  const usedIds = new Set(osmBuildings.map((b) => b.id));
  let skippedTooSmall = 0;
  let skippedWater = 0;
  let skippedOsmDup = 0;

  for (let i = 0; i < msRaw.length; i++) {
    const m = msRaw[i];
    const enrichment = enrichmentMatches.get(i);
    if (!enrichment && m.area < MIN_MS_AREA_SQM) {
      skippedTooSmall++;
      continue;
    }

    const ring = cleanRing(m.ring);
    if (ring.length < 3) continue;
    const mBBox = ringBBox(ring);

    // Exclude anything inside water polygons
    if (!enrichment && waterRings.some((wRing) => pointInRing(m.cx, m.cy, wRing))) {
      skippedWater++;
      continue;
    }

    // Deduplicate against existing OSM buildings (skip if overlaps OSM)
    if (!enrichment) {
      let overlapsOsm = false;
      for (const ob of osmBuildings) {
        if (
          mBBox.maxLon < ob.bbox.minLon - 0.00005 ||
          mBBox.minLon > ob.bbox.maxLon + 0.00005 ||
          mBBox.maxLat < ob.bbox.minLat - 0.00005 ||
          mBBox.minLat > ob.bbox.maxLat + 0.00005
        ) {
          continue;
        }
        if (
          pointInRing(m.cx, m.cy, ob.ring) ||
          pointInRing(ob.cx, ob.cy, ring) ||
          bboxOverlapRatio(mBBox, ob.bbox) > 0.22
        ) {
          overlapsOsm = true;
          break;
        }
      }
      if (overlapsOsm) {
        skippedOsmDup++;
        continue;
      }
    }

    // Deterministic stable ID from rounded centroid
    let id = enrichment?.id ?? `ms${Math.round(m.cy * 1e5)}_${Math.round(m.cx * 1e5)}`;
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}_${suffix}`)) suffix++;
      id = `${id}_${suffix}`;
    }
    usedIds.add(id);

    const role = enrichment?.role ?? (m.area >= 650 ? 'industrial' : 'residential');
    const levels = enrichment?.levels ?? inferLevels(m.area, role, null);

    msBuildings.push({
      id,
      cx: m.cx,
      cy: m.cy,
      levels,
      role,
      area: m.area,
      name: enrichment?.name,
      addr: enrichment?.addr,
      source: 'ms-ml',
      ring,
    });
  }

  // 4. Combine and sort north-to-south (cy descending, then cx ascending) for painter's order in 2.5D Canvas
  const merged = [...osmBuildings, ...msBuildings].sort((a, b) => b.cy - a.cy || a.cx - b.cx);
  const namedCount = merged.filter((b) => Boolean(b.name)).length;

  console.log({
    osmKept: osmBuildings.length,
    msAdded: msBuildings.length,
    totalMerged: merged.length,
    namedBuildings: namedCount,
    skippedTooSmall,
    skippedWater,
    skippedOsmDup,
  });

  // 5. Emit compact tuple-encoded TypeScript module
  const tuples = merged.map((b) => {
    const flatRing = [];
    for (const [lon, lat] of b.ring) {
      flatRing.push(lon, lat);
    }
    const tuple = [
      b.id,
      b.cx,
      b.cy,
      b.levels,
      ROLE_TO_INDEX[b.role] ?? 0,
      b.area,
      b.source === 'osm' ? 0 : 1,
      flatRing,
    ];
    if (b.name || b.addr) {
      tuple.push(b.name ?? '');
      if (b.addr) tuple.push(b.addr);
    }
    return JSON.stringify(tuple);
  });

  const tsContent = `/**
 * AUTO-GENERATED by server/src/sync-buildings.mjs
 * Merged real building footprints for Stanitsa Alexeyevskaya (50.2906° N, 42.1847° E):
 * - OpenStreetMap live footprints: ${osmBuildings.length} buildings (priority layer, verified tags)
 * - Microsoft Global ML Building Footprints (2026-02-03): ${msBuildings.length} additional buildings (>= ${MIN_MS_AREA_SQM} m²)
 * - Total merged footprints: ${merged.length} (${namedCount} named buildings & organizations)
 * Pre-sorted north-to-south for direct 2.5D painter's-order rendering.
 */

export type GeneratedBuildingRole =
  | 'residential'
  | 'civic'
  | 'culture'
  | 'school'
  | 'medical'
  | 'shop'
  | 'industrial';

export type BuildingDataSource = 'osm' | 'ms-ml';

export interface GeneratedBuildingRecord {
  readonly id: string;
  readonly ring: readonly (readonly [number, number])[];
  readonly cx: number;
  readonly cy: number;
  readonly levels: number;
  readonly role: GeneratedBuildingRole;
  readonly name?: string;
  readonly addr?: string;
  readonly area: number;
  readonly source: BuildingDataSource;
}

const ROLES: readonly GeneratedBuildingRole[] = [
  'residential',
  'civic',
  'culture',
  'school',
  'medical',
  'shop',
  'industrial',
];

type CompactBuildingTuple = readonly [
  id: string,
  cx: number,
  cy: number,
  levels: number,
  roleIdx: number,
  area: number,
  srcIdx: 0 | 1,
  flatRing: readonly number[],
  name?: string,
  addr?: string,
];

const RAW_BUILDINGS: readonly CompactBuildingTuple[] = [
${tuples.join(',\n')}
];

export const MERGED_BUILDINGS_STATS = {
  osmCount: ${osmBuildings.length},
  msMlCount: ${msBuildings.length},
  totalCount: ${merged.length},
  namedCount: ${namedCount},
  minMsAreaSqm: ${MIN_MS_AREA_SQM},
  msRelease: '2026-02-03',
} as const;

export const ALEX_MERGED_BUILDINGS: readonly GeneratedBuildingRecord[] = RAW_BUILDINGS.map((t) => {
  const flat = t[7];
  const ring: [number, number][] = new Array(flat.length >>> 1);
  for (let i = 0, k = 0; i < flat.length; i += 2, k++) {
    ring[k] = [flat[i], flat[i + 1]];
  }
  const rec: GeneratedBuildingRecord = {
    id: t[0],
    cx: t[1],
    cy: t[2],
    levels: t[3],
    role: ROLES[t[4]] ?? 'residential',
    area: t[5],
    source: t[6] === 0 ? 'osm' : 'ms-ml',
    ring,
    ...(t[8] ? { name: t[8] } : {}),
    ...(t[9] ? { addr: t[9] } : {}),
  };
  return rec;
});

export const ALEX_BUILDING_BY_ID: ReadonlyMap<string, GeneratedBuildingRecord> = new Map(
  ALEX_MERGED_BUILDINGS.map((b) => [b.id, b]),
);
`;

  fs.writeFileSync(OUT_FILE, tsContent, 'utf8');
  const sizeKb = Math.round(fs.statSync(OUT_FILE).size / 1024);
  console.log(`Wrote ${OUT_FILE} (${sizeKb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
