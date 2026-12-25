import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Effects } from './effects';

/** What there is to be seen of the tricks of each make. */

const half = (fx: Effects): number => fx.cubes.roll() - 0.5;

/** Two hooves have gone through there: a fan of white and yellow bars over all they reach, `side` to each
 * side of `a`. */
export function whips(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  a: number,
  side: number,
  far: number,
): void {
  if (!fx.seen(x, y)) return;
  const n = 34;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const way = a + (t * 2 - 1) * side;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const fast = far * (4.4 + fx.cubes.roll() * 1.2);
    fx.cubes.add({
      x: x + c * 14,
      y: y + s * 14,
      z: z + 7 + (i % 3) * 9,
      vx: c * fast,
      vy: s * fast,
      vz: 20 + (i % 3) * 26,
      size: i % 3 ? 8 : 11,
      life: 0.26 + fx.cubes.roll() * 0.07,
      m: i % 3 ? M.white : M.petalYellow,
      glow: 0.25,
      drag: 5.2,
    });
    if (i % 2) fx.dust(x + c * 26, y + s * 26, z + 3, M.puff, 9);
  }
}

/** A barrel that is about to go off: it draws light in, and glows brighter (`k`, 0 to 1). */
export function glows(r: Renderer, fx: Effects, [x, y, z]: Vec3, k: number, t: number): void {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + t * 9;
    const out = (1 - ((k * 2.4 + i / n) % 1)) * 34;
    r.cubes.add(
      x + Math.cos(a) * out,
      y + Math.sin(a) * out,
      z + Math.sin(a * 2 + t * 5) * out * 0.7,
      3 + 4 * k,
      a,
      0,
      i % 2 ? M.fireGold : M.signalRed,
      0.8,
      0,
    );
  }
  r.cubes.add(x, y, z, 7 + 8 * k, t * 14, 0, M.fireHot, 1, 3);
  r.halos.add(x, y, z, 40 + 90 * k, 0, 0, M.fireGold, 0.4 + 0.5 * k);
  if (fx.cubes.roll() < 0.3) fx.sparks(x, y, z, 1);
}

/** It has gone off: a tongue of fire out of the barrel that way, a ring about it, and dust off the ground to
 * both sides. */
export function roars(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  c: number,
  s: number,
  m: number,
): void {
  if (!fx.seen(x, y)) return;
  const { cubes } = fx;
  for (let i = 0; i < 26; i++) {
    const v = 130 + cubes.roll() * 520;
    const wide = 60 + cubes.roll() * 60;
    cubes.add({
      x: x + c * 6,
      y: y + s * 6,
      z,
      vx: c * v + half(fx) * wide,
      vy: s * v + half(fx) * wide,
      vz: half(fx) * wide + 16,
      size: 9 + cubes.roll() * 10,
      life: 0.16 + cubes.roll() * 0.2,
      m: i % 4 ? M.fire : M.fireHot,
      from: 0.6,
      drag: 4,
      burnt: cubes.roll() * 0.35,
      puff: 0.8,
    });
  }
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2;
    const [side, up] = [Math.cos(t) * 150, Math.sin(t) * 150];
    cubes.add({
      x,
      y,
      z,
      vx: c * 60 - s * side,
      vy: s * 60 + c * side,
      vz: up,
      size: 6,
      life: 0.24,
      m: i % 3 ? M.white : M.petalYellow,
      glow: 0.4,
      drag: 4.5,
    });
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const v = 90 + cubes.roll() * 190;
      cubes.add({
        x: x - s * side * 12,
        y: y + c * side * 12,
        z: 5,
        vx: -s * side * v + c * 40,
        vy: c * side * v + s * 40,
        vz: 20 + cubes.roll() * 40,
        size: 11 + cubes.roll() * 8,
        life: 0.5 + cubes.roll() * 0.4,
        m,
        from: 0.5,
        drag: 3,
        puff: 0.7,
      });
    }
}

