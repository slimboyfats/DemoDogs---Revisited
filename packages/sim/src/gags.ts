import { DT, type WeaponManifest } from '@demodogs/shared';
import type { Car } from './entities';
import { prey, squash, wall } from './arsenal';
import { batter, breakProp, damage, light, shed } from './damage';
import { held } from './guards';
import { angDiff } from './math';
import { carGap, thingGap } from './shapes';
import type { World } from './world';

/**
 * Six more arms, fired and stepped through `arsenal.ts`; every number is the manifest's.
 *
 * - `scatter`: a fan of shot out of the nose. Close to, it is a hammer blow that throws a car
 *   aside; at the end of its reach it stings.
 * - `saw`: a saw blade sent skating over the ground. It glances off walls and comes back, and it
 *   cuts every car it crosses, its owner too once it has been round.
 * - `punch`: a glove on a spring out of the nose. The car it lands on is knocked a long way down
 *   the road and off its wheels.
 * - `spring`: a sprung trap left behind the car. The next car over it is thrown high into the
 *   air, turning over as it goes.
 * - `bubble`: a great soap bubble blown ahead. The car it closes round is lifted off the road
 *   and floats, slowing, for `stall` seconds, then drops as it pops.
 * - `hammer`: a giant squeaky hammer raised over the nearest car ahead, which follows it and
 *   comes down `fuse` seconds later: the car is squashed to a stop and its engine stalls.
 */

/** A saw blade on its way over the ground. */
export interface Saw {
  x: number;
  y: number;
  /** The level it runs on (a deck's height, or 0). */
  z: number;
  vx: number;
  vy: number;
  t: number;
  age: number;
  /** Walls it can still glance off. */
  n: number;
  owner: number;
  def: WeaponManifest;
  /** Seconds before it can cut each car again, by car index. */
  cd: number[];
}

/** A car's glove, `t` seconds after it was let go. */
export interface Glove {
  car: number;
  t: number;
  def: WeaponManifest;
  /** Cars it has landed on. */
  hit: number[];
}

/** A sprung trap lying on the road. */
export interface Trap {
  x: number;
  y: number;
  t: number;
  age: number;
  owner: number;
  def: WeaponManifest;
}

/** A bubble afloat; with a car in it once `car` is not -1. */
export interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds left: of its flight, or of holding the car in it. */
  t: number;
  age: number;
  owner: number;
  car: number;
  def: WeaponManifest;
}

/** A hammer raised over car `on` (or over a spot on the road, `on` -1), `t` seconds ago. */
export interface Hammer {
  owner: number;
  on: number;
  x: number;
  y: number;
  t: number;
  def: WeaponManifest;
}

export interface Gags {
  saws: Saw[];
  gloves: Glove[];
  traps: Trap[];
  bubbles: Bubble[];
  hammers: Hammer[];
}

export function newGags(): Gags {
  return { saws: [], gloves: [], traps: [], bubbles: [], hammers: [] };
}

const KINDS = new Set<WeaponManifest['kind']>([
  'scatter',
  'saw',
  'punch',
  'spring',
  'bubble',
  'hammer',
]);

/** How high a bubble lifts the car in it, art px. */
export const BUBBLE_HIGH = 14;

export function isGag(kind: WeaponManifest['kind'] | undefined): boolean {
  return kind !== undefined && KINDS.has(kind);
}

/** Seconds a glove takes to go out, stays out, and takes to come back. */
export const PUNCH = { out: 0.09, hold: 0.1, back: 0.3 } as const;

/** How far out of the nose a glove is (0 to 1) `t` seconds after it was let go. */
export function gloveOut(t: number): number {
  if (t < PUNCH.out) return t / PUNCH.out;
  if (t < PUNCH.out + PUNCH.hold) return 1;
  return Math.max(0, 1 - (t - PUNCH.out - PUNCH.hold) / PUNCH.back);
}

/** Where a car's glove is now. */
export function gloveAt(w: World, g: Glove): [number, number] {
  const c = w.cars[g.car]!;
  const d = (c.def.body.halfLength + 2) * c.size + (g.def.reach ?? 44) * gloveOut(g.t);
  return [c.x + Math.cos(c.h) * d, c.y + Math.sin(c.h) * d];
}

