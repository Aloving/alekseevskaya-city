import type { AppEnvironment } from './environment.types';
export type { AppEnvironment, AppFeatureFlags } from './environment.types';

export const environment: AppEnvironment = {
  production: true,
  features: {
    devTools: false,
    seasonOverride: false,
    weatherOverride: false,
    dayWalkthrough: false,
    adminControls: false,
  },
};
