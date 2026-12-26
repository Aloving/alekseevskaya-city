import { GlobusThemePalette } from '@lemon/globus-contracts';
import { WatercolorVillagePalette, getWatercolorVillagePalette } from '@lemon/globus-core';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonPhase = 'early' | 'mid' | 'late';

export interface SeasonOption {
  readonly id: SeasonId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly accentColor: string;
  readonly subtitle: string;
}

export interface SeasonPhaseOption {
  readonly id: SeasonPhase;
  readonly label: string;
}

export const SEASON_OPTIONS: readonly SeasonOption[] = [
  { id: 'spring', label: 'Весна', shortLabel: 'Весна', icon: '🌸', accentColor: '#22c55e', subtitle: 'Половодье, рассада и посевная' },
  { id: 'summer', label: 'Лето', shortLabel: 'Лето', icon: '☀️', accentColor: '#f59e0b', subtitle: 'Пляжи Бузулука, травы и сенокос' },
  { id: 'autumn', label: 'Осень', shortLabel: 'Осень', icon: '🍂', accentColor: '#ea580c', subtitle: 'Грибы, золотой бор и урожай' },
  { id: 'winter', label: 'Зима', shortLabel: 'Зима', icon: '❄️', accentColor: '#0ea5e9', subtitle: 'Снег, ёлка, Дед Мороз и зимняя рыбалка' },
];

export const SEASON_PHASE_OPTIONS: readonly SeasonPhaseOption[] = [
  { id: 'early', label: 'Начало' },
  { id: 'mid', label: 'Середина' },
  { id: 'late', label: 'Конец' },
];

export function detectCurrentSeason(date = new Date()): { season: SeasonId; phase: SeasonPhase } {
  const m = date.getMonth(); // 0..11
  if (m === 2) return { season: 'spring', phase: 'early' };
  if (m === 3) return { season: 'spring', phase: 'mid' };
  if (m === 4) return { season: 'spring', phase: 'late' };
  if (m === 5) return { season: 'summer', phase: 'early' };
  if (m === 6) return { season: 'summer', phase: 'mid' };
  if (m === 7) return { season: 'summer', phase: 'late' };
  if (m === 8) return { season: 'autumn', phase: 'early' };
  if (m === 9) return { season: 'autumn', phase: 'mid' };
  if (m === 10) return { season: 'autumn', phase: 'late' };
  if (m === 11) return { season: 'winter', phase: 'early' };
  if (m === 0) return { season: 'winter', phase: 'mid' };
  return { season: 'winter', phase: 'late' };
}

export function getSeasonLabel(season: SeasonId, phase: SeasonPhase): string {
  const s = SEASON_OPTIONS.find((o) => o.id === season);
  const p = SEASON_PHASE_OPTIONS.find((o) => o.id === phase);
  return `${s?.icon ?? ''} ${p?.label ?? ''} ${season === 'spring' ? 'весны' : season === 'summer' ? 'лета' : season === 'autumn' ? 'осени' : 'зимы'}`;
}

export interface SeasonalMapVisuals {
  readonly palette: WatercolorVillagePalette;
  readonly isSnowy: boolean;
  readonly iceSheenAlpha: number;
  readonly riverWidthScale: number;
  readonly fallingLeaves: boolean;
  readonly springBlossoms: boolean;
}

/** Builds a season-aware Snap Map × Watercolor palette without bloating @lemon/globus-core. */
export function getSeasonalMapVisuals(
  theme: GlobusThemePalette,
  season: SeasonId,
  weatherSnowy: boolean,
  weatherIceAlpha: number,
): SeasonalMapVisuals {
  const isSnowy = season === 'winter' || weatherSnowy;
  const base = getWatercolorVillagePalette(theme, isSnowy);

  if (season === 'winter') {
    return {
      palette: base,
      isSnowy: true,
      iceSheenAlpha: Math.max(0.52, weatherIceAlpha),
      riverWidthScale: 0.96,
      fallingLeaves: false,
      springBlossoms: false,
    };
  }

  if (base.isDark) {
    if (season === 'autumn') {
      return {
        palette: {
          ...base,
          meadowStops: ['#2a231c', '#221c17', '#1a1612'],
          steppeWash: 'rgba(217, 134, 62, 0.18)',
          villageLand: '#2e2923',
          forestLeafBase: '#6b4226',
          forestPineBase: '#1d4436',
          parkFill: 'rgba(180, 114, 48, 0.3)',
        },
        isSnowy: false,
        iceSheenAlpha: weatherIceAlpha,
        riverWidthScale: 1.0,
        fallingLeaves: true,
        springBlossoms: false,
      };
    }
    if (season === 'spring') {
      return {
        palette: {
          ...base,
          meadowStops: ['#183029', '#142924', '#10211d'],
          forestLeafBase: '#276646',
          waterShallow: '#1f6894',
        },
        isSnowy: false,
        iceSheenAlpha: weatherIceAlpha,
        riverWidthScale: 1.18,
        fallingLeaves: false,
        springBlossoms: true,
      };
    }
    return {
      palette: base,
      isSnowy: weatherSnowy,
      iceSheenAlpha: weatherIceAlpha,
      riverWidthScale: 1.0,
      fallingLeaves: false,
      springBlossoms: false,
    };
  }

  if (season === 'spring') {
    return {
      palette: {
        ...base,
        meadowStops: ['#ddf4cc', '#cfedc2', '#e4f0c5'],
        steppeWash: 'rgba(186, 230, 146, 0.42)',
        villageLand: '#f8f6ec',
        forestPineBase: '#64a87d',
        forestLeafBase: '#8cd48e',
        waterSandRim: '#e7d9b0',
        waterShallow: '#68c8f0',
        waterDeep: '#3ea4dc',
        parkFill: '#bdebb8',
      },
      isSnowy: false,
      iceSheenAlpha: weatherIceAlpha,
      riverWidthScale: 1.18,
      fallingLeaves: false,
      springBlossoms: true,
    };
  }

  if (season === 'autumn') {
    return {
      palette: {
        ...base,
        meadowStops: ['#eadcb4', '#e3ce9c', '#dfb888'],
        steppeWash: 'rgba(234, 152, 74, 0.42)',
        villageLand: '#f7efe0',
        villageBorder: 'rgba(180, 116, 62, 0.44)',
        forestPineBase: '#5d8f6e',
        forestLeafBase: '#d69049',
        forestGlow: 'rgba(254, 215, 136, 0.38)',
        waterSandRim: '#e6c999',
        waterShallow: '#79bcd6',
        waterDeep: '#5097ba',
        parkFill: '#e4be7a',
        parkAccent: '#cf9246',
        pitchGrass: '#9db86b',
      },
      isSnowy: false,
      iceSheenAlpha: weatherIceAlpha,
      riverWidthScale: 1.0,
      fallingLeaves: true,
      springBlossoms: false,
    };
  }

  // Summer: vibrant warm watercolor
  return {
    palette: base,
    isSnowy: weatherSnowy,
    iceSheenAlpha: weatherIceAlpha,
    riverWidthScale: 1.0,
    fallingLeaves: false,
    springBlossoms: false,
  };
}
