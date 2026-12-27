export interface AppFeatureFlags {
  /** Master gate for the collapsible Dev tools control in the header (false in public builds). */
  readonly devTools: boolean;
  /** Allows manually overriding the current season and season phase (dev only). */
  readonly seasonOverride: boolean;
  /** Allows manually overriding live weather with test presets (dev only). */
  readonly weatherOverride: boolean;
  /** Enables the "Ход дня" animated 24h playback button in the Daily Timeline. */
  readonly dayWalkthrough: boolean;
  /** Shows the Admin login/controls button in the main header (false in public builds). */
  readonly adminControls: boolean;
}

export interface AppEnvironment {
  readonly production: boolean;
  readonly features: AppFeatureFlags;
}
