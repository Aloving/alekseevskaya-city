import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const TMP_BUNDLE_PATH = path.join(os.tmpdir(), `alekseevskaya-city-domain-test-${process.pid}.mjs`);

let domain;

test.before(async () => {
  const entrySource = `
    export { ALEX_REAL_BUILDINGS } from './src/app/alexeyevskaya/data/alexeyevskaya-geometry.ts';
    export { ALEX_LANDMARKS } from './src/app/alexeyevskaya/data/alexeyevskaya-data.ts';
    export { ALEX_CITY_ARCHETYPES } from './src/app/alexeyevskaya/data/archetype-reactions.ts';
    export {
      ALEX_RUNNING_ROUTES,
      ALEX_SEASONAL_EVENTS,
      CITY_INFLUENCE_LAYERS,
    } from './src/app/alexeyevskaya/data/archetypes-layers.ts';
    export { ARCHETYPE_THREADS, evaluateArchetypeThread } from './src/app/alexeyevskaya/data/archetype-threads.data.ts';
    export { ALEX_SHOPS, evaluateShopStatus } from './src/app/alexeyevskaya/data/shops-catalog.ts';
    export {
      ALEX_MINIBUS_STOP,
      MINIBUS_ARRIVAL_ROUTE,
      MINIBUS_EXIT_ROUTE,
      computeMinibusDepartureState,
    } from './src/app/alexeyevskaya/data/minibus-schedule.ts';
    export { resolveDaylightAtmosphere } from './src/app/alexeyevskaya/data/daylight-atmosphere.ts';
    export { SCHOOL_BUILDING_ID } from './src/app/alexeyevskaya/map/architectural-landmarks.ts';
    export { fanOutMarkers } from '@city-map-core';
    export {
      appendHybridCityLayersToStyle,
      buildHeroBuildings3dGeoJson,
      buildResidentialBuildingsGeoJson,
      buildRunningRoutesGeoJson,
    } from './src/app/alexeyevskaya/map/village-maplibre-style.ts';
  `;

  await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: REPO_ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    tsconfig: path.join(REPO_ROOT, 'tsconfig.json'),
    outfile: TMP_BUNDLE_PATH,
    logLevel: 'silent',
  });

  domain = await import(pathToFileURL(TMP_BUNDLE_PATH).href);
});

test.after(() => {
  if (fs.existsSync(TMP_BUNDLE_PATH)) {
    fs.unlinkSync(TMP_BUNDLE_PATH);
  }
});

test('Buildings dataset & GeoJSON builders include all 3,200+ structures and memoize outputs', () => {
  assert.ok(domain.ALEX_REAL_BUILDINGS.length > 3000, `Expected >3000 buildings, got ${domain.ALEX_REAL_BUILDINGS.length}`);

  const hero1 = domain.buildHeroBuildings3dGeoJson('summer', false);
  const hero2 = domain.buildHeroBuildings3dGeoJson('summer', false);
  const res1 = domain.buildResidentialBuildingsGeoJson('summer', false);
  const res2 = domain.buildResidentialBuildingsGeoJson('summer', false);

  assert.equal(hero1, hero2, 'Hero buildings GeoJSON should be memoized by reference');
  assert.equal(res1, res2, 'Residential buildings GeoJSON should be memoized by reference');
  const hasDedicatedSchool = domain.ALEX_REAL_BUILDINGS.some((b) => b.id === domain.SCHOOL_BUILDING_ID);
  assert.equal(
    hero1.features.length + res1.features.length + (hasDedicatedSchool ? 1 : 0),
    domain.ALEX_REAL_BUILDINGS.length,
    'Hero + residential + dedicated architectural school must cover 100% of ALEX_REAL_BUILDINGS',
  );
  assert.ok(res1.features.length > 3000, 'Residential layer should contain 3,000+ village homes');

  // Verify polygons are properly closed rings
  for (const f of res1.features.slice(0, 50)) {
    const ring = f.geometry.coordinates[0];
    assert.ok(ring.length >= 4);
    assert.deepEqual(ring[0], ring[ring.length - 1], 'Polygon ring must be closed');
  }
});

