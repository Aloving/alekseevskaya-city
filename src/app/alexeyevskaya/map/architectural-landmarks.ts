import type { GeoJSONSourceSpecification } from 'maplibre-gl';
import { VillageLonLat } from '../data/alexeyevskaya-geometry';
import { SeasonId } from '../data/village-seasons';

/**
 * Handcrafted 2.5D/3D architectural hero landmarks for Stanitsa Alexeyevskaya.
 * Prototype #1: Алексеевская СОШ (ул. Ленина, 44А · OSM b263386937) — multi-tier
 * extruded stone plinth, main 3-storey П-shaped facade, entrance portico with
 * 4 columns, stepped terracotta pitched roof, central clock pediment & school yard.
 * Ready to extend with Памятник казакам and Памятник Петру I using the same structure.
 */

export const SCHOOL_BUILDING_ID = 'b263386937';

export const SCHOOL_LANDMARK_ANCHOR = {
  id: SCHOOL_BUILDING_ID,
  name: 'Алексеевская СОШ',
  lat: 50.29286,
  lon: 42.18319,
  pedimentLat: 50.29297,
  pedimentLon: 42.18322,
} as const;

/** Real OSM П-shaped footprint of Алексеевская СОШ (closed ring). */
const SCHOOL_MAIN_RING: readonly VillageLonLat[] = [
  [42.18289, 50.2932],
  [42.18303, 50.2932],
  [42.18305, 50.29302],
  [42.18352, 50.29304],
  [42.18358, 50.29251],
  [42.18339, 50.2925],
  [42.18333, 50.29294],
  [42.18306, 50.29293],
  [42.1831, 50.29265],
  [42.18295, 50.29264],
  [42.18289, 50.2932],
];

/** Slightly expanded stone plinth / foundation apron around the school wings. */
const SCHOOL_PLINTH_RING: readonly VillageLonLat[] = [
  [42.18286, 50.29322],
  [42.18305, 50.29322],
  [42.18307, 50.29305],
  [42.18355, 50.29307],
  [42.18361, 50.29249],
  [42.18337, 50.29248],
  [42.18331, 50.29291],
  [42.18308, 50.2929],
  [42.18312, 50.29263],
  [42.18293, 50.29262],
  [42.18286, 50.29322],
];

/** Courtyard linear assembly plaza nested cleanly inside the П-shape of the school. */
export const SCHOOL_COURTYARD_RING: readonly VillageLonLat[] = [
  [42.18308, 50.29292],
  [42.18332, 50.29293],
  [42.18337, 50.29256],
  [42.18312, 50.29255],
  [42.18308, 50.29292],
];

/** Central wing roof ridge (upper pitched tier). */
const SCHOOL_ROOF_CENTER_RIDGE: readonly VillageLonLat[] = [
  [42.18304, 50.293005],
  [42.18348, 50.29302],
  [42.18349, 50.292955],
  [42.18305, 50.29294],
  [42.18304, 50.293005],
];

/** East wing roof ridge. */
const SCHOOL_ROOF_EAST_RIDGE: readonly VillageLonLat[] = [
  [42.18344, 50.29298],
  [42.18353, 50.29298],
  [42.18354, 50.29254],
  [42.18345, 50.29254],
  [42.18344, 50.29298],
];

/** West wing roof ridge. */
const SCHOOL_ROOF_WEST_RIDGE: readonly VillageLonLat[] = [
  [42.18293, 50.29317],
  [42.18301, 50.29317],
  [42.18306, 50.29267],
  [42.18298, 50.29267],
  [42.18293, 50.29317],
];

/** Central entrance portico / pediment block projecting into the courtyard. */
const SCHOOL_PORTICO_BLOCK: readonly VillageLonLat[] = [
  [42.18315, 50.29295],
  [42.1833, 50.292955],
  [42.18331, 50.29287],
  [42.18316, 50.292865],
  [42.18315, 50.29295],
];

/** Central clock/crest pediment crown above the entrance. */
const SCHOOL_PEDIMENT_CROWN: readonly VillageLonLat[] = [
  [42.183185, 50.293005],
  [42.183265, 50.293008],
  [42.18327, 50.292935],
  [42.18319, 50.292932],
  [42.183185, 50.293005],
];

