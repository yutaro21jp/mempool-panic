import { transactionFee } from '../core/scoring';
import type { Transaction } from '../core/transactions';
import { getLanguage, text } from '../i18n';

export const format = (value: number): string => value.toLocaleString('en-US');
export const time = (ms: number): string => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};
export const rateClass = (rate: number): string => rate >= 40 ? 'high' : rate >= 20 ? 'medium' : 'low';

export function cardContent(tx: Transaction): string {
  const t = text();
  return `<span class="tx-top"><span class="tx-id">${t.txLabel} #${tx.id}</span><span class="tx-state" aria-hidden="true">＋</span></span>
    <span class="card-points"><span class="tx-label">${t.points}</span><strong>${format(transactionFee(tx))}</strong></span>
    <span class="card-space"><span>${t.size}</span><strong>${tx.sizeVb}<small> ${t.sizeUnit}</small></strong></span>`;
}

export function cardLabel(tx: Transaction): string {
  return getLanguage() === 'ja' ? `カード${tx.id}、${format(transactionFee(tx))}点、容量${tx.sizeVb} vB` : `Card ${tx.id}, ${format(transactionFee(tx))} points, ${tx.sizeVb} space`;
}

export function makeCard(tx: Transaction): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `tx-card rate-${rateClass(tx.feeRateSatPerVb)}`;
  button.dataset.action = 'tx';
  button.dataset.txId = tx.id;
  button.dataset.size = String(tx.sizeVb);
  button.dataset.rate = String(tx.feeRateSatPerVb);
  button.dataset.fee = String(transactionFee(tx));
  button.setAttribute('aria-label', cardLabel(tx));
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = cardContent(tx);
  return button;
}

export function packingCells(transactions: readonly Transaction[]): string {
  const cells = transactions.flatMap(tx => Array.from({ length: tx.sizeVb / 50 }, (_, index) => `<i class="packed-cell rate-${rateClass(tx.feeRateSatPerVb)}" title="#${tx.id}" aria-hidden="true">${index === 0 ? tx.id : ''}</i>`));
  while (cells.length < 20) cells.push('<i aria-hidden="true"></i>');
  return cells.join('');
}