test('appendHybridCityLayersToStyle keeps residential buildings populated & visible in all 3 modes', () => {
  for (const buildingMode of ['auto-lod', 'hero-only', 'all-3d']) {
    const style = { version: 8, sources: {}, layers: [] };
    domain.appendHybridCityLayersToStyle(style, {
      season: 'summer',
      isDark: false,
      showZones: false,
      activeLayers: new Set(),
      activeBuildingId: null,
      buildingMode,
      arcsGeoJson: { type: 'FeatureCollection', features: [] },
    });

    const residentialSrc = style.sources['alex-residential-src'];
    assert.ok(residentialSrc, `alex-residential-src missing in mode ${buildingMode}`);
    assert.ok(
      residentialSrc.data.features.length > 3000,
      `alex-residential-src must stay populated in mode ${buildingMode} (got ${residentialSrc.data.features.length})`,
    );

    const layer2d = style.layers.find((l) => l.id === 'alex-residential-2d');
    const layer3d = style.layers.find((l) => l.id === 'alex-residential-3d');
    assert.ok(layer2d && layer3d);
    assert.ok(layer2d.minzoom <= 12.2, `2D houses must appear from overview zoom (got ${layer2d.minzoom})`);
    assert.ok(layer2d.paint['fill-outline-color'], '2D houses should have subtle outline color');

    if (buildingMode === 'all-3d') {
      assert.equal(layer2d.layout.visibility, 'none');
      assert.equal(layer3d.layout.visibility, 'visible');
      assert.equal(layer3d.minzoom, 12.0);
    } else if (buildingMode === 'hero-only') {
      assert.equal(layer2d.layout.visibility, 'visible');
      assert.equal(layer3d.layout.visibility, 'none');
    } else {
      assert.equal(layer2d.layout.visibility, 'visible');
      assert.equal(layer3d.layout.visibility, 'visible');
      assert.equal(layer3d.minzoom, 15.1);
    }
  }
});

test('Shop status evaluator reacts accurately to Friday bazaar, 24/7 fuel, and closing times', () => {
  const bazaar = domain.ALEX_SHOPS.find((s) => s.fridayOnly);
  const lukoil = domain.ALEX_SHOPS.find((s) => s.is24h);
  const regular = domain.ALEX_SHOPS.find((s) => !s.is24h && !s.fridayOnly && s.weekdays);
  assert.ok(bazaar && lukoil && regular);

  // 2026-12-25 is a Friday, 2026-12-26 is Saturday, 2026-12-27 is Sunday
  assert.equal(domain.evaluateShopStatus(bazaar, new Date(2026, 11, 25, 8, 30)).state, 'open');
  assert.equal(domain.evaluateShopStatus(bazaar, new Date(2026, 11, 25, 12, 30)).state, 'closing-soon');
  assert.equal(domain.evaluateShopStatus(bazaar, new Date(2026, 11, 25, 6, 15)).state, 'closed');
  assert.equal(domain.evaluateShopStatus(bazaar, new Date(2026, 11, 25, 14, 0)).state, 'closed');
  assert.equal(domain.evaluateShopStatus(bazaar, new Date(2026, 11, 26, 10, 0)).state, 'closed');

  assert.equal(domain.evaluateShopStatus(lukoil, new Date(2026, 11, 27, 3, 15)).state, 'open');
  assert.equal(domain.evaluateShopStatus(lukoil, new Date(2026, 11, 27, 3, 15)).badge, '24/7');

  assert.equal(domain.evaluateShopStatus(regular, new Date(2026, 11, 25, 11, 0)).state, 'open');
  assert.equal(domain.evaluateShopStatus(regular, new Date(2026, 11, 25, 23, 30)).state, 'closed');
});

test('Minibus animation approaches from Ust-Buzuluk (south), waits at Policlinic, then departs past Lukoil', () => {
  const startLat = domain.MINIBUS_ARRIVAL_ROUTE[0][1];
  const endLat = domain.MINIBUS_ARRIVAL_ROUTE[domain.MINIBUS_ARRIVAL_ROUTE.length - 1][1];
  assert.ok(startLat < endLat, 'Arrival route must enter from south (Ust-Buzuluk) northward to Policlinic');
  assert.deepEqual(
    domain.MINIBUS_ARRIVAL_ROUTE[domain.MINIBUS_ARRIVAL_ROUTE.length - 1],
    domain.MINIBUS_EXIT_ROUTE[0],
    'Arrival route must terminate exactly at Policlinic boarding stop',
  );

  const arriving = domain.computeMinibusDepartureState(1_000, 0);
  assert.equal(arriving.phase, 'arriving');
  assert.match(arriving.clockLabel, /^05:4[5-9]$/);

  const boarding = domain.computeMinibusDepartureState(8_000, 0);
  assert.equal(boarding.phase, 'boarding');
  assert.equal(boarding.lat, domain.MINIBUS_EXIT_ROUTE[0][1]);
  assert.equal(boarding.lon, domain.MINIBUS_EXIT_ROUTE[0][0]);

  const departing = domain.computeMinibusDepartureState(13_000, 0);
  assert.equal(departing.phase, 'departing');
  assert.match(departing.clockLabel, /^06:0\d$/);

  const lukoil = domain.computeMinibusDepartureState(19_800, 0);
  assert.equal(lukoil.phase, 'lukoil');
  assert.ok(lukoil.lukoilFlash > 0);

  const exiting = domain.computeMinibusDepartureState(23_000, 0);
  assert.equal(exiting.phase, 'exiting');
});

