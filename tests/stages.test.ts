import { describe, expect, it } from 'vitest';
import { RULES_VERSION, STAGE_MS } from '../src/core/config';
import { advanceTime, availableTransactions, createGame, createStage, gameFinished, nextRivalAt, replayRun, score, sealBlock, selectedTransactions, toggleTransaction } from '../src/core/engine';
import { bestBlock, bestSelection, totalFees, totalSize } from '../src/core/scoring';
import { stageSettings } from '../src/core/stages';
import type { Transaction } from '../src/core/transactions';

const cards: Transaction[] = [
  { id: 'A', sizeVb: 400, feeRateSatPerVb: 5, arrivalMs: 0 },
  { id: 'B', sizeVb: 300, feeRateSatPerVb: 20, arrivalMs: 0 },
  { id: 'C', sizeVb: 300, feeRateSatPerVb: 40, arrivalMs: 0 },
  { id: 'D', sizeVb: 400, feeRateSatPerVb: 40, arrivalMs: 0 },
];

describe('one block per stage', () => {
  it('gives each stage 60 seconds and a fresh, deterministic 35-card pool', () => {
    const first = createStage('daily:2026-10-16', 1);
    const second = createStage('daily:2026-10-16', 2);
    expect(first.stage?.durationMs).toBe(STAGE_MS);
    expect(second.stage?.durationMs).toBe(STAGE_MS);
    expect(first.transactions).toHaveLength(35);
    expect(first.transactions.slice(0, 6).every(tx => tx.arrivalMs === 0)).toBe(true);
    expect(first.transactions.at(-1)?.arrivalMs).toBe(58_000);
    expect(createStage('daily:2026-10-16', 1)).toEqual(first);
    expect(second.transactions).not.toEqual(first.transactions);
    expect(second.elapsedMs).toBe(0); expect(second.blocks).toEqual([]); expect(second.events).toEqual([]);
    expect(advanceTime(first, 30_000).blocks).toEqual([]);
    expect(gameFinished(advanceTime(first, 30_000))).toBe(false);
  });
  it('rejects an early seal below the goal without consuming cards or logging an event', () => {
    let state = createGame('fixture', RULES_VERSION, cards);
    state = { ...state, stage: { ...state.stage!, targetFee: 30_000 } };
    state = toggleTransaction(state, 'A', 0).state;
    const rejected = sealBlock(state, 1000);
    expect(rejected.rejection).toBe('target');
    expect(rejected.state.blocks).toEqual([]);
    expect(rejected.state.selectedIds).toEqual(['A']);
    expect(rejected.state.events).toEqual(state.events);
    expect(score(rejected.state)).toBe(0);
  });
  it('clears with one qualifying block and never fills dummy blocks or consumes future cards', () => {
    let state = createStage('daily:2026-10-16', 1);
    state = advanceTime(state, 12_000);
    const best = bestSelection(availableTransactions(state), 1000);
    for (const tx of best) state = toggleTransaction(state, tx.id, 12_000).state;
    state = sealBlock(state, 12_000).state;
    expect(state.blocks).toHaveLength(1); expect(gameFinished(state)).toBe(true);
    expect(state.blocks[0].sizeVb).toBeLessThanOrEqual(1000);
    expect(score(state)).toBe(totalFees(best));
    expect(score(state)).toBeGreaterThanOrEqual(state.stage!.targetFee);
    expect(advanceTime(state, STAGE_MS)).toBe(state);
    expect(state.rivalBlocks).toHaveLength(0);
    expect(sealBlock(state, 12_000).rejection).toBe('finished');
    expect(replayRun(state.seed, state.events, RULES_VERSION, 1)).toEqual(state);
    const next = createStage('daily:2026-10-16', 2);
    expect(selectedTransactions(next)).toEqual([]);
    expect(score(next)).toBe(0); expect(next.elapsedMs).toBe(0);
  });
  it('fails at exactly 60 seconds if not sealed, even with enough points selected', () => {
    let state = createStage('deadline', 1);
    state = advanceTime(state, 12_000);
    for (const tx of bestSelection(availableTransactions(state), 1000)) state = toggleTransaction(state, tx.id, 12_000).state;
    // Move the rival past this fixture's deadline to isolate time expiry from taken cards.
    state = { ...state, stage: { ...state.stage!, rivalSealTimes: [] } };
    expect(gameFinished(advanceTime(state, 59_999))).toBe(false);
    expect(sealBlock(state, 59_999).rejection).toBeUndefined();
    const expired = advanceTime(state, STAGE_MS);
    expect(gameFinished(expired)).toBe(true);
    expect(expired.blocks).toEqual([]); expect(score(expired)).toBe(0);
    expect(totalFees(selectedTransactions(expired))).toBeGreaterThanOrEqual(state.stage!.targetFee);
    expect(sealBlock(expired, STAGE_MS).rejection).toBe('finished');
    expect(toggleTransaction(expired, '001', STAGE_MS).rejection).toBe('finished');
  });
  it('lets a player rebuild after a rival strike instead of immediately ending the run', () => {
    let state = createGame('rival-fixture', RULES_VERSION, cards);
    state = { ...state, stage: { ...state.stage!, targetFee: 30_000, rivalSealTimes: [45_000], rivalCapacity: 1000 } };
    for (const id of ['B', 'C', 'D']) state = toggleTransaction(state, id, 0).state;
    const result = sealBlock(state, 45_000);
    expect(result.rejection).toBe('empty');
    expect(result.state.selectedIds).toEqual([]);
    expect(gameFinished(result.state)).toBe(false);
    expect(result.state.elapsedMs).toBe(45_000);
    expect(availableTransactions(result.state).map(tx => tx.id)).toEqual(['A']);
    expect(toggleTransaction(result.state, 'A', 45_000).rejection).toBeUndefined();
  });
  it('increases pressure without shortening the stage timer or demanding impossible fees', () => {
    const definitions = Array.from({ length: 12 }, (_, i) => createStage('difficulty', i + 1));
    expect(definitions.map(state => state.stage!.durationMs)).toEqual(Array(12).fill(60_000));
    const firstRivals = definitions.map(state => nextRivalAt(state)!);
    for (let i = 1; i < firstRivals.length; i++) expect(firstRivals[i]).toBeLessThanOrEqual(firstRivals[i - 1]);
    expect(firstRivals[0]).toBe(45_000); expect(firstRivals.at(-1)).toBe(20_000);
    expect(definitions[0].stage!.rivalCapacity).toBe(500);
    expect(definitions.at(-1)!.stage!.rivalCapacity).toBe(1000);
    expect(definitions[0].stage!.rivalSealTimes).toHaveLength(1);
    expect(definitions.at(-1)!.stage!.rivalSealTimes).toHaveLength(3);
  });
  it('has a reachable winning hand before the first rival across 100 daily boards × 10 stages', () => {
    for (let day = 0; day < 100; day++) for (let number = 1; number <= 10; number++) {
      let state = createStage(`daily-fixture-${day}`, number);
      const atMs = 12_000;
      state = advanceTime(state, atMs);
      const available = availableTransactions(state);
      const best = bestSelection(available, 1000);
      expect(totalFees(best)).toBe(bestBlock(available, 1000));
      expect(totalFees(best)).toBeGreaterThanOrEqual(state.stage!.targetFee);
      expect(state.stage!.targetFee).toBeGreaterThan(0);
      expect(nextRivalAt(state)!).toBeGreaterThan(atMs);
      for (const tx of best) state = toggleTransaction(state, tx.id, atMs).state;
      const sealed = sealBlock(state, atMs);
      expect(sealed.rejection).toBeUndefined(); expect(gameFinished(sealed.state)).toBe(true);
      expect(totalSize(best)).toBeLessThanOrEqual(1000);
    }
  });
  it('rejects invalid stage numbers and reproduces later stages from their full seed and version', () => {
    for (const number of [0, -1, 1.5, Infinity, NaN]) expect(() => stageSettings(number, cards)).toThrow('Invalid stage');
    let state = createStage('stage-replay', 12);
    state = advanceTime(state, 12_000);
    for (const tx of bestSelection(availableTransactions(state), 1000)) state = toggleTransaction(state, tx.id, 12_000).state;
    state = sealBlock(state, 12_000).state;
    expect(replayRun(state.seed, state.events, RULES_VERSION, 12)).toEqual(state);
    expect(createStage('stage-replay', 12).transactions).not.toEqual(createStage('stage-replay', 13).transactions);
  });
});
