/** Timing Hop: stationary TX, moving target, one fixed-length jump per press. */
export const HOP_RULES = 'block-hop-1';
export const HOP_STEP_MS = 8;
export const HOP_SIZE = 20;
export const HOP_GROUND_Y = 236;
export const FLIGHT_MS = 560;
export const HOP_REACH = 200;
export const CLEAN_RANGE = 12;

export interface HopPlatform { index: number; x: number; width: number; top: number; confirmed: boolean }
export interface HopEvent { atMs: number; action: 'jump' }
export interface HopState {
  rulesVersion: typeof HOP_RULES;
  elapsedMs: number;
  x: number;
  y: number;
  status: 'playing' | 'game-over';
  motion: 'waiting' | 'flying' | 'falling';
  grounded: boolean;
  blocks: number;
  confirmations: number;
  jumps: number;
  cleanStreak: number;
  lastClean: boolean;
  landedAt: number;
  targetBornAt: number;
  launchAt: number;
  launchX: number;
  fallVelocity: number;
  platforms: HopPlatform[];
  target: HopPlatform;
  events: HopEvent[];
}

export function targetWidth(blocks: number): number { return Math.max(76, 112 - Math.floor(blocks / 3) * 2); }
export function targetPeriod(blocks: number): number { return Math.max(1_400, 2_600 - blocks * 40); }

/** The target is frozen from takeoff until landing/failure. */
export function movingTarget(state: HopState, atMs = state.elapsedMs): HopPlatform {
  if (state.motion !== 'waiting') return state.target;
  const current = state.platforms.at(-1)!;
  const halfWidth = state.target.width / 2;
  const nearest = Math.max(112, current.x + current.width - state.x + halfWidth + 24);
  const farthest = Math.max(300, nearest + 100);
  const age = atMs - state.targetBornAt;
  const phase = (1 + Math.cos(2 * Math.PI * age / targetPeriod(state.blocks))) / 2;
  return { ...state.target, x: state.x + nearest + (farthest - nearest) * phase - halfWidth };
}

export function landingOffset(state: HopState, target = movingTarget(state)): number {
  return state.x + HOP_REACH - (target.x + target.width / 2);
}

export function createHop(): HopState {
  const state: HopState = {
    rulesVersion: HOP_RULES, elapsedMs: 0, x: 80, y: HOP_GROUND_Y - HOP_SIZE,
    status: 'playing', motion: 'waiting', grounded: true, blocks: 0, confirmations: 0, jumps: 0,
    cleanStreak: 0, lastClean: false, landedAt: -1_000, targetBornAt: 0, launchAt: -1_000,
    launchX: 80, fallVelocity: 0,
    platforms: [{ index: 0, x: -100, width: 228, top: HOP_GROUND_Y, confirmed: false }],
    target: { index: 1, x: 0, width: targetWidth(0), top: HOP_GROUND_Y, confirmed: false }, events: [],
  };
  state.target = movingTarget(state);
  return state;
}

function step(state: HopState): void {
  state.elapsedMs += HOP_STEP_MS;
  if (state.motion === 'waiting') { state.target = movingTarget(state); return; }
  if (state.motion === 'flying') {
    const progress = Math.min(1, (state.elapsedMs - state.launchAt) / FLIGHT_MS);
    state.x = state.launchX + HOP_REACH * progress;
    state.y = HOP_GROUND_Y - HOP_SIZE - 4 * 84 * progress * (1 - progress);
    if (progress < 1) return;
    const offset = state.x - (state.target.x + state.target.width / 2);
    // Four units of real overlap are needed; touching a side is not a landing.
    const landed = Math.abs(offset) <= (state.target.width + HOP_SIZE) / 2 - 4;
    if (!landed) { state.motion = 'falling'; state.fallVelocity = 600; return; }
    state.grounded = true; state.motion = 'waiting'; state.blocks++; state.landedAt = state.elapsedMs;
    state.lastClean = Math.abs(offset) <= CLEAN_RANGE;
    state.cleanStreak = state.lastClean ? state.cleanStreak + 1 : 0;
    if (state.target.confirmed) state.confirmations++;
    state.platforms = [...state.platforms.filter(platform => platform.x + platform.width > state.x - 400), state.target];
    const index = state.target.index + 1;
    state.target = { index, x: 0, width: targetWidth(state.blocks), top: HOP_GROUND_Y, confirmed: index % 3 === 2 };
    state.targetBornAt = state.elapsedMs;
    state.target = movingTarget(state);
    return;
  }
  state.fallVelocity += 2_000 * HOP_STEP_MS / 1_000;
  state.y += state.fallVelocity * HOP_STEP_MS / 1_000;
  if (state.y > 350) state.status = 'game-over';
}

export function advanceHop(state: HopState, atMs: number): HopState {
  if (!Number.isSafeInteger(atMs) || atMs < state.elapsedMs) throw new Error('Invalid hop time');
  if (state.status !== 'playing' || atMs - state.elapsedMs < HOP_STEP_MS) return state;
  const next = { ...state };
  // A waiting state is analytic; no simulation work accumulates during a long wait.
  if (next.motion === 'waiting') {
    next.elapsedMs += Math.floor((atMs - next.elapsedMs) / HOP_STEP_MS) * HOP_STEP_MS;
    next.target = movingTarget(next); return next;
  }
  while (next.elapsedMs + HOP_STEP_MS <= atMs && next.status === 'playing') {
    step(next);
    if (next.grounded) {
      next.elapsedMs += Math.floor((atMs - next.elapsedMs) / HOP_STEP_MS) * HOP_STEP_MS;
      next.target = movingTarget(next); break;
    }
  }
  return next;
}

export function jumpHop(state: HopState, atMs: number): HopState {
  const next = advanceHop(state, atMs);
  if (next.status !== 'playing' || next.motion !== 'waiting') return next;
  return { ...next, target: movingTarget(next), motion: 'flying', grounded: false, launchAt: next.elapsedMs, launchX: next.x, jumps: next.jumps + 1, events: [...next.events, { atMs: next.elapsedMs, action: 'jump' }] };
}

export function replayHop(events: readonly HopEvent[], endAtMs: number): HopState {
  if (!Number.isSafeInteger(endAtMs) || endAtMs < 0) throw new Error('Invalid replay end');
  let state = createHop(), previous = -1;
  for (const event of events) {
    if (event.action !== 'jump' || !Number.isSafeInteger(event.atMs) || event.atMs < 0 || event.atMs % HOP_STEP_MS || event.atMs <= previous || event.atMs > endAtMs) throw new Error('Invalid hop event');
    const jumped = jumpHop(state, event.atMs);
    if (jumped.jumps !== state.jumps + 1) throw new Error('Jump unavailable');
    state = jumped; previous = event.atMs;
  }
  return advanceHop(state, endAtMs);
}
