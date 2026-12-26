import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');

function loadEnvFile() {
  for (const name of ['.env', '.env.example']) {
    const file = path.join(ROOT_DIR, name);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
    break;
  }
}

loadEnvFile();

export const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://alex_city:alex_city_dev_password@127.0.0.1:5452/alekseevskaya_city_db?schema=public';

export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 12,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

export async function ensureSchema() {
  const sqlPath = path.join(ROOT_DIR, 'prisma', 'init.sql');
  const ddl = fs.readFileSync(sqlPath, 'utf8');
  await pool.query(ddl);
}

export async function getTableCounts() {
  const tables = [
    'places',
    'place_opening_hours',
    'archetypes',
    'place_media',
    'seasonal_windows',
    'transit_routes',
    'transit_departures',
    'map_routes',
    'articles',
    'comments',
    'bus_messages',
    'external_sync_jobs',
  ];
  const counts = {};
  for (const t of tables) {
    const res = await pool.query(`SELECT COUNT(*)::int AS cnt FROM ${t}`);
    counts[t] = res.rows[0].cnt;
  }
  return counts;
}
