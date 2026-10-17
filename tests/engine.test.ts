import { describe, expect, it } from 'vitest';
import { BLOCK_CAPACITY, GAME_MS, LEGACY_RULES_VERSION, RIVALS_RULES_VERSION as RULES_VERSION } from '../src/core/config';
import { advanceTime, applySelection, availableTransactions, createGame, gameFinished, replayRun, score, selectedTransactions, toggleTransaction, type GameState } from '../src/core/engine';
import { mulberry32 } from '../src/core/rng';
import { bestBlock, totalFees, totalSize, transactionFee } from '../src/core/scoring';
import { dailyChallenge, generateTransactions, type Transaction } from '../src/core/transactions';

const tx = (id: string, sizeVb: number, feeRateSatPerVb = 20, arrivalMs = 0): Transaction => ({ id, sizeVb, feeRateSatPerVb, arrivalMs });
const fixture = (transactions: Transaction[]) => createGame('fixture', LEGACY_RULES_VERSION, transactions);
const pick = (state: GameState, id: string, atMs = state.elapsedMs) => toggleTransaction(state, id, atMs).state;

describe('deterministic transaction stream', () => {
  it('has exactly six initial and 44 arrivals at 2, 4, …, 88 seconds', () => {
    const transactions = generateTransactions('daily:2026-10-16', RULES_VERSION);
    expect(transactions).toHaveLength(50);
    expect(transactions.slice(0, 6).map(item => item.arrivalMs)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(transactions.slice(6).map(item => item.arrivalMs)).toEqual(Array.from({ length: 44 }, (_, i) => (i + 1) * 2000));
    expect(new Set(transactions.map(item => item.id)).size).toBe(50);
  });
  it('reproduces every field for a seed and rules version', () => {
    expect(generateTransactions('same', RULES_VERSION)).toEqual(generateTransactions('same', RULES_VERSION));
    expect(generateTransactions('same', RULES_VERSION)).not.toEqual(generateTransactions('other', RULES_VERSION));
    expect(generateTransactions('same', LEGACY_RULES_VERSION)).not.toEqual(generateTransactions('same', RULES_VERSION));
  });
  it('keeps generation within the specified integer distributions', () => {
    for (let n = 0; n < 100; n++) for (const item of generateTransactions(String(n), RULES_VERSION)) {
      expect([100, 150, 200, 250, 300, 400]).toContain(item.sizeVb);
      expect([1, 3, 5, 10, 20, 40, 60]).toContain(item.feeRateSatPerVb);
      expect(Number.isSafeInteger(transactionFee(item))).toBe(true);
    }
  });
  it('changes the challenge at UTC midnight, regardless of the local timezone', () => {
    expect(dailyChallenge(new Date('2026-10-16T06:59:59+07:00')).date).toBe('2026-10-15');
    expect(dailyChallenge(new Date('2026-10-16T07:00:00+07:00')).date).toBe('2026-10-16');
  });
});

describe('fees and capacity', () => {
  it('computes 200 vB × 20 sat/vB = 4,000 sats', () => {
    expect(transactionFee(tx('A', 200, 20))).toBe(4000);
  });
  it('reproduces the 24,000-point example without bonuses', () => {
    let state = fixture([tx('A', 400, 10), tx('B', 300, 30), tx('C', 300, 20), tx('D', 200, 40), tx('E', 200, 5)]);
    for (const id of ['B', 'C', 'D', 'E']) state = pick(state, id);
    state = advanceTime(state, 30_000);
    expect(state.blocks[0].sizeVb).toBe(1000);
    expect(state.blocks[0].score).toBe(24_000);
    expect(score(state)).toBe(24_000);
  });
  it('accepts 1,000 exactly and rejects 1,001, without losing selections', () => {
    let state = fixture([tx('A', 400), tx('B', 400), tx('C', 200), tx('D', 1)]);
    for (const id of ['A', 'B', 'C']) state = pick(state, id);
    expect(totalSize(selectedTransactions(state))).toBe(1000);
    const result = toggleTransaction(state, 'D', 0);
    expect(result.rejection).toBe('capacity');
    expect(result.state.selectedIds).toEqual(['A', 'B', 'C']);
    expect(result.state.events).toHaveLength(3);
  });
  it('deselects back to the exact previous capacity and fee', () => {
    const start = fixture([tx('A', 200)]);
    const selected = pick(start, 'A');
    expect(totalFees(selectedTransactions(selected))).toBe(4000);
    const deselected = pick(selected, 'A');
    expect(totalSize(selectedTransactions(deselected))).toBe(0);
    expect(totalFees(selectedTransactions(deselected))).toBe(0);
    expect(start.selectedIds).toEqual([]);
  });
  it('rejects repeated explicit select and deselect events', () => {
    let state = fixture([tx('A', 200)]);
    state = applySelection(state, { action: 'select', txId: 'A', atMs: 0 }).state;
    expect(applySelection(state, { action: 'select', txId: 'A', atMs: 1 }).rejection).toBe('duplicate');
    state = applySelection(state, { action: 'deselect', txId: 'A', atMs: 2 }).state;
    expect(applySelection(state, { action: 'deselect', txId: 'A', atMs: 3 }).rejection).toBe('duplicate');
    expect(state.events).toHaveLength(2);
  });
  it('rejects unknown and not-yet-arrived transactions', () => {
    const state = fixture([tx('A', 200, 20, 2000)]);
    expect(toggleTransaction(state, 'unknown', 0).rejection).toBe('unavailable');
    expect(toggleTransaction(state, 'A', 1999).rejection).toBe('unavailable');
    expect(toggleTransaction(state, 'A', 2000).rejection).toBeUndefined();
  });
});

describe('round boundaries and catch-up', () => {
  it('seals at exactly 30, 60, and 90 seconds once each', () => {
    let state = fixture([tx('A', 200)]);
    state = pick(state, 'A', 29_999);
    expect(advanceTime(state, 29_999).blocks).toHaveLength(0);
    state = advanceTime(state, 30_000);
    expect(state.blocks).toHaveLength(1);
    state = advanceTime(state, 30_000);
    expect(state.blocks).toHaveLength(1);
    state = advanceTime(state, 60_000);
    expect(state.blocks).toHaveLength(2);
    state = advanceTime(state, 90_000);
    expect(state.blocks.map(block => block.sealedAtMs)).toEqual([30_000, 60_000, 90_000]);
    expect(advanceTime(state, 1_000_000)).toEqual(state);
  });
  it('seals old picks before making a boundary arrival selectable', () => {
    let state = fixture([tx('A', 200), tx('B', 400, 60, 30_000)]);
    state = pick(state, 'A', 29_999);
    state = pick(state, 'B', 30_000);
    expect(state.blocks[0].transactions.map(item => item.id)).toEqual(['A']);
    expect(state.blocks[0].availableBest).toBe(4000);
    expect(state.selectedIds).toEqual(['B']);
    expect(advanceTime(state, 60_000).blocks[1].score).toBe(24_000);
  });
  it('rejects reusing a sealed transaction, but preserves unselected transactions', () => {
    let state = fixture([tx('A', 200), tx('B', 300)]);
    state = advanceTime(pick(state, 'A'), 30_000);
    expect(availableTransactions(state).map(item => item.id)).toEqual(['B']);
    expect(toggleTransaction(state, 'A', 30_000).rejection).toBe('unavailable');
    expect(toggleTransaction(state, 'B', 30_000).rejection).toBeUndefined();
  });
  it('a hidden-tab jump catches up without copying old picks into later blocks', () => {
    const state = advanceTime(pick(fixture([tx('A', 200)]), 'A'), 95_000);
    expect(state.blocks.map(block => block.score)).toEqual([4000, 0, 0]);
    expect(state.elapsedMs).toBe(90_000);
    expect(gameFinished(state)).toBe(true);
    expect(score(advanceTime(state, 95_000))).toBe(4000);
  });
  it('never accepts an action at 90 seconds', () => {
    const result = toggleTransaction(fixture([tx('A', 200)]), 'A', 90_000);
    expect(result.rejection).toBe('finished');
    expect(score(result.state)).toBe(0);
    expect(result.state.blocks).toHaveLength(3);
  });
  it('rejects backwards, negative, NaN and infinite event times', () => {
    const state = advanceTime(fixture([tx('A', 200)]), 2000);
    for (const atMs of [1999, -1, NaN, Infinity]) expect(toggleTransaction(state, 'A', atMs).rejection).toBe('time');
    expect(advanceTime(state, NaN)).toBe(state);
    expect(advanceTime(state, 1999)).toBe(state);
  });
  it('supports empty blocks without ending early', () => {
    const state = advanceTime(createGame('empty', LEGACY_RULES_VERSION), 90_000);
    expect(score(state)).toBe(0);
    expect(state.blocks.map(block => block.transactions.length)).toEqual([0, 0, 0]);
  });
  it('ten fresh retries share only the deterministic challenge, never state', () => {
    const previous = advanceTime(pick(createGame('retry', RULES_VERSION), '001'), 90_000);
    for (let n = 0; n < 10; n++) {
      const fresh = createGame('retry', RULES_VERSION);
      expect(fresh.transactions).toEqual(previous.transactions);
      expect(fresh.blocks).toEqual([]); expect(fresh.events).toEqual([]); expect(fresh.selectedIds).toEqual([]);
      expect(fresh.elapsedMs).toBe(0); expect(score(fresh)).toBe(0);
    }
  });
});

describe('replay and score invariants', () => {
  it('matches 100 runs with rapid picks, rejected capacity and boundary crossings', () => {
    for (let n = 0; n < 100; n++) {
      const seed = `simulation-${n}`; const random = mulberry32(n); let state = createGame(seed, LEGACY_RULES_VERSION);
      for (let atMs = 0; atMs < GAME_MS; atMs += 137) {
        state = advanceTime(state, atMs);
        const pool = availableTransactions(state);
        if (pool.length) state = toggleTransaction(state, pool[Math.floor(random() * pool.length)].id, atMs).state;
        expect(totalSize(selectedTransactions(state))).toBeLessThanOrEqual(BLOCK_CAPACITY);
      }
      state = advanceTime(state, GAME_MS);
      expect(replayRun(seed, state.events, LEGACY_RULES_VERSION)).toEqual(state);
      expect(score(state)).toBe(state.blocks.reduce((sum, block) => sum + totalFees(block.transactions), 0));
      const ids = state.blocks.flatMap(block => block.transactions.map(item => item.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(state.blocks.every(block => block.sizeVb <= BLOCK_CAPACITY)).toBe(true);
    }
  });
  it('rejects an invalid event log rather than silently dropping a pick', () => {
    expect(() => replayRun('replay', [{ atMs: 0, txId: '050', action: 'select' }])).toThrow('unavailable');
    expect(() => replayRun('replay', [{ atMs: 90_000, txId: '001', action: 'select' }])).toThrow('finished');
  });
  it('finds an actual knapsack optimum for post-run feedback', () => {
    const data = [tx('A', 400, 60), tx('B', 300, 50), tx('C', 300, 50), tx('D', 300, 50)];
    expect(bestBlock(data, 1000)).toBe(54_000);
    expect(bestBlock([], 1000)).toBe(0);
  });
});
