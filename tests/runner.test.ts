import { describe, expect, it } from 'vitest';
import { advanceRunner, BUFFER_MS, COYOTE_MS, createRunner, GRAVITY, GROUND_Y, jumpRunner, JUMP_VELOCITY, nextPlatform, replayRunner, RUNNER_SIZE, runningSpeed, STEP_MS, type RunnerState } from '../src/core/runner';

/** Fixed, human-readable strategy: jump when the runner reaches a platform edge. */
function traverse(blocks: number): RunnerState {
  let state = createRunner();
  while (state.status === 'playing' && state.blocks < blocks && state.elapsedMs < 600_000) {
    const platform = state.platforms.find(p => p.index === state.landedIndex)!;
    if (state.grounded && platform.x + platform.width - state.x < 18) state = jumpRunner(state, state.elapsedMs);
    state = advanceRunner(state, state.elapsedMs + STEP_MS);
  }
  return state;
}

describe('one-button block runner', () => {
  it('has the same authored course on every retry, and every gap is reachable at the slowest speed', () => {
    expect(createRunner()).toEqual(createRunner());
    let platform = createRunner().platforms[0];
    const minimumJumpRange = 180 * (-2 * JUMP_VELOCITY / GRAVITY);
    for (let i = 0; i < 1000; i++) {
      const next = nextPlatform(platform), gap = next.x - platform.x - platform.width;
      expect(gap).toBeGreaterThan(0); expect(gap).toBeLessThan(minimumJumpRange - RUNNER_SIZE);
      expect(next.width).toBeGreaterThan(minimumJumpRange);
      expect(next.confirmed).toBe(next.index % 3 === 2); platform = next;
    }
  });
  it('ends an idle run at the first gap without fabricated points', () => {
    const state = advanceRunner(createRunner(), 10_000);
    expect(state.status).toBe('game-over'); expect(state.blocks).toBe(0); expect(state.jumps).toBe(0);
    expect(state.elapsedMs).toBeLessThan(3000);
    expect(advanceRunner(state, 20_000)).toBe(state);
  });
  it('lands on the next block and counts it once, without satoshi multipliers', () => {
    const state = traverse(1);
    expect(state.status).toBe('playing'); expect(state.blocks).toBe(1); expect(state.landedIndex).toBe(1);
    expect(state.jumps).toBe(1); expect(state.y).toBe(GROUND_Y - RUNNER_SIZE);
    expect(advanceRunner(state, state.elapsedMs + 200).blocks).toBe(1);
  });
  it('can cross 300 consecutive blocks at capped speed without accumulating the whole course', () => {
    const state = traverse(300);
    expect(state.status).toBe('playing'); expect(state.blocks).toBe(300); expect(state.confirmations).toBe(100);
    expect(runningSpeed(state)).toBe(250); expect(state.platforms.length).toBeLessThan(18);
    expect(replayRunner(state.events, state.elapsedMs)).toEqual(state);
  });
  it('has the same physics and collision result regardless of render frequency', () => {
    const first = jumpRunner(createRunner(), 1392);
    const once = advanceRunner(first, 1952);
    let many = first;
    for (let at = first.elapsedMs + 17; at < 1952; at += 17) many = advanceRunner(many, at);
    many = advanceRunner(many, 1952);
    expect(many).toEqual(once);
  });
  it('accepts a slightly late jump, and rejects one after the coyote window', () => {
    let edge = createRunner();
    while (edge.grounded) edge = advanceRunner(edge, edge.elapsedMs + STEP_MS);
    const within = jumpRunner(edge, edge.lastGroundedAt + COYOTE_MS);
    expect(within.jumps).toBe(1); expect(within.vy).toBe(JUMP_VELOCITY);
    const late = jumpRunner(edge, edge.lastGroundedAt + COYOTE_MS + STEP_MS);
    expect(late.jumps).toBe(0); expect(late.vy).toBeGreaterThan(0);
  });
  it('buffers an airborne press just before landing, without generating repeated auto-jumps', () => {
    let state = jumpRunner(createRunner(), 1392);
    while (!(state.vy > 0 && state.y + RUNNER_SIZE > GROUND_Y - 30)) state = advanceRunner(state, state.elapsedMs + STEP_MS);
    const jumps = state.jumps;
    state = jumpRunner(state, state.elapsedMs);
    expect(state.bufferUntil).toBe(state.elapsedMs + BUFFER_MS);
    state = advanceRunner(state, state.elapsedMs + 128);
    expect(state.jumps).toBe(jumps + 1);
    const unbuffered = jumpRunner(createRunner(), 1392);
    expect(advanceRunner(unbuffered, 2000).jumps).toBe(1);
  });
  it('ignores identical event times and rejects invalid, backwards or post-death replay input', () => {
    const first = jumpRunner(createRunner(), 0);
    expect(jumpRunner(first, 0)).toBe(first);
    expect(() => advanceRunner(first, -1)).toThrow();
    expect(() => advanceRunner(first, Number.NaN)).toThrow();
    expect(() => replayRunner([{ atMs: 1, action: 'jump' }], 20)).toThrow();
    expect(() => replayRunner([{ atMs: 16, action: 'jump' }, { atMs: 8, action: 'jump' }], 20)).toThrow();
    expect(() => replayRunner([{ atMs: 5000, action: 'jump' }], 6000)).toThrow();
  });
});
