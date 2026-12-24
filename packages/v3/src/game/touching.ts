import { sq } from '../engine/exact';
import type { Solid } from '../world/solid';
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

const rims = new Map<number, Float64Array>();

/** Places round a vehicle's hull, a few blocks apart: two numbers one after another. */
function rim(long: number, wide: number): Float64Array {
  const k = long * 4096 + wide;
  let l = rims.get(k);
  if (!l) {
    const out: [number, number][] = [];
    const n = Math.ceil(long / 3);
    const m = Math.ceil(wide / 2.5);
    for (let i = -n; i <= n; i++) out.push([(i / n) * long, wide], [(i / n) * long, -wide]);
    for (let i = 1 - m; i < m; i++) out.push([long, (i / m) * wide], [-long, (i / m) * wide]);
    rims.set(k, (l = Float64Array.from(out.flat())));
  }
  return l;
}

/** Whether a vehicle's hull is in among the blocks of a thing, and where. */
export function touch(v: Vehicle, s: Solid): Touch | null {
  const { long, wide, low, high } = v.spec.hull;
  const far = Math.hypot(long, wide) + s.reach;
  if (sq(s.x - v.x) + sq(s.y - v.y) > far * far) return null;
  const c = Math.cos(v.a);
  const d = Math.sin(v.a);
  let n = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  const round = rim(long, wide);
  const middle = (low + high) / 2;
  for (let i = 0; i < round.length; i += 2) {
    const fx = round[i]!;
    const fy = round[i + 1]!;
    const px = v.x + c * fx - d * fy;
    const py = v.y + d * fx + c * fy;
    // the lowest of three places one over another
    let h = low;
    if (!s.at(px, py, v.z + h)) {
      h = middle;
      if (!s.at(px, py, v.z + h)) {
        h = high;
        if (!s.at(px, py, v.z + h)) continue;
      }
    }
    n++;
    x += px;
    y += py;
    z += v.z + h;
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
    for (const r of [3, 6.5]) {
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
