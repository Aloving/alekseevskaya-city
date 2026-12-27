import { CalloutCardAnchor } from '../contracts/callout.contracts';

/**
 * Finds the left-edge attachment point of the fixed desktop `.city-detail-card` relative to `canvas`.
 * Returns `null` on mobile / bottom-sheet layouts so no line crosses the bottom sheet.
 */
export function resolveDetailCardAnchor(
  canvas: HTMLCanvasElement,
  wrapSelector = '.city-map-wrap',
  cardSelector = '.city-detail-card',
): CalloutCardAnchor | null {
  if (typeof window === 'undefined' || window.innerWidth <= 820 || window.innerHeight <= 500) {
    return null;
  }
  const wrap = canvas.closest(wrapSelector);
  const card = wrap?.querySelector<HTMLElement>(cardSelector);
  if (!card) return null;
  const cRect = canvas.getBoundingClientRect();
  const dRect = card.getBoundingClientRect();
  if (dRect.width <= 0 || dRect.height <= 0) return null;
  const left = dRect.left - cRect.left;
  const attachY = dRect.top - cRect.top + dRect.height * 0.5;
  if (left < 140) return null;
  return { left, attachY };
}

/**
 * Draws the Variant A atlas elbow leader line from the selected map entity to the fixed right detail card,
 * plus a steady concentric focus ring around the anchor.
 */
export function drawCalloutLeaderLine(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  card: CalloutCardAnchor,
  stageWidth: number,
  stageHeight: number,
  color: string,
  _now: number,
): void {
  const inBounds = anchorX >= 8 && anchorX <= card.left - 12 && anchorY >= 8 && anchorY <= stageHeight - 8;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ringR = 15;
  if (inBounds) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  const rawStartX = inBounds ? anchorX + ringR : anchorX;
  const startX = Math.max(10, Math.min(card.left - 16, rawStartX));
  const startY = Math.max(10, Math.min(stageHeight - 10, anchorY));
  const targetX = card.left;
  const targetY = card.attachY;
  const nearlyStraight = inBounds && Math.abs(startY - targetY) <= 16;
  const elbowX = Math.max(startX + 18, Math.min(card.left - 24, stageWidth - 24));

  const traceLine = (): void => {
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    if (nearlyStraight) {
      ctx.lineTo(targetX, targetY);
    } else {
      ctx.lineTo(elbowX, targetY);
      ctx.lineTo(targetX, targetY);
    }
    ctx.stroke();
  };

  ctx.globalAlpha = inBounds ? 0.6 : 0.25;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = nearlyStraight ? 4.2 : 3.6;
  ctx.setLineDash(inBounds ? [] : [5, 5]);
  traceLine();

  ctx.globalAlpha = inBounds ? 0.92 : 0.42;
  ctx.strokeStyle = color;
  ctx.lineWidth = nearlyStraight ? 2.0 : 1.8;
  traceLine();

  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(targetX, targetY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a breathable, pill-free cartographic label with a subtle halo (used for zoomed-in buildings).
 */
export function drawCartographicHaloLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  isDark: boolean,
  emphasized = false,
): void {
  ctx.save();
  ctx.font = `${emphasized ? '800' : '700'} 10.5px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = isDark ? 'rgba(10, 18, 34, 0.9)' : 'rgba(255, 255, 255, 0.92)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = isDark ? 'rgba(241, 245, 249, 0.92)' : 'rgba(22, 48, 66, 0.88)';
  ctx.fillText(text, x, y);
  ctx.restore();
}
