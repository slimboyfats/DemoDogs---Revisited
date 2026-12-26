import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Effects, Flame } from './effects';

/** What there is to be seen of what is let go at one another in an arena: each of them can be told
 * from afar, and whose it is by its colour. */

/** How far apart the links of a chain are, for each block one is big. */
const LINKS = 1.3;
/** The wall that a wave is: so many cubes high, each so much further back than the one under it and a
 * little smaller; how far apart they are round it; and how much lower it is at the end of its way. */
const WALL = { high: 4, up: 10, back: 8, size: 16, less: 2.5, apart: 15, ends: 0.35 } as const;
/** The ground is pressed down before it: how broad that is, and how much brighter its crest. */
const PRESSED = { wide: 34, much: 0.6 } as const;
/** The line a missile leaves behind it, in blocks and seconds: how far apart its cubes lie, how big they
 * are, for how long one is there. Longer, and six of them at once shut the view of whoever let them go. */
const LINE = { every: 8, size: 10, lasts: 0.52 } as const;
/** The white smoke about that, of a great one alone: a small one has none. */
const SMOKE = { every: 30, size: 12, lasts: 0.45 } as const;
/** What winds round a beam: how far apart they are along it, how far off it, how fast they turn. */
const WINDS = { every: 13, off: 8, turns: 17 } as const;

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;

/** Behind a missile: the fire of whoever let it go, and a line of cubes in their colour `m`, so that one
 * sees from anywhere whose it is and which way it came; smoke but a little, as that hid all of it. It
 * leaves that behind each step, `gap` blocks further on; `k`: how big all of it is. */
export function burns(
  fx: Effects,
  [x, y, z]: Vec3,
  dx: number,
  dy: number,
  gap: number,
  m: number,
  [hot, bright]: Flame,
  k = 1,
): void {
  const { cubes } = fx;
  cubes.add({
    x,
    y,
    z,
    vx: -dx * 190 + half(fx) * 80,
    vy: -dy * 190 + half(fx) * 80,
    vz: half(fx) * 80,
    size: (10 + cubes.roll() * 6) * k,
    life: 0.12 + cubes.roll() * 0.1,
    m: cubes.roll() < 0.5 ? hot : bright,
    from: 0.7,
    glow: 0.8,
  });
  // so fast it goes that one a step may leave a dotted line
  for (let on = cubes.roll() * LINE.every; on < gap; on += LINE.every)
    cubes.add({
      x: x - dx * (10 + on) + half(fx) * 5,
      y: y - dy * (10 + on) + half(fx) * 5,
      z: z + half(fx) * 5,
      vx: 0,
      vy: 0,
      vz: 5,
      size: LINE.size * (0.8 + cubes.roll() * 0.4) * k,
      life: LINE.lasts * (0.8 + cubes.roll() * 0.4),
      m,
      glow: 0.6,
    });
  if (k < 1 || cubes.roll() > gap / SMOKE.every) return;
  cubes.add({
    x: x - dx * 14,
    y: y - dy * 14,
    z: z + half(fx) * 4,
    vx: half(fx) * 50,
    vy: half(fx) * 50,
    vz: 10 + cubes.roll() * 16,
    size: SMOKE.size * (0.8 + cubes.roll() * 0.5),
    life: SMOKE.lasts * (0.8 + cubes.roll() * 0.6),
    m: M.puff,
    fall: -9,
    drag: 1.3,
    from: 0.45,
    puff: 0.5,
  });
}

/** Behind a ball of iron that was let fly: dust that it tears along, and cubes in the colour `m` of
 * whoever did. */
export function trails(fx: Effects, x: number, y: number, z: number, m: number): void {
  const { cubes } = fx;
  for (let i = 0; i < 3; i++)
    cubes.add({
      x: x + half(fx) * 22,
      y: y + half(fx) * 22,
      z: z + half(fx) * 18,
      vx: half(fx) * 60,
      vy: half(fx) * 60,
      vz: 10 + cubes.roll() * 40,
      size: 6 + cubes.roll() * 4,
      life: 0.35 + cubes.roll() * 0.3,
      m: i ? m : M.puff,
      glow: i ? 0.6 : 0,
      from: 0.7,
    });
}

/** It goes off in the air, a good way from anybody. */
export function pops(fx: Effects, x: number, y: number, z: number): void {
  if (!fx.seen(x, y)) return;
  fx.blast(x, y, z, 10, M.puff);
}

/** A chain from one place to another. */
export function chainOf(r: Renderer, a: Vec3, b: Vec3, size = 6): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(dx, dy, dz);
  const n = Math.max(1, Math.round(long / (size * LINKS)));
  const way = Math.atan2(dy, dx);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const flat = i % 2;
    r.cubes.add(
      a[0] + dx * k,
      a[1] + dy * k,
      a[2] + dz * k,
      flat ? size : size * 0.78,
      way,
      flat ? 0.8 : 0,
      flat ? M.steel : M.chrome,
      0,
      flat ? 1 : 3,
    );
  }
}

