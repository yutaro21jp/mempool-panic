import { describe, expect, it } from 'vitest';
import { gameFinished, overflowDeadline, poolCount, score, selectedTransactions } from '../src/core/panic';
import { totalFees, totalSize } from '../src/core/scoring';
import { createPractice, nextPractice, practiceCards, practiceOverflow, practicePick, practiceReady, practiceRival, practiceSeal, practiceTarget } from '../src/game/practice';

const fullPractice = () => {
  let state = practicePick(createPractice(), 'A').state;
  state = nextPractice(state);
  for (const id of ['B', 'C']) state = practicePick(state, id).state;
  return nextPractice(state);
};

describe('untimed panic practice', () => {
  it('starts with one visible card, uses the real capacity engine, and never progresses without input', () => {
    let state = createPractice();
    expect(practiceCards(state).map(tx => tx.id)).toEqual(['A']);
    expect(state.game.elapsedMs).toBe(0); expect(nextPractice(state)).toBe(state);
    expect(practiceTarget(state)).toBe('A'); expect(practicePick(state, 'D').rejected).toBe(true);
    state = practicePick(state, 'A').state;
    expect(totalSize(selectedTransactions(state.game))).toBe(400); expect(totalFees(selectedTransactions(state.game))).toBe(2000);
    expect(score(state.game)).toBe(0); expect(practiceReady(state)).toBe(true);
    state = nextPractice(state);
    expect(practiceTarget(state)).toBe('B');
    for (const id of ['B', 'C']) state = practicePick(state, id).state;
    expect(totalSize(selectedTransactions(state.game))).toBe(1000);
    expect(totalFees(selectedTransactions(state.game))).toBe(20_000);
  });
  it('requires sealing to free slots and bank the exact 20,000 points, rather than reaching a fee target', () => {
    let state = fullPractice();
    expect(state.step).toBe(2); expect(state.game.elapsedMs).toBe(10_000);
    expect(poolCount(state.game)).toBe(7); expect(overflowDeadline(state.game)).toBe(16_000);
    expect(state.game.selectedIds).toEqual(['A', 'B', 'C']); expect(practiceReady(state)).toBe(false);
    expect(practicePick(state, 'D').rejected).toBe(true);
    state = practiceSeal(state);
    expect(score(state.game)).toBe(20_000); expect(poolCount(state.game)).toBe(4);
    expect(state.game.selectedIds).toEqual([]); expect(overflowDeadline(state.game)).toBeUndefined();
    expect(practiceReady(state)).toBe(true); expect(practiceSeal(state)).toBe(state);
    expect(state.game.sealReadyAtMs).toBe(14_000);
  });
  it('teaches a rival taking selected cards, then an actual six-second overflow game over', () => {
    let state = nextPractice(practiceSeal(fullPractice()));
    expect(state.step).toBe(3); expect(state.game.elapsedMs).toBe(27_000);
    expect(state.game.selectedIds).toEqual(['D']);
    expect(practiceOverflow(state)).toBe(state); expect(practiceSeal(state)).toBe(state);
    state = practiceRival(state);
    expect(state.game.selectedIds).toEqual([]); expect(state.game.rivalBlocks[0].transactions.map(tx => tx.id)).toContain('D');
    expect(score(state.game)).toBe(20_000); expect(practiceReady(state)).toBe(true);
    state = nextPractice(state);
    expect(state.step).toBe(4); expect(state.game.elapsedMs).toBe(33_000);
    expect(poolCount(state.game)).toBe(7); expect(overflowDeadline(state.game)).toBe(39_000);
    expect(practiceReady(state)).toBe(false);
    state = practiceOverflow(state);
    expect(gameFinished(state.game)).toBe(true); expect(state.game.elapsedMs).toBe(39_000);
    expect(practiceReady(state)).toBe(true); expect(nextPractice(state)).toBe(state);
    expect(practiceOverflow(state)).toBe(state); expect(score(state.game)).toBe(20_000);
    expect(createPractice().game.blocks).toEqual([]);
  });
});
