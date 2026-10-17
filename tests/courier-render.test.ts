// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCourier, SPARSE_COURIER_RULES, visiblePackets } from '../src/core/courier';
import { envelopeSize } from '../src/core/tx-effects';
import { RunRenderer } from '../src/flow/render';

vi.mock('../src/flow/night-city', () => ({ NightCity: class { draw() {} }, readNightCityPalette: () => ({}) }));
vi.mock('../src/flow/badger', () => ({ drawBadger() {} }));
afterEach(() => vi.restoreAllMocks());

describe('missed envelope rendering at the screen edge', () => {
  it.each([320,800])('keeps the last pixel of a large stacked envelope visible on a %spx screen', width => {
    let state = createCourier();
    for (let seed = 0; seed < 100; seed++) {
      state = createCourier(seed,SPARSE_COURIER_RULES);
      if (visiblePackets(state).find(p => p.interior && p.platformIndex === 3)?.effect.body === 'large') break;
    }
    const packet = visiblePackets(state).find(p => p.interior && p.platformIndex === 3)!;
    expect(packet.effect.body).toBe('large'); expect(packet.transactions).toHaveLength(2);
    const size = envelopeSize(packet.effect), stack = (packet.transactions.length - 1) * 5;
    state.resolvedPacketKeys = visiblePackets(state).map(p => p.key);
    state.missedPacketKeys = [packet.key]; state.pending = [];
    state.x = packet.x + Math.min(128,width*.28) + size.width/2 + stack - 1;
    const canvas = document.createElement('canvas');
    const fillRect = vi.fn();
    const context = { fillRect, setTransform() {}, beginPath() {}, lineTo() {}, moveTo() {}, closePath() {}, fill() {} };
    vi.spyOn(canvas,'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(canvas,'getBoundingClientRect').mockReturnValue({width,height:340} as DOMRect);
    const renderer = new RunRenderer(canvas);
    renderer.draw(state,true,false);
    const envelopeRects = () => fillRect.mock.calls.filter(([, , w, h]) => w === size.width && h === size.height);
    expect(envelopeRects()).toContainEqual([1-size.width,packet.y-size.height/2-stack,size.width,size.height]);
    fillRect.mockClear(); state.x += 2; renderer.draw(state,true,false);
    expect(envelopeRects()).toHaveLength(0);
  });
});
