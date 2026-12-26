/**
 * Deterministic marker fan-out adapted from alekseevskaya-fishing/src/map/mapFanOut.ts.
 * Prevents overlapping pills/markers on dense clusters and mobile viewports.
 */
export interface FanMarkerInput {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface FanMarkerPos {
  x: number;
  y: number;
}

export function fanOutMarkers(
  items: readonly FanMarkerInput[],
  bounds: { readonly w: number; readonly h: number },
  gap = 5,
  maxShift = 44,
  maxIters = 20,
): FanMarkerPos[] {
  const pos: FanMarkerPos[] = items.map((it) => ({ x: it.x, y: it.y }));
  for (let iter = 0; iter < maxIters; iter++) {
    let moved = false;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = pos[i];
        const b = pos[j];
        const minD = items[i].r + items[j].r + gap;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.5) {
          const ang = (i * 7 + j * 3) * 2.399963;
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const push = (minD - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        moved = true;
      }
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const p = pos[i];
      const ox = p.x - it.x;
      const oy = p.y - it.y;
      const od = Math.hypot(ox, oy);
      if (od > maxShift) {
        p.x = it.x + (ox / od) * maxShift;
        p.y = it.y + (oy / od) * maxShift;
      }
      p.x = Math.max(it.r + 6, Math.min(bounds.w - it.r - 6, p.x));
      p.y = Math.max(it.r + 6, Math.min(bounds.h - it.r - 6, p.y));
    }
    if (!moved) break;
  }
  return pos;
}
