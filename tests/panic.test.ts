import { describe, expect, it } from 'vitest';
import { OVERFLOW_MS, SEAL_RECOVERY_MS, STAGE_MS } from '../src/core/config';
import { advanceTime, applySelection, availableTransactions, continueStage, cooldownRemaining, createPanicRun, gameFinished, generatePanicTransactions, overflowDeadline, poolCount, replayPanicRun, score, sealBlock, selectedTransactions, stageDefinition, toggleTransaction, type PanicState } from '../src/core/panic';
import { bestSelection, totalFees, totalSize } from '../src/core/scoring';
import type { Transaction } from '../src/core/transactions';

const tx = (id: string, sizeVb = 200, rate = 20, arrivalMs = 0): Transaction => ({ id, sizeVb, feeRateSatPerVb: rate, arrivalMs });
const pick = (state: PanicState, id: string, atMs = state.elapsedMs): PanicState => toggleTransaction(state, id, atMs).state;

describe('panic: six fixed slots and overflow', () => {
  it('starts with four cards, then loses if the first blocked arrival waits six seconds', () => {
    const start = createPanicRun('daily:2026-10-17');
    expect(start.slots).toHaveLength(6); expect(poolCount(start)).toBe(4);
    const seventh = start.transactions[6];
    const full = advanceTime(start, seventh.arrivalMs);
    expect(full.slots.filter(Boolean)).toHaveLength(6); expect(full.waitingIds).toEqual([seventh.id]);
    expect(overflowDeadline(full)).toBe(seventh.arrivalMs + OVERFLOW_MS);
    expect(gameFinished(advanceTime(full, seventh.arrivalMs + OVERFLOW_MS - 1))).toBe(false);
    const over = advanceTime(full, seventh.arrivalMs + OVERFLOW_MS);
    expect(gameFinished(over)).toBe(true); expect(over.elapsedMs).toBe(seventh.arrivalMs + OVERFLOW_MS);
    expect(score(over)).toBe(0); expect(over.clearedStages).toBe(0);
    expect(over.elapsedMs).toBeLessThan(20_000);
  });
  it('keeps existing card positions when holes are filled, and never sorts by rate', () => {
    const cards = [tx('A', 200, 1), tx('B', 200, 60), tx('C', 200, 3), tx('D', 200, 40), tx('E', 200, 10), tx('F', 200, 5), tx('G', 200, 60, 1000)];
    let state = advanceTime(createPanicRun('fixture', cards), 1000);
    state = sealBlock(pick(state, 'B'), 1000).state;
    expect(state.slots).toEqual(['A', 'G', 'C', 'D', 'E', 'F']);
    expect(state.waitingIds).toEqual([]); expect(poolCount(state)).toBe(6);
    expect(score(state)).toBe(12_000);
    expect(toggleTransaction(state, 'B', 1000).rejection).toBe('unavailable');
  });
  it('selecting does not free room; sealing clears the overflow and banks only exact fees', () => {
    let state = createPanicRun('fixture', Array.from({ length: 7 }, (_, i) => tx(String(i))));
    for (const id of ['0', '1', '2', '3', '4']) state = pick(state, id);
    expect(poolCount(state)).toBe(7); expect(overflowDeadline(state)).toBe(6000);
    expect(totalSize(selectedTransactions(state))).toBe(1000);
    expect(toggleTransaction(state, '5', 0).rejection).toBe('capacity');
    expect(toggleTransaction(state, '6', 0).rejection).toBe('unavailable');
    const result = sealBlock(state, 5999);
    expect(result.rejection).toBeUndefined();
    state = result.state;
    expect(score(state)).toBe(20_000); expect(poolCount(state)).toBe(2);
    expect(overflowDeadline(state)).toBeUndefined(); expect(state.selectedIds).toEqual([]);
    expect(advanceTime(state, 6000).status).toBe('playing');
  });
  it('ends before a last-millisecond player seal when the six-second deadline is reached', () => {
    const start = pick(createPanicRun('fixture', Array.from({ length: 7 }, (_, i) => tx(String(i)))), '0');
    expect(sealBlock(start, 6000).rejection).toBe('finished');
    expect(score(sealBlock(start, 6000).state)).toBe(0);
  });
  it('cannot reset an older blocked card’s deadline by clearing too little room', () => {
    let state = createPanicRun('fixture', Array.from({ length: 8 }, (_, i) => tx(String(i))));
    state = sealBlock(pick(state, '0'), 1000).state;
    expect(state.waitingIds).toEqual(['7']); expect(overflowDeadline(state)).toBe(6000);
    expect(gameFinished(advanceTime(state, 6000))).toBe(true);
  });
  it('has a four-second seal recovery while still allowing the next hand to be prepared', () => {
    let state = createPanicRun('fixture', [tx('A'), tx('B')]);
    expect(sealBlock(state, 0).rejection).toBe('empty');
    state = sealBlock(pick(state, 'A'), 0).state;
    expect(cooldownRemaining(state)).toBe(SEAL_RECOVERY_MS);
    state = pick(state, 'B', 1000);
    expect(state.selectedIds).toEqual(['B']);
    expect(sealBlock(state, SEAL_RECOVERY_MS - 1).rejection).toBe('cooldown');
    state = sealBlock(state, SEAL_RECOVERY_MS).state;
    expect(state.blocks).toHaveLength(2); expect(score(state)).toBe(8000);
    expect(state.blocks.map(block => block.sizeVb)).toEqual([200, 200]);
  });
  it('lets a rival take selected cards and refill holes, without giving the player those fees', () => {
    let state = createPanicRun('fixture', [tx('A', 400, 60), tx('B', 100, 1)]);
    state = pick(state, 'A');
    state = advanceTime(state, 28_000);
    expect(state.selectedIds).toEqual([]); expect(state.rivalBlocks).toHaveLength(1);
    expect(state.rivalBlocks[0].transactions.map(tx => tx.id)).toContain('A');
    expect(score(state)).toBe(0); expect(state.blocks).toEqual([]);
  });
  it('pauses at the stage boundary instead of consuming later stages after a background gap', () => {
    const state = advanceTime(createPanicRun('empty', []), 90_000);
    expect(state.status).toBe('stage-clear'); expect(state.elapsedMs).toBe(STAGE_MS);
    expect(state.clearedStages).toBe(1);
    expect(advanceTime(state, 900_000)).toBe(state);
    const next = continueStage(state).state;
    expect(next.stage.number).toBe(2); expect(next.stage.endsAtMs - next.elapsedMs).toBe(STAGE_MS);
    expect(next.clearedStages).toBe(1); expect(next.status).toBe('playing');
    expect(continueStage(next).rejection).toBe('action');
  });
  it('carries waiting cards, selected cards and recovery into the next stage without a free queue reset', () => {
    const start = createPanicRun('carry', Array.from({ length: 9 }, (_, i) => tx(String(i), 100, 1, 59_000)));
    let state = pick(advanceTime(start, 59_000), '0');
    state = sealBlock(state, 59_500).state; state = pick(state, '1', 59_900);
    const clear = advanceTime(state, 60_000);
    expect(clear.status).toBe('stage-clear'); expect(clear.waitingIds).toEqual(['7', '8']);
    const next = continueStage(clear).state;
    expect(next.slots).toEqual(clear.slots); expect(next.waitingIds).toEqual(clear.waitingIds);
    expect(next.selectedIds).toEqual(['1']); expect(next.sealReadyAtMs).toBe(63_500);
    expect(cooldownRemaining(next)).toBe(3500); expect(score(next)).toBe(100);
    expect(overflowDeadline(next)).toBe(65_000);
    expect(next.transactions.slice(0, 9)).toEqual(start.transactions);
  });
  it('reproduces daily patterns across retries, changes them across dates and keeps all times ordered', () => {
    expect(createPanicRun('daily:2026-10-17')).toEqual(createPanicRun('daily:2026-10-17'));
    expect(generatePanicTransactions('daily:2026-10-17', 1)).not.toEqual(generatePanicTransactions('daily:2026-10-18', 1));
    for (let number = 1; number < 12; number++) {
      const cards = generatePanicTransactions('pattern', number); const stage = stageDefinition(number);
      expect(new Set(cards.map(tx => tx.id)).size).toBe(cards.length);
      expect(cards.every((tx, i) => tx.arrivalMs >= stage.startedAtMs && tx.arrivalMs < stage.endsAtMs && (!i || cards[i - 1].arrivalMs <= tx.arrivalMs))).toBe(true);
      expect(cards.every(tx => Number.isSafeInteger(tx.sizeVb * tx.feeRateSatPerVb))).toBe(true);
    }
  });
  it('rejects impossible timestamps, duplicate actions and premature next-stage events on replay', () => {
    const start = createPanicRun('replay'); const id = availableTransactions(start)[0].id;
    const selected = pick(start, id);
    expect(applySelection(selected, { action: 'select', txId: id, atMs: 0 }).rejection).toBe('duplicate');
    for (const atMs of [-1, NaN, Infinity, 0.1]) expect(toggleTransaction(start, id, atMs).rejection).toBe('time');
    expect(() => replayPanicRun('replay', [{ action: 'next-stage', atMs: 0 }])).toThrow('action');
    expect(() => replayPanicRun('replay', [{ action: 'select', txId: 'unknown', atMs: 0 }])).toThrow('unavailable');
  });
  it('replays active multi-stage runs exactly, with correct capacity, ownership and scores', () => {
    for (let seedNumber = 0; seedNumber < 100; seedNumber++) {
      const seed = `simulation-${seedNumber}`; let state = createPanicRun(seed);
      let handSignature = ''; let ids: string[] = [];
      for (let step = 0; step < 4000 && state.clearedStages < 3 && !gameFinished(state); step++) {
        if (state.status === 'stage-clear') state = continueStage(state).state;
        state = advanceTime(state, state.elapsedMs + 250);
        if (state.status !== 'playing') continue;
        // Fees matter, but the agent must actually keep processing, not wait for a final target.
        const pool = availableTransactions(state);
        const signature = pool.map(tx => tx.id).join(',');
        if (signature !== handSignature) { ids = bestSelection(pool, 1000).map(tx => tx.id); handSignature = signature; }
        for (const id of state.selectedIds.filter(id => !ids.includes(id))) state = pick(state, id);
        for (const id of ids.filter(id => !state.selectedIds.includes(id))) state = pick(state, id);
        if (cooldownRemaining(state) === 0 && (poolCount(state) >= 5 || totalSize(selectedTransactions(state)) >= 900)) state = sealBlock(state, state.elapsedMs).state;
        expect(totalSize(selectedTransactions(state))).toBeLessThanOrEqual(1000);
      }
      state = advanceTime(state, state.stage.endsAtMs);
      expect(replayPanicRun(seed, state.events)).toEqual(state);
      expect(score(state)).toBe(state.blocks.reduce((sum, block) => sum + totalFees(block.transactions), 0));
      const mined = [...state.blocks, ...state.rivalBlocks].flatMap(block => block.transactions.map(tx => tx.id));
      expect(new Set(mined).size).toBe(mined.length);
      const accounted = [...mined, ...state.slots.filter((id): id is string => id !== null), ...state.waitingIds, ...state.transactions.slice(state.spawnedCount).map(tx => tx.id)];
      expect(new Set(accounted).size).toBe(state.transactions.length);
      expect(accounted).toHaveLength(state.transactions.length);
    }
  });
});
