import type { AppEnvironment } from './environment.types';
export type { AppEnvironment, AppFeatureFlags } from './environment.types';

export const environment: AppEnvironment = {
  production: false,
  features: {
    devTools: true,
    seasonOverride: true,
    weatherOverride: true,
    dayWalkthrough: false,
    adminControls: true,
  },
};
