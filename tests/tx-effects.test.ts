import { describe, expect, it } from 'vitest';
import { advanceCourier, courierBodyScale, courierMotionSpeed, createCourier, jumpCourier, nextCourierPlatform, pickupRadius, visiblePackets, type CourierState } from '../src/core/courier';
import { EFFECT_KINDS, EFFECT_MS, bodyScale, effectFor, effectKind, packetEffect, shuffledPacketEffect, tempoScale, type TxEffect, type TxEffectKind } from '../src/core/tx-effects';
import { GROUND_Y, RUNNER_SIZE, STEP_MS } from '../src/core/runner';

function flat(effect?: TxEffect, expiresAt = 10000): CourierState {
  const state = createCourier();
  state.platforms = [{ ...state.platforms[0], width: 20000 }];
  if (effect) state.effect = { ...effect, expiresAt };
  return state;
}
function flight(effect?: TxEffect) {
  let state = jumpCourier(flat(effect), 0), peak = state.y;
  do { state = advanceCourier(state, state.elapsedMs + STEP_MS); peak = Math.min(peak, state.y); } while (!state.grounded && state.elapsedMs < 1000);
  expect(state.grounded).toBe(true);
  return { distance: state.x - 80, peak, duration: state.elapsedMs };
}

describe('one readable effect per TX pickup', () => {
  it('balances actual envelopes in bags of eight and never places three identical kinds in a row, including across bags', () => {
    let pairs = 0;
    const pairedKinds = new Set<TxEffectKind>();
    for (const seed of [...Array.from({length:16},(_,n)=>n),42,2026,0xffffffff]) {
      const state = createCourier(seed);
      while (state.platforms.length < 420) state.platforms.push(nextCourierPlatform(state.platforms.at(-1)!));
      const kinds = visiblePackets(state).map(packet => effectKind(packet.effect));
      for (let i = 0; i + 8 <= kinds.length; i += 8) {
        for (const [kind,count] of Object.entries({fast:3,slow:3,large:1,small:1})) expect(kinds.slice(i,i+8).filter(k=>k===kind)).toHaveLength(count);
      }
      for (let i = 0; i < kinds.length; i++) {
        expect(shuffledPacketEffect(seed,i)).toEqual(effectFor(kinds[i]));
        if (i && kinds[i] === kinds[i-1]) { pairs++;pairedKinds.add(kinds[i]); }
        if (i >= 2) expect(kinds.slice(i-2,i+1).every(k=>k===kinds[i])).toBe(false);
      }
      const afterPruning = { ...state, platforms: state.platforms.slice(80) };
      const original = new Map(visiblePackets(state).map(packet=>[packet.key,packet.effect]));
      for (const packet of visiblePackets(afterPruning)) expect(packet.effect).toEqual(original.get(packet.key));
    }
    expect(pairs).toBeGreaterThan(50);
    expect([...pairedKinds].sort()).toEqual([...EFFECT_KINDS].sort());
  });
  it('randomizes four single effects with a stable seed without randomizing the terrain', () => {
    const seen = new Set<string>();
    for (let key = 0; key < 100; key++) {
      const effect = packetEffect(42, key);
      expect(packetEffect(42, key)).toEqual(effect);
      expect(Object.keys(effect)).toHaveLength(1);
      seen.add(effectKind(effect));
    }
    expect([...seen].sort()).toEqual([...EFFECT_KINDS].sort());
    expect(createCourier(1).platforms).toEqual(createCourier(2).platforms);
    expect(visiblePackets(createCourier(1)).map(p=>p.effect)).not.toEqual(visiblePackets(createCourier(2)).map(p=>p.effect));
  });
  it('keeps tempo and body independent, with neutral defaults for the other property', () => {
    expect(tempoScale()).toBe(1); expect(bodyScale()).toBe(1);
    expect(tempoScale(effectFor('fast'))).toBe(1.2); expect(tempoScale(effectFor('slow'))).toBe(.8);
    expect(bodyScale(effectFor('large'))).toBe(1.3); expect(bodyScale(effectFor('small'))).toBe(.8);
    expect(bodyScale(effectFor('fast'))).toBe(1); expect(bodyScale(effectFor('slow'))).toBe(1);
    expect(tempoScale(effectFor('large'))).toBe(1); expect(tempoScale(effectFor('small'))).toBe(1);
  });
  it.each(EFFECT_KINDS)('%s preserves the jump height and reachable distance', kind => {
    const normal = flight(), changed = flight(effectFor(kind));
    expect(Math.abs(changed.distance - normal.distance)).toBeLessThan(3);
    expect(Math.abs(changed.peak - normal.peak)).toBeLessThan(3);
    if (kind === 'fast') expect(changed.duration).toBeLessThan(normal.duration);
    if (kind === 'slow') expect(changed.duration).toBeGreaterThan(normal.duration);
  });
  it.each(EFFECT_KINDS)('stage-two %s preserves jump reach and height while amplifying only its own property', kind => {
    const effect = { ...effectFor(kind), level: 2 as const }, normal = flight(), changed = flight(effect);
    expect(Math.abs(changed.distance-normal.distance)).toBeLessThan(4);
    expect(Math.abs(changed.peak-normal.peak)).toBeLessThan(4);
    expect(tempoScale(effect)).toBe(({fast:1.4,slow:.6,large:1,small:1})[kind]);
    expect(bodyScale(effect)).toBe(({fast:1,slow:1,large:1.6,small:.6})[kind]);
  });
  function collect(kind: TxEffectKind, previous?: TxEffect, expiresAt = 10000, queuedEffect?: TxEffect) {
    const seed = Array.from({length:128},(_,n)=>n).find(seed=>effectKind(visiblePackets(createCourier(seed))[0].effect)===kind)!;
    let state = createCourier(seed);
    const packet = visiblePackets(state)[0];
    state = { ...state, x: packet.x, y: packet.y - 20, grounded: false, queuedEffect, effect: previous ? {...previous,expiresAt} : undefined };
    return advanceCourier(state, STEP_MS);
  }
  function land(state: CourierState) {
    return advanceCourier({ ...state, x:80, y:GROUND_Y-RUNNER_SIZE, vy:0, grounded:true }, state.elapsedMs+STEP_MS);
  }
  it.each(EFFECT_KINDS)('strengthens the second %s on landing, resets the duration and stays capped at two', kind => {
    const first = land(collect(kind));
    expect(first.effect?.level).toBe(1);
    const second = collect(kind,first.effect);
    expect(second.queuedEffect?.level).toBe(2); expect(second.flightScale).toBe(1);
    const landed = land(second);
    expect(landed.effect?.level).toBe(2); expect(landed.effect?.expiresAt).toBe(landed.elapsedMs+EFFECT_MS);
    // Skipping intervening envelopes can still produce a third collected kind.
    expect(land(collect(kind,landed.effect)).effect?.level).toBe(2);
  });
  it('replaces a different kind, resets an expired effect and combines consecutive pickups queued within one flight', () => {
    expect(collect('fast', {body:'large',level:2}).queuedEffect).toEqual({tempo:'fast',level:1});
    expect(collect('fast', {tempo:'fast'}, STEP_MS).queuedEffect?.level).toBe(1);
    expect(collect('fast', undefined, 10000, {tempo:'fast',level:1}).queuedEffect?.level).toBe(2);
    expect(collect('fast', {tempo:'fast'}, 10000, {body:'small',level:2}).queuedEffect).toEqual({tempo:'fast',level:1});
  });
  it('shows packet size in the receipt without making size or fee select speed', () => {
    const found = new Map<string, number>();
    const feeRates = new Set<number>();
    for (let seed = 0; seed < 64; seed++) {
      const packet = visiblePackets(createCourier(seed))[0];
      found.set(effectKind(packet.effect), packet.transactions[0].sizeVb);
      feeRates.add(packet.transactions[0].feeRate);
      expect(packet.transactions[0].fee).toBe(packet.transactions[0].sizeVb * packet.transactions[0].feeRate);
    }
    expect(Object.fromEntries(found)).toEqual({ fast: 200, slow: 200, large: 280, small: 140 });
    expect(feeRates.size).toBe(1); // Same packet, different seeded effects, same sat/vB.
  });
  it('queues a pickup until landing, then activates just that effect for three seconds', () => {
    let state = jumpCourier(advanceCourier(createCourier(42), 1088), 1088);
    for (let n = 0; n < 100 && !state.queuedEffect; n++) state = advanceCourier(state, state.elapsedMs + STEP_MS);
    expect(state.queuedEffect).toBeDefined(); expect(state.grounded).toBe(false);
    expect(state.effect).toBeUndefined(); expect(state.flightScale).toBe(1); expect(courierBodyScale(state)).toBe(1);
    const queued = state.queuedEffect!;
    while (!state.grounded && state.status === 'playing') state = advanceCourier(state, state.elapsedMs + STEP_MS);
    expect(state.effect).toEqual({ ...queued, expiresAt: state.elapsedMs + EFFECT_MS });
    expect(state.queuedEffect).toBeUndefined();
  });
  it('defers expiry until landing and restores normal motion afterwards', () => {
    let state = jumpCourier(flat(effectFor('fast'), 100), 0);
    state = advanceCourier(state, 160);
    expect(state.grounded).toBe(false); expect(state.effect?.tempo).toBe('fast');
    expect(state.flightScale).toBe(1.2); expect(courierMotionSpeed(state)).toBe(252);
    while (!state.grounded) state = advanceCourier(state, state.elapsedMs + STEP_MS);
    expect(state.effect).toBeUndefined(); expect(courierMotionSpeed(state)).toBe(210);
    const expired = advanceCourier(flat(effectFor('slow'), 3000), 3000);
    expect(expired.effect).toBeUndefined(); expect(courierMotionSpeed(expired)).toBe(210);
  });
  it('enlarges only the collection reach while preserving floor support and scoring', () => {
    const packet = visiblePackets(createCourier())[0];
    const normal = flat(), large = flat(effectFor('large')), small = flat(effectFor('small'));
    expect(pickupRadius(large, packet)).toBeGreaterThan(pickupRadius(normal, packet));
    expect(pickupRadius(small, packet)).toBeLessThan(pickupRadius(normal, packet));
    for (const state of [normal, large, small]) {
      const moved = advanceCourier(state, 800);
      expect(moved.x).toBeCloseTo(248); expect(moved.grounded).toBe(true); expect(moved.score).toBe(0);
    }
  });
  it('rejects invalid seeds rather than silently producing a different replay', () => {
    for (const seed of [-1, 1.5, NaN, Infinity, 0x100000000]) expect(()=>createCourier(seed)).toThrow('Invalid effect seed');
    expect(createCourier(0xffffffff).effectSeed).toBe(0xffffffff);
  });
});
