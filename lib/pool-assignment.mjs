/**
 * Split a division into pools (สาย A/B…) at random, while spreading players from the same
 * institution as evenly as possible so club-mates rarely meet inside a pool.
 * Pool sizes follow poolSizes(): split by pairs so at most one pool has a bye. Pure and deterministic for a
 * given seed, so the organiser can re-draw (new seed) or reproduce a draw exactly.
 */
/**
 * Pool sizes by pairs (organiser's rule, 3 Dec 2026): share the pairs as evenly as possible, earlier pools take the
 * extra pair, and an odd player goes to the last pool — so only one pool can ever have a bye.
 * 35 → [18, 17] (A: 9 pairs · B: 8 pairs + bye) · 34 → [18, 16] · 33 → [16, 17] · 36 → [18, 18]
 * @param {number} n  @param {number} k  @returns {number[]}
 */
export function poolSizes(n, k) {
  if (k < 1) throw new Error("At least one pool is required");
  const pairs = Math.floor(n / 2), base = Math.floor(pairs / k), extra = pairs % k;
  const sizes = Array.from({ length: k }, (_, i) => 2 * (base + (i < extra ? 1 : 0)));
  if (n % 2) sizes[k - 1] += 1;
  return sizes;
}
/**
 * @param {{id: string, institution?: string}[]} entrants
 * @param {{pools?: string[], seed?: number | string}} [options]
 * @returns {Map<string, string>}
 */
export function assignPools(entrants, { pools = ["A", "B"], seed = Date.now() } = {}) {
  const ids = new Set();
  for (const e of entrants) {
    if (!e?.id || ids.has(e.id)) throw new Error("Missing or duplicate athlete ID");
    ids.add(e.id);
  }
  if (pools.length < 1) throw new Error("At least one pool is required");

  const rand = mulberry32(hashSeed(seed));
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  const key = (s) => (s || "").trim().toLowerCase().replace(/\s+/g, " ") || `__none__${Math.floor(rand() * 1e9)}`;
  const groups = new Map();
  for (const e of shuffle(entrants)) {
    const k = key(e.institution);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  // Largest institutions first: they constrain the split most.
  const ordered = shuffle([...groups.values()]).sort((a, b) => b.length - a.length);

  const capOf = new Map(poolSizes(entrants.length, pools.length).map((n, i) => [pools[i], n]));
  const size = new Map(pools.map((p) => [p, 0]));
  const result = new Map();
  for (const group of ordered) {
    const inPool = new Map(pools.map((p) => [p, 0]));
    for (const e of group) {
      const open = pools.filter((p) => size.get(p) < capOf.get(p));
      const fill = (p) => size.get(p) / capOf.get(p);
      const best = shuffle(open).sort((a, b) => inPool.get(a) - inPool.get(b) || fill(a) - fill(b))[0];
      result.set(e.id, best);
      size.set(best, size.get(best) + 1);
      inPool.set(best, inPool.get(best) + 1);
    }
  }
  return result;
}

function hashSeed(seed) {
  const s = String(seed);
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
