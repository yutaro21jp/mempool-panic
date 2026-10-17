import { describe, expect, it } from 'vitest';
import { advanceCourier, batchSize, BALANCED_COURIER_RULES, COURIER_RULES, LEGACY_COURIER_RULES, SPARSE_COURIER_RULES, courierSpeed, createCourier, displayPackets, isRushSection, jumpCourier, nextCourierPlatform, oldestConfirmations, replayCourier, waitingCount, visiblePackets, type CourierState, type CourierRules } from '../src/core/courier';
import { STEP_MS } from '../src/core/runner';

function drive(untilIndex: number, fixedOffset?: number, collectInterior = true, seed = 0, rules: CourierRules = COURIER_RULES): CourierState {
  let state = createCourier(seed,rules);
  for (let i = 0; i < 400_000 && state.status === 'playing' && state.landedIndex < untilIndex; i++) {
    const platform = state.platforms.find(p => p.index === state.landedIndex)!;
    const next = state.platforms.find(p => p.index === state.landedIndex + 1)!;
    const gap = next.x - platform.x - platform.width;
    const reach = courierSpeed(state) * .512;
    const offset = fixedOffset ?? (next.width < 90 ? reach - gap - next.width * .45 : gap > reach * .72 ? 8 : 32);
    const interior = collectInterior ? visiblePackets(state).find(p => p.interior && p.platformIndex === state.landedIndex) : undefined;
    if (state.grounded && (interior ? state.x >= interior.x - courierSpeed(state) * .25 : platform.x + platform.width - state.x <= offset)) state = jumpCourier(state, state.elapsedMs);
    state = advanceCourier(state, state.elapsedMs + STEP_MS);
  }
  return state;
}

