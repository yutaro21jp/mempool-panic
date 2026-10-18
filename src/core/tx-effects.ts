import { mulberry32 } from './rng.js';

export type TxTempo = 'fast' | 'slow';
export type TxBody = 'large' | 'small';
export type TxEffect = ({ tempo: TxTempo; body?: never } | { body: TxBody; tempo?: never }) & { level?: 1 | 2 };
export type TxEffectKind = TxTempo | TxBody;
export type ActiveTxEffect = TxEffect & { expiresAt: number };
export const EFFECT_MS = 3_000;
export const EFFECT_KINDS = ['fast', 'slow', 'large', 'small'] as const;
export function effectFor(kind: TxEffectKind): TxEffect { return kind === 'fast' || kind === 'slow' ? { tempo: kind } : { body: kind }; }
export function effectKind(effect: TxEffect): TxEffectKind { return effect.tempo ?? effect.body; }
export function envelopeSize(effect: TxEffect): { width: number; height: number } {
  return effect.body === 'large' ? { width: 48, height: 36 } : effect.body === 'small' ? { width: 28, height: 22 } : { width: 36, height: 30 };
}

/** Original block-run-5 mapping, retained for saved run verification. */
export function packetEffect(seed: number, key: number): TxEffect {
  let bits = (seed ^ Math.imul(key + 1, 0x9e3779b1)) >>> 0;
  bits = Math.imul(bits ^ bits >>> 16, 0x85ebca6b);
  bits = Math.imul(bits ^ bits >>> 13, 0xc2b2ae35);
  bits ^= bits >>> 16;
  return effectFor(EFFECT_KINDS[bits & 3]);
}

const bagFirst = (seed: number, bag: number) => EFFECT_KINDS[Math.floor(mulberry32((seed ^ Math.imul(bag + 1, 0x85ebca6b)) >>> 0)() * 4)];

/** Every eight encountered envelopes contain two of each kind. Each bag ends
 * with a different kind from the next bag's first, preventing boundary triples
 * while allowing same-kind pairs anywhere inside a bag. */
export function balancedPacketEffect(seed: number, ordinal: number): TxEffect {
  const bag = [...EFFECT_KINDS, ...EFFECT_KINDS];
  const bagIndex = Math.floor(ordinal / 8);
  const random = mulberry32((seed ^ Math.imul(bagIndex + 1, 0x9e3779b1)) >>> 0);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  const firstKind = bagFirst(seed,bagIndex);
  const first = bag.indexOf(firstKind);
  [bag[0], bag[first]] = [bag[first], bag[0]];
  if (bag[7] === bagFirst(seed,bagIndex+1)) {
    const j = bag.findIndex((kind, i) => i > 0 && i < 7 && kind !== bag[7]);
    [bag[7], bag[j]] = [bag[j], bag[7]];
  }
  return effectFor(bag[ordinal % 8]);
}

export const EFFECT_COUNTS = { fast: 3, slow: 3, large: 1, small: 1 } as const;
const WEIGHTED_KINDS = EFFECT_KINDS.flatMap(kind => Array<TxEffectKind>(EFFECT_COUNTS[kind]).fill(kind));
const weightedLast = (seed: number, bag: number) => WEIGHTED_KINDS[Math.floor(mulberry32((seed ^ Math.imul(bag + 1, 0x85ebca6b)) >>> 0)() * 8)];

/** Small, immutable lookup tables avoid rejection loops and per-run caches.
 * All candidates have exact 3/3/1/1 counts and no internal triples. The last
 * pair differs; the first pair cannot repeat the preceding bag's last kind.
 * Unlike v6, matching pickups can cross a bag boundary, including BIG/SMALL. */
function weightedBags(): TxEffectKind[][][][] {
  // Previous-kind index 4 means the opening bag, with no preceding envelope.
  const tables: TxEffectKind[][][][] = Array.from({length:5},()=>Array.from({length:4},()=>[]));
  const remaining: number[] = EFFECT_KINDS.map(kind=>EFFECT_COUNTS[kind]);
  const path: TxEffectKind[] = [];
  const visit = () => {
    if (path.length === 8) {
      if (path[6] === path[7]) return;
      const last = EFFECT_KINDS.indexOf(path[7]), candidate = [...path];
      for (let previous = 0; previous < 5; previous++) {
        if (previous < 4 && path[0] === path[1] && path[0] === EFFECT_KINDS[previous]) continue;
        tables[previous][last].push(candidate);
      }
      return;
    }
    for (let i = 0; i < EFFECT_KINDS.length; i++) {
      const kind = EFFECT_KINDS[i];
      if (!remaining[i] || (path.length >= 2 && path.at(-1) === kind && path.at(-2) === kind)) continue;
      remaining[i]--; path.push(kind); visit(); path.pop(); remaining[i]++;
    }
  };
  visit();
  return tables;
}
const WEIGHTED_BAGS = weightedBags();

/** Current rules: tempo effects occupy six of every eight envelopes. */
export function shuffledPacketEffect(seed: number, ordinal: number): TxEffect {
  const bag = Math.floor(ordinal / 8);
  const previous = bag ? EFFECT_KINDS.indexOf(weightedLast(seed,bag-1)) : 4;
  const last = EFFECT_KINDS.indexOf(weightedLast(seed,bag));
  const candidates = WEIGHTED_BAGS[previous][last];
  const random = mulberry32((seed ^ Math.imul(bag + 1, 0x9e3779b1)) >>> 0);
  return effectFor(candidates[Math.floor(random()*candidates.length)][ordinal % 8]);
}

export function stackEffect(pickup: TxEffect, previous?: TxEffect): TxEffect {
  return { ...effectFor(effectKind(pickup)), level: previous && effectKind(previous) === effectKind(pickup) ? 2 : 1 };
}
export function tempoScale(effect?: TxEffect): number {
  return effect?.tempo === 'fast' ? effect.level === 2 ? 1.4 : 1.2 : effect?.tempo === 'slow' ? effect.level === 2 ? .6 : .8 : 1;
}
export function bodyScale(effect?: TxEffect): number {
  return effect?.body === 'large' ? effect.level === 2 ? 1.6 : 1.3 : effect?.body === 'small' ? effect.level === 2 ? .6 : .8 : 1;
}
