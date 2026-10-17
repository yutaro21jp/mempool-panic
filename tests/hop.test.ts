import { describe, expect, it } from 'vitest';
import { advanceHop, CLEAN_RANGE, createHop, FLIGHT_MS, HOP_GROUND_Y, HOP_REACH, HOP_SIZE, HOP_STEP_MS, jumpHop, landingOffset, movingTarget, replayHop, targetPeriod, targetWidth, type HopState } from '../src/core/hop';

function aim(state: HopState, offset = 0): HopState {
  const until = state.elapsedMs + targetPeriod(state.blocks);
  while (state.elapsedMs <= until) {
    if (Math.abs(landingOffset(state) - offset) < 3.5) return state;
    state = advanceHop(state, state.elapsedMs + HOP_STEP_MS);
  }
  throw new Error('No reachable landing window');
}
function land(state: HopState): HopState { return advanceHop(jumpHop(state, state.elapsedMs), state.elapsedMs + FLIGHT_MS); }

describe('Timing Hop', () => {
  it('waits indefinitely, follows the same motion on retries, and keeps a real gap between blocks', () => {
    expect(createHop()).toEqual(createHop());
    const state = advanceHop(createHop(), 24 * 60 * 60 * 1000);
    expect(state.status).toBe('playing'); expect(state.x).toBe(80); expect(state.jumps).toBe(0); expect(state.blocks).toBe(0);
    const current = state.platforms.at(-1)!;
    for (let at = state.elapsedMs; at < state.elapsedMs + targetPeriod(0); at += HOP_STEP_MS) {
      expect(movingTarget(state, at).x - current.x - current.width).toBeGreaterThanOrEqual(24 - .000001);
    }
  });
  it('fails short if tapped immediately while the first target is visibly far away', () => {
    const jump = jumpHop(createHop(), 0), frozen = jump.target;
    expect(advanceHop(jump, 320).target).toEqual(frozen);
    const state = advanceHop(jump, 3000);
    expect(state.status).toBe('game-over'); expect(state.blocks).toBe(0); expect(state.x).toBe(80 + HOP_REACH);
    expect(state.y).toBeGreaterThan(350); expect(state.jumps).toBe(1);
  });
  it('can also overshoot a target tapped too late in its approach', () => {
    const state = advanceHop(createHop(), targetPeriod(0) / 2);
    expect(landingOffset(state)).toBeGreaterThan((state.target.width + HOP_SIZE) / 2 - 4);
    expect(advanceHop(jumpHop(state, state.elapsedMs), state.elapsedMs + 3000).status).toBe('game-over');
  });
  it('lands, scores one block, and makes the next target available immediately', () => {
    const state = land(aim(createHop()));
    expect(state.status).toBe('playing'); expect(state.motion).toBe('waiting'); expect(state.blocks).toBe(1);
    expect(state.grounded).toBe(true); expect(state.y).toBe(HOP_GROUND_Y - HOP_SIZE);
    expect(state.lastClean).toBe(true); expect(state.cleanStreak).toBe(1); expect(state.target.index).toBe(2);
    expect(state.target.confirmed).toBe(true);
    expect(jumpHop(state, state.elapsedMs).jumps).toBe(2);
  });
  it('keeps clean streaks separate from score and resets the streak on an ordinary landing', () => {
    let state = land(aim(createHop())); state = land(aim(state));
    expect(state.blocks).toBe(2); expect(state.cleanStreak).toBe(2); expect(state.confirmations).toBe(1);
    state = land(aim(state, CLEAN_RANGE + 10));
    expect(state.status).toBe('playing'); expect(state.blocks).toBe(3); expect(state.cleanStreak).toBe(0); expect(state.lastClean).toBe(false);
  });
  it('requires real foot overlap at the exact edge boundary', () => {
    const takeoff = aim(createHop());
    const jump = jumpHop(takeoff, takeoff.elapsedMs);
    const maxOffset = (jump.target.width + HOP_SIZE) / 2 - 4;
    const landingX = jump.launchX + HOP_REACH;
    const atEdge = { ...jump, target: { ...jump.target, x: landingX - maxOffset - jump.target.width / 2 } };
    expect(advanceHop(atEdge, atEdge.launchAt + FLIGHT_MS).motion).toBe('waiting');
    const missed = { ...jump, target: { ...atEdge.target, x: atEdge.target.x - .01 } };
    expect(advanceHop(missed, missed.launchAt + FLIGHT_MS).motion).toBe('falling');
  });
  it('ignores input during flight and cannot accumulate queued jumps', () => {
    const takeoff = aim(createHop()); let state = jumpHop(takeoff, takeoff.elapsedMs);
    for (let at = state.elapsedMs + 8; at < takeoff.elapsedMs + FLIGHT_MS; at += 8) state = jumpHop(state, at);
    expect(state.jumps).toBe(1); expect(state.events).toHaveLength(1);
    state = advanceHop(state, takeoff.elapsedMs + FLIGHT_MS + 2000);
    expect(state.motion).toBe('waiting'); expect(state.blocks).toBe(1); expect(state.jumps).toBe(1);
  });
  it('has identical collisions and scores across rendering frequencies and replay', () => {
    const takeoff = aim(createHop()), jump = jumpHop(takeoff, takeoff.elapsedMs), end = takeoff.elapsedMs + 1400;
    const once = advanceHop(jump, end);
    let many = jump;
    for (let at = jump.elapsedMs + 17; at < end; at += 17) many = advanceHop(many, at);
    many = advanceHop(many, end);
    expect(many).toEqual(once); expect(replayHop(once.events, end)).toEqual(once);
  });
  it('supports 400 successive clean landings, capped difficulty and bounded world history', () => {
    let state = createHop();
    for (let block = 0; block < 400; block++) {
      const previous = state;
      state = land(aim(state));
      expect(state.status).toBe('playing'); expect(state.blocks).toBe(block + 1);
      expect(state.platforms.length).toBeLessThanOrEqual(4);
      expect(state.platforms.length).toBeGreaterThanOrEqual(2);
      expect(previous.events.length).toBe(block);
    }
    expect(state.cleanStreak).toBe(400); expect(targetWidth(state.blocks)).toBe(76); expect(targetPeriod(state.blocks)).toBe(1400);
    expect(replayHop(state.events, state.elapsedMs)).toEqual(state);
  });
  it('rejects invalid times and unavailable replay actions', () => {
    expect(() => advanceHop(createHop(), -1)).toThrow();
    expect(() => replayHop([{ atMs: 1, action: 'jump' }], 100)).toThrow();
    expect(() => replayHop([{ atMs: 0, action: 'jump' }, { atMs: 8, action: 'jump' }], 100)).toThrow();
    expect(() => replayHop([{ atMs: 0, action: 'jump' }, { atMs: 4000, action: 'jump' }], 5000)).toThrow();
    expect(() => replayHop([], Number.NaN)).toThrow();
  });
});
