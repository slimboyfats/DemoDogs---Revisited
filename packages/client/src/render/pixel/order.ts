/** Depth keys are cut to this many bits for the radix sort (two passes of 11). */
const KEY_BITS = 22;
const HALF = 11;
const BUCKETS = 1 << HALF;

/**
 * The order to draw instances in, nearest the camera first: indices sorted by key, largest first,
 * stable (equal keys keep the order they were queued in). Keys are quantised to 22 bits between
 * `lo` and `hi` and sorted with two passes of a counting sort, so the cost is linear in `n`.
 * `tmp` and `out` hold at least `n`; `count` holds `BUCKETS + 1`. Returns `out`.
 */
export function nearestFirstOrder(
  key: Float32Array,
  n: number,
  lo: number,
  hi: number,
  out: Uint32Array,
  tmp: Uint32Array,
  q: Uint32Array,
  count: Uint32Array,
): Uint32Array {
  const top = (1 << KEY_BITS) - 1;
  const k = top / Math.max(1e-6, hi - lo);
  for (let i = 0; i < n; i++) {
    // nearest (largest key) gets the smallest q
    const v = Math.round((hi - key[i]!) * k);
    q[i] = v < 0 ? 0 : v > top ? top : v;
  }
  let src = tmp;
  for (let i = 0; i < n; i++) src[i] = i;
  let dst = out;
  for (let pass = 0; pass < 2; pass++) {
    const shift = pass * HALF;
    count.fill(0);
    for (let i = 0; i < n; i++) count[((q[src[i]!]! >> shift) & (BUCKETS - 1)) + 1]!++;
    for (let b = 0; b < BUCKETS; b++) count[b + 1]! += count[b]!;
    for (let i = 0; i < n; i++) {
      const j = src[i]!;
      dst[count[(q[j]! >> shift) & (BUCKETS - 1)]!++] = j;
    }
    const t = src;
    src = dst;
    dst = t;
  }
  // after two passes the result is back in `src`, which is `tmp`: copy into `out`
  out.set(src.subarray(0, n));
  return out;
}
