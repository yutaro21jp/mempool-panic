export function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weightedPick<T>(values: readonly T[], weights: readonly number[], random: () => number): T {
  const target = random() * weights.reduce((sum, weight) => sum + weight, 0);
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    total += weights[i];
    if (target < total) return values[i];
  }
  return values[values.length - 1];
}
