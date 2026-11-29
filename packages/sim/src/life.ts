import { FLUNG_BELOW, type Flyby, type SceneryRule, type TrekKit } from '@demodogs/shared';
import type { StaticProp } from './entities';
import { TAU, angDiff } from './math';
import { pathAt } from './pads';
import { layAlong } from './pieces';
import { Rng } from './prng';
import { liftsOf } from './relief';
import { offWay, type Trek } from './treks';
import type { World } from './world';

type TrekRule = Extract<SceneryRule, { rule: 'trek' }>;
type Add = (id: string, x: number, y: number, rot: number) => StaticProp | null;

/**
 * What goes on round a race, drawn afresh each time one starts (a venue's `life`): which trains
 * and files of animals cross the road and where, what trundles along the verge, which sights
 * stand at the roadside and what flies over. It is drawn with dice of its own, thrown from the
 * race's seed, which every screen of an online race has, so they all lay the same and nothing
 * more goes over the wire. A custom track or a test names its seed and gets the same each time.
 *
 * It is done in two goes. Before any scenery is laid the travellers' ways are chosen, on what
 * can be known then (the road's shape, raised road, what is put down by hand), so that the
 * scenery rules keep off them. When the scenery stands, a way that still has something on it is
 * given up (`cull`), and the sights are stood where there is room left for them (`dress`).
 */
export interface LifePlan {
  rng: Rng;
  /** The trek rules drawn, and the kit each came from. */
  rules: TrekRule[];
  kits: TrekKit[];
}

/** The dice a race's life is thrown with. */
export function lifeRng(venueSeed: number, raceSeed: number): Rng {
  return new Rng(
    Math.imul(venueSeed | 0, 0x9e3779b1) ^ Math.imul(raceSeed | 0, 0x85ebca6b) ^ 0x51f3,
  );
}

/** How near the start line nothing crosses, as fractions of a lap. */
const AFTER_START = 0.06;
const BEFORE_START = 0.93;
/** How far apart two crossings are kept, art px along the road. */
const APART = 260;
/** How far a crossing keeps from tiles, ramps and whatever else is put on the road, art px. */
const CLEAR = 150;
/** How far from the wall a derby's roadside things stand, art px to a lane. */
const OVAL_LANE = 24;
/** How many crossings of a race may be of things that do not give way. */
const MAX_HEAVY = 2;
/** How much straight, clear road a thing laid on the road has before it and after it, art px. */
const BEFORE = 50;
const AFTER = 380;

const between = (rng: Rng, [a, b]: readonly [number, number]): number => a + rng.next() * (b - a);
const whole = (rng: Rng, [a, b]: readonly [number, number]): number =>
  a + rng.int(Math.max(1, b - a + 1));

function weighted<T extends { weight: number }>(rng: Rng, of: readonly T[]): T {
  let r = rng.next() * of.reduce((s, k) => s + k.weight, 0);
  for (const k of of) if ((r -= k.weight) < 0) return k;
  return of[of.length - 1]!;
}

/** A kit's trek rule with its open numbers thrown. */
function ruleOf(rng: Rng, K: TrekKit): TrekRule {
  return {
    rule: 'trek',
    prop: K.prop,
    ...(K.lead ? { lead: K.lead } : {}),
    count: whole(rng, K.count),
    gap: K.gap,
    wide: K.wide,
    speed: Math.max(1, Math.round(between(rng, K.speed))),
    every: Math.max(1, Math.round(between(rng, K.every))),
    shift: Math.round(rng.next() * 100) / 100,
    back: K.back,
    rails: K.rails,
    ...(K.ends ? { ends: K.ends } : {}),
  };
}

