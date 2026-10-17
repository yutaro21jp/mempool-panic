import { BLOCK_CAPACITY, STAGE_MS } from './config';
import { bestBlock } from './scoring';
import type { Transaction } from './transactions';

export interface StageSettings {
  readonly number: number;
  readonly targetFee: number;
  readonly durationMs: number;
  readonly rivalSealTimes: readonly number[];
  readonly rivalCapacity: number;
}

/** Targets are derived from a reachable hand before the first rival, never a lucky roll. */
export function stageSettings(number: number, transactions: readonly Transaction[]): StageSettings {
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('Invalid stage number');
  const difficulty = Math.min(number - 1, 7);
  const fraction = [0.45, 0.60, 0.70, 0.78, 0.84, 0.90, 0.94, 0.97][difficulty];
  const firstRival = [45_000, 40_000, 35_000, 30_000, 25_000, 22_000, 20_000, 20_000][difficulty];
  const interval = number < 5 ? 20_000 : number < 7 ? 18_000 : 16_000;
  const rivalSealTimes: number[] = [];
  for (let at = firstRival; at < STAGE_MS; at += interval) rivalSealTimes.push(at);
  const reachable = bestBlock(transactions.filter(tx => tx.arrivalMs <= 12_000), BLOCK_CAPACITY);
  const targetFee = Math.min(reachable, Math.max(500, Math.floor(reachable * fraction / 500) * 500));
  return { number, targetFee, durationMs: STAGE_MS, rivalSealTimes, rivalCapacity: [500, 650, 750, 850, 1000, 1000, 1000, 1000][difficulty] };
}
