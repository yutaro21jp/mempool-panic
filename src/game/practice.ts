import { advanceTime, availableTransactions, createPanicRun, gameFinished, sealBlock, toggleTransaction, type PanicState } from '../core/panic';
import type { Transaction } from '../core/transactions';

export const GUIDE_VERSION = 5;
export const PRACTICE_STEPS = 5;
export const PRACTICE_TRANSACTIONS: readonly Transaction[] = [
  { id: 'A', sizeVb: 400, feeRateSatPerVb: 5, arrivalMs: 0 },
  { id: 'B', sizeVb: 300, feeRateSatPerVb: 20, arrivalMs: 0 },
  { id: 'C', sizeVb: 300, feeRateSatPerVb: 40, arrivalMs: 0 },
  { id: 'D', sizeVb: 400, feeRateSatPerVb: 40, arrivalMs: 0 },
  { id: 'E', sizeVb: 100, feeRateSatPerVb: 3, arrivalMs: 6000 },
  { id: 'F', sizeVb: 100, feeRateSatPerVb: 1, arrivalMs: 8000 },
  { id: 'G', sizeVb: 100, feeRateSatPerVb: 5, arrivalMs: 10_000 },
  { id: 'H', sizeVb: 100, feeRateSatPerVb: 2, arrivalMs: 26_000 },
  { id: 'I', sizeVb: 150, feeRateSatPerVb: 1, arrivalMs: 27_000 },
  { id: 'J', sizeVb: 100, feeRateSatPerVb: 1, arrivalMs: 31_000 },
  { id: 'K', sizeVb: 100, feeRateSatPerVb: 1, arrivalMs: 32_000 },
  { id: 'L', sizeVb: 100, feeRateSatPerVb: 1, arrivalMs: 33_000 },
];

export interface PracticeState { readonly step: number; readonly game: PanicState }
export const createPractice = (): PracticeState => ({ step: 0, game: createPanicRun('guided-panic-practice', PRACTICE_TRANSACTIONS) });
export const practiceCards = (state: PracticeState): readonly Transaction[] => availableTransactions(state.game).filter(tx => state.step >= 2 || (state.step === 0 ? tx.id === 'A' : ['A', 'B', 'C'].includes(tx.id)));

export function practiceReady(state: PracticeState): boolean {
  if (state.step === 2) return state.game.blocks.length === 1;
  if (state.step === 3) return state.game.rivalBlocks.length === 1;
  if (state.step === 4) return gameFinished(state.game);
  const expected = state.step === 0 ? ['A'] : ['A', 'B', 'C'];
  return state.game.selectedIds.length === expected.length && expected.every(id => state.game.selectedIds.includes(id));
}

export function practicePick(state: PracticeState, id: string): { state: PracticeState; rejected: boolean } {
  if (state.step >= 2 || !practiceCards(state).some(tx => tx.id === id)) return { state, rejected: true };
  const result = toggleTransaction(state.game, id, state.game.elapsedMs);
  return { state: { ...state, game: result.state }, rejected: !!result.rejection };
}

export function nextPractice(state: PracticeState): PracticeState {
  if (!practiceReady(state) || state.step >= PRACTICE_STEPS - 1) return state;
  let game = state.game;
  if (state.step === 1) game = advanceTime(game, 10_000);
  if (state.step === 2) game = toggleTransaction(advanceTime(game, 27_000), 'D', 27_000).state;
  if (state.step === 3) game = advanceTime(game, 33_000);
  return { step: state.step + 1, game };
}

export const practiceSeal = (state: PracticeState): PracticeState => state.step === 2 && !practiceReady(state) ? { ...state, game: sealBlock(state.game, state.game.elapsedMs).state } : state;
export const practiceRival = (state: PracticeState): PracticeState => state.step === 3 && !practiceReady(state) ? { ...state, game: advanceTime(state.game, 28_000) } : state;
export const practiceOverflow = (state: PracticeState): PracticeState => state.step === 4 && !practiceReady(state) ? { ...state, game: advanceTime(state.game, 39_000) } : state;

export function practiceTarget(state: PracticeState): string | undefined {
  if (practiceReady(state) || state.step >= 2) return undefined;
  return (state.step === 0 ? ['A'] : ['A', 'B', 'C']).find(id => !state.game.selectedIds.includes(id));
}
