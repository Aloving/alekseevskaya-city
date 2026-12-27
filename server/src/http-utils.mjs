import crypto from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';

const GZIP_THRESHOLD_BYTES = 1024;

export const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
});

/**
 * Safely resolves a URL path against a static root directory and prevents directory/prefix traversal.
 * Returns null if the resolved path escapes `staticRoot`.
 */
export function resolveSafeStaticPath(staticRoot, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname || '/');
  } catch {
    return null;
  }
  const normalizedRoot = path.resolve(staticRoot);
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = path.resolve(normalizedRoot, rel);
  if (target !== normalizedRoot && !target.startsWith(normalizedRoot + path.sep)) {
    return null;
  }
  return { target, rel };
}

/**
 * Encodes a JSON payload into raw + pre-gzipped Buffer + weak ETag for fast, low-bandwidth responses.
 */
export function buildEncodedJsonPayload(data) {
  const raw = Buffer.from(JSON.stringify(data), 'utf8');
  const etag = `W/"${raw.length}-${crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 12)}"`;
  const gz = raw.length >= GZIP_THRESHOLD_BYTES ? zlib.gzipSync(raw, { level: 6 }) : null;
  return { raw, gz, etag };
}

/**
 * Sends a pre-encoded or on-the-fly JSON payload with automatic gzip negotiation and ETag 304 support.
 */
export function sendEncodedJson(req, res, status, encoded, extraHeaders = {}) {
  const ifNoneMatch = req?.headers?.['if-none-match'];
  if (status === 200 && encoded.etag && ifNoneMatch && ifNoneMatch === encoded.etag) {
    res.writeHead(304, {
      ...CORS_HEADERS,
      ETag: encoded.etag,
      ...extraHeaders,
    });
    res.end();
    return;
  }

  const acceptEnc = String(req?.headers?.['accept-encoding'] || '');
  const useGzip = Boolean(encoded.gz) && acceptEnc.includes('gzip');
  const body = useGzip ? encoded.gz : encoded.raw;

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    ...CORS_HEADERS,
    ...(encoded.etag ? { ETag: encoded.etag } : {}),
    ...(useGzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
    ...extraHeaders,
  });
  if (req?.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
}

/**
 * In-memory TTL cache for expensive read endpoints like GET /api/bootstrap.
 * Stores pre-encoded + pre-gzipped buffers so cache hits take <0.1ms with zero SQL queries.
 */
export class EncodedResponseCache {
  constructor(ttlMs = 30_000) {
    this.ttlMs = ttlMs;
    this.entry = null;
  }

  get(nowMs = Date.now()) {
    if (!this.entry) return null;
    if (nowMs - this.entry.storedAt > this.ttlMs) {
      this.entry = null;
      return null;
    }
    return this.entry.encoded;
  }

  set(data, nowMs = Date.now()) {
    const encoded = buildEncodedJsonPayload(data);
    this.entry = { encoded, storedAt: nowMs };
    return encoded;
  }

  invalidate() {
    this.entry = null;
  }
}
