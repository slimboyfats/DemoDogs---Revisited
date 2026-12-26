import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { sizeOf } from '../game/scrap';
import { tinted, type Dye } from '../game/sides';
import type { Throw } from '../game/throws';
import type { Effects } from './effects';

/** What there is to be seen of a pile that is thrown: one great cube of all that was on a vehicle, its
 * edges in the colour of whoever threw it, and a line of light from the one to the other as long as it is
 * out there. */

/** The line is two rows of lights wound round each other: how far apart they are along it, how far they swing out,
 * over what way at both ends that begins, how big they are at the vehicle and at the cube, how closely they are
 * wound and how fast that runs along it. */
const LINE = { every: 9, wide: 7, over: 60, from: 3.6, to: 7, winds: 0.055, runs: 15 } as const;
/** How bright the edges are. */
const EDGES = 0.55;

/** The great cube, `ox` and `oy` beside its place; `k`: how far they have come together, 0 to 1; `dye`:
 * what they are made of as they are somebody's. */
export function great(
  r: Renderer,
  t: Throw,
  ox: number,
  oy: number,
  k: number,
  light: number,
  dye: Dye | null = null,
): void {
  const { sides, each, was, a, spin, m, own } = t;
  const [long, wide, high] = sides;
  const n = Math.min(t.n, long * wide * high);
  const floor = long * wide;
  const left = 1 - k * k * (3 - 2 * k);
  // where `Throw.at` has them, worked out for all at once: there are hundreds, in every picture
  const [c, s, d, e] = [Math.cos(a), Math.sin(a), Math.cos(spin), Math.sin(spin)];
  for (let i = 0; i < n; i++) {
    const [p, q, h] = [i % long, Math.floor(i / long) % wide, Math.floor(i / floor)];
    const ends = +(p === 0 || p === long - 1) + +(q === 0 || q === wide - 1);
    const lid = h === 0 || h === high - 1;
    // nothing is to be seen of what has another one on every side
    if (!ends && h > 0 && i + floor < n) continue;
    const edge = ends + +lid > 1;
    const u = (p - (long - 1) / 2) * each;
    const v = (q - (wide - 1) / 2) * each;
    const w = (h - (high - 1) / 2) * each;
    const on = d * u + e * w;
    let x = t.x + c * on - s * v;
    let y = t.y + s * on + c * v;
    let z = t.z - e * u + d * w;
    const o = i * 3;
    if (left > 0 && o < was.length) {
      x += (was[o]! + t.x - x) * left;
      y += (was[o + 1]! + t.y - y) * left;
      z += (was[o + 2]! + t.z - z) * left;
    }
    const size = (sizeOf(own[i]!) * each) / 5;
    r.cubes.add(
      x + ox,
      y + oy,
      z,
      edge ? each * 1.06 : size,
      a,
      spin,
      edge ? light : tinted(dye, m[i]!, own[i]!),
      edge ? EDGES : 0.12 * left,
      edge ? 3 : own[i]! & 3,
    );
  }
  r.halos.add(t.x + ox, t.y + oy, t.z, t.r * 4, 0, 0, light, 0.3);
}

/** The line from a vehicle to what it threw, that ends at that one's side. */
export function line(r: Renderer, a: Vec3, b: Vec3, room: number, time: number, m: number): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const flat = Math.hypot(dx, dy) || 1;
  const long = Math.hypot(flat, dz);
  const goes = long - room;
  const [sx, sy] = [-dy / flat, dx / flat];
  for (let on = LINE.every; on < goes; on += LINE.every) {
    const k = on / long;
    const wide = LINE.wide * Math.min(1, on / LINE.over, (goes - on) / LINE.over);
    const p = on * LINE.winds - time * LINE.runs;
    const [c, s] = [Math.cos(p) * wide, Math.sin(p) * wide];
    const size = LINE.from + (LINE.to - LINE.from) * k;
    const [x, y, z] = [a[0] + dx * k, a[1] + dy * k, a[2] + dz * k];
    r.cubes.add(x + sx * c, y + sy * c, z + s, size, p, 0, m, 1, 3);
    r.cubes.add(x - sx * c, y - sy * c, z - s, size * 0.8, p, 0, M.white, 0.8, 3);
  }
}

/** It is back on its vehicle with a clack: a ring of light goes out from that. */
export function catches(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  m: number,
): void {
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    fx.cubes.add({
      x: x + Math.cos(a) * 16,
      y: y + Math.sin(a) * 16,
      z,
      vx: vx * 0.9 + Math.cos(a) * 230,
      vy: vy * 0.9 + Math.sin(a) * 230,
      vz: 20 + fx.cubes.roll() * 40,
      size: 5.5,
      life: 0.22 + fx.cubes.roll() * 0.1,
      m: i % 3 ? m : M.white,
      glow: 0.6,
      drag: 4,
    });
  }
}
