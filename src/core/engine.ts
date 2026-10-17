import { BLOCK_CAPACITY, GAME_MS, RIVAL_SEAL_TIMES, RIVALS_RULES_VERSION, ROUND_COUNT, ROUND_MS, RULES_VERSION, SUPPORTED_RULES } from './config';
import { bestBlock, bestSelection, totalFees, totalSize } from './scoring';
import { stageSettings, type StageSettings } from './stages';
import { generateTransactions, type Transaction } from './transactions';

export interface SelectionEvent {
  readonly atMs: number;
  readonly txId: string;
  readonly action: 'select' | 'deselect';
}

export interface SealEvent { readonly atMs: number; readonly action: 'seal' }
export type RunEvent = SelectionEvent | SealEvent;

export interface SealedBlock {
  readonly number: number;
  readonly sealedAtMs: number;
  readonly transactions: readonly Transaction[];
  readonly sizeVb: number;
  readonly score: number;
  /** Best possible from that moment's available pool; local feedback, not a global optimal run. */
  readonly availableBest: number;
}

export interface GameState {
  readonly seed: string;
  readonly rulesVersion: string;
  readonly transactions: readonly Transaction[];
  readonly elapsedMs: number;
  readonly selectedIds: readonly string[];
  readonly blocks: readonly SealedBlock[];
  readonly rivalBlocks: readonly SealedBlock[];
  readonly events: readonly RunEvent[];
  readonly stage?: StageSettings;
}

export type Rejection = 'capacity' | 'unavailable' | 'finished' | 'time' | 'duplicate' | 'empty' | 'action' | 'target';
export interface ActionResult { state: GameState; rejection?: Rejection }

export function createGame(seed: string, rulesVersion = RULES_VERSION, transactions = generateTransactions(seed, rulesVersion), stageNumber = 1): GameState {
  if (!(SUPPORTED_RULES as readonly string[]).includes(rulesVersion)) throw new Error('Unsupported rules version');
  return { seed, rulesVersion, transactions, elapsedMs: 0, selectedIds: [], blocks: [], rivalBlocks: [], events: [], ...(rulesVersion === RULES_VERSION ? { stage: stageSettings(stageNumber, transactions) } : {}) };
}

export const createStage = (seed: string, number: number): GameState => createGame(`${seed}:stage:${number}`, RULES_VERSION, undefined, number);
export const manualSealing = (state: GameState): boolean => state.rulesVersion === RIVALS_RULES_VERSION || !!state.stage;
export const gameFinished = (state: GameState): boolean => state.blocks.length === (state.stage ? 1 : ROUND_COUNT) || state.elapsedMs >= (state.stage?.durationMs ?? GAME_MS);
export const score = (state: GameState): number => state.blocks.reduce((sum, block) => sum + block.score, 0);
export const selectedTransactions = (state: GameState): readonly Transaction[] => state.transactions.filter(tx => state.selectedIds.includes(tx.id));

export function availableTransactions(state: GameState, atMs = state.elapsedMs): readonly Transaction[] {
  const mined = new Set([...state.blocks, ...state.rivalBlocks].flatMap(block => block.transactions.map(tx => tx.id)));
  return state.transactions.filter(tx => tx.arrivalMs <= atMs && !mined.has(tx.id));
}

export const rivalSelection = (state: GameState): readonly Transaction[] => bestSelection(availableTransactions(state), state.stage?.rivalCapacity ?? BLOCK_CAPACITY);
export const nextRivalAt = (state: GameState): number | undefined => (state.stage?.rivalSealTimes ?? (state.rulesVersion === RIVALS_RULES_VERSION ? RIVAL_SEAL_TIMES : []))[state.rivalBlocks.length];

function makeBlock(state: GameState, atMs: number, transactions: readonly Transaction[], rival = false): SealedBlock {
  return {
    number: (rival ? state.rivalBlocks : state.blocks).length + 1, sealedAtMs: atMs,
    transactions, sizeVb: totalSize(transactions), score: totalFees(transactions),
    availableBest: bestBlock(availableTransactions(state, atMs), BLOCK_CAPACITY),
  };
}

