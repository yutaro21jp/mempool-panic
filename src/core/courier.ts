import { advanceRunner, createRunner, GROUND_Y, jumpRunner, RUNNER_RULES, RUNNER_SIZE, STEP_MS, type JumpEvent, type RunnerPhysics, type RunnerState, type RunPlatform } from './runner.js';
import { balancedPacketEffect, bodyScale, EFFECT_MS, envelopeSize, packetEffect, shuffledPacketEffect, stackEffect, tempoScale, type ActiveTxEffect, type TxEffect } from './tx-effects.js';

export const COURIER_RULES = 'block-run-8';
export const SPARSE_COURIER_RULES = 'block-run-7';
export const BALANCED_COURIER_RULES = 'block-run-6';
export const LEGACY_COURIER_RULES = 'block-run-5';
export type CourierRules = typeof COURIER_RULES | typeof SPARSE_COURIER_RULES | typeof BALANCED_COURIER_RULES | typeof LEGACY_COURIER_RULES;
export interface CourierTx { id: string; sizeVb: number; feeRate: number; fee: number }
export interface Delivery { block: number; atMs: number; transactions: CourierTx[]; fees: number; complete: boolean; streak: number; bonus: number; points: number; expected: number }
export interface CourierState extends Omit<RunnerState, 'rulesVersion'> {
  rulesVersion: CourierRules;
  effectSeed: number;
  effect?: ActiveTxEffect;
  queuedEffect?: TxEffect;
  flightScale: number;
  flightBaseSpeed: number;
  pending: CourierTx[];
  delivered: number;
  score: number;
  bonusPoints: number;
  deliveryStreak: number;
  bestStreak: number;
  leftWaiting: number;
  rushBlend: number;
  feesInBlocks: number;
  deliveries: Delivery[];
  firstDeliveryBlock?: number;
  resolvedPacketKeys: number[];
  missedPacketKeys: number[];
  lastPickupAt: number;
  lastPickupCount: number;
  lastDeliveryAt: number;
}
export interface Packet { key: number; platformIndex: number; interior: boolean; x: number; y: number; transactions: CourierTx[]; effect: TxEffect }

export function isRushSection(index: number): boolean { return Math.floor(index / 3) % 4 === 3; }
export function rushAhead(state: CourierState): boolean { return Math.floor(state.landedIndex / 3) % 4 === 2; }
export function isLongWaiting(index: number): boolean { return index > 0 && index % 3 === 0 && (Math.floor(index / 3) % 3 === 1 || isRushSection(index)); }
export function batchSize(index: number): number {
  const rush = isRushSection(index), start = Math.floor(index / 3) * 3;
  return (rush ? 5 : 3) + (isLongWaiting(start) ? rush ? 3 : 2 : 0);
}
export function courierSpeed(state: Pick<CourierState, 'landedIndex' | 'rushBlend'>): number {
  return 210 + Math.min(60, state.landedIndex * 2) + 20 * state.rushBlend;
}
export function courierMotionSpeed(state: CourierState): number {
  return state.grounded ? courierSpeed(state) * tempoScale(state.effect) : state.flightBaseSpeed * state.flightScale;
}
export function courierBodyScale(state: CourierState): number { return bodyScale(state.effect); }
export function pickupRadius(state: CourierState, packet: Packet): number { return RUNNER_SIZE / 2 * courierBodyScale(state) + envelopeSize(packet.effect).width / 2; }
export function waitingCount(state: CourierState): number { return state.pending.length + state.leftWaiting; }
function profile(state: CourierState): RunnerPhysics {
  const scale = state.grounded ? tempoScale(state.effect) : state.flightScale;
  // Horizontal speed, jump velocity and gravity are scaled together. Jump
  // duration changes, while height and horizontal reach stay within one step.
  return { speed: () => courierMotionSpeed(state), jumpVelocity: -670 * scale, gravity: 2_600 * scale * scale, nextPlatform: nextCourierPlatform };
}

/** Authored rhythm, no random drops. Long gaps demand a late jump; short
 * landing strips demand an earlier one. Orange blocks provide recovery room.
 * Dimensions scale with the known speed of each section, never beyond reach. */