/** Portico front steps leading into the courtyard. */
const SCHOOL_STEPS_RING: readonly VillageLonLat[] = [
  [42.18314, 50.292875],
  [42.18332, 50.29288],
  [42.183325, 50.292835],
  [42.183145, 50.29283],
  [42.18314, 50.292875],
];

function makeColumnRing(lon: number, lat: number): readonly VillageLonLat[] {
  const dx = 0.000012;
  const dy = 0.000008;
  return [
    [lon - dx, lat - dy],
    [lon + dx, lat - dy],
    [lon + dx, lat + dy],
    [lon - dx, lat + dy],
    [lon - dx, lat - dy],
  ];
}

const SCHOOL_COLUMNS: readonly (readonly VillageLonLat[])[] = [
  makeColumnRing(42.183175, 50.292878),
  makeColumnRing(42.18321, 50.29288),
  makeColumnRing(42.18325, 50.292882),
  makeColumnRing(42.183285, 50.292884),
];

export interface ArchPartSpec {
  readonly id: string;
  readonly buildingId: string;
  readonly part: string;
  readonly base: number;
  readonly height: number;
  readonly color: string;
  readonly ring: readonly VillageLonLat[];
}

/** Builds stacked 3D architectural extrusion features for MapLibre WebGL (Алексеевская СОШ). */
export function buildArchitecturalLandmarksGeoJson(
  season: SeasonId,
  isDark: boolean,
  activeBuildingId: string | null = null,
): GeoJSONSourceSpecification['data'] {
  const selected = activeBuildingId === SCHOOL_BUILDING_ID;
  const winter = season === 'winter';

  const plinthColor = isDark ? '#5b554c' : '#cfc3ae';
  const stepsColor = isDark ? '#78716c' : '#e2d8c5';
  const facadeColor = selected
    ? '#f59e0b'
    : isDark
      ? '#b08338'
      : winter
        ? '#e8d6b3'
        : '#ebba68';
  const porticoColor = selected
    ? '#fbbf24'
    : isDark
      ? '#c8b28c'
      : '#f7ecd6';
  const roofLowerColor = isDark
    ? winter ? '#7c93aa' : '#7f3529'
    : winter ? '#dce9f7' : '#b84a39';
  const roofRidgeColor = isDark
    ? winter ? '#94acc4' : '#964234'
    : winter ? '#f0f7ff' : '#9f3b2c';
  const crownColor = isDark ? '#d9a441' : '#e0a53c';

  const parts: ArchPartSpec[] = [
    // Stone plinth & front steps
    { id: 'sosh-plinth', buildingId: SCHOOL_BUILDING_ID, part: 'plinth', base: 0, height: 1.8, color: plinthColor, ring: SCHOOL_PLINTH_RING },
    { id: 'sosh-steps', buildingId: SCHOOL_BUILDING_ID, part: 'steps', base: 0, height: 1.2, color: stepsColor, ring: SCHOOL_STEPS_RING },
    // Main 3-storey school body
    { id: 'sosh-body', buildingId: SCHOOL_BUILDING_ID, part: 'body', base: 1.8, height: 13.6, color: facadeColor, ring: SCHOOL_MAIN_RING },
    // Entrance portico roof deck + 4 columns
    { id: 'sosh-portico-deck', buildingId: SCHOOL_BUILDING_ID, part: 'portico', base: 9.8, height: 11.4, color: porticoColor, ring: SCHOOL_PORTICO_BLOCK },
    ...SCHOOL_COLUMNS.map((ring, idx) => ({
      id: `sosh-col-${idx}`,
      buildingId: SCHOOL_BUILDING_ID,
      part: 'column',
      base: 1.2,
      height: 9.8,
      color: porticoColor,
      ring,
    })),
    // Stepped pitched terracotta roof (lower eaves + elevated ridges)
    { id: 'sosh-roof-eaves', buildingId: SCHOOL_BUILDING_ID, part: 'roof', base: 13.6, height: 15.1, color: roofLowerColor, ring: SCHOOL_MAIN_RING },
    { id: 'sosh-roof-center', buildingId: SCHOOL_BUILDING_ID, part: 'ridge', base: 15.1, height: 17.2, color: roofRidgeColor, ring: SCHOOL_ROOF_CENTER_RIDGE },
    { id: 'sosh-roof-east', buildingId: SCHOOL_BUILDING_ID, part: 'ridge', base: 15.1, height: 16.9, color: roofRidgeColor, ring: SCHOOL_ROOF_EAST_RIDGE },
    { id: 'sosh-roof-west', buildingId: SCHOOL_BUILDING_ID, part: 'ridge', base: 15.1, height: 16.9, color: roofRidgeColor, ring: SCHOOL_ROOF_WEST_RIDGE },
    // Central architectural pediment / clock turret
    { id: 'sosh-pediment', buildingId: SCHOOL_BUILDING_ID, part: 'pediment', base: 13.6, height: 18.4, color: porticoColor, ring: SCHOOL_PEDIMENT_CROWN },
    { id: 'sosh-pediment-cap', buildingId: SCHOOL_BUILDING_ID, part: 'cap', base: 18.4, height: 19.6, color: crownColor, ring: SCHOOL_PEDIMENT_CROWN },
  ];

  return {
    type: 'FeatureCollection',
    features: parts.map((p) => ({
      type: 'Feature',
      properties: {
        id: p.buildingId,
        partId: p.id,
        part: p.part,
        base: p.base,
        height: p.height,
        color: p.color,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [p.ring.map(([lon, lat]) => [lon, lat])],
      },
    })),
  };
}