/** For AI drivers: is now a good moment to use the weapon held? */
export function gagWants(w: World, c: Car): boolean {
  const d = c.weapon!;
  const ahead = (dist: number, cone: number) => prey(w, c.index, c.x, c.y, c.deck, dist, c.h, cone);
  switch (d.kind) {
    case 'scatter':
      return ahead((d.range ?? 110) * 0.75, (d.spread ?? 0.4) * 0.8) !== null;
    case 'saw':
      return ahead(d.range ?? 200, 0.25) !== null;
    case 'punch':
      return ahead((d.reach ?? 44) + 26, 0.3) !== null;
    case 'bubble':
      return ahead((d.range ?? 200) * 0.8, 0.2) !== null;
    case 'hammer':
      return ahead(d.range ?? 130, 0.6) !== null;
    default:
      // a trap: for whoever is on this car's tail
      return prey(w, c.index, c.x, c.y, c.deck, d.range ?? 90, c.h + Math.PI, 0.4) !== null;
  }
}

export function fireGag(w: World, c: Car, d: WeaponManifest, at?: [number, number]): void {
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  const nose = (c.def.body.halfLength + 2) * c.size;
  const G = w.gags;
  switch (d.kind) {
    case 'scatter':
      scatterShot(w, c, d);
      break;
    case 'saw': {
      const v = (d.speed ?? 250) + Math.max(0, c.vf) * 0.5;
      G.saws.push({
        x: c.x + cs * (nose + 4),
        y: c.y + sn * (nose + 4),
        z: c.deck,
        vx: cs * v,
        vy: sn * v,
        t: d.life ?? 6,
        age: 0,
        n: d.count ?? 6,
        owner: c.index,
        def: d,
        cd: [],
      });
      if (G.saws.length > 8) G.saws.shift();
      break;
    }
    case 'punch': {
      const g = G.gloves.find((g) => g.car === c.index);
      if (g) {
        g.t = 0;
        g.hit.length = 0;
      } else G.gloves.push({ car: c.index, t: 0, def: d, hit: [] });
      w.emit({ t: 'punch', car: c.index, on: -1, x: c.x + cs * nose, y: c.y + sn * nose });
      break;
    }
    case 'bubble': {
      const r = d.radius ?? 10;
      const v = (d.speed ?? 150) + Math.max(0, c.vf) * 0.6;
      const x = c.x + cs * (nose + r);
      const y = c.y + sn * (nose + r);
      G.bubbles.push({
        x,
        y,
        vx: cs * v,
        vy: sn * v,
        t: d.life ?? 3,
        age: 0,
        owner: c.index,
        car: -1,
        def: d,
      });
      if (G.bubbles.length > 8) G.bubbles.shift();
      w.emit({ t: 'bubble', what: 'blow', car: c.index, x, y });
      break;
    }
    case 'hammer': {
      // (over the nearest car ahead; on the range, over the spot tapped or a car on it)
      const o = at
        ? prey(w, c.index, at[0], at[1], c.deck, 16)
        : prey(w, c.index, c.x, c.y, c.deck, d.range ?? 130, c.h, 0.6);
      const far = (d.range ?? 130) * 0.45;
      const [x, y] = o ? [o.x, o.y] : (at ?? [c.x + cs * far, c.y + sn * far]);
      G.hammers.push({ owner: c.index, on: o ? o.index : -1, x, y, t: 0, def: d });
      w.emit({ t: 'hammer', what: 'up', car: c.index, on: o ? o.index : -1, x, y });
      break;
    }
    default: {
      const r = d.radius ?? 8;
      const back = c.def.body.halfLength * c.size + r + 4;
      const [x, y] = at ?? w.keepInside(c.x - cs * back, c.y - sn * back, r);
      G.traps.push({ x, y, t: d.life ?? 25, age: 0, owner: c.index, def: d });
      if (G.traps.length > 12) {
        const old = G.traps.shift()!;
        w.emit({ t: 'spring', what: 'gone', car: -1, x: old.x, y: old.y });
      }
      w.emit({ t: 'spring', what: 'set', car: c.index, x, y });
    }
  }
}