/** A few small bubbles come off a big one. */
export function suds(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  r: number,
  vx: number,
  vy: number,
): void {
  if (fx.cubes.roll() > 0.14) return;
  const a = fx.cubes.roll() * Math.PI * 2;
  fx.cubes.add({
    x: x + Math.cos(a) * r,
    y: y + Math.sin(a) * r,
    z: z + 6 + fx.cubes.roll() * r * 0.7,
    vx: vx * 0.3 + Math.cos(a) * 30,
    vy: vy * 0.3 + Math.sin(a) * 30,
    vz: 20 + fx.cubes.roll() * 40,
    size: 3 + fx.cubes.roll() * 5,
    life: 0.7 + fx.cubes.roll() * 0.6,
    m: fx.cubes.roll() < 0.5 ? M.foam : M.pink,
    glow: 0.2,
    fall: -14,
    drag: 0.8,
  });
}

/** A great bubble has burst: drops of it fly all about, from all over its skin. */
export function bursts(fx: Effects, x: number, y: number, z: number, r: number): void {
  if (!fx.seen(x, y)) return;
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const h = (i + 0.5) / 46;
    const wide = Math.sqrt(1 - h * h);
    const [c, s] = [Math.cos(a) * wide, Math.sin(a) * wide];
    const v = 60 + fx.cubes.roll() * 120;
    fx.cubes.add({
      x: x + c * r,
      y: y + s * r,
      z: z + h * r,
      vx: c * v,
      vy: s * v,
      vz: h * v + 30,
      size: 5 + fx.cubes.roll() * 5,
      life: 0.4 + fx.cubes.roll() * 0.3,
      m: i % 3 ? M.foam : M.pink,
      glow: 0.3,
      fall: 180,
      drag: 1.2,
    });
  }
}

/** Two red lights at the points of the horns, for as long as it goes at somebody. */
export function flares(
  r: Renderer,
  x: number,
  y: number,
  z: number,
  a: number,
  long: number,
  m: number,
  t: number,
): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (const side of [-21, 21]) {
    const on = long + 23;
    const much = 0.6 + 0.2 * Math.sin(t * 40 + side);
    r.halos.add(x + c * on - s * side, y + s * on + c * side, z + 28, 34, 0, 0, m, much);
  }
}

/** It snorts as it sets off: steam out of its nose to both sides, and earth from under its wheels. */
export function snorts(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  a: number,
  { long, wide }: { readonly long: number; readonly wide: number },
): void {
  if (!fx.seen(x, y)) return;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const { cubes } = fx;
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const v = 80 + cubes.roll() * 150;
      cubes.add({
        x: x + c * long - s * side * 9,
        y: y + s * long + c * side * 9,
        z: z + 12,
        vx: c * v * 0.5 - s * side * v,
        vy: s * v * 0.5 + c * side * v,
        vz: 10 + cubes.roll() * 30,
        size: 8 + cubes.roll() * 8,
        life: 0.35 + cubes.roll() * 0.3,
        m: M.puff,
        from: 0.4,
        drag: 3.5,
        puff: 0.7,
      });
      fx.dust(x - c * long - s * side * wide, y - s * long + c * side * wide, z + 2, M.puff, 12);
    }
}

/** The ground a spring has pushed off from: a ring of dust, and lines of white that show which way it went. */
export function boings(fx: Effects, x: number, y: number, z: number, m: number): void {
  if (!fx.seen(x, y)) return;
  const { cubes } = fx;
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    if (i % 2) {
      const v = 150 + cubes.roll() * 90;
      cubes.add({
        x: x + c * 12,
        y: y + s * 12,
        z: z + 3,
        vx: c * v,
        vy: s * v,
        vz: 18,
        size: 9 + cubes.roll() * 6,
        life: 0.4 + cubes.roll() * 0.2,
        m,
        from: 0.6,
        drag: 3.4,
      });
    } else
      cubes.add({
        x: x + c * 24,
        y: y + s * 24,
        z: z + 4,
        vx: 0,
        vy: 0,
        vz: 210 + cubes.roll() * 120,
        size: 5.5,
        life: 0.34,
        m: i % 4 ? M.white : M.petalYellow,
        glow: 0.35,
        drag: 2,
      });
  }
}
