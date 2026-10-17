export const RULES_VERSION = 'stages-1';
// RULES_VERSION above is frozen for the archived single-block stage engine.
export const CURRENT_RULES_VERSION = 'panic-1';
export const POOL_SLOTS = 6;
export const OVERFLOW_MS = 6_000;
export const SEAL_RECOVERY_MS = 4_000;
export const RIVALS_RULES_VERSION = 'rivals-1';
export const LEGACY_RULES_VERSION = 'mvp-1';
export const SUPPORTED_RULES = [LEGACY_RULES_VERSION, RIVALS_RULES_VERSION, RULES_VERSION] as const;
export const STAGE_MS = 60_000;
export const STAGE_TX_COUNT = 35;
// Published, fixed game events. Neither the opponent nor arrivals use live randomness.
export const RIVAL_SEAL_TIMES = [18_000, 36_000, 54_000, 72_000] as const;
export const BLOCK_CAPACITY = 1_000;
export const ROUND_MS = 30_000;
export const ROUND_COUNT = 3;
export const GAME_MS = ROUND_MS * ROUND_COUNT;
export const ARRIVAL_MS = 2_000;
export const INITIAL_TX_COUNT = 6;
export const TX_COUNT = 50;
export const SIZES = [100, 150, 200, 250, 300, 400] as const;
export const SIZE_WEIGHTS = [12, 18, 25, 20, 15, 10] as const;
export const RATES = [1, 3, 5, 10, 20, 40, 60] as const;
export const RATE_WEIGHTS = [5, 12, 20, 28, 20, 10, 5] as const;
