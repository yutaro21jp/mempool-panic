import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunClock } from '../src/game/clock';
import { CURRENT_RULES_VERSION as RULES_VERSION } from '../src/core/config';
import { GUIDE_VERSION } from '../src/game/practice';
import { LocalRecords } from '../src/game/storage';

afterEach(() => vi.unstubAllGlobals());

describe('elapsed clock', () => {
  it('uses monotonic time and catches up wall time after device sleep', () => {
    let monotonic = 100; let wall = 10000;
    const clock = new RunClock(() => monotonic, () => wall);
    monotonic += 1000; wall += 1000; expect(clock.read()).toBe(1000);
    wall += 60000; expect(clock.read()).toBe(61000);
    wall -= 70000; monotonic += 100; expect(clock.read()).toBe(61000);
  });
});

function memoryStorage(raw: string | null = null, key = `mempool-panic:${RULES_VERSION}`): Storage {
  const values = new Map<string, string>();
  if (raw !== null) values.set(key, raw);
  return { getItem: key => values.get(key) ?? null, setItem: (key, next) => { values.set(key, next); }, removeItem: key => { values.delete(key); }, clear: () => values.clear(), key: () => null, length: 0 };
}

describe('local records', () => {
  it('defaults to English and offers the new practice to returning players without losing their best', () => {
    vi.stubGlobal('localStorage', memoryStorage(JSON.stringify({ tutorialSeen: true, best: { '2026-10-16': 94000 } })));
    const records = new LocalRecords();
    expect(records.data.language).toBe('en');
    expect(records.data.guideVersion).toBe(0);
    expect(records.best('2026-10-16')).toBe(94000);
    records.data.language = 'ja'; records.data.guideVersion = GUIDE_VERSION; records.save();
    const restored = new LocalRecords();
    expect(restored.data.language).toBe('ja');
    expect(restored.data.guideVersion).toBe(GUIDE_VERSION);
    expect(restored.best('2026-10-16')).toBe(94000);
  });
  it('persists only the higher daily score and tutorial/sound preferences', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const records = new LocalRecords();
    records.data.tutorialSeen = true; records.data.sound = false;
    expect(records.record('2026-10-16', 24000)).toEqual({ previous: 0, isBest: true });
    expect(records.record('2026-10-16', 1000).isBest).toBe(false);
    const restored = new LocalRecords();
    expect(restored.best('2026-10-16')).toBe(24000);
    expect(restored.best('2026-10-17')).toBe(0);
    expect(restored.data.sound).toBe(false); expect(restored.data.tutorialSeen).toBe(true); expect(restored.data.runs).toBe(2);
  });
  it('carries language and sound from the old game, while keeping scores and guide completion separate', () => {
    const old = JSON.stringify({ language: 'ja', sound: false, guideVersion: 2, runs: 10, best: { '2026-10-16': 99_000 } });
    vi.stubGlobal('localStorage', memoryStorage(old, 'mempool-panic:mvp-1'));
    const records = new LocalRecords();
    expect(records.data.language).toBe('ja'); expect(records.data.sound).toBe(false);
    expect(records.data.guideVersion).toBe(0); expect(records.data.runs).toBe(0);
    expect(records.best('2026-10-16')).toBe(0);
    records.record('2026-10-16', 34_000);
    expect(new LocalRecords().best('2026-10-16')).toBe(34_000);
    expect(localStorage.getItem('mempool-panic:mvp-1')).toBe(old);
  });
  it('ranks cleared stages before fee totals, and uses fees to break equal-stage records', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const records = new LocalRecords();
    expect(records.record('2026-10-16', 99_000, 2).isBest).toBe(true);
    expect(records.record('2026-10-16', 120_000, 1).isBest).toBe(false);
    expect(records.best('2026-10-16')).toBe(99_000);
    expect(records.record('2026-10-16', 60_000, 3).isBest).toBe(true);
    expect(records.bestStage('2026-10-16')).toBe(3); expect(records.best('2026-10-16')).toBe(60_000);
    expect(records.record('2026-10-16', 70_000, 3).isBest).toBe(true);
    expect(records.record('2026-10-16', 65_000, 3).isBest).toBe(false);
    const restored = new LocalRecords();
    expect(restored.bestStage('2026-10-16')).toBe(3); expect(restored.best('2026-10-16')).toBe(70_000);
  });
  it('recovers from corrupt or unavailable storage without preventing play', () => {
    vi.stubGlobal('localStorage', memoryStorage('{broken'));
    const corrupt = new LocalRecords(); expect(corrupt.best('2026-10-16')).toBe(0);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); } });
    const denied = new LocalRecords(); expect(denied.available).toBe(false);
    expect(() => denied.record('2026-10-16', 4000)).not.toThrow(); expect(denied.best('2026-10-16')).toBe(4000);
  });
  it('discards malformed saved scores and counters', () => {
    vi.stubGlobal('localStorage', memoryStorage(JSON.stringify({ runs: -1, best: { '2026-10-16': -1, '2026-10-17': '123', 'bad': 123, '2026-10-18': 100.5, '2026-10-19': 5000 } })));
    const records = new LocalRecords();
    expect(records.data.runs).toBe(0); expect(records.data.best).toEqual({ '2026-10-19': 5000 });
  });
});
