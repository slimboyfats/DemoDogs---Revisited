import { DT } from '@demodogs/shared';
import type { Car, StaticProp } from './entities';
import { blastCritters } from './critters';
import { batter, breakProp, damage, light, spill } from './damage';
import { held, padded } from './guards';
import { away } from './haunt';
import { TAU } from './math';
import { carGap } from './shapes';
import type { World } from './world';

/**
 * Guns that fire by themselves (props with a `cannon`, see shared/pieces.ts): a cannon at the
 * roadside that lobs a ball over the road every few seconds. When each fires and where its shot
 * comes down are worked out from the clock and the gun alone, so every screen of an online race
 * agrees and nothing here throws the world's dice until a shot lands. The spot is known from the
 * moment the gun goes off (the `cannon` event, `w.shots`): the client marks it on the ground, and
 * rival drivers keep off it. Nothing here names a content id.
 *
 * And the cannon a car is shot out of (a prop with `shoots`): a tube on the road that fires
 * whoever drives into its back end out of its mouth, high and far.
 */

/** A shot in the air: from the gun's muzzle at (x0, y0) to land at (x, y) in `t` seconds. */
export interface Shot {
  prop: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t: number;
  from: number;
}

const guns = new WeakMap<World, { n: number; list: StaticProp[]; tubes: StaticProp[] }>();

/** Every gun standing in the world. */
export function gunsOf(w: World): StaticProp[] {
  return both(w).list;
}

/** Every cannon a car can be shot out of. */
export function launchersOf(w: World): StaticProp[] {
  return both(w).tubes;
}

function both(w: World): { list: StaticProp[]; tubes: StaticProp[] } {
  let c = guns.get(w);
  if (!c || c.n !== w.statics.length) {
    c = {
      n: w.statics.length,
      list: w.statics.filter((s) => s.def.cannon),
      tubes: w.statics.filter((s) => s.def.shoots),
    };
    guns.set(w, c);
  }
  return c;
}

/**
 * One tick of a car and the cannons it can be shot out of: after it has driven, before it is
 * collided. A car on the ground well inside one, going the tube's way, is taken down the barrel
 * at the cannon's own speed; as it comes to the mouth it is thrown up too, and flies.
 */
export function updateLaunch(w: World, c: Car): void {
  const tubes = launchersOf(w);
  if (!tubes.length || c.wrecked || away(c) || c.z - c.deck > 1.5 || c.deck > 0) return;
  for (const s of tubes) {
    if (s.down || Math.abs(s.x - c.x) > 40 || Math.abs(s.y - c.y) > 40) continue;
    const L = s.def.shoots!;
    const cs = Math.cos(s.rot);
    const sn = Math.sin(s.rot);
    const u = (c.x - s.x) * cs + (c.y - s.y) * sn;
    const v = -(c.x - s.x) * sn + (c.y - s.y) * cs;
    const mouth = L.long / 2 + MOUTH;
    if (u < -L.long * 0.15 || u >= mouth || Math.abs(v) > L.wide / 2) continue;
    const along = c.vx * cs + c.vy * sn;
    if (along < L.min) continue;
    // straight down the barrel, whatever it came in at
    c.x += v * sn;
    c.y -= v * cs;
    c.h = s.rot;
    c.vx = cs * L.speed;
    c.vy = sn * L.speed;
    c.vf = L.speed;
    c.spin = 0;
    c.surge = Math.max(c.surge, 1.2);
    c.surgeK = Math.max(c.surgeK, 1.3);
    if (u + L.speed * DT < mouth) return;
    c.vz = Math.max(c.vz, L.lift);
    c.z = Math.max(c.z, c.deck + 0.7);
    w.emit({
      t: 'pad',
      kind: 'launch',
      car: c.index,
      prop: s.index,
      x: s.x,
      y: s.y,
      power: L.speed,
    });
    return;
  }
}

/** How far out of a cannon's mouth a car's middle is when it is thrown up, art px. */
const MOUTH = 3;

/** Seconds into its beat gun `s` is at time t; it fires as the beat comes round. */
function beat(s: StaticProp, t: number): number {
  const P = s.def.cannon!.period;
  return (((t + (s.seed / 10) * P) % P) + P) % P;
}

/** How long until gun `s` fires next (seconds), for whoever wants to show it getting ready. */
export function gunIn(w: World, s: StaticProp, t = w.time): number {
  return s.def.cannon ? s.def.cannon.period - beat(s, t) : Infinity;
}

/** A number from 0 to 1 that is the same for shot `n` of gun `i` on every screen. */
function dice(n: number, i: number): number {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(i + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 8) / 0x1000000;
}