/** What is put down by hand, as x, y and radius: a way is laid clear of it. */
function handPlaced(w: World): [number, number, number, boolean][] {
  const out: [number, number, number, boolean][] = [];
  const cx = w.oval ? w.oval.cx : w.w / 2;
  const cy = w.oval ? w.oval.cy : w.h / 2;
  for (const r of w.venue.scenery)
    if (r.rule === 'place')
      for (const i of r.items) {
        const def = w.content.prop.get(i.prop);
        if (def && !def.critter && (def.solid || def.pad || def.mound))
          out.push([cx + i.x, cy + i.y, def.radius, !def.solid && !def.mound && !def.leap]);
      }
  return out;
}

/** How far (x, y) is from the line through the points `pts` (x, y, x, y ...). */
function offLine(pts: number[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 2; i < pts.length; i += 2) {
    const ax = pts[i - 2]!;
    const ay = pts[i - 1]!;
    const dx = pts[i]! - ax;
    const dy = pts[i + 1]! - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + dx * u - x, ay + dy * u - y));
  }
  return best;
}

/** The travellers of a race: their ways chosen, before any scenery is laid. */
export function planLife(w: World, rng: Rng): LifePlan {
  const plan: LifePlan = { rng, rules: [], kits: [] };
  const L = w.venue.life;
  if (!L) return plan;
  const hand = handPlaced(w);
  const size = (K: TrekKit): number =>
    Math.max(
      w.content.prop.get(K.prop)?.radius ?? 4,
      K.lead ? (w.content.prop.get(K.lead)?.radius ?? 4) : 0,
    ) + K.wide;
  // (a file of animals may cross a tile lying flat on the ground; nothing heavy does)
  const clearOf = (pts: number[], room: number, light = false): boolean =>
    hand.every(([x, y, r, flat]) => (light && flat) || offLine(pts, x, y) > room + r + 4);
  const inMap = (pts: number[]): boolean => {
    for (let i = 0; i < pts.length; i += 2)
      if (pts[i]! < 24 || pts[i + 1]! < 24 || pts[i]! > w.w - 24 || pts[i + 1]! > w.h - 24)
        return false;
    return true;
  };
  const heavy = (K: TrekKit): boolean =>
    [K.prop, K.lead].some(
      (id) => (w.content.prop.get(id ?? '')?.critter?.mass ?? 0) >= FLUNG_BELOW,
    );
  let heavies = 0;
  const T = w.track;
  const O = w.oval;
  if (T && w.grid) {
    const N = T.n;
    const G = w.grid;
    const half = w.road / 2;
    const px = (d: number): number => Math.max(1, Math.round(d / T.step));
    const lift = w.venue.track?.raised?.length ? liftsOf(T, w.venue.track.raised) : null;
    // where the road is spoken for: tiles, ramps and jumps put at a place along it, flyovers,
    // the crossings the venue has of its own, and those chosen here
    const busy = new Uint8Array(N);
    const mark = (i: number, d: number): void => {
      for (let k = -px(d); k <= px(d); k++) busy[(((i + k) % N) + N) % N] = 1;
    };
    for (const r of w.venue.scenery) {
      if (r.rule === 'along' && r.at && r.items.some((it) => Math.abs(it.lane) < 1.15))
        for (const f of r.at) mark(Math.floor(f * N) % N, CLEAR);
      if (r.rule === 'flyover') mark(Math.floor(r.at * N) % N, r.length / 2 + CLEAR);
      if (r.rule === 'overpass') for (const f of r.at) mark(Math.floor(f * N) % N, r.width + CLEAR);
      if (r.rule === 'trek' && r.cross) mark(Math.floor(r.cross.at * N) % N, APART);
      if (r.rule === 'trek' && r.beside) {
        const i0 = Math.floor(r.beside.from * N);
        const n = (Math.floor(r.beside.to * N) - i0 + N) % N;
        for (let k = 0; k <= n; k++) busy[(i0 + k) % N] = 1;
      }
    }
    // the nearest bit of road to (x, y) is the bit round sample i, or none is near
    const own = (x: number, y: number, i: number, slack: number): boolean => {
      const gx = Math.floor(x / G.cell);
      const gy = Math.floor(y / G.cell);
      if (gx < 0 || gy < 0 || gx >= G.gw || gy >= G.gh) return false;
      const j = G.near[gy * G.gw + gx]!;
      if (j < 0) return true;
      const d = Math.abs(j - i);
      return Math.min(d, N - d) <= slack;
    };
    const cross = (K: TrekKit): TrekRule | null => {
      const room = size(K) + 5;
      for (let tries = 0; tries < 60; tries++) {
        const i = rng.int(N);
        const f = i / N;
        if (f < AFTER_START || f > BEFORE_START || busy[i]) continue;
        let ok = true;
        for (let k = -px(52); k <= px(52) && ok; k++) {
          const j = (i + k + N) % N;
          if (Math.abs(angDiff(T.a[j]!, T.a[i]!)) > 0.09 || (lift && lift[j]! > 0)) ok = false;
        }
        if (!ok) continue;
        const a = T.a[i]!;
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        const far = half + K.reach;
        const pts = [
          T.x[i]! - nx * far,
          T.y[i]! - ny * far,
          T.x[i]! + nx * far,
          T.y[i]! + ny * far,
        ];
        if (!inMap(pts) || !clearOf(pts, room, !heavy(K))) continue;
        // (no other stretch of road under the way, or hard by its ends)
        for (let s = half; s <= far + 24 && ok; s += 8)
          for (const side of [-1, 1])
            if (!own(T.x[i]! + nx * s * side, T.y[i]! + ny * s * side, i, px(70))) ok = false;
        if (!ok) continue;
        mark(i, APART);
        return {
          ...ruleOf(rng, K),
          cross: { at: (i + 0.5) / N, reach: K.reach, skew: 0, flip: rng.next() < 0.5 },
        };
      }
      return null;
    };
    const beside = (K: TrekKit): TrekRule | null => {
      const room = size(K) + 5;
      for (let tries = 0; tries < 60; tries++) {
        const i = rng.int(N);
        const n = px(between(rng, K.long));
        const side = rng.next() < 0.5 ? -1 : 1;
        if (i / N < 0.03 || (i + n) / N > 0.97) continue;
        const o = K.lane * half * side;
        const pts: number[] = [];
        let ok = true;
        let bend = 0;
        for (let k = 0; k <= n && ok; k += 2) {
          const j = i + k;
          if (busy[j] || (lift && lift[j]! > 0)) ok = false;
          if (k) bend += Math.abs(angDiff(T.a[j]!, T.a[j - 2]!));
          const x = T.x[j]! - Math.sin(T.a[j]!) * o;
          const y = T.y[j]! + Math.cos(T.a[j]!) * o;
          if (G.at(x, y) < Math.abs(o) - 6 || !own(x, y, j, px(60))) ok = false;
          pts.push(x, y);
        }
        if (!ok || bend > 0.7 || !inMap(pts) || !clearOf(pts, room)) continue;
        for (let k = -px(30); k <= n + px(30); k++) busy[(i + k + N) % N] = 1;
        return {
          ...ruleOf(rng, K),
          beside: { from: (i + 0.5) / N, to: (i + n + 0.5) / N, lane: K.lane * side },
        };
      }
      return null;
    };
    for (const [pool, lay] of [
      [L.cross, cross],
      [L.beside, beside],
    ] as const) {
      if (!pool) continue;
      for (let n = whole(rng, pool.n); n > 0; n--) {
        // (a race has no more than two things on its road that a car must wait for)
        let K = weighted(rng, pool.of);
        for (let k = 0; k < 6 && lay === cross && heavy(K) && heavies >= MAX_HEAVY; k++)
          K = weighted(rng, pool.of);
        if (lay === cross && heavy(K) && heavies++ >= MAX_HEAVY) continue;
        const rule = lay(K);
        if (!rule) continue;
        plan.rules.push(rule);
        plan.kits.push(K);
      }
    }
  } else if (O && L.cross) {
    // a derby: files that go round a part of the arena, out from the wall
    const taken: number[] = [];
    for (let n = whole(rng, L.cross.n); n > 0; n--) {
      const K = weighted(rng, L.cross.of);
      for (let tries = 0; tries < 90; tries++) {
        const t0 = rng.next() * TAU;
        if (taken.some((t) => Math.abs(angDiff(t, t0)) < 1.3)) continue;
        const arc = rng.range(0.9, 1.5);
        const q = rng.range(0.5, 0.8);
        const pts: number[] = [];
        for (let k = 0; k <= 4; k++) {
          const t = t0 + (k / 4 - 0.5) * arc;
          const r = q + Math.sin((k / 4) * Math.PI) * 0.08;
          pts.push(O.cx + Math.cos(t) * O.rx * r, O.cy + Math.sin(t) * O.ry * r);
        }
        if (!clearOf(pts, size(K) + 5, !heavy(K))) continue;
        taken.push(t0);
        const points: [number, number][] = [];
        for (let k = 0; k < pts.length; k += 2)
          points.push([Math.round(pts[k]! - w.w / 2), Math.round(pts[k + 1]! - w.h / 2)]);
        plan.rules.push({ ...ruleOf(rng, K), points });
        plan.kits.push(K);
        break;
      }
    }
  }
  return plan;
}

