/** A local, unranked arcade experiment. All physics coordinates are world units. */
export const RUNNER_RULES = 'block-run-1';
export const STEP_MS = 8;
export const RUNNER_SIZE = 20;
export const GROUND_Y = 236;
export const COYOTE_MS = 88;
export const BUFFER_MS = 120;
export const JUMP_VELOCITY = -620;
export const GRAVITY = 2_000;

export interface RunPlatform { index: number; x: number; width: number; top: number; confirmed: boolean }
export interface JumpEvent { atMs: number; action: 'jump' }
export interface RunnerState {
  rulesVersion: typeof RUNNER_RULES;
  elapsedMs: number;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  lastGroundedAt: number;
  bufferUntil: number;
  lastJumpAt: number;
  status: 'playing' | 'game-over';
  landedIndex: number;
  blocks: number;
  confirmations: number;
  jumps: number;
  platforms: RunPlatform[];
  events: JumpEvent[];
}
export interface RunnerPhysics {
  speed: (state: RunnerState) => number;
  jumpVelocity: number;
  gravity: number;
  nextPlatform?: (previous: RunPlatform) => RunPlatform;
}

const widths = [156, 184, 140, 168, 148, 192, 156, 172] as const;
const gaps = [44, 52, 64, 48, 72, 56, 66, 50] as const;

export function nextPlatform(previous: RunPlatform): RunPlatform {
  const index = previous.index + 1;
  return { index, x: previous.x + previous.width + gaps[(index - 1) % gaps.length], width: widths[(index - 1) % widths.length], top: GROUND_Y, confirmed: index % 3 === 2 };
}

export function createRunner(): RunnerState {
  const platforms: RunPlatform[] = [{ index: 0, x: -100, width: 440, top: GROUND_Y, confirmed: false }];
  while (platforms.length < 10) platforms.push(nextPlatform(platforms.at(-1)!));
  return { rulesVersion: RUNNER_RULES, elapsedMs: 0, x: 80, y: GROUND_Y - RUNNER_SIZE, vy: 0, grounded: true, lastGroundedAt: 0, bufferUntil: -1, lastJumpAt: -1_000, status: 'playing', landedIndex: 0, blocks: 0, confirmations: 0, jumps: 0, platforms, events: [] };
}

export function runningSpeed(state: RunnerState): number { return 180 + Math.min(70, state.landedIndex * 2); }
const classicPhysics: RunnerPhysics = { speed: runningSpeed, jumpVelocity: JUMP_VELOCITY, gravity: GRAVITY };

function launch(state: RunnerState, profile: RunnerPhysics): void {
  state.vy = profile.jumpVelocity;
  state.grounded = false;
  state.lastGroundedAt = -1_000;
  state.lastJumpAt = state.elapsedMs;
  state.bufferUntil = -1;
  state.jumps++;
}

function step(state: RunnerState, profile: RunnerPhysics): void {
  state.elapsedMs += STEP_MS;
  if (state.bufferUntil >= state.elapsedMs && state.grounded) launch(state, profile);
  const previousBottom = state.y + RUNNER_SIZE;
  state.x += profile.speed(state) * STEP_MS / 1_000;
  const supporting = state.platforms.find(platform => state.x + RUNNER_SIZE / 2 > platform.x && state.x - RUNNER_SIZE / 2 < platform.x + platform.width);
  if (state.grounded && supporting) {
    state.lastGroundedAt = state.elapsedMs;
  } else {
    state.grounded = false;
    state.vy += profile.gravity * STEP_MS / 1_000;
    state.y += state.vy * STEP_MS / 1_000;
    if (state.vy >= 0 && supporting && previousBottom <= supporting.top && state.y + RUNNER_SIZE >= supporting.top) {
      state.y = supporting.top - RUNNER_SIZE;
      state.vy = 0;
      state.grounded = true;
      state.lastGroundedAt = state.elapsedMs;
      if (supporting.index > state.landedIndex) {
        state.blocks += supporting.index - state.landedIndex;
        state.landedIndex = supporting.index;
        if (supporting.confirmed) state.confirmations++;
      }
    }
  }
  if (state.y > 350) state.status = 'game-over';
  // Keep only the visible vicinity. A long run does not retain every old block.
  state.platforms = state.platforms.filter(platform => platform.x + platform.width > state.x - 400);
  while (state.platforms.at(-1)!.x < state.x + 2_000) state.platforms.push((profile.nextPlatform ?? nextPlatform)(state.platforms.at(-1)!));
}

/** Never depends on paint frequency. Fractional steps are carried by absolute time. */
export function advanceRunner(state: RunnerState, atMs: number, profile: RunnerPhysics = classicPhysics): RunnerState {
  if (!Number.isSafeInteger(atMs) || atMs < state.elapsedMs) throw new Error('Invalid runner time');
  if (state.status !== 'playing' || atMs - state.elapsedMs < STEP_MS) return state;
  const next = { ...state, platforms: [...state.platforms] };
  while (next.elapsedMs + STEP_MS <= atMs && next.status === 'playing') step(next, profile);
  return next;
}

/** The caller filters held keys and multitouch; identical timestamps are ignored. */
export function jumpRunner(state: RunnerState, atMs: number, profile: RunnerPhysics = classicPhysics): RunnerState {
  const advanced = advanceRunner(state, atMs, profile);
  if (advanced.status !== 'playing') return advanced;
  if (advanced.events.at(-1)?.atMs === advanced.elapsedMs) return advanced;
  const next = { ...advanced, events: [...advanced.events, { atMs: advanced.elapsedMs, action: 'jump' as const }] };
  if (next.grounded || next.elapsedMs - next.lastGroundedAt <= COYOTE_MS) launch(next, profile);
  else next.bufferUntil = next.elapsedMs + BUFFER_MS;
  return next;
}

export function replayRunner(events: readonly JumpEvent[], endAtMs: number): RunnerState {
  if (!Number.isSafeInteger(endAtMs) || endAtMs < 0) throw new Error('Invalid replay end');
  let state = createRunner(), previous = -1;
  for (const event of events) {
    if (event.action !== 'jump' || !Number.isSafeInteger(event.atMs) || event.atMs < 0 || event.atMs % STEP_MS || event.atMs <= previous || event.atMs > endAtMs || state.status !== 'playing') throw new Error('Invalid jump event');
    state = jumpRunner(state, event.atMs);
    if (state.events.at(-1)?.atMs !== event.atMs) throw new Error('Jump after game over');
    previous = event.atMs;
  }
  return advanceRunner(state, endAtMs);
}
