import type { Car, StaticProp } from './entities';
import { padded, held } from './guards';
import { damage } from './damage';
import { away } from './haunt';
import { TAU } from './math';
import { carGap, thingGap } from './shapes';
import type { World } from './world';

/**
 * Balls that swing on gantries over the road (props with a `swing`, see shared/pieces.ts). Where
 * a ball is comes from the race's clock and the gantry alone, so every screen of an online race
 * agrees and a driver who watches it can time a run under it. Nothing here names a content id.
 */

const kept = new WeakMap<World, { n: number; list: StaticProp[] }>();

/** Every gantry with a ball on it. */
export function swingsOf(w: World): StaticProp[] {
  let c = kept.get(w);
  if (!c || c.n !== w.statics.length) {
    c = { n: w.statics.length, list: w.statics.filter((s) => s.def.swing) };
    kept.set(w, c);
  }
  return c.list;
}

/** How far through its swing gantry `s`'s ball is at time t, radians. */
function phase(s: StaticProp, t: number): number {
  return TAU * (t / s.def.swing!.period + s.seed / 10);
}

/**
 * Where gantry `s`'s ball is at time t (the world's clock if not given): x, y, the height of its
 * middle, and how fast it is going across the road (art px a second, + the way the gantry's x
 * runs).
 */
export function ballAt(w: World, s: StaticProp, t = w.time): [number, number, number, number] {
  const S = s.def.swing!;
  const f = phase(s, t);
  const u = Math.sin(f);
  const off = S.reach * u;
  return [
    s.x + Math.cos(s.rot) * off,
    s.y + Math.sin(s.rot) * off,
    S.low + S.radius + S.rise * u * u,
    (S.reach * TAU * Math.cos(f)) / S.period,
  ];
}

/** One tick of the balls: what each one meets, it knocks aside. */
export function updateSwings(w: World): void {
  for (const s of swingsOf(w)) {
    if (s.down) continue;
    const S = s.def.swing!;
    const [x, y, z, v] = ballAt(w, s);
    const cs = Math.cos(s.rot);
    const sn = Math.sin(s.rot);
    for (const c of w.cars) {
      if (c.wrecked || away(c) || c.deck > 4) continue;
      if (Math.abs(c.x - x) > S.radius + 30 || Math.abs(c.y - y) > S.radius + 30) continue;
      // (a car in the air goes over it)
      if (c.z - c.deck > z - S.radius * 0.4) continue;
      if (carGap(c, x, y) > S.radius) continue;
      const hit = (s.struck ??= []);
      if (w.time - (hit[c.index] ?? -9) < 0.7) continue;
      hit[c.index] = w.time;
      strike(w, s, c, x, y, v, cs, sn);
    }
    for (const p of w.props) {
      if (!p.alive || p.flying || p.z > z) continue;
      if (Math.abs(p.x - x) > 30 || thingGap(p, x, y) > S.radius) continue;
      const m = 1 / Math.max(0.5, p.def.mass ?? 1);
      const k = Math.sign(v) || 1;
      p.vx += cs * k * 200 * m;
      p.vy += sn * k * 200 * m;
      p.vz = Math.max(p.vz, 80 * m);
    }
  }
}

function strike(
  w: World,
  s: StaticProp,
  c: Car,
  x: number,
  y: number,
  v: number,
  cs: number,
  sn: number,
): void {
  const S = s.def.swing!;
  // the way it swings, or (at the end of a swing, when it hardly moves) straight off it
  let dx = cs * Math.sign(v);
  let dy = sn * Math.sign(v);
  if (Math.abs(v) < 40) {
    const d = Math.hypot(c.x - x, c.y - y) || 1;
    dx = (c.x - x) / d;
    dy = (c.y - y) / d;
  }
  const q = held(w, c) * (0.55 + 0.45 * Math.min(1, Math.abs(v) / (S.reach * 2)));
  c.vx = c.vx * 0.5 + dx * S.shove * q;
  c.vy = c.vy * 0.5 + dy * S.shove * q;
  c.vz = Math.max(c.vz, S.shove * 0.35 * q);
  c.z = Math.max(c.z, c.deck + 0.5);
  c.spin += (Math.sign(v) || 1) * w.rng.range(4, 8) * q;
  if (!padded(w, c, x, y)) damage(w, c, S.hurt * q, null, x, y);
  w.emit({ t: 'swing', prop: s.index, car: c.index, x, y });
}