/** The wave a drum sends out, `far` from its middle: a wall of light that leans back, and gets lower
 * as it goes (`k` of its way, 0 to 1). `m`: the colour of whoever struck it. */
export function wall(
  r: Renderer,
  [x, y]: readonly [number, number],
  floor: (x: number, y: number) => number,
  far: number,
  k: number,
  m: number,
): void {
  const low = 1 - k * WALL.ends;
  r.pools.wave(x, y, floor(x, y) + 1, far, PRESSED.wide, PRESSED.much * low);
  r.bend(x, y, floor(x, y) + WALL.up * 2, far, 0.7 * low * (1 - k));
  const n = Math.max(18, Math.round((far * Math.PI * 2) / WALL.apart));
  for (let i = 0; i < n; i++) {
    const a = ((i + (i % 2) * 0.12) / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const foot = floor(x + c * far, y + s * far);
    for (let j = 0; j < WALL.high; j++) {
      const back = far - j * WALL.back;
      if (back < 4) break;
      const size = (WALL.size - j * WALL.less) * low;
      const up = foot + size / 2 + j * WALL.up * low;
      r.cubes.add(x + c * back, y + s * back, up, size, a, 0, j ? m : M.white, 1, 3);
    }
  }
}

/** Dust that a wave drives before it. */
export function sweeps(fx: Effects, x: number, y: number, z: number, m: number, a: number): void {
  const { cubes } = fx;
  const v = 230 + cubes.roll() * 160;
  cubes.add({
    x,
    y,
    z: z + 3 + cubes.roll() * 6,
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v,
    vz: 30 + cubes.roll() * 80,
    size: 6 + cubes.roll() * 8,
    life: 0.4 + cubes.roll() * 0.35,
    m,
    drag: 3,
    fall: 120,
    from: 0.6,
  });
}

/** Where a laser will burn in a moment: a thin line of lights, that get brighter (`k`, 0 to 1). */
export function warns(r: Renderer, a: Vec3, b: Vec3, k: number, m: number, t: number): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const n = Math.max(1, Math.round(Math.hypot(dx, dy, dz) / 16));
  for (let i = 0; i < n; i++) {
    const on = (i + ((t * 6) % 1)) / n;
    const size = 2.2 + 2.8 * k;
    r.cubes.add(a[0] + dx * on, a[1] + dy * on, a[2] + dz * on, size, i, 0, m, 1, 3);
  }
  r.halos.add(...a, 26 + 60 * k, 0, 0, m, 0.35 + 0.5 * k);
}

/** A laser's beam: white, with its owner's colour wound round it, and a star where it ends. */
export function beam(r: Renderer, a: Vec3, b: Vec3, m: number, t: number, thick = 1): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(dx, dy, dz) || 1;
  const way = Math.atan2(dy, dx);
  const [sx, sy] = [-Math.sin(way), Math.cos(way)];
  const n = Math.max(1, Math.ceil(long / WINDS.every));
  const beats = (1 + 0.16 * Math.sin(t * 60)) * thick;
  for (let i = 0; i < n * 2; i++) {
    const k = (i + 0.5) / (n * 2);
    r.cubes.add(a[0] + dx * k, a[1] + dy * k, a[2] + dz * k, 9.5 * beats, way, 0, M.fireHot, 1, 3);
  }
  for (let i = 0; i < n * 2; i++) {
    const k = (i + 0.5) / (n * 2);
    const on = i * 0.9 - t * WINDS.turns + (i % 2) * Math.PI;
    const [side, up] = [Math.cos(on) * WINDS.off * beats, Math.sin(on) * WINDS.off * beats];
    const [x, y, z] = [a[0] + dx * k + sx * side, a[1] + dy * k + sy * side, a[2] + dz * k + up];
    r.cubes.add(x, y, z, 7 * beats, way, on, m, 1, 3);
  }
  // it lights nothing up on the way: by day that is a pale patch on the ground
  r.halos.add(...a, 40 * beats, 0, 0, m, 0.5);
  r.halos.add(...b, 110 * beats, 0, 0, M.fireGold, 0.8);
}

/** Where a beam cuts: sparks that fly back to where it comes from. */
export function cuts(fx: Effects, [x, y, z]: Vec3, dx: number, dy: number, m: number): void {
  const { cubes } = fx;
  for (let i = 0; i < 3; i++) {
    const v = 90 + cubes.roll() * 210;
    cubes.add({
      x,
      y,
      z,
      vx: -dx * v + half(fx) * 260,
      vy: -dy * v + half(fx) * 260,
      vz: 60 + cubes.roll() * 190,
      size: 3 + cubes.roll() * 5,
      life: 0.3 + cubes.roll() * 0.4,
      m: i ? M.fireGold : m,
      fall: 380,
      glow: 0.6,
    });
  }
}