export function nextCourierPlatform(previous: RunPlatform): RunPlatform {
  const index = previous.index + 1;
  const speed = courierSpeed({ landedIndex: index - 1, rushBlend: isRushSection(index - 1) ? 1 : 0 });
  const reach = speed * .512;
  let gap = [44, 58, 48][(index - 1) % 3], width = [156, 160, 172][(index - 1) % 3];
  if (index >= 4) {
    const difficulty = Math.min(1, (index - 3) / 9);
    const rhythm = ['edge','steady','strip', 'wide','near','steady', 'strip','edge','steady', 'near','wide','strip', 'steady','edge','near', 'strip','near','wide', 'steady','strip','wide', 'near','steady','edge'] as const;
    const kind = rhythm[(index - 4) % rhythm.length];
    const variation = [0,.025,-.02,.05,-.035,.015,.035][index * 3 % 7];
    const gapRatio = ({ edge: .91, wide: .79, near: .23, steady: .49, strip: .23 }[kind]) + variation;
    gap = Math.round(reach * (.43 + (gapRatio - .43) * difficulty));
    const widths = [116,208,92,172,128,232,104,152,188,96,216];
    width = Math.round(160 + (widths[index * 7 % widths.length] - 160) * difficulty);
    if (kind === 'strip' && index % 3 !== 2) width = Math.round(Math.max(50, reach * (.60 - .23 * difficulty)));
    // Confirmed destinations offer recovery room; narrow waiting strips can be
    // followed by a wide gap, creating a quick pair of distinct jump timings.
    if (index % 3 === 2) width = Math.max(120, width);
    const upcoming = rhythm[(index - 3) % rhythm.length];
    if (upcoming === 'strip' && (index + 1) % 3 !== 2) width = Math.max(width, Math.ceil(reach + 70));
  }
  if (isLongWaiting(index)) width = [360,440,400,480][Math.floor(index / 3) % 4];
  return { index, x: previous.x + previous.width + gap, width, top: GROUND_Y, confirmed: index % 3 === 2 };
}

function transaction(index: number, bonus: boolean, extra = 0, effect?: TxEffect): CourierTx {
  const sizeVb = effect ? effect.body === 'large' ? 280 : effect.body === 'small' ? 140 : 200 : [140, 200, 250, 180][(Math.floor(index / 3) + extra) % 4];
  const feeRate = [2, 5, 8, 3][(Math.floor(index / 3) + Number(bonus) + extra) % 4];
  return { id: `${bonus ? 'PICKUP' : 'BASE'}-${index.toString().padStart(5, '0')}-${extra}`, sizeVb, feeRate, fee: sizeVb * feeRate };
}

export function createCourier(effectSeed = 0, rulesVersion: CourierRules = COURIER_RULES): CourierState {
  if (!Number.isSafeInteger(effectSeed) || effectSeed < 0 || effectSeed > 0xffffffff) throw new Error('Invalid effect seed');
  const runner = createRunner();
  runner.platforms = [runner.platforms[0]];
  while (runner.platforms.length < 10) runner.platforms.push(nextCourierPlatform(runner.platforms.at(-1)!));
  return { ...runner, rulesVersion, effectSeed, flightScale: 1, flightBaseSpeed: 210, pending: [transaction(0, false)], delivered: 0, score: 0, bonusPoints: 0, deliveryStreak: 0, bestStreak: 0, leftWaiting: 0, rushBlend: 0, feesInBlocks: 0, deliveries: [], resolvedPacketKeys: [], missedPacketKeys: [], lastPickupAt: -1_000, lastPickupCount: 0, lastDeliveryAt: -1_000 };
}

function physics(state: CourierState): RunnerState { return { ...state, rulesVersion: RUNNER_RULES }; }

// Interior envelopes repeat every 12 sections (the 3-/4-section rhythms and
// width cycle). Count actual envelopes, not sparse keys, to balance bags.
const EXTRA_PREFIX = [0];
for (let section = 0; section < 12; section++) EXTRA_PREFIX.push(EXTRA_PREFIX.at(-1)! + Number(isLongWaiting(section * 3)));
const SPLIT_PREFIX = [0];
function interiorEnvelopeCount(section:number):number {
  if(!isLongWaiting(section * 3))return 0;
  // 440/480-unit trays leave room for two jumps and an early outgoing jump.
  return section % 2 === 1 ? 2 : 1;
}
for (let section = 0; section < 12; section++) SPLIT_PREFIX.push(SPLIT_PREFIX.at(-1)! + interiorEnvelopeCount(section));
function pickupEffect(state: CourierState, index: number, key: number, interiorOrdinal = 0): TxEffect {
  if (state.rulesVersion === LEGACY_COURIER_RULES) return packetEffect(state.effectSeed, key);
  const section = Math.floor(index / 3), within = index % 3;
  const split = state.rulesVersion === COURIER_RULES;
  const prefix = split ? SPLIT_PREFIX : EXTRA_PREFIX;
  const interiorCount = split ? interiorEnvelopeCount(section) : Number(isLongWaiting(section * 3));
  const before = section * 2 + Math.floor(section / 12) * prefix[12] + prefix[section % 12];
  const ordinal = before + (within === 0 ? interiorOrdinal : interiorCount + within - 1);
  return state.rulesVersion === BALANCED_COURIER_RULES ? balancedPacketEffect(state.effectSeed, ordinal) : shuffledPacketEffect(state.effectSeed, ordinal);
}