/** Ground-level school courtyard plaza GeoJSON for MapLibre. */
export function buildSchoolCourtyardGeoJson(): GeoJSONSourceSpecification['data'] {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { id: 'sosh-courtyard', name: 'Школьный двор СОШ' },
        geometry: {
          type: 'Polygon',
          coordinates: [SCHOOL_COURTYARD_RING.map(([lon, lat]) => [lon, lat])],
        },
      },
    ],
  };
}

/**
 * Draws crisp miniature architectural accents on Canvas2D (both MapLibre hybrid overlay and offline Watercolor Canvas):
 * roof flagpole with gentle waving flag + golden clock crest on the pediment of Алексеевская СОШ.
 */
export function drawSchoolArchitecturalAccent(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  now: number,
  isDark: boolean,
  isSelected: boolean,
): void {
  const s = Math.max(0.7, Math.min(1.5, scale));
  const wave = Math.sin(now * 0.0045) * 1.4 * s;
  const poleH = 16 * s;

  ctx.save();
  // Subtle roof clock / crest medallion on the central pediment
  ctx.beginPath();
  ctx.arc(x, y - 4 * s, 4.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#fef3c7' : '#fffbeb';
  ctx.fill();
  ctx.strokeStyle = isSelected ? '#f59e0b' : '#b4533c';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  // Miniature clock hands
  ctx.beginPath();
  ctx.moveTo(x, y - 4 * s);
  ctx.lineTo(x, y - 6.4 * s);
  ctx.moveTo(x, y - 4 * s);
  ctx.lineTo(x + 2.2 * s, y - 4 * s);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1 * s;
  ctx.stroke();

  // Roof flagpole above the pediment
  const basePoleY = y - 8.5 * s;
  const topPoleY = basePoleY - poleH;
  ctx.beginPath();
  ctx.moveTo(x, basePoleY);
  ctx.lineTo(x, topPoleY);
  ctx.strokeStyle = isDark ? '#e2e8f0' : '#475569';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  // Waving 3-stripe miniature flag (white / blue / red)
  const fw = 10 * s;
  const fh = 6.6 * s;
  const stripeH = fh / 3;
  const stripes = ['#ffffff', '#2563eb', '#dc2626'] as const;
  for (let i = 0; i < 3; i++) {
    const sy = topPoleY + i * stripeH;
    ctx.beginPath();
    ctx.moveTo(x, sy);
    ctx.quadraticCurveTo(x + fw * 0.5, sy + wave, x + fw, sy + wave * 0.6);
    ctx.lineTo(x + fw, sy + stripeH + wave * 0.6);
    ctx.quadraticCurveTo(x + fw * 0.5, sy + stripeH + wave, x, sy + stripeH);
    ctx.closePath();
    ctx.fillStyle = stripes[i];
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x, topPoleY, fw, fh);

  ctx.restore();
}
