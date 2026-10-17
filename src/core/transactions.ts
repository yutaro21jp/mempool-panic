import { ARRIVAL_MS, CURRENT_RULES_VERSION, INITIAL_TX_COUNT, RATES, RATE_WEIGHTS, RULES_VERSION, SIZES, SIZE_WEIGHTS, STAGE_TX_COUNT, SUPPORTED_RULES, TX_COUNT } from './config';
import { hashSeed, mulberry32, weightedPick } from './rng';

export interface Transaction {
  readonly id: string;
  readonly sizeVb: number;
  readonly feeRateSatPerVb: number;
  readonly arrivalMs: number;
}

export function generateTransactions(seed: string, rulesVersion = RULES_VERSION): readonly Transaction[] {
  if (!(SUPPORTED_RULES as readonly string[]).includes(rulesVersion)) throw new Error('Unsupported rules version');
  const random = mulberry32(hashSeed(`${rulesVersion}:${seed}`));
  return Array.from({ length: rulesVersion === RULES_VERSION ? STAGE_TX_COUNT : TX_COUNT }, (_, index) => ({
    id: String(index + 1).padStart(3, '0'),
    sizeVb: weightedPick(SIZES, SIZE_WEIGHTS, random),
    feeRateSatPerVb: weightedPick(RATES, RATE_WEIGHTS, random),
    arrivalMs: index < INITIAL_TX_COUNT ? 0 : (index - INITIAL_TX_COUNT + 1) * ARRIVAL_MS,
  }));
}

export function dailyChallenge(date = new Date()): { date: string; seed: string; rulesVersion: string } {
  const day = date.toISOString().slice(0, 10);
  return { date: day, seed: `daily:${day}`, rulesVersion: CURRENT_RULES_VERSION };
}
