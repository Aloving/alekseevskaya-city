#!/usr/bin/env node
/**
 * Bundles TypeScript village static data into a standalone zero-dependency ESM file
 * (server/src/seed-data.generated.mjs) so the production Docker container can seed
 * PostgreSQL without needing TypeScript, esbuild, or workspace sibling packages.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'src/app/alexeyevskaya/data');
const OUT_FILE = path.join(__dirname, 'seed-data.generated.mjs');
const require = createRequire(import.meta.url);
const esbuild = require(path.join(ROOT_DIR, 'node_modules/esbuild/lib/main.js'));

const entrySource = `
  export { ALEX_REAL_BUILDINGS } from ${JSON.stringify(path.join(DATA_DIR, 'alexeyevskaya-geometry.ts'))};
  export { ALEX_LANDMARKS, ALEX_ZONES } from ${JSON.stringify(path.join(DATA_DIR, 'alexeyevskaya-data.ts'))};
  export { ALEX_SHOPS } from ${JSON.stringify(path.join(DATA_DIR, 'shops-catalog.ts'))};
  export { ALEX_CITY_ARCHETYPES } from ${JSON.stringify(path.join(DATA_DIR, 'archetype-reactions.ts'))};
  export {
    ALEX_HERB_SPOTS,
    ALEX_MUSHROOM_SPOTS,
    ALEX_FOREST_TRAIL_SPOTS,
    ALL_NATURE_FORAGING_SPOTS,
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

await esbuild.build({
  stdin: {
    contents: entrySource,
    resolveDir: DATA_DIR,
    loader: 'ts',
  },
  bundle: true,
  minify: true,
  outfile: OUT_FILE,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  external: ['@lemon/globus-contracts', 'maplibre-gl'],
});

console.log('Built standalone seed bundle:', OUT_FILE);