/** Catch up every crossed boundary, even after a background-tab gap. Seal precedes boundary arrivals. */
export function advanceTime(state: GameState, elapsedMs: number): GameState {
  if (!Number.isFinite(elapsedMs) || elapsedMs < state.elapsedMs) return state;
  if (gameFinished(state)) return state;
  const time = Math.min(state.stage?.durationMs ?? GAME_MS, elapsedMs);
  let next = state;
  if (manualSealing(next)) {
    for (let rivalAt = nextRivalAt(next); rivalAt !== undefined && rivalAt <= time; rivalAt = nextRivalAt(next)) {
      // The rival seals before transactions arriving at that exact millisecond.
      const transactions = bestSelection(availableTransactions(next, rivalAt - 1), next.stage?.rivalCapacity ?? BLOCK_CAPACITY);
      const taken = new Set(transactions.map(tx => tx.id));
      const block = makeBlock(next, rivalAt - 1, transactions, true);
      next = { ...next, rivalBlocks: [...next.rivalBlocks, { ...block, sealedAtMs: rivalAt }], selectedIds: next.selectedIds.filter(id => !taken.has(id)) };
    }
    return time === next.elapsedMs ? next : { ...next, elapsedMs: time };
  }
  while (next.blocks.length < ROUND_COUNT && time >= (next.blocks.length + 1) * ROUND_MS) {
    const boundary = (next.blocks.length + 1) * ROUND_MS;
    const selected = selectedTransactions(next);
    const block: SealedBlock = {
      number: next.blocks.length + 1, sealedAtMs: boundary,
      transactions: selected, sizeVb: totalSize(selected), score: totalFees(selected),
      availableBest: bestBlock(availableTransactions(next, boundary - 1), BLOCK_CAPACITY),
    };
    next = { ...next, blocks: [...next.blocks, block], selectedIds: [] };
  }
  return time === next.elapsedMs ? next : { ...next, elapsedMs: time };
}

/** Explicit actions make recorded runs replayable by a future Worker. */
export function applySelection(state: GameState, event: SelectionEvent): ActionResult {
  if (!Number.isSafeInteger(event.atMs) || event.atMs < state.elapsedMs || event.atMs < 0) return { state, rejection: 'time' };
  const next = advanceTime(state, event.atMs);
  if (gameFinished(next)) return { state: next, rejection: 'finished' };
  if (event.action !== 'select' && event.action !== 'deselect') return { state: next, rejection: 'action' };
  const tx = availableTransactions(next).find(item => item.id === event.txId);
  if (!tx) return { state: next, rejection: 'unavailable' };
  const selected = next.selectedIds.includes(tx.id);
  if ((event.action === 'select') === selected) return { state: next, rejection: 'duplicate' };
  if (event.action === 'select' && totalSize(selectedTransactions(next)) + tx.sizeVb > BLOCK_CAPACITY) return { state: next, rejection: 'capacity' };
  return { state: {
    ...next,
    selectedIds: event.action === 'select' ? [...next.selectedIds, tx.id] : next.selectedIds.filter(id => id !== tx.id),
    events: [...next.events, { ...event }],
  } };
}

/** A draft is never a reservation: only sealing banks its fees and removes its cards. */
export function sealBlock(state: GameState, atMs: number): ActionResult {
  if (!Number.isSafeInteger(atMs) || atMs < state.elapsedMs || atMs < 0) return { state, rejection: 'time' };
  const next = advanceTime(state, atMs);
  if (gameFinished(next)) return { state: next, rejection: 'finished' };
  if (!manualSealing(next)) return { state: next, rejection: 'action' };
  const selected = selectedTransactions(next);
  if (!selected.length) return { state: next, rejection: 'empty' };
  if (next.stage && totalFees(selected) < next.stage.targetFee) return { state: next, rejection: 'target' };
  return { state: { ...next, blocks: [...next.blocks, makeBlock(next, atMs, selected)], selectedIds: [], events: [...next.events, { action: 'seal', atMs }] } };
}

export function toggleTransaction(state: GameState, txId: string, atMs: number): ActionResult {
  const next = advanceTime(state, atMs);
  return applySelection(next, { txId, atMs, action: next.selectedIds.includes(txId) ? 'deselect' : 'select' });
}

export function replayRun(seed: string, events: readonly RunEvent[], rulesVersion = RULES_VERSION, stageNumber = 1): GameState {
  let state = createGame(seed, rulesVersion, undefined, stageNumber);
  for (const event of events) {
    const result = event.action === 'seal' ? sealBlock(state, event.atMs) : applySelection(state, event);
    if (result.rejection) throw new Error(`Invalid event: ${result.rejection}`);
    state = result.state;
  }
  return advanceTime(state, GAME_MS);
}
