import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ensureSchema, getTableCounts, pool } from './db.mjs';
import {
  CORS_HEADERS,
  EncodedResponseCache,
  buildEncodedJsonPayload,
  resolveSafeStaticPath,
  sendEncodedJson,
} from './http-utils.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const PORT = Number(process.env.API_PORT || 5021);
const HOST = process.env.API_HOST || '0.0.0.0';
const STATIC_DIR = process.env.STATIC_DIR || path.join(ROOT_DIR, 'dist/alekseevskaya-city/browser');
const HAS_STATIC_DIST = fs.existsSync(path.join(STATIC_DIR, 'index.html'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);
const staticCache = new Map();
const bootstrapCache = new EncodedResponseCache(30_000);

function parseEnvBool(name) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return undefined;
  const v = String(raw).trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
  if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
  return undefined;
}

function getRuntimeFeatureFlags() {
  const flags = {};
  const devTools = parseEnvBool('FEATURE_DEV_TOOLS');
  const seasonOverride = parseEnvBool('FEATURE_SEASON_OVERRIDE');
  const weatherOverride = parseEnvBool('FEATURE_WEATHER_OVERRIDE');
  const dayWalkthrough = parseEnvBool('FEATURE_DAY_WALKTHROUGH');
  const adminControls = parseEnvBool('FEATURE_ADMIN_CONTROLS');
  if (devTools !== undefined) flags.devTools = devTools;
  if (seasonOverride !== undefined) flags.seasonOverride = seasonOverride;
  if (weatherOverride !== undefined) flags.weatherOverride = weatherOverride;
  if (dayWalkthrough !== undefined) flags.dayWalkthrough = dayWalkthrough;
  if (adminControls !== undefined) flags.adminControls = adminControls;
  return flags;
}

function serveStaticFile(req, res, pathname) {
  if (!HAS_STATIC_DIST) return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;

  const resolved = resolveSafeStaticPath(STATIC_DIR, pathname);
  if (!resolved) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  let { target, rel } = resolved;

  let entry = staticCache.get(target);
  if (!entry) {
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      // SPA fallback for client routes without file extensions
      if (path.extname(rel)) {
        res.writeHead(404);
        res.end('Not found');
        return true;
      }
      target = path.join(STATIC_DIR, 'index.html');
      entry = staticCache.get(target);
    }
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const isIndex = path.basename(target) === 'index.html';
  const cacheControl = isIndex
    ? 'no-cache, no-store, must-revalidate'
    : 'public, max-age=31536000, immutable';

  if (!entry) {
    const raw = fs.readFileSync(target);
    const gz = COMPRESSIBLE_EXTS.has(ext) && raw.length > 512 ? zlib.gzipSync(raw, { level: 6 }) : null;
    entry = { raw, gz };
    if (staticCache.size < 160) staticCache.set(target, entry);
  }

  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const useGzip = Boolean(entry.gz) && acceptEnc.includes('gzip');
  const body = useGzip ? entry.gz : entry.raw;

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': cacheControl,
    'Content-Length': body.length,
    ...(useGzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
  });
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
  return true;
}

