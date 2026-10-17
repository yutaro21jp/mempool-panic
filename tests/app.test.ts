// @vitest-environment jsdom
// Functional DOM checks. Phaser drawing and audio are stubbed; this is not visual/browser QA.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MempoolPanic } from '../src/game/app';

vi.mock('../src/game/block-visual', () => ({ createBlockVisual: () => ({ update: vi.fn(), destroy: vi.fn() }) }));
vi.mock('../src/game/audio', () => ({ ArcadeAudio: class {
  constructor(public enabled: boolean) {} music() {} destroy() {}
  unlock() {} play() {} toggle() { this.enabled = !this.enabled; return this.enabled; }
} }));

let game: MempoolPanic;
let root: HTMLDivElement;
const click = (selector: string) => {
  const element = root.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  element.click();
};
const value = (selector: string) => Number((root.querySelector(selector)?.textContent ?? '').replace(/[^0-9]/g, ''));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00Z') });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); } });
  localStorage.clear(); document.body.innerHTML = '<div id="app"></div>';
  root = document.querySelector<HTMLDivElement>('#app')!; game = new MempoolPanic(root);
});

afterEach(() => { game.destroy(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function completePractice(): void {
  click('[data-action=play]'); click('[data-tx-id=A]'); click('[data-action=tutorial-next]');
  click('[data-tx-id=B]'); click('[data-tx-id=C]'); click('[data-action=tutorial-next]');
  expect(value('#practice-banked')).toBe(0);
  expect(root.querySelector('#practice-pressure')?.textContent).toContain('7 / 6');
  click('[data-action=practice-seal]'); expect(value('#practice-banked')).toBe(20_000);
  click('[data-action=tutorial-next]'); click('[data-action=practice-rival]');
  expect(value('#tutorial-fee')).toBe(0); expect(value('#practice-banked')).toBe(20_000);
  click('[data-action=tutorial-next]'); click('[data-action=practice-overflow]');
  expect(root.querySelector('#practice-pressure')?.textContent).toContain('JAMMED');
  click('[data-action=tutorial-next]');
}

function fillAndSeal(): number {
  const cards = [...root.querySelectorAll<HTMLButtonElement>('#tx-grid button')].map(node => ({ node, size: Number(node.dataset.size), fee: Number(node.dataset.fee) }));
  const best = Array.from({ length: 1001 }, () => ({ fee: 0, cards: [] as typeof cards }));
  for (const card of cards) for (let size = 1000; size >= card.size; size--) {
    const fee = best[size - card.size].fee + card.fee;
    if (fee > best[size].fee) best[size] = { fee, cards: [...best[size - card.size].cards, card] };
  }
  for (const card of cards) if (card.node.getAttribute('aria-pressed') === 'true' && !best[1000].cards.includes(card)) card.node.click();
  for (const card of best[1000].cards) if (card.node.getAttribute('aria-pressed') !== 'true') card.node.click();
  click('[data-action=seal]'); return best[1000].fee;
}

describe('panic interface wiring', () => {
  it('teaches the actual loop, then starts four cards in six fixed positions with no sorting or suggested picks', () => {
    completePractice();
    expect(root.querySelectorAll('.tx-slot')).toHaveLength(6);
    expect(root.querySelectorAll('#tx-grid button')).toHaveLength(4);
    expect(root.querySelector('select')).toBeNull(); expect(root.querySelector('.rival-risk')).toBeNull();
    expect(root.querySelector('#tx-grid .card-efficiency')).toBeNull();
    expect(value('#score')).toBe(0); expect(value('#round')).toBe(1);
    expect(JSON.parse(localStorage.getItem('mempool-panic:panic-1')!).runs).toBe(0);
    expect(root.querySelector('#run-timer')?.textContent).toBe('01:00');
  });
  it('banks immediately, leaves the stage running, and enables the next seal after four seconds', () => {
    click('[data-action=skip]');
    const first = root.querySelector<HTMLButtonElement>('#tx-grid button')!;
    const fee = Number(first.dataset.fee); first.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true }));
    expect(value('#score')).toBe(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }));
    expect(value('#score')).toBe(fee); expect(root.querySelector('.stage-clear-screen')).toBeNull();
    expect(root.querySelector('#seal-label')?.textContent).toContain('00:04');
    const next = root.querySelector<HTMLButtonElement>('#tx-grid button')!; next.click();
    expect(root.querySelector<HTMLButtonElement>('[data-action=seal]')!.disabled).toBe(true);
    vi.advanceTimersByTime(4100);
    expect(root.querySelector<HTMLButtonElement>('[data-action=seal]')!.disabled).toBe(false);
    expect(root.querySelector('#seal-label')?.textContent).toBe('SEAL BLOCK');
  });
  it('shows a real countdown and game over, and translating the result never saves it twice', () => {
    click('[data-action=skip]'); vi.advanceTimersByTime(12_000);
    expect(root.querySelector('#panic-pressure')?.classList.contains('is-danger')).toBe(true);
    expect(root.querySelector('#pressure-status')?.textContent).toContain('GAME OVER IN');
    vi.advanceTimersByTime(6000);
    expect(root.querySelector('#final-stages')?.textContent).toBe('00'); expect(value('#final-score')).toBe(0);
    const before = JSON.parse(localStorage.getItem('mempool-panic:panic-1')!).runs;
    click('[data-action=language]'); click('[data-action=language]');
    expect(JSON.parse(localStorage.getItem('mempool-panic:panic-1')!).runs).toBe(before);
    let firstHand = '';
    for (let retry = 0; retry < 10; retry++) {
      click('[data-action=retry]');
      expect(root.querySelectorAll('#tx-grid button')).toHaveLength(4);
      expect(value('#score')).toBe(0);
      const hand = [...root.querySelectorAll<HTMLButtonElement>('#tx-grid button')].map(node => [node.dataset.txId, node.dataset.size, node.dataset.fee]);
      if (!retry) firstHand = JSON.stringify(hand); else expect(JSON.stringify(hand)).toBe(firstHand);
      vi.setSystemTime(Date.now() + 18_000); window.dispatchEvent(new Event('pageshow'));
      expect(root.querySelector('#final-stages')?.textContent).toBe('00');
    }
  });
  it('keeps the selected hand and active time across language changes and the shared learning header', () => {
    click('[data-action=skip]');
    const first = root.querySelector<HTMLButtonElement>('#tx-grid button')!;
    const id = first.dataset.txId; const fee = Number(first.dataset.fee); first.click();
    vi.advanceTimersByTime(1000); click('[data-action=language]');
    expect(value('#draft-fees')).toBe(fee);
    click('[data-action=help]'); click('.help-footnote');
    expect(root.querySelectorAll('.masthead')).toHaveLength(1);
    expect(root.querySelectorAll('.app-footer')).toHaveLength(1);
    click('.note-topics [data-note="0"]');
    expect(root.querySelectorAll('.note-terms dt')).toHaveLength(2);
    vi.advanceTimersByTime(1000); click('.arcade-brand');
    expect(root.querySelector(`#tx-grid [data-tx-id="${id}"]`)?.getAttribute('aria-pressed')).toBe('true');
    expect(value('#draft-fees')).toBe(fee); expect(root.querySelector('#run-timer')?.textContent).toBe('00:58');
  });
  it('survives a full stage by processing cards, freezes the intermission, and carries the queue to stage two', () => {
    click('[data-action=skip]');
    for (let step = 0; step < 60 && !root.querySelector('.stage-clear-screen'); step++) {
      const count = value('#pool-count');
      if (count >= 56 && !root.querySelector<HTMLButtonElement>('[data-action=seal]')!.disabled) fillAndSeal();
      else if (root.querySelectorAll('#tx-grid button').length >= 5) fillAndSeal();
      vi.advanceTimersByTime(1000);
      if (root.querySelector('#final-score')) throw new Error('Agent jammed the pool');
    }
    expect(root.querySelector('.stage-clear-screen')).not.toBeNull();
    const score = value('.clear-bank'); expect(score).toBeGreaterThan(0);
    vi.advanceTimersByTime(120_000); expect(root.querySelector('.stage-clear-screen')).not.toBeNull();
    click('[data-action=language]'); expect(root.querySelector('.stage-clear-screen')).not.toBeNull();
    click('[data-action=next-stage]');
    expect(value('#round')).toBe(2); expect(root.querySelector('#run-timer')?.textContent).toBe('01:00');
    expect(value('#score')).toBe(score);
    vi.advanceTimersByTime(60_000);
    expect(value('#final-stages')).toBe(1);
  });
});