/**
 * When the scenery stands: is the way of trek `K` (one drawn for this race) still fit to
 * travel? Not if something solid was stood on it after all (a wharf, a town, a bridge), if it
 * runs through a lake, over a path or a raised bit of ground, or if a tile or a bump lies on the
 * road where it crosses.
 */
export function fit(w: World, K: Trek): boolean {
  for (const s of w.statics) {
    if (!s.def.solid || s.def.pad) continue;
    if (
      Math.abs(s.x - K.xs[0]!) > K.len + 60 ||
      Math.abs(s.y - K.ys[0]!) > K.len + 60 ||
      offWay(K, s.x, s.y) > K.size + s.def.radius + 1
    )
      continue;
    return false;
  }
  const heavy = K.heavy;
  for (const s of [...(heavy ? w.pads : []), ...w.mounds, ...w.gates, ...w.leaps])
    if (offWay(K, s.x, s.y) < K.size + s.def.radius + (heavy ? CLEAR * 0.6 : 4)) return false;
  for (const p of w.spills)
    if (p.fixed && p.r > 34 && offWay(K, p.x, p.y) < p.r + K.size) return false;
  const R = w.relief;
  for (let i = 1; i < K.xs.length; i++) {
    const n = Math.max(1, Math.ceil((K.ds[i]! - K.ds[i - 1]!) / 10));
    for (let k = 0; k <= n; k++) {
      const x = K.xs[i - 1]! + ((K.xs[i]! - K.xs[i - 1]!) * k) / n;
      const y = K.ys[i - 1]! + ((K.ys[i]! - K.ys[i - 1]!) * k) / n;
      if (pathAt(w, x, y) || (R?.plat && R.platAt(x, y) > 0.5) || R?.slipAt(x, y)) return false;
      if (w.deckH && w.grid && w.track) {
        const gx = Math.floor(x / w.grid.cell);
        const gy = Math.floor(y / w.grid.cell);
        const j = w.grid.near[gy * w.grid.gw + gx] ?? -1;
        if (j >= 0 && w.deckH[j]! > 0 && w.grid.at(x, y) < w.road / 2 + 30) return false;
      }
    }
  }
  return true;
}

