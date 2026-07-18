/**
 * Small, fast, seeded PRNG (mulberry32). Deterministic for a given seed, so
 * every stochastic feature built on it (load variation, solar clouds) stays
 * reproducible - no Math.random in anything that feeds a rendered result.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
