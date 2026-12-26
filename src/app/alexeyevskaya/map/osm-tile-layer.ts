import { SeasonId } from '../data/village-seasons';
import type { VillageProjector } from './village-renderer';
import { projectVillageLonLat, screenToVillageLonLat } from './village-renderer';

interface TileEntry {
  source: CanvasImageSource | null;
  loaded: boolean;
  failed: boolean;
}

function lonToTileX(lon: number, z: number): number {
  return ((lon + 180) / 360) * Math.pow(2, z);
}

function latToTileY(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
}

function tileXToLon(x: number, z: number): number {
  return (x / Math.pow(2, z)) * 360 - 180;
}

function tileYToLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

/**
 * Zero-stutter LRU-cached OpenStreetMap raster tile layer:
 * - Decodes PNG tiles off the main thread (`img.decode()`) before blitting
 * - Pre-bakes dark-mode inverted tiles once (zero per-frame `ctx.filter` cost!)
 * - Renders parent (z-1 / z-2) tiles cleanly while higher-zoom tiles load (zero zoom flicker)
 */
export class OsmRasterTileLayer {
  private readonly cache = new Map<string, TileEntry>();
  private readonly maxEntries = 180;

  draw(
    ctx: CanvasRenderingContext2D,
    proj: VillageProjector,
    width: number,
    height: number,
    isDark: boolean,
    season: SeasonId,
    isZooming = false,
  ): boolean {
    const pxPerDegLon = proj.cosLat * proj.scalePxPerDegLat;
    const rawZ = Math.log2((pxPerDegLon * 360) / 256);
    const z = Math.max(12, Math.min(17, Math.round(rawZ)));

    const tl = screenToVillageLonLat(proj, 0, 0);
    const br = screenToVillageLonLat(proj, width, height);
    const minX = Math.floor(lonToTileX(tl.lon, z));
    const maxX = Math.floor(lonToTileX(br.lon, z));
    const minY = Math.floor(latToTileY(tl.lat, z));
    const maxY = Math.floor(latToTileY(br.lat, z));

    const style = isDark ? 'osm-dark' : 'osm';
    let drewAny = false;

    ctx.save();
    for (let tx = minX; tx <= maxX; tx++) {
      for (let ty = minY; ty <= maxY; ty++) {
        const lon0 = tileXToLon(tx, z);
        const lon1 = tileXToLon(tx + 1, z);
        const lat0 = tileYToLat(ty, z);
        const lat1 = tileYToLat(ty + 1, z);

        const p0 = projectVillageLonLat(proj, lon0, lat0);
        const p1 = projectVillageLonLat(proj, lon1, lat1);
        const dw = p1.x - p0.x;
        const dh = p1.y - p0.y;
        if (dw <= 1 || dh <= 1) continue;

        const key = `${style}:${z}:${tx}:${ty}`;
        const existing = this.cache.get(key);

        if (existing?.loaded && existing.source) {
          ctx.drawImage(existing.source, p0.x - 0.5, p0.y - 0.5, dw + 1, dh + 1);
          drewAny = true;
          continue;
        }

        // Start loading tile (use parent fallback on zoom-in, or child tiles on zoom-out!)
        const drewFallback =
          this.drawParentFallback(ctx, style, z, tx, ty, p0.x, p0.y, dw, dh) ||
          this.drawChildFallback(ctx, style, z, tx, ty, p0.x, p0.y, dw, dh);
        if (drewFallback) drewAny = true;
        if (!existing && (!isZooming || !drewFallback)) {
          this.loadTile(style, isDark, z, tx, ty);
        }
      }
    }

    // Subtle seasonal atmosphere glaze unifying OSM basemap with 2.5D extruded buildings
    if (drewAny) {
      if (season === 'winter') {
        ctx.fillStyle = isDark ? 'rgba(186, 220, 252, 0.14)' : 'rgba(224, 242, 254, 0.32)';
        ctx.fillRect(0, 0, width, height);
      } else if (season === 'autumn') {
        ctx.fillStyle = isDark ? 'rgba(180, 108, 42, 0.14)' : 'rgba(245, 198, 122, 0.2)';
        ctx.fillRect(0, 0, width, height);
      } else if (season === 'spring') {
        ctx.fillStyle = isDark ? 'rgba(52, 168, 108, 0.08)' : 'rgba(216, 248, 210, 0.13)';
        ctx.fillRect(0, 0, width, height);
      }
    }
    ctx.restore();
    return drewAny;
  }

  /** Draws an already-decoded parent tile sub-quadrant while the higher-z tile loads. */
  private drawParentFallback(
    ctx: CanvasRenderingContext2D,
    style: string,
    z: number,
    tx: number,
    ty: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): boolean {
    for (let delta = 1; delta <= 2; delta++) {
      const pz = z - delta;
      if (pz < 12) break;
      const shift = 1 << delta;
      const ptx = Math.floor(tx / shift);
      const pty = Math.floor(ty / shift);
      const parent = this.cache.get(`${style}:${pz}:${ptx}:${pty}`);
      if (!parent?.loaded || !parent.source) continue;

      const subX = tx - ptx * shift;
      const subY = ty - pty * shift;
      const tileSize = 256;
      const sw = tileSize / shift;
      const sh = tileSize / shift;
      ctx.drawImage(parent.source, subX * sw, subY * sh, sw, sh, dx - 0.5, dy - 0.5, dw + 1, dh + 1);
      return true;
    }
    return false;
  }

  /** Draws already-decoded z+1 child tiles while zooming out to a coarser zoom level. */
  private drawChildFallback(
    ctx: CanvasRenderingContext2D,
    style: string,
    z: number,
    tx: number,
    ty: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): boolean {
    const cz = z + 1;
    if (cz > 17) return false;
    let drewAny = false;
    const hw = dw * 0.5;
    const hh = dh * 0.5;
    for (let ox = 0; ox < 2; ox++) {
      for (let oy = 0; oy < 2; oy++) {
        const child = this.cache.get(`${style}:${cz}:${tx * 2 + ox}:${ty * 2 + oy}`);
        if (!child?.loaded || !child.source) continue;
        ctx.drawImage(child.source, dx + ox * hw - 0.5, dy + oy * hh - 0.5, hw + 1, hh + 1);
        drewAny = true;
      }
    }
    return drewAny;
  }

  private loadTile(style: string, isDark: boolean, z: number, x: number, y: number): void {
    const key = `${style}:${z}:${x}:${y}`;
    if (this.cache.has(key)) return;

    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }

    const entry: TileEntry = { source: null, loaded: false, failed: false };
    this.cache.set(key, entry);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      const finalize = (): void => {
        if (isDark && typeof document !== 'undefined') {
          // Pre-bake dark filter ONCE off-loop instead of paying ctx.filter cost every frame!
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 256;
          const g = c.getContext('2d');
          if (g) {
            g.filter = 'invert(92%) hue-rotate(180deg) brightness(86%) contrast(92%)';
            g.drawImage(img, 0, 0, 256, 256);
            entry.source = c;
            entry.loaded = true;
            return;
          }
        }
        entry.source = img;
        entry.loaded = true;
      };

      if (typeof img.decode === 'function') {
        img.decode().then(finalize, finalize);
      } else {
        finalize();
      }
    };
    img.onerror = () => {
      entry.failed = true;
    };
    img.src = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }
}