/**
 * Where shot number `n` of gun `s` comes down. Beside a road it faces, somewhere across the
 * road's width; anywhere else, between its two `throw`s ahead of it.
 */
export function gunAim(w: World, s: StaticProp, n: number): [number, number] {
  const C = s.def.cannon!;
  const f = dice(n, s.index);
  const cs = Math.cos(s.rot);
  const sn = Math.sin(s.rot);
  let d = C.throw[0] + f * (C.throw[1] - C.throw[0]);
  if (w.grid && w.track) {
    const D = w.grid.at(s.x, s.y);
    const half = w.road / 2;
    // (it is turned towards the road if a step that way is a step nearer the road's middle)
    if (D < C.throw[1] + half && w.grid.at(s.x + cs * D, s.y + sn * D) < half * 0.6)
      d = D + (f * 2 - 1) * half * 0.8;
  }
  return w.keepInside(s.x + cs * d, s.y + sn * d, 4);
}

function fire(w: World, s: StaticProp): void {
  const C = s.def.cannon!;
  const n = Math.floor((w.time + (s.seed / 10) * C.period) / C.period);
  const [x, y] = gunAim(w, s, n);
  w.shots.push({
    prop: s.index,
    x0: s.x + Math.cos(s.rot) * C.muzzle[0],
    y0: s.y + Math.sin(s.rot) * C.muzzle[0],
    x,
    y,
    t: C.flight,
    from: C.flight,
  });
  w.emit({ t: 'cannon', what: 'fire', prop: s.index, x, y, in: C.flight });
}

function land(w: World, k: Shot): void {
  const s = w.statics[k.prop]!;
  const C = s.def.cannon!;
  const mat = C.spill ? w.content.material.get(C.spill) : undefined;
  let caught = 0;
  for (const c of w.cars) {
    if (c.wrecked || away(c) || c.deck > 4 || c.z - c.deck > 16) continue;
    if (Math.abs(c.x - k.x) > C.radius + 40) continue;
    const gap = carGap(c, k.x, k.y);
    if (gap > C.radius) continue;
    caught++;
    const dx = c.x - k.x;
    const dy = c.y - k.y;
    const d = Math.hypot(dx, dy);
    const a = d > 1 ? Math.atan2(dy, dx) : w.rng.range(0, TAU);
    const q = (1 - (0.5 * Math.max(0, gap)) / C.radius) * held(w, c) * (mat ? 0.35 : 1);
    c.vx += Math.cos(a) * C.shove * q;
    c.vy += Math.sin(a) * C.shove * q;
    if (!mat) {
      c.vz = Math.max(c.vz, C.shove * 0.9 * q);
      c.z = Math.max(c.z, c.deck + 0.5);
      c.spin += w.rng.range(-5, 5) * q;
      if (!padded(w, c, k.x, k.y)) damage(w, c, C.hurt * q, null, k.x, k.y);
    }
  }
  for (const p of w.props) {
    if (!p.alive || p.flying || Math.hypot(p.x - k.x, p.y - k.y) > C.radius + p.def.radius)
      continue;
    if (p.def.breaksAt !== undefined) breakProp(w, p, null);
    else if (p.def.explodesAt !== undefined) light(p, -1, 0.15);
    else {
      const a = Math.atan2(p.y - k.y, p.x - k.x);
      p.vx += Math.cos(a) * 120;
      p.vy += Math.sin(a) * 120;
      p.vz = Math.max(p.vz, 90);
    }
  }
  if (mat) spill(w, mat, k.x, k.y, C.pool, -1);
  else {
    blastCritters(w, k.x, k.y, C.radius * 1.4);
    for (const st of w.near(k.x, k.y, C.radius)) {
      if (st.down || st.hp === undefined || st === s) continue;
      if (Math.hypot(st.x - k.x, st.y - k.y) > C.radius * 0.6 + st.def.radius) continue;
      batter(w, st, 14, 'impact', k.x, k.y);
    }
  }
  w.emit({ t: 'cannon', what: 'land', prop: k.prop, x: k.x, y: k.y, caught, wet: !!mat });
}

/** One tick of the guns and of what they have in the air. */
export function updateCannons(w: World): void {
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const k = w.shots[i]!;
    k.t -= DT;
    if (k.t > 0) continue;
    w.shots.splice(i, 1);
    land(w, k);
  }
  if (w.phase !== 'race') return;
  for (const s of gunsOf(w)) {
    if (s.down) continue;
    if (beat(s, w.time) < beat(s, w.time - DT)) fire(w, s);
  }
}
