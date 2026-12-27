import {
  ALEX_MINIBUS_STOP,
  LUKOIL_CHECKPOINT,
  MINIBUS_ARRIVAL_ROUTE,
  MINIBUS_EXIT_ROUTE,
  MinibusDepartureState,
  MinibusStopDef,
  computeMinibusDepartureState,
} from '../data/minibus-schedule';

export interface ProjectedMinibusHit {
  readonly id: string;
  readonly stop: MinibusStopDef;
  readonly state: MinibusDepartureState;
  readonly isVehicle: boolean;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export type ScreenProjectFn = (lon: number, lat: number) => { x: number; y: number };
export type DrawSimplePillFn = (
  text: string,
  x: number,
  y: number,
  border: string,
  bold: boolean,
) => void;

/** Draws the full minibus corridor (Усть-Бузулук → Поликлиника → пер. Васильева → АЗС Лукойл → выезд). */
export function drawMinibusRouteCorridor(
  ctx: CanvasRenderingContext2D,
  project: ScreenProjectFn,
  now: number,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Incoming approach from Ust-Buzuluk side (south)
  ctx.beginPath();
  for (let i = 0; i < MINIBUS_ARRIVAL_ROUTE.length; i++) {
    const pt = project(MINIBUS_ARRIVAL_ROUTE[i][0], MINIBUS_ARRIVAL_ROUTE[i][1]);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.16)';
  ctx.lineWidth = 7;
  ctx.setLineDash([]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(2, 132, 199, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([5, 6]);
  ctx.lineDashOffset = -(now * 0.024);
  ctx.stroke();

  // Departure corridor toward Lukoil & exit
  ctx.beginPath();
  for (let i = 0; i < MINIBUS_EXIT_ROUTE.length; i++) {
    const pt = project(MINIBUS_EXIT_ROUTE[i][0], MINIBUS_EXIT_ROUTE[i][1]);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.22)';
  ctx.lineWidth = 8.5;
  ctx.setLineDash([]);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(2, 132, 199, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -(now * 0.028);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the Policlinic boarding stop (05:45), glowing traveled wake trail,
 * Lukoil gas station checkpoint pulse, and animated 06:00 departing minibus vehicle.
 */
export function drawAnimatedMinibusForeground(
  ctx: CanvasRenderingContext2D,
  project: ScreenProjectFn,
  now: number,
  replayStartMs: number | null,
  activeEntityId: string | null,
  hoveredEntityId: string | null,
  pillBg: string,
  drawPill: DrawSimplePillFn,
): ProjectedMinibusHit[] {
  const state = computeMinibusDepartureState(now, replayStartMs);
  const stop = ALEX_MINIBUS_STOP;
  const hits: ProjectedMinibusHit[] = [];

  // 1. Glowing traveled wake trail behind the departing minibus
  if (state.traveledPts.length >= 2 && state.opacity > 0.05) {
    ctx.save();
    ctx.globalAlpha = state.opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < state.traveledPts.length; i++) {
      const pt = project(state.traveledPts[i][0], state.traveledPts[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.44)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }

  // 2. Gas station checkpoint pulse when the minibus drives past АЗС «Лукойл»
  const lukPt = project(LUKOIL_CHECKPOINT.lon, LUKOIL_CHECKPOINT.lat);
  if (state.lukoilFlash > 0.05) {
    ctx.save();
    const pr = 14 + (1 - state.lukoilFlash) * 20;
    ctx.beginPath();
    ctx.arc(lukPt.x, lukPt.y, pr, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(245, 158, 11, ${state.lukoilFlash * 0.9})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    drawPill('⛽ АЗС Лукойл · На выезд!', lukPt.x, lukPt.y - 22, '#f59e0b', true);
    ctx.restore();
  }

  // 3. Approach & exit direction pills
  const arrStart = MINIBUS_ARRIVAL_ROUTE[0];
  const arrPt = project(arrStart[0], arrStart[1]);
  drawPill('⬆️ Из Усть-Бузулука (05:45)', arrPt.x, arrPt.y + 14, '#0ea5e9', false);

  const exitLonLat = MINIBUS_EXIT_ROUTE[MINIBUS_EXIT_ROUTE.length - 1];
  const exitPt = project(exitLonLat[0], exitLonLat[1]);
  drawPill('🛣️ Выезд из станицы →', exitPt.x, exitPt.y - 12, '#0284c7', false);

  // 4. Policlinic boarding stop pin (steady radius)
  const stopPt = project(stop.lon, stop.lat);
  const stopActive = activeEntityId === stop.id || hoveredEntityId === stop.id;
  const stopR = 11.5;

  if (state.phase === 'boarding') {
    const ringT = (now * 0.0022) % 1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(stopPt.x, stopPt.y, stopR + 4 + ringT * 18, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(14, 165, 233, ${(1 - ringT) * 0.85})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(stopPt.x, stopPt.y, stopR, 0, Math.PI * 2);
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.strokeStyle = stop.accentColor;
  ctx.lineWidth = stopActive ? 2.8 : 2;
  ctx.stroke();
  ctx.font = `${Math.round(stopR * 1.05)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🚏', stopPt.x, stopPt.y + 0.5);
  ctx.restore();

  drawPill('🚏 Поликлиника · Рейсы', stopPt.x, stopPt.y + stopR + 11, stop.accentColor, stopActive);
  hits.push({
    id: stop.id,
    stop,
    state,
    isVehicle: false,
    x: stopPt.x,
    y: stopPt.y,
    radius: stopR + 6,
  });

  // 5. Stylized top-down animated departing minibus (06:00 → АЗС Лукойл → выезд)
  if (state.opacity > 0.04) {
    const busPt = project(state.lon, state.lat);
    const aheadPt = project(state.lon + state.dirLon * 0.15, state.lat + state.dirLat * 0.15);
    const angle = Math.atan2(aheadPt.y - busPt.y, aheadPt.x - busPt.x);
    const bob = state.phase === 'boarding' ? 0 : Math.sin(now * 0.025) * 0.9;

    ctx.save();
    ctx.globalAlpha = state.opacity;
    ctx.translate(busPt.x, busPt.y + bob);
    ctx.rotate(angle);

    // Warm dawn headlight cone beam when moving
    if (state.phase !== 'boarding') {
      const beam = ctx.createLinearGradient(12, 0, 44, 0);
      beam.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
      beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(12, -4);
      ctx.lineTo(44, -14);
      ctx.lineTo(44, 14);
      ctx.lineTo(12, 4);
      ctx.closePath();
      ctx.fill();
    }

    // Drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.roundRect(-14, -7.5, 29, 17, 6);
    ctx.fill();

    // Minibus roof body
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-15, -8.5, 30, 17, 5.5);
    ctx.fill();
    ctx.stroke();

    // Sky-blue roof stripe & windshield
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(-11, -3, 16, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(7, -6.5, 5.5, 13, 2);
    ctx.fill();

    // Glowing headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(13.5, -6, 2.5, 3.2);
    ctx.fillRect(13.5, 2.8, 2.5, 3.2);
    ctx.restore();

    // Crisp live clock & route badge above the moving minibus
    ctx.save();
    ctx.globalAlpha = state.opacity;
    drawPill(state.pillLabel, busPt.x, busPt.y - 22, '#0ea5e9', true);
    ctx.restore();

    hits.push({
      id: `${stop.id}-bus`,
      stop,
      state,
      isVehicle: true,
      x: busPt.x,
      y: busPt.y,
      radius: 18,
    });
  }

  return hits;
}