export function visiblePackets(state: CourierState): Packet[] {
  return packetsWithResolved(state, state.resolvedPacketKeys);
}

/** Missed envelopes keep scrolling behind Badger. Collected ones disappear.
 * This display list never reopens their collision or scoring window. */
export function displayPackets(state: CourierState): Packet[] {
  return packetsWithResolved(state, state.resolvedPacketKeys.filter(key => !state.missedPacketKeys.includes(key)));
}

function packetsWithResolved(state: CourierState, resolved: readonly number[]): Packet[] {
  const current = state.rulesVersion === COURIER_RULES, stride = current ? 4 : 2;
  return state.platforms.flatMap((platform, i) => {
    const packets: Packet[] = [];
    if (isLongWaiting(platform.index)) {
      const split = current && interiorEnvelopeCount(Math.floor(platform.index / 3)) === 2;
      const total = isRushSection(platform.index) ? 3 : 2;
      for (let n = 0; n < (split ? 2 : 1); n++) {
        const key = platform.index * stride + n * 2;
        if (resolved.includes(key)) continue;
        const count = split ? n === 0 ? 1 : total - 1 : total;
        const effect = pickupEffect(state, platform.index, key, n);
        const position = split ? n === 0 ? .30 : .62 : .56;
        const txOffset = split && n === 1 ? 1 : 0;
        packets.push({ key, platformIndex: platform.index, interior: true, x: platform.x + Math.round(platform.width * position), y: GROUND_Y - 112, transactions: Array.from({length:count}, (_,extra)=>transaction(platform.index,true,extra + txOffset,effect)), effect });
      }
    }
    const key = platform.index * stride + 1;
    if (platform.index % 3 === 0 || i === 0 || resolved.includes(key)) return packets;
    const previous = state.platforms[i - 1];
    const count = isRushSection(platform.index) ? 2 : 1;
    const high = platform.index % 3 === 2;
    // The smallest stage-two body must still reach every envelope shape.
    // Older runs retain their original high-pickup geometry for exact replay.
    const height = high ? current ? 112 : platform.index < 6 ? 118 : 126 : 92;
    const gap = platform.x - previous.x - previous.width;
    const reach = courierSpeed({ landedIndex: platform.index - 1, rushBlend: isRushSection(platform.index - 1) ? 1 : 0 }) * .512;
    const offset = high && platform.index >= 6 && gap < reach * .72 ? 36 : 0;
    const effect = pickupEffect(state, platform.index, key);
    packets.push({ key, platformIndex: platform.index, interior: false, x: (previous.x + previous.width + platform.x) / 2 + offset, y: GROUND_Y - height, transactions: Array.from({ length: count }, (_, n) => transaction(platform.index, true, n, effect)), effect });
    return packets;
  });
}

export function oldestConfirmations(state: CourierState): number {
  return state.firstDeliveryBlock === undefined ? 0 : state.confirmations - state.firstDeliveryBlock + 1;
}

