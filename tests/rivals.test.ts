import { describe, expect, it } from 'vitest';
import { GAME_MS, LEGACY_RULES_VERSION, RIVAL_SEAL_TIMES, RIVALS_RULES_VERSION as RULES_VERSION } from '../src/core/config';
import { advanceTime, availableTransactions, createGame, gameFinished, nextRivalAt, replayRun, rivalSelection, score, sealBlock, selectedTransactions, toggleTransaction, type GameState } from '../src/core/engine';
import { mulberry32 } from '../src/core/rng';
import { bestBlock, bestSelection, totalFees, totalSize } from '../src/core/scoring';
import { generateTransactions, type Transaction } from '../src/core/transactions';

const tx = (id: string, sizeVb: number, feeRateSatPerVb: number, arrivalMs = 0): Transaction => ({ id, sizeVb, feeRateSatPerVb, arrivalMs });
const fixture = (...cards: Transaction[]) => createGame('rival-fixture', RULES_VERSION, cards);
const pick = (state: GameState, id: string, atMs = state.elapsedMs) => toggleTransaction(state, id, atMs).state;

describe('manual seals and a deterministic opponent', () => {
  it('banks the exact fees immediately, at most three times; empty/double seals use no slot', () => {
    let state = fixture(tx('A', 200, 20), tx('B', 400, 60), tx('C', 300, 40));
    expect(sealBlock(state, 0).rejection).toBe('empty');
    for (const [index, id] of ['A', 'B', 'C'].entries()) {
      state = sealBlock(pick(state, id, index * 1000), index * 1000).state;
      expect(state.blocks).toHaveLength(index + 1);
      expect(sealBlock(state, index * 1000).rejection).toBe(index === 2 ? 'finished' : 'empty');
    }
    expect(gameFinished(state)).toBe(true);
    expect(score(state)).toBe(40_000);
    expect(advanceTime(state, GAME_MS)).toBe(state);
    expect(state.elapsedMs).toBe(2000);
  });
  it('does not reserve selected cards: the rival takes them too, with no score or seal charged', () => {
    let state = pick(fixture(tx('A', 1000, 60), tx('B', 1000, 10)), 'A', 17_999);
    expect(rivalSelection(state).map(card => card.id)).toEqual(['A']);
    state = advanceTime(state, 18_000);
    expect(state.selectedIds).toEqual([]);
    expect(state.blocks).toEqual([]);
    expect(score(state)).toBe(0);
    expect(state.rivalBlocks[0].transactions.map(card => card.id)).toEqual(['A']);
    expect(availableTransactions(state).map(card => card.id)).toEqual(['B']);
    expect(toggleTransaction(state, 'A', 18_000).rejection).toBe('unavailable');
  });
  it('makes sealing before a rival better than always waiting until the end', () => {
    const start = fixture(tx('A', 1000, 60));
    const early = sealBlock(pick(start, 'A', 17_999), 17_999).state;
    const late = advanceTime(pick(start, 'A'), 89_999);
    expect(score(early)).toBe(60_000);
    expect(score(late)).toBe(0);
    expect(sealBlock(late, 89_999).rejection).toBe('empty');
  });
  it('also rewards waiting for a better arrival instead of spending a seal immediately', () => {
    const start = fixture(tx('A', 1000, 5), tx('B', 1000, 60, 2000));
    const early = sealBlock(pick(start, 'A', 0), 0).state;
    const waited = sealBlock(pick(start, 'B', 2000), 2000).state;
    expect(score(waited)).toBe(60_000);
    expect(score(early)).toBe(5000);
    expect(early.blocks).toHaveLength(waited.blocks.length);
  });
  it('takes an exact capacity optimum, with deterministic ties', () => {
    const cards = [tx('A', 400, 60), tx('B', 300, 50), tx('C', 300, 50), tx('D', 300, 50)];
    expect(bestSelection(cards, 1000).map(card => card.id)).toEqual(['A', 'B', 'C']);
    expect(totalFees(bestSelection(cards, 1000))).toBe(bestBlock(cards, 1000));
    expect(rivalSelection(fixture(...cards))).toEqual(bestSelection(cards, 1000));
  });
  it('seals the rival before same-millisecond player input and boundary arrivals', () => {
    const start = fixture(tx('A', 1000, 60), tx('B', 1000, 60, 18_000));
    expect(sealBlock(pick(start, 'A'), 18_000).rejection).toBe('empty');
    const result = toggleTransaction(start, 'B', 18_000);
    expect(result.rejection).toBeUndefined();
    expect(result.state.selectedIds).toEqual(['B']);
    expect(result.state.rivalBlocks[0].transactions.map(card => card.id)).toEqual(['A']);
    expect(sealBlock(result.state, 18_000).state.blocks[0].score).toBe(60_000);
  });
  it('catches up all four rival blocks after backgrounding, without duplicates or auto-banked picks', () => {
    let state = pick(createGame('hidden', RULES_VERSION), '001');
    state = advanceTime(state, 95_000);
    expect(state.rivalBlocks.map(block => block.sealedAtMs)).toEqual(RIVAL_SEAL_TIMES);
    expect(state.elapsedMs).toBe(GAME_MS);
    expect(state.blocks).toEqual([]);
    expect(score(state)).toBe(0);
    expect(gameFinished(state)).toBe(true);
    expect(advanceTime(state, 96_000)).toBe(state);
    expect(sealBlock(state, GAME_MS).rejection).toBe('finished');
    expect(nextRivalAt(state)).toBeUndefined();
  });
  it('preserves the published old rules and rejects unknown versions', () => {
    const legacy = createGame('legacy', LEGACY_RULES_VERSION);
    expect(advanceTime(legacy, GAME_MS).blocks.map(block => block.sealedAtMs)).toEqual([30_000, 60_000, 90_000]);
    expect(advanceTime(legacy, GAME_MS).rivalBlocks).toEqual([]);
    expect(sealBlock(pick(legacy, '001'), 0).rejection).toBe('action');
    expect(() => createGame('unknown', 'not-supported')).toThrow('Unsupported');
  });
  it('keeps every arrival identical between players and retries; date changes the daily puzzle', () => {
    expect(createGame('daily:2026-10-16', RULES_VERSION).transactions).toEqual(createGame('daily:2026-10-16', RULES_VERSION).transactions);
    expect(generateTransactions('daily:2026-10-16', RULES_VERSION)).not.toEqual(generateTransactions('daily:2026-10-17', RULES_VERSION));
    expect(nextRivalAt(createGame('daily:2026-10-16', RULES_VERSION))).toBe(nextRivalAt(createGame('daily:2026-10-17', RULES_VERSION)));
  });
  it('replays 100 different runs exactly, including lost selections and manual seals', () => {
    for (let n = 0; n < 100; n++) {
      const seed = `rivals-${n}`; const random = mulberry32(n); let state = createGame(seed, RULES_VERSION);
      for (let atMs = 0; atMs < GAME_MS && !gameFinished(state); atMs += 137) {
        state = advanceTime(state, atMs);
        const pool = availableTransactions(state);
        if (pool.length) state = toggleTransaction(state, pool[Math.floor(random() * pool.length)].id, atMs).state;
        if (random() < 0.004) state = sealBlock(state, atMs).state;
        expect(totalSize(selectedTransactions(state))).toBeLessThanOrEqual(1000);
      }
      state = advanceTime(state, GAME_MS);
      expect(replayRun(seed, state.events, RULES_VERSION)).toEqual(state);
      expect(score(state)).toBe(state.blocks.reduce((sum, block) => sum + totalFees(block.transactions), 0));
      const ids = [...state.blocks, ...state.rivalBlocks].flatMap(block => block.transactions.map(card => card.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(state.rivalBlocks.every(block => block.sizeVb <= 1000)).toBe(true);
    }
  });
});
