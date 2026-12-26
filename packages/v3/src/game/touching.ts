import { sq } from '../engine/exact';
import type { Solid } from '../world/solid';
import type { Spec } from './specs';
import type { Vehicle } from './vehicle';

/** Where a vehicle touches something, and which way out is. */
export interface Touch {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Away from the thing, towards the vehicle, one long. */
  readonly nx: number;
  readonly ny: number;
  /** How fast it runs into it, along that. */
  readonly v: number;
}

/** Blocks more than a hull reaches that a thing's own have to be off for it to be looked at no further. */
const NEAR = 2;

/** What is round a vehicle's hull: places a few blocks apart, two numbers one after another, and how
 * far off its middle the furthest is, on the ground and up and down as well. */
interface Rim {
  readonly at: Float64Array;
  readonly far: number;
  readonly whole: number;
}

const rims = new Map<Spec['hull'], Rim>();

function rim(hull: Spec['hull']): Rim {
  let r = rims.get(hull);
  if (!r) {
    const { long, wide, low, high } = hull;
    const out: [number, number][] = [];
    const n = Math.ceil(long / 3);
    const m = Math.ceil(wide / 2.5);
    for (let i = -n; i <= n; i++) out.push([(i / n) * long, wide], [(i / n) * long, -wide]);
    for (let i = 1 - m; i < m; i++) out.push([long, (i / m) * wide], [-long, (i / m) * wide]);
    const far = Math.hypot(long, wide);
    r = { at: Float64Array.from(out.flat()), far, whole: Math.hypot(far, (high - low) / 2) };
    rims.set(hull, r);
  }
  return r;
}

/**
 * Whether a vehicle's hull is in among the blocks of a thing, and where. Asked of all that stands or
 * lies about each vehicle in each step, some fifty places round it and three heights each: so where a
 * place is in the thing's own blocks (`Solid.at`) is worked out right here, a part at a time, and
 * nothing is asked of one that its middle is too far from.
 */
export function touch(v: Vehicle, s: Solid): Touch | null {
  const { hull } = v.spec;
  const { at: round, far: about, whole } = rim(hull);
  const far = about + s.reach;
  if (sq(s.x - v.x) + sq(s.y - v.y) > far * far) return null;
  const { low, high } = hull;
  const middle = (low + high) / 2;
  const { m } = s;
  const { scale } = s.model;
  const { cells, sx, sy, sz } = s.vol;
  const k = 1 / (scale * scale);
  const [m0, m1, m2] = [m[0]!, m[1]!, m[2]!];
  const [m4, m5, m6] = [m[4]!, m[5]!, m[6]!];
  const [m8, m9, m10] = [m[8]!, m[9]!, m[10]!];
  const [ox, oy, oz] = [m[12]!, m[13]!, m[14]!];
  const up = v.z;
  const off = whole / scale + NEAR;
  const hx = (v.x - ox) * k;
  const hy = (v.y - oy) * k;
  const hz = (up + middle - oz) * k;
  const ha = m0 * hx + m1 * hy + m2 * hz;
  if (ha < -off || ha > sx + off) return null;
  const hb = m4 * hx + m5 * hy + m6 * hz;
  if (hb < -off || hb > sy + off) return null;
  const hc = m8 * hx + m9 * hy + m10 * hz;
  if (hc < -off || hc > sz + off) return null;
  const c = Math.cos(v.a);
  const d = Math.sin(v.a);
  let n = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < round.length; i += 2) {
    const fx = round[i]!;
    const fy = round[i + 1]!;
    const px = v.x + c * fx - d * fy;
    const py = v.y + d * fx + c * fy;
    const dx = (px - ox) * k;
    const dy = (py - oy) * k;
    const pa = m0 * dx + m1 * dy;
    const pb = m4 * dx + m5 * dy;
    const pc = m8 * dx + m9 * dy;
    // the lowest of three places one over another
    for (let j = 0; j < 3; j++) {
      const h = up + (j === 0 ? low : j === 1 ? middle : high);
      const dz = (h - oz) * k;
      const a = Math.floor(pa + m2 * dz);
      const b = Math.floor(pb + m6 * dz);
      const e = Math.floor(pc + m10 * dz);
      if (!(a >= 0 && b >= 0 && e >= 0 && a < sx && b < sy && e < sz)) continue;
      if (!cells[a + sx * (b + sy * e)]) continue;
      n++;
      x += px;
      y += py;
      z += h;
      break;
    }
  }
  if (!n) return null;
  x /= n;
  y /= n;
  z /= n;
  // away from where the blocks are, leaning towards the vehicle's own middle
  const to = Math.hypot(v.x - x, v.y - y) || 1;
  let nx = ((v.x - x) / to) * 2.5;
  let ny = ((v.y - y) / to) * 2.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ax = Math.cos(a);
    const ay = Math.sin(a);
    for (let r = 3; r < 7; r += 3.5) {
      if (s.at(x + ax * r, y + ay * r, z)) continue;
      nx += ax;
      ny += ay;
    }
  }
  const l = Math.hypot(nx, ny) || 1;
  nx /= l;
  ny /= l;
  const vx = v.vx - v.spin * (y - v.y);
  const vy = v.vy + v.spin * (x - v.x);
  return { x, y, z, nx, ny, v: -(vx * nx + vy * ny) };
}

/** Two vehicles that bump: each is three rounds in a row along its middle. One that is so much
 * higher up than the other goes over it. With `more` they need not quite touch. */
export function bump(
  a: Vehicle,
  b: Vehicle,
  higher = 14,
  more = 0,
): (Touch & { readonly deep: number }) | null {
  const far = a.spec.hull.long + b.spec.hull.long + more;
  if (sq(a.x - b.x) + sq(a.y - b.y) > far * far || Math.abs(a.z - b.z) > higher) return null;
  const rounds = (v: Vehicle): [number, number][] => {
    const { long, wide } = v.spec.hull;
    const d = Math.max(0, long - wide);
    return [-d, 0, d].map((k) => [v.x + Math.cos(v.a) * k, v.y + Math.sin(v.a) * k]);
  };
  const r = a.spec.hull.wide + b.spec.hull.wide + more;
  let best: (Touch & { deep: number }) | null = null;
  for (const [px, py] of rounds(a))
    for (const [qx, qy] of rounds(b)) {
      const l = Math.hypot(px - qx, py - qy) || 1;
      const deep = r - l;
      if (deep <= 0 || (best && best.deep >= deep)) continue;
      const nx = (px - qx) / l;
      const ny = (py - qy) / l;
      const x = px - nx * a.spec.hull.wide;
      const y = py - ny * a.spec.hull.wide;
      const vx = a.vx - a.spin * (y - a.y) - b.vx + b.spin * (y - b.y);
      const vy = a.vy + a.spin * (x - a.x) - b.vy - b.spin * (x - b.x);
      best = { x, y, z: a.z + 9, nx, ny, v: -(vx * nx + vy * ny), deep };
    }
  return best;
}
