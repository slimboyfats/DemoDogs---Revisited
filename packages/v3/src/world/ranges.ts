import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import { cloud, dice } from '../models/kit';

/**
 * Mountains for the land that lies beyond an arena: each stands by itself, so that one sees the sky
 * between them, and has ridges, woods at its foot, bare rock and a white top.
 */
export interface Peak {
  readonly x: number;
  readonly y: number;
  /** How far it is from its top to its foot, and how high it is. */
  readonly r: number;
  readonly high: number;
}

/** So many of them on an oval round it all that reaches so far each way, one further out than the
 * next, and of a size between two; `z` is a number of its own. */
export function ringOf(
  n: number,
  [rx, ry]: readonly [number, number],
  [low, tall]: readonly [number, number],
  z: number,
): Peak[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + dice(i, 1, z) * 0.6) / n) * Math.PI * 2;
    const far = 1 + (dice(i, 2, z) - 0.3) * 0.34;
    // a big one beside a few small ones, and not all of them alike
    const big = pow(dice(i, 3, z), 1.4);
    const high = low + (tall - low) * big;
    return {
      x: Math.cos(a) * rx * far,
      y: Math.sin(a) * ry * far,
      r: high * (1.5 + dice(i, 4, z) * 0.7),
      high,
    };
  });
}

/** Those of them that reach as far as some row, `far` times their own size: the land is asked for row
 * after row. */
function rowOf(peaks: readonly Peak[], far: number): (y: number) => readonly Peak[] {
  let at = NaN;
  let those = peaks;
  return (y) => {
    if (y !== at) those = peaks.filter((p) => Math.abs(y - p.y) <= p.r * far);
    at = y;
    return those;
  };
}

/** How high the land is at a place for those. */
export function risen(peaks: readonly Peak[]): (x: number, y: number) => number {
  const row = rowOf(peaks, 1);
  return (x, y) => {
    let most = 0;
    // its foot is no circle: it runs out in ridges (and those are the same ones for all of them)
    let [wide, ridge] = [0, 0];
    for (const p of row(y)) {
      const [u, v] = [x - p.x, y - p.y];
      if (Math.abs(u) > p.r) continue;
      if (!wide) {
        wide = 0.7 + 0.5 * cloud(x / 900, y / 900, 21);
        ridge = 0.82 + 0.34 * (1 - Math.abs(cloud(x / 420, y / 420, 22) * 2 - 1));
      }
      const d = Math.hypot(u, v) / (p.r * wide);
      if (d < 1) most = Math.max(most, p.high * pow(1 - d, 1.15) * ridge);
    }
    return most;
  };
}

/** What such a mountain is made of so many blocks up, with snow on it from `white` on. */
export function rocky(x: number, y: number, up: number, white: number): number {
  const tone = cloud(x / 420, y / 420, 23);
  const roll = dice(x / 48, y / 48, 24);
  const at = up + tone * 7 - 3.5 + roll * 1.6;
  if (at > white) return at > white + 4 || roll > 0.3 ? M.snow : M.snowShade;
  if (at > white * 0.56)
    return tone + roll * 0.3 > 0.62 ? M.stone : roll > 0.5 ? M.slate : M.stoneDark;
  if (at > white * 0.24) return roll > 0.62 ? M.pineLight : roll > 0.24 ? M.pine : M.pineDark;
  return 0;
}

/** How high the land is at a place for tables of rock: their walls go straight up out of a slope of
 * what has fallen off them, and are no straight lines. */
export function tabled(tables: readonly Peak[]): (x: number, y: number) => number {
  const row = rowOf(tables, 2.4);
  return (x, y) => {
    let most = 0;
    let bent = 0;
    for (const t of row(y)) {
      const [u, v] = [(x - t.x) / t.r, (y - t.y) / t.r];
      if (Math.abs(u) > 2.4) continue;
      if (!bent)
        bent = 0.78 + 0.5 * cloud(x / 560, y / 560, 25) + (cloud(x / 190, y / 190, 26) - 0.5) * 0.3;
      const d = Math.hypot(u, v) * bent;
      if (d < 0.86) most = Math.max(most, t.high);
      else if (d < 1) most = Math.max(most, t.high * 0.87);
      else if (d < 2) most = Math.max(most, t.high * 0.4 * (2 - d) * (2 - d));
    }
    return most;
  };
}
