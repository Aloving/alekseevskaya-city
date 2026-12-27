import { Injectable, computed, signal } from '@angular/core';
import { AppFeatureFlags, environment } from '../../../environments/environment';

const STORAGE_KEY = 'alekseevskaya.featureFlags.v1';

type PartialFlags = Partial<Record<keyof AppFeatureFlags, boolean>>;

function parseBoolFlag(raw: string | null): boolean | undefined {
  if (raw === null) return undefined;
  const v = raw.trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'on' || v === 'yes') return true;
  if (v === '0' || v === 'false' || v === 'off' || v === 'no') return false;
  return undefined;
}

function readWindowOverrides(): PartialFlags {
  if (typeof window === 'undefined') return {};
  const out: PartialFlags = {};
  const globalFlags = (window as unknown as { __ALEX_FEATURES__?: PartialFlags }).__ALEX_FEATURES__;
  if (globalFlags && typeof globalFlags === 'object') {
    for (const key of ['devTools', 'seasonOverride', 'weatherOverride', 'dayWalkthrough', 'adminControls'] as const) {
      if (typeof globalFlags[key] === 'boolean') out[key] = globalFlags[key];
    }
  }
  // Allow query-param overrides in dev mode (or explicit ?ff_dayWalkthrough=1 for QA)
  if (!environment.production) {
    try {
      const params = new URLSearchParams(window.location.search);
      const qDev = parseBoolFlag(params.get('devTools') ?? params.get('ff_devTools'));
      const qSeason = parseBoolFlag(params.get('ff_season'));
      const qWeather = parseBoolFlag(params.get('ff_weather'));
      const qDay = parseBoolFlag(params.get('ff_dayWalkthrough'));
      const qAdmin = parseBoolFlag(params.get('ff_admin'));
      if (qDev !== undefined) out.devTools = qDev;
      if (qSeason !== undefined) out.seasonOverride = qSeason;
      if (qWeather !== undefined) out.weatherOverride = qWeather;
      if (qDay !== undefined) out.dayWalkthrough = qDay;
      if (qAdmin !== undefined) out.adminControls = qAdmin;
    } catch {
      // ignore invalid URL search
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PartialFlags;
        for (const key of ['dayWalkthrough'] as const) {
          if (out[key] === undefined && typeof parsed[key] === 'boolean') {
            out[key] = parsed[key];
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return out;
}

@Injectable({ providedIn: 'root' })
export class FeatureFlagsService {
  readonly isProduction = environment.production;

  private readonly runtimeOverrides = signal<PartialFlags>(readWindowOverrides());

  readonly flags = computed<AppFeatureFlags>(() => {
    const base = environment.features;
    const ov = this.runtimeOverrides();
    return {
      devTools: ov.devTools ?? base.devTools,
      seasonOverride: ov.seasonOverride ?? base.seasonOverride,
      weatherOverride: ov.weatherOverride ?? base.weatherOverride,
      dayWalkthrough: ov.dayWalkthrough ?? base.dayWalkthrough,
      adminControls: ov.adminControls ?? base.adminControls,
    };
  });

  readonly devToolsEnabled = computed(() => this.flags().devTools);
  readonly seasonOverrideEnabled = computed(() => this.flags().devTools && this.flags().seasonOverride);
  readonly weatherOverrideEnabled = computed(() => this.flags().devTools && this.flags().weatherOverride);
  readonly dayWalkthroughEnabled = computed(() => this.flags().dayWalkthrough);
  readonly adminControlsEnabled = computed(() => this.flags().adminControls);

  applyServerFlags(serverFlags?: PartialFlags | null): void {
    if (!serverFlags || typeof serverFlags !== 'object') return;
    this.runtimeOverrides.update((prev) => {
      const next: PartialFlags = { ...prev };
      for (const key of ['devTools', 'seasonOverride', 'weatherOverride', 'dayWalkthrough', 'adminControls'] as const) {
        if (prev[key] === undefined && typeof serverFlags[key] === 'boolean') {
          next[key] = serverFlags[key];
        }
      }
      return next;
    });
  }

  setFlag(key: keyof AppFeatureFlags, value: boolean): void {
    if (this.isProduction) return;
    this.runtimeOverrides.update((prev) => ({ ...prev, [key]: value }));
    if (typeof window !== 'undefined') {
      try {
        const current = this.runtimeOverrides();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ dayWalkthrough: current.dayWalkthrough }));
      } catch {
        // ignore storage errors
      }
    }
  }
}