// ---------------------------------------------------------------- the fan of shot

function scatterShot(w: World, c: Car, d: WeaponManifest): void {
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  const nose = (c.def.body.halfLength + 2) * c.size;
  const x = c.x + cs * nose;
  const y = c.y + sn * nose;
  const R = d.range ?? 110;
  const cone = d.spread ?? 0.4;
  // is (px, py), a thing `r` across, in the fan? How far off it is, or -1.
  const inFan = (px: number, py: number, r: number): number => {
    const dx = px - x;
    const dy = py - y;
    const dist = Math.hypot(dx, dy);
    if (dist > R + r) return -1;
    if (dist < r + 2) return 0;
    const off = Math.abs(angDiff(Math.atan2(dy, dx), c.h));
    return off < cone + Math.atan2(r, dist) ? Math.max(0, dist - r) : -1;
  };
  for (const o of w.cars) {
    if (o === c || o.wrecked || Math.abs(o.deck - c.deck) > 8 || o.z - o.deck > 10) continue;
    const dist = inFan(o.x, o.y, 9 * o.size);
    if (dist < 0) continue;
    const k = 1 - dist / R;
    const a = Math.atan2(o.y - y, o.x - x);
    const push = (d.push ?? 200) * (0.3 + 0.7 * k) * held(w, o);
    o.vx += Math.cos(a) * push;
    o.vy += Math.sin(a) * push;
    o.spin += w.rng.range(-4, 4) * k;
    damage(
      w,
      o,
      (d.damage ?? 22) * (0.3 + 0.7 * k * k),
      c,
      o.x - Math.cos(a) * 6,
      o.y - Math.sin(a) * 6,
    );
  }
  for (const b of w.bots)
    if (b.alive && inFan(b.x, b.y, 5) >= 0) squash(w, b, c, cs * 200, sn * 200);
  for (const p of w.props) {
    if (!p.alive || p.flying || Math.abs(p.z - c.deck) > 8) continue;
    const dist = inFan(p.x, p.y, p.def.radius);
    if (dist < 0) continue;
    if (p.def.breaksAt !== undefined) {
      breakProp(w, p, c);
      continue;
    }
    if (p.def.explodesAt !== undefined) light(p, c.index, 0.25);
    const k = (1 - dist / R) / Math.max(0.5, p.def.mass ?? 1);
    p.vx += cs * 220 * k;
    p.vy += sn * 220 * k;
    p.vz = Math.max(p.vz, 70 * k);
  }
  if (c.deck <= 4)
    for (const s of w.near(x + cs * R * 0.4, y + sn * R * 0.4, R * 0.6)) {
      if (s.down || !s.def.solid) continue;
      const dist = inFan(s.x, s.y, s.def.radius);
      if (dist < 0 || dist > R * 0.7) continue;
      if (s.leaves) shed(w, s, 0.2, 'blast', x, y);
      if (s.hp !== undefined) batter(w, s, 30 * d.power * (1 - dist / R), 'impact', x, y);
    }
  // and it kicks
  c.vx -= cs * 30;
  c.vy -= sn * 30;
  w.emit({ t: 'scatter', car: c.index, x, y, h: c.h, range: R, spread: cone });
}

// ---------------------------------------------------------------- the saw blade