describe('Badger courier scoring and authored course', () => {
  it('adds four physical envelopes per twelve sections without changing terrain, TX identities or load goals',()=>{
    const current=createCourier(42),old=createCourier(42,SPARSE_COURIER_RULES);
    for(const state of [current,old])while(state.platforms.length<36)state.platforms.push(nextCourierPlatform(state.platforms.at(-1)!));
    const packets=visiblePackets(current),prior=visiblePackets(old);
    expect(packets).toHaveLength(34);expect(prior).toHaveLength(30);
    expect(current.platforms).toEqual(old.platforms);
    expect(packets.flatMap(p=>p.transactions.map(tx=>tx.id)).sort()).toEqual(prior.flatMap(p=>p.transactions.map(tx=>tx.id)).sort());
    for(const platform of current.platforms){
      const inside=packets.filter(p=>p.interior && p.platformIndex===platform.index);
      if(inside.length===2)expect(platform.width).toBeGreaterThanOrEqual(440);
      expect(new Set(inside.map(p=>p.key)).size).toBe(inside.length);
    }
    expect(batchSize(3)).toBe(5);expect(batchSize(9)).toBe(8);
  });
  it('banks no score for a pickup or a blue landing; confirms the first full load once', () => {
    const blue = drive(1);
    expect(blue.delivered).toBe(0); expect(blue.score).toBe(0); expect(blue.pending).toHaveLength(2);
    const state = drive(2), last = state.deliveries.at(-1)!;
    expect(last.transactions).toHaveLength(3); expect(state.delivered).toBe(3); expect(last.complete).toBe(true);
    expect(state.score).toBe(4); expect(state.bonusPoints).toBe(1); expect(state.pending).toHaveLength(0);
    expect(last.transactions.map(tx => [tx.sizeVb, tx.feeRate, tx.fee])).toEqual([[140,2,280],[200,5,1000],[200,5,1000]]);
    expect(last.fees).toBe(2280); expect(last.fees).toBe(last.transactions.reduce((sum, tx) => sum + tx.sizeVb * tx.feeRate, 0));
    expect(oldestConfirmations(state)).toBe(1);
  });
  it('uses new transaction identities and adds depth without charging or scoring old TXs again', () => {
    const state = drive(5);
    expect(state.status).toBe('playing'); expect(state.confirmations).toBe(2); expect(oldestConfirmations(state)).toBe(2);
    expect(new Set(state.deliveries.flatMap(d => d.transactions.map(tx => tx.id))).size).toBe(state.delivered);
    expect(state.score).toBe(state.delivered + state.bonusPoints);
    expect(state.feesInBlocks).toBe(state.deliveries.reduce((sum, d) => sum + d.fees, 0));
  });
  it('adds real interior jumps for multiple TXs on long waiting areas, while allowing them to be skipped', () => {
    const before = drive(3), packets = visiblePackets(before).filter(p => p.interior && p.platformIndex === 3);
    expect(packets).toHaveLength(2); expect(packets.flatMap(p=>p.transactions)).toHaveLength(2);
    expect(packets[0].x).toBeGreaterThan(before.x);expect(packets[1].x-packets[0].x).toBeGreaterThan(courierSpeed(before)*.512);
    let skipped = before;
    for (let n = 0; n < 1000 && !packets.every(packet=>skipped.resolvedPacketKeys.includes(packet.key)); n++) skipped = advanceCourier(skipped, skipped.elapsedMs + STEP_MS);
    expect(packets.every(packet=>skipped.missedPacketKeys.includes(packet.key))).toBe(true);
    expect(skipped.status).toBe('playing'); expect(skipped.leftWaiting).toBe(2); expect(skipped.score).toBe(before.score);
    const collected = drive(5);
    expect(collected.jumps).toBe(7); expect(collected.deliveries.at(-1)?.transactions).toHaveLength(5);
    expect(collected.deliveries.at(-1)?.complete).toBe(true); expect(collected.score).toBe(11);
  });
  it('requires different jump timings: fixed near-edge jumps eventually fail, reading the course survives', () => {
    const fixed = drive(100, 32);
    expect(fixed.status).toBe('game-over'); expect(fixed.landedIndex).toBeGreaterThanOrEqual(3); expect(fixed.landedIndex).toBeLessThan(30);
    const adaptive = drive(300);
    expect(adaptive.status, `fell at platform ${adaptive.landedIndex}`).toBe('playing'); expect(adaptive.landedIndex).toBe(300);
    expect(adaptive.platforms.length).toBeLessThan(24); expect(adaptive.deliveries.length).toBeLessThanOrEqual(12);
    expect(adaptive.resolvedPacketKeys.length).toBeLessThan(24);
    expect(adaptive.missedPacketKeys.length).toBeLessThan(24);
  });
  it('keeps missed envelopes drawable after passing, while collected envelopes disappear and neither can be collected twice', () => {
    let state = drive(3);
    const packet = visiblePackets(state).find(p => p.interior && p.platformIndex === 3)!;
    while (!state.missedPacketKeys.includes(packet.key) && state.status === 'playing') state = advanceCourier(state, state.elapsedMs + STEP_MS);
    expect(state.status).toBe('playing');
    expect(displayPackets(state).some(p => p.key === packet.key)).toBe(true);
    expect(visiblePackets(state).some(p => p.key === packet.key)).toBe(false);
    const pending = state.pending, score = state.score, waiting = state.leftWaiting;
    state = advanceCourier(state, state.elapsedMs + 80);
    expect(state.leftWaiting).toBe(waiting); expect(state.pending).toEqual(pending); expect(state.score).toBe(score);
    expect(state.missedPacketKeys.filter(key => key === packet.key)).toHaveLength(1);
    expect(displayPackets(state).some(p => p.key === packet.key)).toBe(true);
    const collected = drive(1);
    expect(collected.resolvedPacketKeys).toContain(5);
    expect(collected.missedPacketKeys).not.toContain(5);
    expect(displayPackets(collected).some(p => p.key === 5)).toBe(false);
  });
  it('ramps rush speed smoothly, caps speed, and offers eight TXs in fixed rush sections', () => {
    expect(batchSize(0)).toBe(3); expect(batchSize(9)).toBe(8); expect(isRushSection(9)).toBe(true);
    expect(isRushSection(12)).toBe(false); expect(courierSpeed({ landedIndex: 999, rushBlend: 1 })).toBe(290);
    let state = drive(9), previous = courierSpeed(state);
    expect(state.status).toBe('playing');
    for (let n = 0; n < 40; n++) {
      state = advanceCourier(state, state.elapsedMs + 8); const speed = courierSpeed(state);
      expect(speed - previous).toBeLessThanOrEqual(.40001); previous = speed;
    }
  });
  it('leaves missed TXs waiting, never banks pending TXs on a fall, and caps streak bonuses at five', () => {
    const survived = drive(100);
    expect(survived.deliveries.every(d => d.bonus <= 5 && (d.complete || d.bonus === 0))).toBe(true);
    const missed = drive(5, undefined, false);
    expect(missed.leftWaiting).toBeGreaterThan(0);
    expect(missed.deliveries.some(d => !d.complete && d.streak === 0 && d.bonus === 0)).toBe(true);
    expect(visiblePackets(missed).filter(packet => Math.floor(packet.platformIndex / 3) === Math.floor(missed.landedIndex / 3))).toHaveLength(0);

    const fallen = advanceCourier(survived, survived.elapsedMs + 5000);
    expect(fallen.status).toBe('game-over'); expect(fallen.score).toBe(survived.score);
    expect(waitingCount(fallen)).toBeGreaterThanOrEqual(fallen.pending.length);
  });
  it('replays exact inputs independently of paint frequency, including rushes and missed pickups', () => {
    const state = drive(100, undefined, true, 0x12345678);
    expect(state.status, `fell at platform ${state.landedIndex}`).toBe('playing');
    expect(replayCourier(state.events, state.elapsedMs, state.effectSeed)).toEqual(state);
    let split = createCourier(state.effectSeed), cursor = 0;
    for (const event of state.events) {
      while (cursor + 56 < event.atMs) { cursor += 56; split = advanceCourier(split, cursor); }
      split = jumpCourier(split, event.atMs); cursor = event.atMs;
    }
    expect(advanceCourier(split, state.elapsedMs)).toEqual(state);
    expect(() => replayCourier([{ atMs: 1, action: 'jump' }], 100)).toThrow();
    expect(() => replayCourier([{ atMs: 8, action: 'jump' }, { atMs: 8, action: 'jump' }], 100)).toThrow();
  });
  it.each([...Array.from({length:32},(_,n)=>n),42,2026,0xffffffff])('keeps the authored course survivable with effect seed %s', seed => {
    const state = drive(100, undefined, true, seed);
    expect(state.status, `seed ${seed} fell at platform ${state.landedIndex}`).toBe('playing');
    expect(state.landedIndex).toBe(100);
  });
  it.each([LEGACY_COURIER_RULES,BALANCED_COURIER_RULES,SPARSE_COURIER_RULES] as const)('preserves the original %s fee fixture and replay instead of applying the new effects to saved runs', rules => {
    const state=drive(2,undefined,true,0,rules),last=state.deliveries.at(-1)!;
    expect(state.rulesVersion).toBe(rules);
    expect(last.transactions.map(tx=>[tx.sizeVb,tx.feeRate,tx.fee])).toEqual(rules===SPARSE_COURIER_RULES?[[140,2,280],[200,5,1000],[200,5,1000]]:[[140,2,280],[140,5,700],[200,5,1000]]);
    expect(last.fees).toBe(rules===SPARSE_COURIER_RULES?2280:1980);expect(state.score).toBe(4);
    expect(replayCourier(state.events,state.elapsedMs,state.effectSeed,rules)).toEqual(state);
    if(rules===LEGACY_COURIER_RULES)expect(state.effect?.level).toBeUndefined();
  });
  it.each([...Array.from({length:32},(_,n)=>n),42,2026,0xffffffff])('offers a perfect-pickup path through 24 platforms including split pickups and rush, seed %s', seed => {
    let state = createCourier(seed);
    for (let target = 1; target <= 24; target++) {
      let interior = visiblePackets(state).find(p => p.interior && p.platformIndex === state.landedIndex);
      while (interior) {
        const before = state.leftWaiting;
        while (state.status === 'playing' && state.x < interior.x - courierSpeed(state) * .25) state = advanceCourier(state, state.elapsedMs + 8);
        state = jumpCourier(state, state.elapsedMs);
        do { state = advanceCourier(state, state.elapsedMs + 8); } while (state.status === 'playing' && !state.grounded);
        expect(state.leftWaiting).toBe(before); expect(state.resolvedPacketKeys).toContain(interior.key);
        interior = visiblePackets(state).find(p => p.interior && p.platformIndex === state.landedIndex);
      }
      const current = state.platforms.find(p => p.index === state.landedIndex)!;
      let chosen: CourierState | undefined;
      for (let offset = 100; offset >= -12; offset -= 4) {
        let candidate = state;
        while (candidate.status === 'playing' && current.x + current.width - candidate.x > offset) candidate = advanceCourier(candidate, candidate.elapsedMs + 8);
        candidate = jumpCourier(candidate, candidate.elapsedMs);
        const limit = candidate.elapsedMs + 1200;
        while (candidate.status === 'playing' && candidate.landedIndex < target && candidate.elapsedMs < limit) candidate = advanceCourier(candidate, candidate.elapsedMs + 8);
        if (candidate.status === 'playing' && candidate.landedIndex === target && candidate.leftWaiting === state.leftWaiting && (target % 3 === 0 || candidate.resolvedPacketKeys.includes(target * 4 + 1))) { chosen = candidate; break; }
      }
      expect(chosen, `no perfect timing for platform ${target}`).toBeDefined(); state = chosen!;
    }
    expect(state.deliveries.every(d => d.complete)).toBe(true);
    expect(state.bestStreak).toBe(8); expect(state.bonusPoints).toBe(30);
    expect(state.deliveries.find(d => d.expected === 8)?.transactions).toHaveLength(8);
  });
});
