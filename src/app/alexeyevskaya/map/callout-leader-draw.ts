import { BuildingRole } from '../data/alexeyevskaya-geometry';
import { VillageSelectedEntity } from './village-viewport';

export interface CalloutTarget {
  readonly lat: number;
  readonly lon: number;
  readonly color: string;
}

export interface CalloutCardAnchor {
  readonly left: number;
  readonly attachY: number;
}

const BUILDING_ROLE_COLORS: Record<BuildingRole, string> = {
  residential: '#d48b6a',
  culture: '#b84a4a',
  civic: '#4b6c94',
  school: '#d99a2e',
  medical: '#2e948c',
  shop: '#d6673c',
  industrial: '#7d8c9c',
};

/** Resolves the exact geographic anchor & accent color for the currently selected map entity. */
export function resolveSelectedCalloutTarget(entity: VillageSelectedEntity | null): CalloutTarget | null {
  if (!entity) return null;
  switch (entity.kind) {
    case 'building':
      return { lat: entity.building.cy, lon: entity.building.cx, color: BUILDING_ROLE_COLORS[entity.building.role] };
    case 'shop':
      return { lat: entity.shop.lat, lon: entity.shop.lon, color: entity.status.dotColor };
    case 'landmark':
      return { lat: entity.landmark.lat, lon: entity.landmark.lon, color: entity.landmark.accentColor };
    case 'archetype':
      return { lat: entity.state.lat, lon: entity.state.lon, color: entity.state.archetype.accentColor };
    case 'npc':
      return { lat: entity.npc.lat, lon: entity.npc.lon, color: entity.npc.accentColor };
    case 'thematic':
      return { lat: entity.spot.lat, lon: entity.spot.lon, color: entity.spot.accentColor };
    case 'fishing':
      return { lat: entity.spot.lat, lon: entity.spot.lon, color: entity.spot.accentColor };
    case 'herb':
      return { lat: entity.herb.lat, lon: entity.herb.lon, color: entity.herb.accentColor };
    case 'minibus':
      return { lat: entity.stop.lat, lon: entity.stop.lon, color: entity.stop.accentColor };
    case 'event':
      return { lat: entity.event.lat, lon: entity.event.lon, color: entity.event.accentColor };
    case 'power':
      return { lat: entity.node.lat, lon: entity.node.lon, color: '#eab308' };
    case 'zone':
      return { lat: entity.zone.center.lat, lon: entity.zone.center.lon, color: entity.zone.accentColor };
  }
}

/**
 * Finds the left-edge attachment point of the fixed desktop `.city-detail-card` relative to `canvas`.
 * Returns `null` on mobile / bottom-sheet layouts so no line crosses the bottom sheet.
 */
export function resolveDetailCardAnchor(canvas: HTMLCanvasElement): CalloutCardAnchor | null {
  if (typeof window === 'undefined' || window.innerWidth <= 820 || window.innerHeight <= 500) {
    return null;
  }
  const wrap = canvas.closest('.city-map-wrap');
  const card = wrap?.querySelector<HTMLElement>('.city-detail-card');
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
 * plus a calm breathing ring at the map anchor (zero jumping text).
 */
export function drawCalloutLeaderLine(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  card: CalloutCardAnchor,
  stageWidth: number,
  stageHeight: number,
  color: string,
  now: number,
): void {
  const inBounds = anchorX >= 8 && anchorX <= card.left - 12 && anchorY >= 8 && anchorY <= stageHeight - 8;
  const breath = 0.5 + 0.5 * Math.sin(now * 0.003);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (inBounds) {
    // Calm breathing anchor halo on the map
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.22 + (1 - breath) * 0.42;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, 10 + breath * 8, 0, Math.PI * 2);
    ctx.stroke();

    // Steady center anchor dot
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(anchorX, anchorY, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Clamp origin if the user panned the selected object off-screen (subtle dashed cue)
  const startX = Math.max(10, Math.min(card.left - 16, anchorX));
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

  // Soft contrast under-stroke so the leader line stays readable over both dark and light tiles
  ctx.globalAlpha = inBounds ? 0.6 : 0.25;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = nearlyStraight ? 4.2 : 3.6;
  ctx.setLineDash(inBounds ? [] : [5, 5]);
  traceLine();

  // Primary colored atlas callout line
  ctx.globalAlpha = inBounds ? 0.95 : 0.42;
  ctx.strokeStyle = color;
  ctx.lineWidth = nearlyStraight ? 2.1 : 1.8;
  traceLine();

  // Crisp terminal attachment node on the detail card edge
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