function sendJson(req, res, status, data, extraHeaders = {}) {
  const encoded = buildEncodedJsonPayload(data);
  sendEncodedJson(req, res, status, encoded, extraHeaders);
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 256 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    const counts = await getTableCounts();
    return sendJson(req, res, 200, { ok: true, db: 'postgresql', counts });
  }

  if (req.method === 'GET' && pathname === '/api/bootstrap') {
    const cached = bootstrapCache.get();
    if (cached) {
      return sendEncodedJson(req, res, 200, cached, { 'Cache-Control': 'public, max-age=15' });
    }
    const [places, hours, archetypes, windows, routes, departures, mapRoutes, articles, comments, media, busMessages] =
      await Promise.all([
        pool.query(`SELECT * FROM places WHERE is_active = TRUE ORDER BY kind, name`),
        pool.query(`SELECT * FROM place_opening_hours ORDER BY place_id, day_of_week NULLS FIRST`),
        pool.query(`SELECT * FROM archetypes ORDER BY sort_order, name`),
        pool.query(`SELECT * FROM seasonal_windows WHERE is_active = TRUE ORDER BY kind, title`),
        pool.query(`SELECT * FROM transit_routes WHERE is_active = TRUE ORDER BY route_number`),
        pool.query(`SELECT * FROM transit_departures ORDER BY route_id, departure_time_min`),
        pool.query(`SELECT * FROM map_routes WHERE is_active = TRUE ORDER BY kind, name`),
        pool.query(`SELECT * FROM articles WHERE status = 'PUBLISHED' ORDER BY published_at DESC NULLS LAST, id`),
        pool.query(`SELECT * FROM comments WHERE status = 'PUBLISHED' ORDER BY created_at DESC`),
        pool.query(`SELECT * FROM place_media ORDER BY sort_order, id`),
        pool.query(`SELECT * FROM bus_messages WHERE is_active = TRUE ORDER BY is_pinned DESC, created_at DESC LIMIT 120`),
      ]);
    const encoded = bootstrapCache.set({
      places: places.rows,
      openingHours: hours.rows,
      archetypes: archetypes.rows,
      seasonalWindows: windows.rows,
      transitRoutes: routes.rows,
      transitDepartures: departures.rows,
      mapRoutes: mapRoutes.rows,
      articles: articles.rows,
      comments: comments.rows,
      media: media.rows,
      busMessages: busMessages.rows,
      features: getRuntimeFeatureFlags(),
    });
    return sendEncodedJson(req, res, 200, encoded, { 'Cache-Control': 'public, max-age=15' });
  }

  if (req.method === 'GET' && pathname === '/api/places') {
    const kind = url.searchParams.get('kind');
    const role = url.searchParams.get('role');
    const namedOnly = url.searchParams.get('namedOnly') === '1';
    const q = url.searchParams.get('q')?.trim();

    const conds = ['is_active = TRUE'];
    const params = [];
    if (kind) {
      params.push(kind.toUpperCase());
      conds.push(`kind = $${params.length}`);
    }
    if (role) {
      params.push(role.toUpperCase());
      conds.push(`building_role = $${params.length}`);
    }
    if (namedOnly) {
      conds.push(`(kind <> 'BUILDING' OR COALESCE((metadata->>'isNamed')::boolean, FALSE) = TRUE)`);
    }
    if (q) {
      params.push(`%${q}%`);
      conds.push(`(name ILIKE $${params.length} OR COALESCE(address, '') ILIKE $${params.length})`);
    }
    const result = await pool.query(
      `SELECT p.*, COALESCE(h.hours, '[]'::json) AS opening_hours
       FROM places p
       LEFT JOIN LATERAL (
         SELECT json_agg(oh ORDER BY oh.day_of_week NULLS FIRST) AS hours
         FROM place_opening_hours oh
         WHERE oh.place_id = p.id
       ) h ON TRUE
       WHERE ${conds.join(' AND ')}
       ORDER BY p.is_featured_on_map DESC, p.name ASC`,
      params,
    );
    return sendJson(req, res, 200, { items: result.rows, total: result.rows.length });
  }

  if (req.method === 'GET' && pathname === '/api/archetypes') {
    const result = await pool.query(`SELECT * FROM archetypes ORDER BY sort_order, name`);
    return sendJson(req, res, 200, { items: result.rows });
  }

  if (req.method === 'GET' && pathname === '/api/articles') {
    const archetypeId = url.searchParams.get('archetypeId');
    const params = [];
    let where = `status = 'PUBLISHED'`;
    if (archetypeId) {
      params.push(archetypeId);
      where += ` AND archetype_id = $1`;
    }
    const result = await pool.query(
      `SELECT * FROM articles WHERE ${where} ORDER BY published_at DESC NULLS LAST, id`,
      params,
    );
    return sendJson(req, res, 200, { items: result.rows });
  }

  if (req.method === 'GET' && pathname === '/api/seasonal-windows') {
    const kind = url.searchParams.get('kind');
    const archetypeId = url.searchParams.get('archetypeId');
    const conds = ['is_active = TRUE'];
    const params = [];
    if (kind) {
      params.push(kind.toUpperCase());
      conds.push(`kind = $${params.length}`);
    }
    if (archetypeId) {
      params.push(archetypeId);
      conds.push(`archetype_id = $${params.length}`);
    }
    const result = await pool.query(
      `SELECT * FROM seasonal_windows WHERE ${conds.join(' AND ')} ORDER BY kind, title`,
      params,
    );
    return sendJson(req, res, 200, { items: result.rows });
  }

  if (req.method === 'GET' && pathname === '/api/transit') {
    const [routes, deps] = await Promise.all([
      pool.query(`SELECT * FROM transit_routes WHERE is_active = TRUE ORDER BY route_number`),
      pool.query(`SELECT * FROM transit_departures ORDER BY route_id, departure_time_min`),
    ]);
    const byRoute = new Map();
    for (const d of deps.rows) {
      const list = byRoute.get(d.route_id) || [];
      list.push(d);
      byRoute.set(d.route_id, list);
    }
    return sendJson(req, res, 200, {
      items: routes.rows.map((r) => ({ ...r, departures: byRoute.get(r.id) || [] })),
    });
  }

  if (req.method === 'GET' && pathname === '/api/comments') {
    const threadKey = url.searchParams.get('threadKey');
    const archetypeId = url.searchParams.get('archetypeId');
    const placeId = url.searchParams.get('placeId');
    const conds = [`status = 'PUBLISHED'`];
    const params = [];
    if (threadKey) {
      params.push(threadKey);
      conds.push(`thread_key = $${params.length}`);
    }
    if (archetypeId) {
      params.push(archetypeId);
      conds.push(`archetype_id = $${params.length}`);
    }
    if (placeId) {
      params.push(placeId);
      conds.push(`place_id = $${params.length}`);
    }
    const result = await pool.query(
      `SELECT * FROM comments WHERE ${conds.join(' AND ')} ORDER BY created_at DESC LIMIT 200`,
      params,
    );
    return sendJson(req, res, 200, { items: result.rows });
  }

  if (req.method === 'POST' && pathname === '/api/comments') {
    const body = await readBody(req);
    const text = String(body.body || body.text || '').trim();
    if (!text) return sendJson(req, res, 400, { error: 'Comment text is required' });
    const archetypeId = body.archetypeId ? String(body.archetypeId) : null;
    const placeId = body.placeId ? String(body.placeId) : null;
    const articleId = body.articleId ? String(body.articleId) : null;
    const threadKey =
      String(body.threadKey || '').trim() ||
      (archetypeId ? `archetype:${archetypeId}` : placeId ? `place:${placeId}` : 'village:general');
    const id = `c-${crypto.randomUUID().slice(0, 12)}`;
    const authorName = String(body.authorName || body.author || 'Житель станицы').trim() || 'Житель станицы';
    const roleBadge = String(body.roleBadge || 'Станичник').trim();
    const avatar = String(body.avatar || '🌿').trim();
    const placeLabel = body.placeLabel ? String(body.placeLabel).trim() : null;

    const inserted = await pool.query(
      `INSERT INTO comments (
         id, thread_key, archetype_id, place_id, article_id, place_label,
         author_name, role_badge, avatar, body, likes_count, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,'PENDING_MODERATION')
       RETURNING *`,
      [id, threadKey, archetypeId, placeId, articleId, placeLabel, authorName, roleBadge, avatar, text],
    );
    bootstrapCache.invalidate();
    return sendJson(req, res, 201, { item: inserted.rows[0], moderationStatus: 'pending' });
  }

  const likeMatch = req.method === 'POST' && pathname.match(/^\/api\/comments\/([^/]+)\/like$/);
  if (likeMatch) {
    const commentId = decodeURIComponent(likeMatch[1]);
    const body = await readBody(req);
    const delta = Number(body.delta) === -1 ? -1 : 1;
    const updated = await pool.query(
      `UPDATE comments
       SET likes_count = GREATEST(0, likes_count + $2), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [commentId, delta],
    );
    if (updated.rowCount === 0) return sendJson(req, res, 404, { error: 'Comment not found' });
    bootstrapCache.invalidate();
    return sendJson(req, res, 200, { item: updated.rows[0] });
  }

  if (req.method === 'GET' && pathname === '/api/bus') {
    const kind = url.searchParams.get('kind');
    const pinned = url.searchParams.get('pinned') === '1';
    const placeId = url.searchParams.get('placeId');
    const conds = ['is_active = TRUE'];
    const params = [];
    if (kind) {
      params.push(kind.toUpperCase());
      conds.push(`kind = $${params.length}`);
    }
    if (pinned) conds.push('is_pinned = TRUE');
    if (placeId) {
      params.push(placeId);
      conds.push(`place_id = $${params.length}`);
    }
    const result = await pool.query(
      `SELECT * FROM bus_messages WHERE ${conds.join(' AND ')} ORDER BY is_pinned DESC, created_at DESC LIMIT 120`,
      params,
    );
    return sendJson(req, res, 200, { items: result.rows });
  }

  if (req.method === 'POST' && pathname === '/api/bus') {
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const text = String(body.body || '').trim();
    if (!title || !text) return sendJson(req, res, 400, { error: 'title and body are required' });
    const kindRaw = String(body.kind || 'MESSAGE').toUpperCase();
    const kind = ['ALERT', 'MESSAGE', 'EVENT'].includes(kindRaw) ? kindRaw : 'MESSAGE';
    const sourceRaw = String(body.source || 'COMMUNITY').toUpperCase();
    const source = ['ORGANIZATION', 'WEATHER', 'ARCHETYPE', 'COMMUNITY', 'SCHEDULE'].includes(sourceRaw)
      ? sourceRaw
      : 'COMMUNITY';
    const id = `bus-${crypto.randomUUID().slice(0, 12)}`;
    const icon = String(body.icon || (kind === 'ALERT' ? '⚠️' : kind === 'EVENT' ? '🎄' : '💬')).trim();
    const accentColor = String(body.accentColor || (kind === 'ALERT' ? '#ef4444' : '#0ea5e9')).trim();
    const sourceLabel = String(body.sourceLabel || 'Житель станицы').trim() || 'Житель станицы';
    const placeId = body.placeId ? String(body.placeId) : null;
    const archetypeId = body.archetypeId ? String(body.archetypeId) : null;
    const dateLabel = body.dateLabel ? String(body.dateLabel).trim() : 'Только что';
    const isPinned = Boolean(body.isPinned);

    const isAutoActive = source !== 'COMMUNITY';
    const inserted = await pool.query(
      `INSERT INTO bus_messages (
         id, kind, is_pinned, title, body, icon, accent_color,
         source, source_label, place_id, archetype_id, seasons, date_label, is_active
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'{WINTER,SPRING,SUMMER,AUTUMN}',$12,$13)
       RETURNING *`,
      [id, kind, isPinned, title, text, icon, accentColor, source, sourceLabel, placeId, archetypeId, dateLabel, isAutoActive],
    );
    bootstrapCache.invalidate();
    return sendJson(req, res, 201, {
      item: inserted.rows[0],
      moderationStatus: isAutoActive ? 'published' : 'pending',
    });
  }

  if (!pathname.startsWith('/api/')) {
    if (serveStaticFile(req, res, pathname)) return;
  }

  return sendJson(req, res, 404, { error: 'Not found' });
}

async function initDatabaseWithRetry(maxAttempts = 12) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await ensureSchema();
      if (process.env.AUTO_SEED === '1') {
        const counts = await getTableCounts();
        if (counts.places === 0) {
          console.log('[alekseevskaya-city-api] Empty database detected — running initial seed...');
          const { runSeed } = await import('./seed.mjs');
          const res = await runSeed();
          console.log(`[alekseevskaya-city-api] Auto-seed complete (${res.totalUpserts} upserts)`);
        }
      }
      return;
    } catch (err) {
      if (attempt === maxAttempts) throw err;
      console.warn(`[alekseevskaya-city-api] DB init attempt ${attempt}/${maxAttempts} failed, retrying in 2s...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

await initDatabaseWithRetry();

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[alekseevskaya-city-api]', err);
    sendJson(req, res, 500, { error: err instanceof Error ? err.message : 'Internal error' });
  });
});

server.listen(PORT, HOST, () => {
  console.log(
    `[alekseevskaya-city-api] listening on http://${HOST}:${PORT}` +
      (HAS_STATIC_DIST ? ` (serving static UI from ${STATIC_DIR})` : ' (API-only mode)'),
  );
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
}
