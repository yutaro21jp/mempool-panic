import { BLOCK_CAPACITY, CURRENT_RULES_VERSION, OVERFLOW_MS, POOL_SLOTS, RATES, RATE_WEIGHTS, SEAL_RECOVERY_MS, SIZES, SIZE_WEIGHTS, STAGE_MS } from './config';
import { hashSeed, mulberry32, weightedPick } from './rng';
import { bestSelection, totalFees, totalSize } from './scoring';
import type { Transaction } from './transactions';

export interface PanicStage {
  readonly number: number;
  readonly startedAtMs: number;
  readonly endsAtMs: number;
  readonly rivalAtMs: readonly number[];
}

export interface PanicBlock {
  readonly number: number;
  readonly stage: number;
  readonly sealedAtMs: number;
  readonly transactions: readonly Transaction[];
  readonly sizeVb: number;
  readonly score: number;
}

export type PanicEvent = { readonly atMs: number; readonly txId: string; readonly action: 'select' | 'deselect' }
  | { readonly atMs: number; readonly action: 'seal' }
  | { readonly atMs: number; readonly action: 'next-stage' };

export interface PanicState {
  readonly seed: string;
  readonly rulesVersion: typeof CURRENT_RULES_VERSION;
  readonly stage: PanicStage;
  readonly elapsedMs: number;
  readonly status: 'playing' | 'stage-clear' | 'game-over';
  readonly clearedStages: number;
  readonly transactions: readonly Transaction[];
  readonly spawnedCount: number;
  readonly slots: readonly (string | null)[];
  readonly waitingIds: readonly string[];
  readonly selectedIds: readonly string[];
  readonly blocks: readonly PanicBlock[];
  readonly rivalBlocks: readonly PanicBlock[];
  readonly rivalCursor: number;
  readonly sealReadyAtMs: number;
  readonly events: readonly PanicEvent[];
}

export type PanicRejection = 'time' | 'finished' | 'stage-clear' | 'unavailable' | 'duplicate' | 'capacity' | 'empty' | 'cooldown' | 'action';
export interface PanicAction { state: PanicState; rejection?: PanicRejection }

export const isSurgeAt = (localMs: number): boolean => (localMs >= 20_000 && localMs < 30_000) || (localMs >= 44_000 && localMs < 52_000);
export const arrivalInterval = (stage: number): number => [2800, 2400, 2100, 1900, 1700, 1600, 1500, 1400][Math.min(stage - 1, 7)];

export function stageDefinition(number: number): PanicStage {
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('Invalid stage number');
  const startedAtMs = (number - 1) * STAGE_MS;
  const rivals = number === 1 ? [28_000, 48_000] : number === 2 ? [24_000, 44_000] : [20_000, 38_000, 56_000];
  return { number, startedAtMs, endsAtMs: startedAtMs + STAGE_MS, rivalAtMs: rivals.map(at => at + startedAtMs) };
}

/** A published daily pattern, including two visible rushes; no per-attempt luck. */
export function generatePanicTransactions(seed: string, number: number): readonly Transaction[] {
  const stage = stageDefinition(number);
  const random = mulberry32(hashSeed(`${CURRENT_RULES_VERSION}:${seed}:stage:${number}`));
  const arrivals = number === 1 ? [0, 0, 0, 0] : [];
  for (let localMs = number === 1 ? 6000 : 1000; localMs < STAGE_MS;) {
    arrivals.push(localMs);
    localMs += Math.floor(arrivalInterval(number) * (isSurgeAt(localMs) ? 0.65 : 1));
  }
  return arrivals.map((at, index) => ({
    id: `${String(number).padStart(2, '0')}-${String(index + 1).padStart(3, '0')}`,
    sizeVb: weightedPick(SIZES, SIZE_WEIGHTS, random),
    feeRateSatPerVb: weightedPick(RATES, RATE_WEIGHTS, random),
    arrivalMs: stage.startedAtMs + at,
  }));
}

