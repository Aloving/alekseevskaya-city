import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  EncodedResponseCache,
  buildEncodedJsonPayload,
  resolveSafeStaticPath,
  sendEncodedJson,
} from '../server/src/http-utils.mjs';

function createMockRes() {
  return {
    status: 0,
    headers: {},
    body: null,
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    end(chunk) {
      this.body = chunk === undefined ? Buffer.alloc(0) : Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    },
  };
}

test('resolveSafeStaticPath resolves root and nested assets cleanly', () => {
  const root = '/var/www/browser';
  const rootRes = resolveSafeStaticPath(root, '/');
  assert.deepEqual(rootRes, {
    target: path.resolve(root, 'index.html'),
    rel: 'index.html',
  });

  const assetRes = resolveSafeStaticPath(root, '/places/school-real.svg');
  assert.deepEqual(assetRes, {
    target: path.resolve(root, 'places/school-real.svg'),
    rel: 'places/school-real.svg',
  });
});

test('resolveSafeStaticPath blocks directory traversal, sibling prefix bypass, and malformed URI', () => {
  const root = '/var/www/browser';
  assert.equal(resolveSafeStaticPath(root, '/../etc/passwd'), null);
  assert.equal(resolveSafeStaticPath(root, '/%2e%2e/secret.txt'), null);
  assert.equal(resolveSafeStaticPath(root, '/../browser-evil/index.html'), null);
  assert.equal(resolveSafeStaticPath(root, '/%E0%A4%A'), null);
});

test('buildEncodedJsonPayload skips gzip for small payloads and gzips >= 1KB payloads with weak ETag', () => {
  const small = buildEncodedJsonPayload({ ok: true });
  assert.equal(small.gz, null);
  assert.match(small.etag, /^W\/"\d+-[A-Za-z0-9_-]+"$/);

  const big = buildEncodedJsonPayload({ items: Array.from({ length: 120 }, (_, i) => ({ id: i, text: 'Алексеевская' })) });
  assert.ok(Buffer.isBuffer(big.gz));
  assert.ok(big.gz.length < big.raw.length);
  const inflated = JSON.parse(zlib.gunzipSync(big.gz).toString('utf8'));
  assert.equal(inflated.items.length, 120);
});

test('sendEncodedJson handles gzip negotiation, 304 Not Modified, and HEAD', () => {
  const encoded = buildEncodedJsonPayload({ items: Array.from({ length: 200 }, (_, i) => `alekseevskaya-item-${i}`) });

  // Gzip response when Accept-Encoding includes gzip
  const resGz = createMockRes();
  sendEncodedJson({ method: 'GET', headers: { 'accept-encoding': 'gzip, deflate' } }, resGz, 200, encoded);
  assert.equal(resGz.status, 200);
  assert.equal(resGz.headers['Content-Encoding'], 'gzip');
  assert.equal(resGz.headers.ETag, encoded.etag);
  assert.equal(resGz.body.length, encoded.gz.length);

  // Raw JSON when Accept-Encoding omits gzip
  const resRaw = createMockRes();
  sendEncodedJson({ method: 'GET', headers: {} }, resRaw, 200, encoded);
  assert.equal(resRaw.status, 200);
  assert.equal(resRaw.headers['Content-Encoding'], undefined);
  assert.deepEqual(resRaw.body, encoded.raw);

  // 304 Not Modified on matching ETag
  const res304 = createMockRes();
  sendEncodedJson({ method: 'GET', headers: { 'if-none-match': encoded.etag } }, res304, 200, encoded);
  assert.equal(res304.status, 304);
  assert.equal(res304.body.length, 0);

  // HEAD returns headers without body
  const resHead = createMockRes();
  sendEncodedJson({ method: 'HEAD', headers: { 'accept-encoding': 'gzip' } }, resHead, 200, encoded);
  assert.equal(resHead.status, 200);
  assert.equal(resHead.body.length, 0);
});

test('EncodedResponseCache respects TTL and explicit invalidation', () => {
  const cache = new EncodedResponseCache(1_000);
  assert.equal(cache.get(100), null);

  const stored = cache.set({ status: 'ok' }, 100);
  assert.equal(cache.get(500), stored);
  assert.equal(cache.get(1_100), stored);
  assert.equal(cache.get(1_101), null);

  cache.set({ status: 'fresh' }, 2_000);
  cache.invalidate();
  assert.equal(cache.get(2_050), null);
});