function updateSaws(w: World): void {
  const G = w.gags;
  for (let i = G.saws.length - 1; i >= 0; i--) {
    const s = G.saws[i]!;
    const d = s.def;
    const r = d.radius ?? 5;
    const o = w.cars[s.owner] ?? null;
    s.t -= DT;
    s.age += DT;
    if (s.t <= 0 || s.n < 0) {
      G.saws.splice(i, 1);
      w.emit({ t: 'saw', what: 'spent', x: s.x, y: s.y });
      continue;
    }
    let nx = s.x + s.vx * DT;
    let ny = s.y + s.vy * DT;
    let glanced = false;
    // the edge of the map, or a derby's wall
    const k = w.keepInside(nx, ny, r);
    if (k[0] !== nx || k[1] !== ny) {
      const ex = nx - k[0];
      const ey = ny - k[1];
      const el = Math.hypot(ex, ey) || 1;
      const dot = (s.vx * ex + s.vy * ey) / el;
      if (dot > 0) {
        s.vx -= (2 * dot * ex) / el;
        s.vy -= (2 * dot * ey) / el;
      }
      [nx, ny] = k;
      glanced = true;
    }
    const st = wall(w, nx, ny, s.z, r);
    if (st) {
      if (st.leaves) shed(w, st, 0.1, 'shake', nx, ny);
      // what is flimsy it goes clean through; the rest turns it
      const through = st.hp !== undefined && st.hp < 30 && batter(w, st, 40, 'impact', nx, ny);
      if (!through) {
        if (st.hp !== undefined) batter(w, st, 12, 'impact', nx, ny);
        // the wall's face there: the way the gap to it opens
        let gx = thingGap(st, nx + 1, ny) - thingGap(st, nx - 1, ny);
        let gy = thingGap(st, nx, ny + 1) - thingGap(st, nx, ny - 1);
        if (gx * gx + gy * gy < 1e-6) {
          gx = nx - st.x;
          gy = ny - st.y;
        }
        const gl = Math.hypot(gx, gy) || 1;
        const dot = (s.vx * gx + s.vy * gy) / gl;
        if (dot < 0) {
          s.vx -= (2 * dot * gx) / gl;
          s.vy -= (2 * dot * gy) / gl;
        }
        nx = s.x;
        ny = s.y;
        glanced = true;
      }
    }
    if (glanced) {
      s.n--;
      w.emit({ t: 'saw', what: 'bounce', x: nx, y: ny });
    }
    s.x = nx;
    s.y = ny;
    for (const c of w.cars) {
      if (c.wrecked || Math.abs(c.deck - s.z) > 8 || c.z - c.deck > 8) continue;
      if (c === o && s.age < 0.5) continue;
      if ((s.cd[c.index] ?? 0) > 0) {
        s.cd[c.index]! -= DT;
        continue;
      }
      if (Math.abs(c.x - s.x) > 40 || carGap(c, s.x, s.y) > r) continue;
      s.cd[c.index] = 0.5;
      c.vx = c.vx * 0.8 + s.vx * 0.25;
      c.vy = c.vy * 0.8 + s.vy * 0.25;
      c.spin += w.rng.range(3, 6) * (w.rng.next() < 0.5 ? -1 : 1);
      damage(w, c, d.damage ?? 14, o && o !== c ? o : null, s.x, s.y);
      w.emit({ t: 'saw', what: 'cut', x: s.x, y: s.y });
    }
    for (const b of w.bots)
      if (b.alive && Math.hypot(b.x - s.x, b.y - s.y) < r + 4) squash(w, b, o, s.vx, s.vy);
    for (const p of w.props) {
      if (!p.alive || p.flying || Math.abs(p.x - s.x) > 30 || thingGap(p, s.x, s.y) > r) continue;
      if (p.def.breaksAt !== undefined) {
        breakProp(w, p, o);
        continue;
      }
      if (p.def.explodesAt !== undefined) light(p, s.owner, 0.3);
      p.vx += s.vx * 0.4;
      p.vy += s.vy * 0.4;
      p.vz = Math.max(p.vz, 50);
    }
  }
}

// ---------------------------------------------------------------- the glove

