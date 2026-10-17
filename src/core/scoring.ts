import type { Transaction } from './transactions';

export const transactionFee = (tx: Transaction): number => tx.sizeVb * tx.feeRateSatPerVb;
export const totalFees = (transactions: readonly Transaction[]): number => transactions.reduce((sum, tx) => sum + transactionFee(tx), 0);
export const totalSize = (transactions: readonly Transaction[]): number => transactions.reduce((sum, tx) => sum + tx.sizeVb, 0);

/** Knapsack in integer vB. Used after a seal for feedback, never to award points. */
export function bestBlock(transactions: readonly Transaction[], capacity: number): number {
  const best = new Array<number>(capacity + 1).fill(0);
  for (const tx of transactions) {
    for (let size = capacity; size >= tx.sizeVb; size--) {
      best[size] = Math.max(best[size], best[size - tx.sizeVb] + transactionFee(tx));
    }
  }
  return best[capacity];
}

/** Same integer knapsack, with stable input-order ties, to choose the rival's real cards. */
export function bestSelection(transactions: readonly Transaction[], capacity: number): readonly Transaction[] {
  const best = Array.from({ length: capacity + 1 }, () => ({ fee: 0, cards: [] as Transaction[] }));
  for (const tx of transactions) {
    for (let size = capacity; size >= tx.sizeVb; size--) {
      const previous = best[size - tx.sizeVb];
      const fee = previous.fee + transactionFee(tx);
      if (fee > best[size].fee) best[size] = { fee, cards: [...previous.cards, tx] };
    }
  }
  return best[capacity].cards;
}