export function createPanicRun(seed: string, transactions = generatePanicTransactions(seed, 1)): PanicState {
  return advanceTime({
    seed, rulesVersion: CURRENT_RULES_VERSION, stage: stageDefinition(1), elapsedMs: 0,
    status: 'playing', clearedStages: 0, transactions, spawnedCount: 0,
    slots: Array<string | null>(POOL_SLOTS).fill(null), waitingIds: [], selectedIds: [],
    blocks: [], rivalBlocks: [], rivalCursor: 0, sealReadyAtMs: 0, events: [],
  }, 0);
}

export const gameFinished = (state: PanicState): boolean => state.status === 'game-over';
export const score = (state: PanicState): number => state.blocks.reduce((sum, block) => sum + block.score, 0);
export const selectedTransactions = (state: PanicState): readonly Transaction[] => state.selectedIds.map(id => state.transactions.find(tx => tx.id === id)!);
export const availableTransactions = (state: PanicState): readonly Transaction[] => state.slots.flatMap(id => id === null ? [] : [state.transactions.find(tx => tx.id === id)!]);
export const nextRivalAt = (state: PanicState): number | undefined => state.stage.rivalAtMs[state.rivalCursor];
export const nextArrivalAt = (state: PanicState): number | undefined => state.transactions[state.spawnedCount]?.arrivalMs;
export const poolCount = (state: PanicState): number => state.slots.filter(id => id !== null).length + state.waitingIds.length;
export const cooldownRemaining = (state: PanicState): number => Math.max(0, state.sealReadyAtMs - state.elapsedMs);
export const overflowDeadline = (state: PanicState): number | undefined => state.waitingIds.length ? state.transactions.find(tx => tx.id === state.waitingIds[0])!.arrivalMs + OVERFLOW_MS : undefined;

function removeCards(state: PanicState, ids: readonly string[]): PanicState {
  const taken = new Set(ids);
  const slots = state.slots.map(id => id !== null && taken.has(id) ? null : id);
  const waitingIds = [...state.waitingIds];
  for (let index = 0; index < slots.length && waitingIds.length; index++) if (slots[index] === null) slots[index] = waitingIds.shift()!;
  return { ...state, slots, waitingIds, selectedIds: state.selectedIds.filter(id => !taken.has(id)) };
}

function blockFor(state: PanicState, transactions: readonly Transaction[], rival = false): PanicBlock {
  return {
    number: (rival ? state.rivalBlocks : state.blocks).length + 1, stage: state.stage.number,
    sealedAtMs: state.elapsedMs, transactions, sizeVb: totalSize(transactions), score: totalFees(transactions),
  };
}

/** Catch up in chronological order. Rival → arrivals → overflow → stage clear → player. */
export function advanceTime(state: PanicState, elapsedMs: number): PanicState {
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < state.elapsedMs || state.status !== 'playing') return state;
  const limit = Math.min(elapsedMs, state.stage.endsAtMs);
  let next = state;
  while (next.status === 'playing') {
    const at = Math.min(nextArrivalAt(next) ?? Infinity, nextRivalAt(next) ?? Infinity, overflowDeadline(next) ?? Infinity, next.stage.endsAtMs);
    if (at > limit) return { ...next, elapsedMs: limit };
    next = { ...next, elapsedMs: at };
    if (nextRivalAt(next) === at) {
      const transactions = bestSelection(availableTransactions(next), 500);
      const block = blockFor(next, transactions, true);
      next = { ...removeCards(next, transactions.map(tx => tx.id)), rivalBlocks: [...next.rivalBlocks, block], rivalCursor: next.rivalCursor + 1 };
    }
    while (nextArrivalAt(next) === at) {
      const tx = next.transactions[next.spawnedCount]; const slot = next.slots.indexOf(null);
      const slots = [...next.slots];
      if (slot >= 0) slots[slot] = tx.id;
      next = { ...next, spawnedCount: next.spawnedCount + 1, slots, waitingIds: slot < 0 ? [...next.waitingIds, tx.id] : next.waitingIds };
    }
    const deadline = overflowDeadline(next);
    if (deadline !== undefined && deadline <= at) return { ...next, status: 'game-over' };
    if (at === next.stage.endsAtMs) return { ...next, status: 'stage-clear', clearedStages: next.clearedStages + 1 };
  }
  return next;
}