test('Daylight atmosphere resolves readable dawn/day/dusk/night phases across 24h wrap', () => {
  assert.equal(domain.resolveDaylightAtmosphere(6 * 60).phase, 'dawn');
  const day = domain.resolveDaylightAtmosphere(12 * 60);
  assert.equal(day.phase, 'day');
  assert.equal(day.veilOpacity, 0);
  assert.equal(domain.resolveDaylightAtmosphere(19 * 60).phase, 'dusk');
  const night = domain.resolveDaylightAtmosphere(23 * 60);
  assert.equal(night.phase, 'night');
  assert.ok(night.veilOpacity > 0 && night.veilOpacity <= 0.4, 'Night veil must stay readable');
  assert.equal(domain.resolveDaylightAtmosphere(-60).phase, 'night');
});

test('Curated village data invariants (#butch5 & #bunch6)', () => {
  // Construction collection renamed & no connecting construction routes
  const construction = domain.ALEX_CITY_ARCHETYPES.find((a) => a.id === 'construction');
  const constructionLayer = domain.CITY_INFLUENCE_LAYERS.find((l) => l.id === 'construction');
  assert.ok(construction && constructionLayer);
  assert.equal(construction.name, 'Стройка и хозтовары');
  assert.equal(constructionLayer.label, 'Стройка и хозтовары');
  assert.equal(
    domain.ALEX_RUNNING_ROUTES.filter((r) => r.layerId === 'construction').length,
    0,
    'Construction layer must not have connecting routes',
  );
  const constructionRoutesGeo = domain.buildRunningRoutesGeoJson('summer', new Set(['construction']));
  assert.equal(constructionRoutesGeo.features.length, 0);

  // 3 winter thin-ice water spots + school winter holidays 2026/2027
  const iceIds = ['event-winter-ice-tsaplino', 'event-winter-ice-chiganak', 'event-winter-ice-buzuluk'];
  for (const id of iceIds) {
    assert.ok(
      domain.ALEX_SEASONAL_EVENTS.some((e) => e.id === id && e.season === 'winter'),
      `Missing winter thin-ice event ${id}`,
    );
  }
  const schoolHolidays = domain.ALEX_SEASONAL_EVENTS.find((e) => e.id === 'event-winter-school-holidays');
  assert.ok(schoolHolidays, 'Missing winter school holidays event');
  assert.match(schoolHolidays.scheduleBadge, /31 дек.*10 янв/);

  // Backend seed & signal bus curation check
  const seedSource = fs.readFileSync(path.join(REPO_ROOT, 'server/src/seed.mjs'), 'utf8');
  assert.ok(!seedSource.includes('bus-bank-atm'), 'Deprecated bank ATM bus notice must stay removed from seed');
  assert.ok(seedSource.includes('bus-winter-school-holidays'), 'Winter school holidays notice must be present in seed');

  // Poklonovsky bridge always visible on overview
  const bridge = domain.ALEX_LANDMARKS.find((l) => l.id === 'poklonovsky-bridge');
  assert.ok(bridge, 'Poklonovsky bridge landmark must exist');
  assert.ok((bridge.minZoom ?? 0) <= 1.0);

  // Archetype thread evaluated places/gallery/articles populated (powers 3x2 slide galleries)
  const threadIds = Object.keys(domain.ARCHETYPE_THREADS);
  assert.ok(threadIds.length >= 6);
  for (const id of threadIds) {
    const evaluated = domain.evaluateArchetypeThread(id, 'summer');
    assert.ok(evaluated, `evaluateArchetypeThread(${id}) returned null`);
    assert.ok(evaluated.places.length > 0, `Thread ${id} should have places`);
    assert.ok(evaluated.gallery.length > 0, `Thread ${id} should have gallery items`);
    assert.ok(evaluated.articles.length > 0, `Thread ${id} should have articles`);
  }
});

test('fanOutMarkers separates colliding markers cleanly without escaping viewport', () => {
  const colliding = [
    { item: 'a', x: 300, y: 300, r: 16 },
    { item: 'b', x: 300, y: 300, r: 16 },
    { item: 'c', x: 302, y: 301, r: 16 },
  ];
  const spread = domain.fanOutMarkers(colliding, { w: 800, h: 600 }, 4, 28, 12);
  assert.equal(spread.length, 3);
  for (let i = 0; i < spread.length; i++) {
    for (let j = i + 1; j < spread.length; j++) {
      const dist = Math.hypot(spread[i].x - spread[j].x, spread[i].y - spread[j].y);
      assert.ok(dist >= 20, `Colliding markers ${i} and ${j} stayed too close (${dist.toFixed(1)}px)`);
    }
    assert.ok(spread[i].x > 0 && spread[i].x < 800 && spread[i].y > 0 && spread[i].y < 600);
  }
});