export function advanceCourier(state: CourierState, atMs: number): CourierState {
  if (!Number.isSafeInteger(atMs) || atMs < state.elapsedMs) throw new Error('Invalid courier time');
  if (state.status !== 'playing' || atMs - state.elapsedMs < STEP_MS) return state;
  let next = state;
  while (next.elapsedMs + STEP_MS <= atMs && next.status === 'playing') {
    const previousIndex = next.landedIndex, previousBlocks = next.confirmations;
    const desired = isRushSection(next.landedIndex) ? 1 : 0;
    next = { ...next, rushBlend: Math.max(0, Math.min(1, next.rushBlend + Math.sign(desired - next.rushBlend) * STEP_MS / 400)) };
    const moved = advanceRunner(physics(next), next.elapsedMs + STEP_MS, profile(next));
    const takingOff = next.grounded && !moved.grounded;
    const launchScale = tempoScale(next.effect), launchSpeed = courierSpeed(next);
    next = { ...next, ...moved, rulesVersion: next.rulesVersion };
    if (takingOff) next = { ...next, flightScale: launchScale, flightBaseSpeed: launchSpeed };
    for (const packet of visiblePackets(next)) {
      const feet = next.y + RUNNER_SIZE;
      const halfHeight = envelopeSize(packet.effect).height / 2;
      if (Math.abs(next.x - packet.x) <= pickupRadius(next, packet) && packet.y + halfHeight >= feet - 38 * courierBodyScale(next) && packet.y - halfHeight <= feet) {
        const previousEffect = next.queuedEffect ?? (next.effect && next.effect.expiresAt > next.elapsedMs ? next.effect : undefined);
        const queuedEffect = next.rulesVersion === LEGACY_COURIER_RULES ? packet.effect : stackEffect(packet.effect, previousEffect);
        next = { ...next, pending: [...next.pending, ...packet.transactions], queuedEffect, resolvedPacketKeys: [...next.resolvedPacketKeys, packet.key], lastPickupAt: next.elapsedMs, lastPickupCount: packet.transactions.length };
      } else if (next.x > packet.x + pickupRadius(next, packet)) {
        next = { ...next, leftWaiting: next.leftWaiting + packet.transactions.length, resolvedPacketKeys: [...next.resolvedPacketKeys, packet.key], missedPacketKeys: [...next.missedPacketKeys, packet.key] };
      }
    }
    if (next.confirmations > previousBlocks) {
      // End this delivery's collection window on inclusion. An early landing
      // must not let an old, still-ahead pickup leak into the next TX batch.
      const missed = visiblePackets(next).filter(packet => Math.floor(packet.platformIndex / 3) === Math.floor(next.landedIndex / 3));
      if (missed.length) next = { ...next, leftWaiting: next.leftWaiting + missed.reduce((sum, packet) => sum + packet.transactions.length, 0), resolvedPacketKeys: [...next.resolvedPacketKeys, ...missed.map(packet => packet.key)], missedPacketKeys: [...next.missedPacketKeys, ...missed.map(packet => packet.key)] };
      const fees = next.pending.reduce((sum, tx) => sum + tx.fee, 0);
      const expected = batchSize(next.landedIndex), complete = next.pending.length === expected;
      const streak = complete ? next.deliveryStreak + 1 : 0;
      const bonus = complete ? Math.min(streak, 5) : 0;
      const points = next.pending.length + bonus;
      const delivery: Delivery = { block: next.confirmations, atMs: next.elapsedMs, transactions: next.pending, fees, complete, streak, bonus, points, expected };
      next = {
        ...next, delivered: next.delivered + next.pending.length, score: next.score + points, bonusPoints: next.bonusPoints + bonus, deliveryStreak: streak, bestStreak: Math.max(next.bestStreak, streak), feesInBlocks: next.feesInBlocks + fees,
        deliveries: [...next.deliveries, delivery].slice(-12), pending: [], lastDeliveryAt: next.elapsedMs,
        firstDeliveryBlock: next.firstDeliveryBlock ?? (delivery.transactions.length ? delivery.block : undefined),
      };
    } else if (next.landedIndex > previousIndex && next.landedIndex % 3 === 0) {
      next = { ...next, pending: [...next.pending, transaction(next.landedIndex, false)], lastPickupAt: next.elapsedMs, lastPickupCount: 1 };
    }
    if (next.grounded) {
      if (next.queuedEffect) next = { ...next, effect: { ...next.queuedEffect, expiresAt: next.elapsedMs + EFFECT_MS }, queuedEffect: undefined };
      else if (next.effect && next.elapsedMs >= next.effect.expiresAt) next = { ...next, effect: undefined };
    }
    const earliest = next.platforms[0].index * (next.rulesVersion === COURIER_RULES ? 4 : 2);
    if (next.resolvedPacketKeys.some(key => key < earliest)) next = { ...next, resolvedPacketKeys: next.resolvedPacketKeys.filter(key => key >= earliest), missedPacketKeys: next.missedPacketKeys.filter(key => key >= earliest) };
  }
  return next;
}

export function jumpCourier(state: CourierState, atMs: number): CourierState {
  const advanced = advanceCourier(state, atMs);
  if (advanced.status !== 'playing') return advanced;
  const jumped = jumpRunner(physics(advanced), advanced.elapsedMs, profile(advanced));
  return { ...advanced, ...jumped, ...(jumped.jumps > advanced.jumps && advanced.grounded ? { flightScale: tempoScale(advanced.effect), flightBaseSpeed: courierSpeed(advanced) } : {}), rulesVersion: advanced.rulesVersion };
}

export function replayCourier(events: readonly JumpEvent[], endAtMs: number, effectSeed = 0, rulesVersion: CourierRules = COURIER_RULES): CourierState {
  if (!Number.isSafeInteger(endAtMs) || endAtMs < 0) throw new Error('Invalid replay end');
  let state = createCourier(effectSeed, rulesVersion), previous = -1;
  for (const event of events) {
    if (event.action !== 'jump' || !Number.isSafeInteger(event.atMs) || event.atMs < 0 || event.atMs % STEP_MS || event.atMs <= previous || event.atMs > endAtMs || state.status !== 'playing') throw new Error('Invalid courier event');
    const next = jumpCourier(state, event.atMs);
    if (next.events.length !== state.events.length + 1) throw new Error('Jump unavailable');
    state = next; previous = event.atMs;
  }
  return advanceCourier(state, endAtMs);
}