function prepare(state: PanicState, atMs: number): PanicAction {
  if (!Number.isSafeInteger(atMs) || atMs < state.elapsedMs || atMs < 0) return { state, rejection: 'time' };
  const next = advanceTime(state, atMs);
  return { state: next, rejection: next.status === 'game-over' ? 'finished' : next.status === 'stage-clear' ? 'stage-clear' : undefined };
}

export function applySelection(state: PanicState, event: Extract<PanicEvent, { txId: string }>): PanicAction {
  const prepared = prepare(state, event.atMs); const next = prepared.state;
  if (prepared.rejection) return prepared;
  if (event.action !== 'select' && event.action !== 'deselect') return { state: next, rejection: 'action' };
  const tx = availableTransactions(next).find(tx => tx.id === event.txId);
  if (!tx) return { state: next, rejection: 'unavailable' };
  const selected = next.selectedIds.includes(event.txId);
  if ((event.action === 'select') === selected) return { state: next, rejection: 'duplicate' };
  if (event.action === 'select' && totalSize(selectedTransactions(next)) + tx.sizeVb > BLOCK_CAPACITY) return { state: next, rejection: 'capacity' };
  return { state: { ...next, selectedIds: selected ? next.selectedIds.filter(id => id !== tx.id) : [...next.selectedIds, tx.id], events: [...next.events, { ...event }] } };
}

export function toggleTransaction(state: PanicState, txId: string, atMs: number): PanicAction {
  const prepared = prepare(state, atMs);
  if (prepared.rejection) return prepared;
  return applySelection(prepared.state, { atMs, txId, action: prepared.state.selectedIds.includes(txId) ? 'deselect' : 'select' });
}

export function sealBlock(state: PanicState, atMs: number): PanicAction {
  const prepared = prepare(state, atMs); const next = prepared.state;
  if (prepared.rejection) return prepared;
  if (cooldownRemaining(next) > 0) return { state: next, rejection: 'cooldown' };
  const selected = selectedTransactions(next);
  if (!selected.length) return { state: next, rejection: 'empty' };
  const block = blockFor(next, selected);
  return { state: {
    ...removeCards(next, selected.map(tx => tx.id)), selectedIds: [], blocks: [...next.blocks, block],
    sealReadyAtMs: atMs + SEAL_RECOVERY_MS, events: [...next.events, { atMs, action: 'seal' }],
  } };
}

/** Intermissions freeze all active-time clocks, including a carried overflow countdown. */
export function continueStage(state: PanicState): PanicAction {
  if (state.status !== 'stage-clear') return { state, rejection: 'action' };
  const number = state.stage.number + 1;
  return { state: {
    ...state, stage: stageDefinition(number), status: 'playing', rivalCursor: 0,
    transactions: [...state.transactions, ...generatePanicTransactions(state.seed, number)],
    events: [...state.events, { action: 'next-stage', atMs: state.elapsedMs }],
  } };
}

export function replayPanicRun(seed: string, events: readonly PanicEvent[]): PanicState {
  let state = createPanicRun(seed);
  for (const event of events) {
    const result = event.action === 'next-stage' ? (() => {
      if (!Number.isSafeInteger(event.atMs) || event.atMs < state.elapsedMs) return { state, rejection: 'time' as const };
      const next = advanceTime(state, event.atMs);
      if (next.elapsedMs !== event.atMs) return { state: next, rejection: 'time' as const };
      return continueStage(next);
    })() : event.action === 'seal' ? sealBlock(state, event.atMs) : applySelection(state, event);
    if (result.rejection) throw new Error(`Invalid event: ${result.rejection}`);
    state = result.state;
  }
  return advanceTime(state, state.stage.endsAtMs);
}