function updateGloves(w: World): void {
  const G = w.gags;
  for (let i = G.gloves.length - 1; i >= 0; i--) {
    const g = G.gloves[i]!;
    const d = g.def;
    const c = w.cars[g.car]!;
    g.t += DT;
    if (g.t >= PUNCH.out + PUNCH.hold + PUNCH.back || c.wrecked) {
      G.gloves.splice(i, 1);
      continue;
    }
    if (g.t > PUNCH.out + PUNCH.hold) continue;
    const [x, y] = gloveAt(w, g);
    const r = d.radius ?? 7;
    const cs = Math.cos(c.h);
    const sn = Math.sin(c.h);
    for (const o of w.cars) {
      if (o === c || o.wrecked || g.hit.includes(o.index)) continue;
      if (Math.abs(o.deck - c.deck) > 8 || o.z - o.deck > 10) continue;
      // (the glove, or the arm behind it)
      const far = (d.reach ?? 44) * gloveOut(g.t);
      let on = false;
      for (let u = 0; u <= 1 && !on; u += 0.25)
        on = carGap(o, x - cs * far * u, y - sn * far * u) < r;
      if (!on) continue;
      g.hit.push(o.index);
      const hold = held(w, o);
      o.vx = o.vx * 0.5 + c.vx * 0.5 + cs * (d.push ?? 320) * hold;
      o.vy = o.vy * 0.5 + c.vy * 0.5 + sn * (d.push ?? 320) * hold;
      o.vz = Math.max(o.vz, (d.lift ?? 120) * hold);
      o.z = Math.max(o.z, o.deck + 0.5);
      o.spin += w.rng.range(-7, 7);
      damage(w, o, d.damage ?? 12, c, x, y);
      w.emit({ t: 'punch', car: c.index, on: o.index, x, y });
    }
    for (const b of w.bots)
      if (b.alive && Math.hypot(b.x - x, b.y - y) < r + 5) squash(w, b, c, cs * 260, sn * 260);
    for (const p of w.props) {
      if (!p.alive || p.flying || Math.abs(p.x - x) > 30 || thingGap(p, x, y) > r) continue;
      if (p.def.breaksAt !== undefined) {
        breakProp(w, p, c);
        continue;
      }
      if (p.def.explodesAt !== undefined) light(p, c.index, 0.4);
      const m = 1 / Math.max(0.5, p.def.mass ?? 1);
      p.vx += cs * 260 * m;
      p.vy += sn * 260 * m;
      p.vz = Math.max(p.vz, 110 * m);
    }
    if (g.hit.includes(-1)) continue;
    const st = wall(w, x, y, c.deck, r * 0.6);
    if (!st) continue;
    g.hit.push(-1);
    if (st.leaves) shed(w, st, 0.2, 'shake', x, y);
    if (st.hp !== undefined) batter(w, st, 40, 'impact', x, y);
    w.emit({ t: 'crash', x, y, impact: 160, player: false });
  }
}

// ---------------------------------------------------------------- the sprung trap

function updateTraps(w: World): void {
  const G = w.gags;
  for (let i = G.traps.length - 1; i >= 0; i--) {
    const t = G.traps[i]!;
    const d = t.def;
    t.t -= DT;
    t.age += DT;
    if (t.t <= 0) {
      G.traps.splice(i, 1);
      w.emit({ t: 'spring', what: 'gone', car: -1, x: t.x, y: t.y });
      continue;
    }
    for (const c of w.cars) {
      if (c.wrecked || c.deck > 4 || c.z - c.deck > 3) continue;
      if (c.index === t.owner && t.age < 1.2) continue;
      if (Math.abs(c.x - t.x) > 40 || carGap(c, t.x, t.y) > (d.radius ?? 8) * 0.6) continue;
      const o = w.cars[t.owner] ?? null;
      const hold = held(w, c);
      c.vz = Math.max(c.vz, (d.lift ?? 260) * hold);
      c.z = Math.max(c.z, c.deck + 0.7);
      c.vx *= 0.75;
      c.vy *= 0.75;
      c.spin += w.rng.range(5, 9) * (w.rng.next() < 0.5 ? -1 : 1);
      damage(w, c, d.damage ?? 6, o && o !== c ? o : null, t.x, t.y);
      w.emit({ t: 'spring', what: 'sprung', car: c.index, x: t.x, y: t.y });
      G.traps.splice(i, 1);
      break;
    }
  }
}

// ---------------------------------------------------------------- the bubble

