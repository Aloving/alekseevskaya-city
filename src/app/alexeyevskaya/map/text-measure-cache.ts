/**
 * Lightweight Canvas2D text-width cache to avoid repeated browser font shaping
 * inside 60 FPS zoom/pan render loops.
 */
const widthCache = new Map<string, number>();
const MAX_CACHE = 600;

export function measureCachedTextWidth(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}|${text}`;
  const cached = widthCache.get(key);
  if (cached !== undefined) return cached;
  if (ctx.font !== font) ctx.font = font;
  const w = ctx.measureText(text).width;
  if (widthCache.size >= MAX_CACHE) {
    widthCache.clear();
  }
  widthCache.set(key, w);
  return w;
}