/**
 * The rest of a race's life, when the scenery stands and the ways that are no good have been
 * given up: a lamp each side of a crossing that has them, the sights at the roadside, and what
 * will fly over (into `w.flyby`). `can` says whether a thing may stand at a place at all.
 */
export function dress(
  w: World,
  plan: LifePlan,
  kept: (rule: TrekRule) => boolean,
  add: Add,
  can: (id: string, x: number, y: number) => boolean,
): void {
  const L = w.venue.life;
  if (!L) return;
  const rng = plan.rng;
  plan.rules.forEach((rule, n) => {
    const lamp = plan.kits[n]!.lamp;
    if (!lamp || !rule.cross || !kept(rule)) return;
    const K = w.treks.find((k) => k.rule === rule);
    const it = {
      prop: lamp,
      ahead: -Math.max(24, (K?.room ?? 0) + 8),
      rot: 0,
      row: 1,
      step: 8,
      n: 1,
      gap: 12,
    };
    layAlong(
      w,
      {
        rule: 'along',
        at: [rule.cross.at],
        mirror: false,
        items: [1.2, -1.2].map((lane) => ({ ...it, lane })),
      },
      add,
    );
  });
  if (L.sky) {
    const left = L.sky.of.slice();
    for (let n = Math.min(left.length, whole(rng, L.sky.n)); n > 0; n--) {
      const F = weighted(rng, left);
      left.splice(left.indexOf(F), 1);
      const fly: Flyby = {
        prop: F.prop,
        every: Math.round(F.every * rng.range(0.75, 1.35)),
        high: F.high,
        speed: F.speed,
        flock: F.flock,
      };
      w.flyby.push(fly);
    }
  }
  const T = w.track;
  const O = w.oval;
  const half = w.road / 2;
  // a place round the lap (or round the wall): where it is, which way the road runs there
  const N = T ? T.n : 720;
  const spot = (i: number): [number, number, number] => {
    if (T) return [T.x[i]!, T.y[i]!, T.a[i]!];
    const t = (i / N) * TAU;
    return [
      O!.cx + Math.cos(t) * O!.rx,
      O!.cy + Math.sin(t) * O!.ry,
      Math.atan2(Math.cos(t) * O!.ry, -Math.sin(t) * O!.rx),
    ];
  };
  if (!T && !O) return;
  const step = T ? T.step : (TAU * (O!.rx + O!.ry)) / 2 / N;
  const lapPx = N * step;
  const used: [number, number][] = [];
  const stood: [number, number, number][] = [];
  // sets of things at the roadside: the sights, then what does something to the race
  for (const pool of [L.sights, L.hazards]) {
    if (!pool) continue;
    const want = whole(rng, pool.n);
    for (let n = 0, tries = 0; n < want && tries < want * 25; tries++) {
      const S = weighted(rng, pool.of);
      const i0 = rng.int(N);
      const side = T ? (rng.next() < 0.5 ? -1 : 1) : 1;
      // (nothing that fires on the road does so where the field lines up)
      if (pool === L.hazards && T && (i0 < N * AFTER_START || i0 > N * BEFORE_START)) continue;
      // (not on top of another on the same side)
      if (
        used.some(([j, s]) => {
          const d = Math.abs(j - i0) * step;
          return Math.min(d, lapPx - d) < (s === side ? 110 : 40);
        })
      )
        continue;
      const lay: [string, number, number, number][] = [];
      let first = true;
      let ok = true;
      for (const it of S.items) {
        const def = w.content.prop.get(it.prop);
        if (!def) continue;
        for (let r = 0; r < it.n && ok; r++) {
          const i = (i0 + Math.round((it.ahead + r * it.gap) / step) + N * 4) % N;
          const [sx, sy, a] = spot(i);
          for (let k = 0; k < it.row; k++) {
            const across = (k - (it.row - 1) / 2) * it.step;
            // (beside a road a lane is half the road's width from its middle; in a derby it is
            // so far in from the wall)
            const o = T ? (it.lane * half + across) * side : it.lane * OVAL_LANE + across;
            const x = sx - Math.sin(a) * o;
            const y = sy + Math.cos(a) * o;
            const rot = a + it.rot + (T ? (side < 0 ? Math.PI : 0) : Math.PI);
            const stands = def.body === 'static' && !def.critter;
            const good =
              x > 20 &&
              y > 20 &&
              x < w.w - 20 &&
              y < w.h - 20 &&
              !(T && w.deckH && w.deckH[i]! > 0) &&
              can(it.prop, x, y) &&
              (!stands ||
                ((!T || !w.grid || w.grid.at(x, y) > half + (def.solid ? def.radius * 0.7 : 2)) &&
                  w.free(x, y, def.solid ? def.radius * 0.85 : 1) &&
                  stood.every(([px, py, pr]) => Math.hypot(px - x, py - y) > pr + def.radius)));
            if (good) lay.push([it.prop, x, y, rot]);
            else if (first) ok = false;
            first = false;
          }
        }
      }
      if (!ok || !lay.length) continue;
      for (const [id, x, y, rot] of lay) {
        add(id, x, y, rot);
        stood.push([x, y, w.content.prop.get(id)!.radius]);
      }
      used.push([i0, side]);
      n++;
    }
  }
  // and what is laid on the road itself: on a long straight with nothing else on it, to one
  // side so that there is room to pass
  if (!L.road || !T || !w.grid) return;
  const lift = w.venue.track?.raised?.length ? liftsOf(T, w.venue.track.raised) : null;
  const px = (d: number): number => Math.max(1, Math.round(d / T.step));
  const taken: number[] = [];
  const wantRoad = whole(rng, L.road.n);
  for (let n = 0, tries = 0; n < wantRoad && tries < wantRoad * 40; tries++) {
    const S = weighted(rng, L.road.of);
    const i = rng.int(N);
    const side = rng.next() < 0.5 ? -1 : 1;
    if (taken.some((j) => Math.min(Math.abs(j - i), N - Math.abs(j - i)) * step < 700)) continue;
    let ok = true;
    for (let k = -px(BEFORE); k <= px(AFTER) && ok; k += 2) {
      const j = i + k;
      // (clear of the start, both ways round)
      if (j < N * AFTER_START || j >= N * BEFORE_START) ok = false;
      else if (Math.abs(angDiff(T.a[j]!, T.a[i]!)) > (k < px(AFTER * 0.6) ? 0.2 : 0.45)) ok = false;
      else if ((lift && lift[j]! > 0) || (w.deckH && w.deckH[j]! > 0)) ok = false;
      else {
        const x = T.x[j]!;
        const y = T.y[j]!;
        if (w.grid.nearest(x, y) >= 0 && Math.abs(w.grid.nearest(x, y) - j) > px(60)) ok = false;
        for (const s of [...w.pads, ...w.mounds, ...w.gates, ...w.leaps])
          if (Math.hypot(s.x - x, s.y - y) < half + s.def.radius + 10) ok = false;
        for (const s of w.near(x, y, half))
          if (s.def.solid && !s.down && w.grid.at(s.x, s.y) < half + 2) ok = false;
        // (a file of animals may be flown over; a train may not)
        for (const K of w.treks)
          if ((K.heavy || k < px(60)) && offWay(K, x, y) < K.size + half * 0.6) ok = false;
        if (pathAt(w, x, y) || w.relief?.slipAt(x, y)) ok = false;
      }
    }
    if (!ok) continue;
    const a = T.a[i]!;
    const lay: [string, number, number, number][] = [];
    for (const it of S.items) {
      const def = w.content.prop.get(it.prop);
      if (!def) continue;
      const j = i + Math.round(it.ahead / step);
      const o = it.lane * half * side;
      const x = T.x[j]! - Math.sin(T.a[j]!) * o;
      const y = T.y[j]! + Math.cos(T.a[j]!) * o;
      if (!can(it.prop, x, y) || !w.free(x, y, def.radius)) ok = false;
      // (a cannon that fires cars must land them on the road: a second's flight, dead straight)
      for (let d = 0; def.shoots && d <= def.shoots.speed * 1.1 && ok; d += 10)
        if (w.grid.at(x + Math.cos(a + it.rot) * d, y + Math.sin(a + it.rot) * d) > half - 12)
          ok = false;
      lay.push([it.prop, x, y, a + it.rot]);
    }
    if (!ok || !lay.length) continue;
    for (const [id, x, y, rot] of lay) add(id, x, y, rot);
    taken.push(i);
    n++;
  }
}