function updateBubbles(w: World): void {
  const G = w.gags;
  for (let i = G.bubbles.length - 1; i >= 0; i--) {
    const b = G.bubbles[i]!;
    const d = b.def;
    const r = d.radius ?? 10;
    b.t -= DT;
    b.age += DT;
    const o = w.cars[b.owner] ?? null;
    if (b.car >= 0) {
      // a car in it: lifted off the road, all its way bled out of it, turning slowly
      const c = w.cars[b.car]!;
      if (b.t <= 0 || c.wrecked) {
        G.bubbles.splice(i, 1);
        w.emit({ t: 'bubble', what: 'pop', car: c.index, x: c.x, y: c.y });
        continue;
      }
      const f = Math.exp(-2.2 * DT);
      c.vx *= f;
      c.vy *= f;
      c.vf *= f;
      c.z = Math.min(c.deck + BUBBLE_HIGH, Math.max(c.z, c.deck) + 30 * DT);
      c.vz = 0;
      c.spin = 0.8;
      b.x = c.x;
      b.y = c.y;
      continue;
    }
    const [nx, ny] = w.keepInside(b.x + b.vx * DT, b.y + b.vy * DT, r);
    const gone = b.t <= 0 || nx !== b.x + b.vx * DT || ny !== b.y + b.vy * DT;
    b.x = nx;
    b.y = ny;
    // (it slows as it goes, as a bubble does)
    b.vx *= Math.exp(-0.5 * DT);
    b.vy *= Math.exp(-0.5 * DT);
    const st = wall(w, b.x, b.y, 0, r * 0.7);
    if (gone || st) {
      G.bubbles.splice(i, 1);
      w.emit({ t: 'bubble', what: 'pop', car: -1, x: b.x, y: b.y });
      continue;
    }
    for (const c of w.cars) {
      if (c.wrecked || c.deck > 4 || c.z - c.deck > 12) continue;
      if (c.index === b.owner && b.age < 0.6) continue;
      if (G.bubbles.some((k) => k.car === c.index)) continue;
      if (Math.abs(c.x - b.x) > 40 || carGap(c, b.x, b.y) > r) continue;
      b.car = c.index;
      b.t = (d.stall ?? 1.6) * held(w, c);
      c.vx = c.vx * 0.6 + b.vx * 0.2;
      c.vy = c.vy * 0.6 + b.vy * 0.2;
      damage(w, c, d.damage ?? 6, o && o !== c ? o : null, b.x, b.y);
      w.emit({ t: 'bubble', what: 'catch', car: c.index, x: c.x, y: c.y });
      break;
    }
  }
}

// ---------------------------------------------------------------- the hammer

function updateHammers(w: World): void {
  const G = w.gags;
  for (let i = G.hammers.length - 1; i >= 0; i--) {
    const h = G.hammers[i]!;
    const d = h.def;
    h.t += DT;
    const on = h.on >= 0 ? w.cars[h.on]! : null;
    // it follows the car it is over until it comes down
    if (on && !on.wrecked) {
      h.x = on.x;
      h.y = on.y;
    }
    if (h.t < (d.fuse ?? 0.55)) continue;
    G.hammers.splice(i, 1);
    const o = w.cars[h.owner] ?? null;
    const r = d.radius ?? 12;
    for (const c of w.cars) {
      if (c.wrecked || c.deck > 4 || c.z - c.deck > 14) continue;
      if (Math.abs(c.x - h.x) > 40 || carGap(c, h.x, h.y) > r) continue;
      const hold = held(w, c);
      const f = 1 - 0.88 * hold;
      c.vx *= f;
      c.vy *= f;
      c.vf *= f;
      c.vz = Math.min(c.vz, 0);
      c.z = c.deck;
      c.stall = Math.max(c.stall ?? 0, (d.stall ?? 1) * hold);
      damage(w, c, d.damage ?? 14, o && o !== c ? o : null, h.x, h.y);
    }
    for (const b of w.bots)
      if (b.alive && Math.hypot(b.x - h.x, b.y - h.y) < r + 4) squash(w, b, o, 0, 0);
    for (const p of w.props) {
      if (!p.alive || p.flying || Math.abs(p.x - h.x) > 30 || thingGap(p, h.x, h.y) > r) continue;
      if (p.def.breaksAt !== undefined) breakProp(w, p, o);
      else if (p.def.explodesAt !== undefined) light(p, h.owner, 0.2);
    }
    w.emit({ t: 'hammer', what: 'bonk', car: h.owner, on: h.on, x: h.x, y: h.y });
  }
}

export function updateGags(w: World): void {
  updateSaws(w);
  updateGloves(w);
  updateTraps(w);
  updateBubbles(w);
  updateHammers(w);
}
