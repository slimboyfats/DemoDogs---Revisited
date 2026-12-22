import { fitted, mounts, place } from './addon-mounts';
import { wayPainted } from './ways';
import {
  away,
  SINK_TIME,
  gateOpen,
  moundAt,
  pressOpen,
  pressWarning,
  pumpUp,
  trekBy,
  trekNear,
  ventOpen,
  type Bot,
  type Car,
  type Critter,
  type StaticProp,
  type World,
} from '@demodogs/sim';
import type { Art } from './art';
import { queueToppling } from './collapse';
import type { Effects } from './effects';
import { floating, type Ambient } from './ambient';
import { queueRig, rigTall, tickBones } from './bones';
import { pose } from './rig';
import { tall, type Strip } from './stack';
import { queueArms } from './arms-fx';
import { queueArsenal } from './arsenal-fx';
import { leanAt } from './rubble';
import type { Lie } from './pixel/voxel-batch';
import { Builder } from './slice-fx';
import { type Chassis } from './chassis';
import { queueDecoys, queueGuards } from './guard-mounts';
import { queueTrickThings, queueTricks, trickAlpha } from './tricks-fx';
import { BREEZE, WIND } from './pixel/particles';
import { staticGrid } from './static-grid';

const MINE_OFF = { minelit: 'black' };
/** The line round your own car. */
const RIM = 0xf4f0e0;

/**
 * Where a frame's stacks go: the canvas `StackRenderer` (which sorts them) or the pixel engine's
 * `StackBatch` (which depth-tests them on the GPU). Both take the same calls.
 */
export interface StackSink {
  visible(x: number, y: number, rad: number, ht?: number): boolean;
  /** Start an object at ground depth `key` (the canvas renderer sorts by it; the GPU ignores it). */
  group(key: number): void;
  /** One slice with its underside at height z (art px); `thick` in layers of the strip. */
  slice(
    s: Strip,
    i: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    thick?: number,
    alpha?: number,
  ): void;
  stack(s: Strip, x: number, y: number, z: number, rot: number, alpha?: number): void;
  /**
   * Draw the slices and stacks that follow `k` times their size: the same art with pixels `k`
   * times as big (a swollen car, a shrunk one). 1 puts it back.
   */
  zoom(k: number): void;
  /**
   * A whole strip from slice `from` up in one call (the pixel engine), its foot at height z and
   * every slice pushed off by (wx, wy) times how far up it is: `lean` 1 by the square of its
   * height (a tree in the wind), 2 half at the foot already (a thing held up off the ground).
   */
  swayed?(
    s: Strip,
    from: number,
    x: number,
    y: number,
    z: number,
    rot: number,
    wx: number,
    wy: number,
    lean: 1 | 2,
    alpha?: number,
  ): void;
  /** The car that follows has these lamps dark (bits of `LAMP`; the pixel engine): 0 puts it back. */
  lamps?(out: number): void;
  /** What follows lies tilted as one thing (see `Lie`); null puts it back. */
  tilt?(lie: Lie | null): void;
  limb(s: Strip, a: readonly number[], b: readonly number[], n: number): void;
  /** Where the next slice will go, and a line round everything queued since (the pixel engine). */
  mark?(): number;
  rim?(from: number, rgb: number): void;
  /** What is queued while this is on is warm and moving (a car): snow hardly lies on it. */
  warm?(on: boolean): void;
  /** Should your own car get a line round it this frame? */
  readonly rimOn?: boolean;
}

/** A static prop that never moves or sways: the canvas renderer draws it as one baked image. */
export type StaticHook = (s: StaticProp, strip: Strip) => boolean;

/** How solid a thing is drawn when it hides your car: a crown, a deck, anything tall in front of it. */
const THROUGH = 0.4;

/** What is being built slice by slice goes through this on its way to the sink. */
const builder = new Builder();

/** `R`, or the builder in front of it while `o` (`height` art px tall) is being built. */
function built(R: StackSink, fx: Effects, o: object, height: number): StackSink {
  const b = fx.slices.building(o, height);
  return b ? builder.into(R, b, fx.slices.now - b.t0) : R;
}

/** Every stack in the world, in a fixed order, into `R`. */
export function queueStacks(
  R: StackSink,
  art: Art,
  w: World,
  fx: Effects,
  still?: StaticHook,
): void {
  // a crown you are driving under thins out so you can see your car through it
  const P = w.player;
  tickBones(w.time);
  // a rail up a ramp lies along the ramp, each length tipped as the road climbs, so the run of
  // them is one line and not a flight of steps
  const railId = w.relief ? w.venue.track?.rail : undefined;
  const wallId = w.walled ? w.venue.track?.wall : undefined;
  // only what stands in the squares of ground that are in view (a sandbox world: all of it)
  const G = staticGrid(w, art);
  const seen = G?.seen((x, y, r, h) => R.visible(x, y, r, h));
  const S = w.statics;
  for (let k = 0, n = seen ? seen.n : S.length; k < n; k++) {
    const s = S[seen ? seen.list[k]! : k]!;
    if (s.down && !s.def.gate) continue;
    const tip = (s.def.id === railId || s.def.id === wallId) && R.tilt ? sloped(w, s) : null;
    if (tip) R.tilt!(tip);
    queueStatic(R, art, w, fx, s, P, still);
    if (tip) R.tilt!(null);
  }
  queueToppling(R, fx.toppling);
  // what has just come down, whole for the moment before it cracks apart
  for (const f of fx.wreck.falling) {
    const { o, strip } = f;
    const lift = o.lift ?? 0;
    if (!R.visible(o.x, o.y, 40, tall(strip) + lift)) continue;
    R.group(o.y);
    for (let i = Math.max(0, Math.ceil(-lift * strip.res)); i < strip.n; i++)
      R.slice(strip, i, o.x, o.y, lift + i / strip.res, o.rot);
  }
  // its pieces: falling, lying in the rubble (leaning as they came to rest), or flying home
  for (const p of fx.wreck.pieces) {
    if (!R.visible(p.x, p.y, p.r + 8, p.z + p.tall)) continue;
    R.group(p.y);
    const strip = p.strip;
    for (let i = 0; i < strip.n; i++) {
      const [x, y, z] = leanAt(p, i / strip.res);
      R.slice(strip, i, x, y, z, p.rot);
    }
  }
  for (const p of w.props)
    if (p.alive && R.visible(p.x, p.y, 8, 10 + p.z)) {
      R.group(p.y);
      const strip = art.prop(p.def.id);
      built(R, fx, p, tall(strip)).stack(strip, p.x, p.y, p.z, p.rot);
    }
  const t = w.time;
  for (const p of w.pickups)
    if (p.on && R.visible(p.x, p.y, 8, 12 + p.z)) {
      R.group(p.y);
      const box = p.gives ? art.secretPickup : art.pickup;
      // one that has just come back is built where it floats, slice by slice
      const B = fx.slices.building(p, tall(box));
      const z = p.z + 2.5 + Math.sin(t * 3 + p.x) * 1.5;
      if (B) B.base = z;
      (B ? builder.into(R, B, fx.slices.now - B.t0) : R).stack(box, p.x, p.y, z, t * 1.8 + p.y);
    }
  for (const m of w.mines)
    if (R.visible(m.x, m.y, 6)) {
      R.group(m.y - 5);
      R.stack(
        Math.floor(m.t * 4) % 2 ? art.prop(m.def.id) : art.prop(m.def.id, MINE_OFF),
        m.x,
        m.y,
        m.z,
        0,
      );
    }
  // tacks lie flat, each turned its own way
  for (const s of w.spikes)
    if (R.visible(s.x, s.y, 4)) {
      R.group(s.y - 5);
      R.stack(art.prop(s.def.id), s.x, s.y, 0, (s.x * 7.3 + s.y * 3.1) % (Math.PI * 2));
    }
  for (const r of w.rockets) {
    R.group(r.y);
    R.stack(art.prop(r.def.id), r.x, r.y, r.z + 4, r.h);
  }
  // a hunting rocket, high over the road: twice the size of the thing itself, to be seen from afar
  for (const H of w.hunters)
    if (R.visible(H.x, H.y, 20, H.z + 10)) {
      R.group(H.y + 40);
      R.zoom(2);
      R.stack(art.prop(H.def.id), H.x, H.y, H.z, H.h);
      R.zoom(1);
    }
  queueArms(R, art, w);
  queueDecoys(R, art, w);
  queueTrickThings(R, art, w, fx.tricks);
  queueArsenal(R, art, w);
  for (const b of w.bots) queueBot(built(R, fx, b, 16), art, fx, b);
  for (const k of w.critters) queueCritter(R, art, w, k);
  fx.ambient.queue(R, art, w);
  for (const d of fx.debris)
    if (R.visible(d.x, d.y, 8, 10)) {
      R.group(d.y);
      R.stack(d.strip, d.x, d.y, d.z, d.rot, d.life < 1.5 ? d.life / 1.5 : 1);
    }
  R.warm?.(true);
  for (const c of w.cars) {
    R.lamps?.(lampsOut(c, w.time) | (glintSweep(c, w.time) << 4));
    queueCar(built(R, fx, c, 16 * c.size), art, w, fx, c);
  }
  R.lamps?.(0);
  R.warm?.(false);
}

/** How far (art px) a piece of deck has sunk, `t` seconds after it lost its footing. */
export function sagDip(t: number): number {
  return Math.min(7, 1.5 + 9 * t);
}

/** How many of a static's slices still stand: all of them, unless it is a building short of floors. */
export function standing(s: StaticProp, strip: Strip): number {
  const n = s.def.storeys;
  if (!n || s.storeys === undefined || s.storeys >= n) return strip.n;
  return Math.round(s.storeys * (s.def.fallOver?.floor ?? 4) * strip.res);
}

function queueStatic(
  R: StackSink,
  art: Art,
  w: World,
  fx: Effects,
  s: StaticProp,
  P: Car,
  still?: StaticHook,
): void {
  if (s.def.leap?.pump) queueFlap(R, art, w, s);
  if (s.def.pad) {
    queuePad(R, art, w, s);
    return;
  }
  if (s.def.gate) {
    queueGate(R, art, w, s);
    return;
  }
  if (s.def.signal) {
    queueSignal(R, art, w, s);
    return;
  }
  const strip = fx.scarred.get(s) ?? art.prop(s.def.id);
  // bridge deck with nothing under it sinks and shudders before it goes
  const sag = s.sagT === undefined ? 0 : sagDip(s.sag ?? 0);
  const lift = (s.lift ?? 0) - sag;
  // something with moving parts, while it is whole: once it is hurt it is one piece, and stops
  const rig = lift === 0 && strip === art.prop(s.def.id) ? art.rig(s.def.id) : null;
  if (rig) {
    const r = Math.max(s.def.radius + 12, Math.hypot(strip.cw, strip.ch) / strip.res / 2 + 2);
    if (!R.visible(s.x, s.y, r, rigTall(rig))) return;
    R.group(s.y);
    queueRig(R, rig, s.x, s.y, 0, s.rot, 1, w.time, s.seed, s, w.cars);
    return;
  }
  if (!R.visible(s.x, s.y, s.def.radius + 12, tall(strip) + lift)) return;
  R.group(s.y);
  // just put down (the track creator, the test range): it goes up slice by slice
  const B = fx.slices.building(s, tall(strip));
  if (B) {
    B.base = lift;
    R = builder.into(R, B, fx.slices.now - B.t0);
    still = undefined;
  }
  const lost = standing(s, strip);
  if (lost < strip.n) {
    // a building that has lost floors: only what still stands
    const a = lift === 0 && fx.slices.hides(s, strip, lost, P) ? THROUGH : 1;
    for (let i = 0; i < lost; i++) R.slice(strip, i, s.x, s.y, lift + i / strip.res, s.rot, 1, a);
    return;
  }
  if (lift !== 0) {
    // stood up off the ground: a deck piece or a crown up in a tree. Slices that would be under
    // the ground (the foot of a ramp) are left out.
    const alpha = over(s, strip, lift, P) ? THROUGH : 1;
    const from = Math.max(0, Math.ceil(-lift * strip.res));
    if (s.def.float) {
      // tethered in the air: it drifts round its spot, rising and sinking a little
      floating(s, w.time, AFLOAT);
      for (let i = 0; i < strip.n; i++)
        R.slice(
          strip,
          i,
          s.x + AFLOAT[0],
          s.y + AFLOAT[1],
          AFLOAT[2] + i / strip.res,
          s.rot,
          1,
          alpha,
        );
      return;
    }
    const [wx, wy] = s.def.sway
      ? sway(w.time, s.seed)
      : sag > 0
        ? [Math.sin(w.time * 47 + s.seed * 9) * 0.35, Math.cos(w.time * 53 + s.seed * 5) * 0.35]
        : STILL;
    if (R.swayed) R.swayed(strip, from, s.x, s.y, lift + from / strip.res, s.rot, wx, wy, 2, alpha);
    else
      for (let i = from; i < strip.n; i++) {
        const o = (0.5 + (0.5 * i) / strip.n) * 1.6;
        R.slice(strip, i, s.x + wx * o, s.y + wy * o, lift + i / strip.res, s.rot, 1, alpha);
      }
    return;
  }
  // tall, and your car is behind it: seen through, the way a crown or a deck over the car is
  if (fx.slices.hides(s, strip, strip.n, P)) {
    const [wx, wy] = s.def.sway ? sway(w.time, s.seed) : STILL;
    if (R.swayed) R.swayed(strip, 0, s.x, s.y, 0, s.rot, wx, wy, 1, THROUGH);
    else
      for (let i = 0; i < strip.n; i++) {
        const k = i / strip.n;
        const o = k * k * 1.8;
        R.slice(strip, i, s.x + wx * o, s.y + wy * o, i / strip.res, s.rot, 1, THROUGH);
      }
    if (s.def.press) queuePress(R, art, w, s);
    return;
  }
  if (!s.def.sway) {
    if (!still?.(s, strip)) R.stack(strip, s.x, s.y, 0, s.rot);
    if (s.def.press) queuePress(R, art, w, s);
    return;
  }
  // trees sway: the higher the slice, the further it moves
  const [wx, wy] = sway(w.time, s.seed);
  if (R.swayed) R.swayed(strip, 0, s.x, s.y, 0, s.rot, wx, wy, 1);
  else
    for (let i = 0; i < strip.n; i++) {
      const k = i / strip.n;
      const o = k * k * 1.8;
      R.slice(strip, i, s.x + wx * o, s.y + wy * o, i / strip.res, s.rot);
    }
}

/** How far down each gate is drawn (0 standing, 1 sunk): it slides, where the sim just flips. */
const sunk = new WeakMap<StaticProp, number>();
/** How long a gate takes to sink or rise (s). */
const GATE_SLIDE = 0.3;

/**
 * A gate (a pop-up bollard): sunk into the ground as far as it has slid, only what is above the
 * ground drawn. It slides at its own pace from the client's clock, so it is ahead of the sim by
 * nothing on the way down and lags it a little on the way up.
 */
function queueGate(R: StackSink, art: Art, w: World, s: StaticProp): void {
  const was = sunk.get(s) ?? (s.down ? 1 : 0);
  const want = s.down ? 1 : 0;
  const step = 1 / 60 / GATE_SLIDE;
  const k = want > was ? Math.min(want, was + step) : Math.max(want, was - step);
  sunk.set(s, k);
  if (k >= 1 || !R.visible(s.x, s.y, s.def.radius + 4, 20)) return;
  R.group(s.y);
  const strip = art.prop(s.def.id);
  const drop = (k * strip.n) / strip.res;
  for (let i = 0; i < strip.n; i++) {
    const z = i / strip.res - drop;
    if (z >= 0) R.slice(strip, i, s.x, s.y, z, s.rot);
  }
}

/** How far a pump takeoff's flap has risen (0 flat, 1 up), eased from tick to tick. */
const flaps = new WeakMap<StaticProp, number>();
/** How high the flap's front stands when up (art px), and the seconds it takes to rise or fall. */
const FLAP_HIGH = 9;
const FLAP_SWING = 0.25;

/**
 * The flap across a pumping takeoff's lip: flat on the ramp while it throws short, tipped up at
 * its front while it throws far (drawn as the plate lifted, each slice a little higher).
 */
function queueFlap(R: StackSink, art: Art, w: World, s: StaticProp): void {
  const L = s.def.leap!;
  const want = pumpUp(w, s) ? 1 : 0;
  const was = flaps.get(s) ?? want;
  const step = 1 / 60 / FLAP_SWING;
  const k = want > was ? Math.min(want, was + step) : Math.max(want, was - step);
  flaps.set(s, k);
  // on the last of the ramp before its lip
  const u = L.long / 2 - 12;
  const x = s.x + Math.cos(s.rot) * u;
  const y = s.y + Math.sin(s.rot) * u;
  if (!R.visible(x, y, 40, 16)) return;
  R.group(y);
  R.stack(art.prop(L.pump!.plate), x, y, 0.6 + k * FLAP_HIGH, s.rot);
}

/** Seconds before the beat turns that a signal lamp shows amber. */
const SIGNAL_WARN = 0.7;

/** What each signal lamp reads: the nearest gate on a beat or vent within its reach (null: none). */
const reads = new WeakMap<StaticProp, StaticProp | 'trek' | null>();

/** How near a lamp (art px) a traveller is when the lamp shows red, and the seconds of amber before. */
const CROSSING = 130;
const CROSSING_WARN = 1.6;

/** Is the thing a signal reads open (a gate down, a vent blowing) at time t? */
function beatOpen(w: World, o: StaticProp, t: number): boolean {
  if (o.def.gate) return gateOpen(w, o, t);
  return o.def.leap ? pumpUp(w, o, t) : ventOpen(w, o, 0, t);
}

/**
 * A signal lamp, in the pose that says what the beat it reads is doing: red (its look's first
 * pose) while that is shut, amber when it is about to turn either way, green while it is open.
 */
function queueSignal(R: StackSink, art: Art, w: World, s: StaticProp): void {
  if (!R.visible(s.x, s.y, s.def.radius + 8, 28)) return;
  let o = reads.get(s);
  if (o === undefined) {
    o = null;
    let near = s.def.signal!.reach;
    for (const g of [...w.gates, ...w.pads, ...w.leaps]) {
      const beat = g.def.gate
        ? g.def.gate.period > 0
        : g.def.leap
          ? !!g.def.leap.pump
          : g.def.pad?.kind === 'vent';
      const d = Math.hypot(g.x - s.x, g.y - s.y);
      if (!beat || d >= near) continue;
      near = d;
      o = g;
    }
    // (nothing on a beat near it: it stands by a way something travels, and reads that)
    if (!o && trekBy(w, s.x, s.y, s.def.signal!.reach)) o = 'trek';
    reads.set(s, o);
  }
  const clear = (t: number): boolean => !trekNear(w, s.x, s.y, s.def.signal!.reach, CROSSING, t);
  const now = o === 'trek' ? clear(w.time) : o ? beatOpen(w, o, w.time) : false;
  const soon =
    o === 'trek'
      ? clear(w.time + CROSSING_WARN) && clear(w.time + CROSSING_WARN / 2)
      : o
        ? beatOpen(w, o, w.time + SIGNAL_WARN)
        : false;
  const pose = now !== soon ? 1 : now ? 2 : 0;
  R.group(s.y);
  R.stack(
    art.prop(s.def.id, undefined, Math.min(pose, art.poses(s.def.id) - 1)),
    s.x,
    s.y,
    0,
    s.rot,
  );
}

/** Steps of a tile's running light a second. */
const PAD_RATE = 9;

/**
 * A track tile lying on the road: a boost tile's light runs along its arrows (its look's poses,
 * in turn); a ramp just stands there.
 */
function queuePad(R: StackSink, art: Art, w: World, s: StaticProp): void {
  // (a jump piece is raised ground, painted with it: see leaps.ts)
  if (s.def.leap || wayPainted(s)) return;
  if (!R.visible(s.x, s.y, s.def.radius + 12, 12)) return;
  // under everything that drives over it
  R.group(s.y - 40);
  const n = art.poses(s.def.id);
  const pose = n > 1 ? Math.floor(w.time * PAD_RATE + s.seed) % n : 0;
  R.stack(art.prop(s.def.id, undefined, pose), s.x, s.y, 0, s.rot);
}

/**
 * An animal: on the ground it steps from one pose to the other as it goes and bobs with its gait;
 * knocked into the air it spins; a bird on the wing beats between its two flying poses.
 */
function queueCritter(R: StackSink, art: Art, w: World, k: Critter): void {
  if (k.gone || !R.visible(k.x, k.y, 12 + k.def.radius, 18 + k.z)) return;
  R.group(k.y);
  const D = k.def.critter!;
  const id = k.def.id;
  const flier = D.kind === 'bird';
  // a walker's poses are the steps of one stride, in order; a bird's are standing, wings up, down
  const n = art.poses(id);
  let pose = 0;
  let z = k.z;
  let rot = k.h;
  if (k.state === 'fly') pose = 1 + (Math.floor(w.time * 9 + k.index * 0.37) & 1);
  else if (k.state === 'air') {
    rot += w.time * 17 + k.index;
    pose = flier ? 1 + (Math.floor(w.time * 16) & 1) : Math.floor(w.time * 7 * n) % n;
  } else if (k.state === 'wind') {
    // pawing the ground: stamping from foot to foot, shuddering, head down
    pose = (Math.floor(w.time * 10) & 1) * Math.max(1, n >> 2);
    rot += Math.sin(w.time * 40) * 0.06;
  } else if (k.state !== 'idle') {
    // one step each time it has gone about its own length, a stride every two
    const ph = k.gait / Math.max(1.6, k.def.radius * 1.5);
    pose = flier ? 0 : Math.floor((ph * n) / 2) % n;
    z += Math.abs(Math.sin(ph * Math.PI)) * D.step;
  } else if (!flier && Math.sin(w.time * 1.7 + k.index * 2.4) > 0.86) pose = 1;
  const rig = art.rig(id);
  if (rig) {
    // thrown through the air it has other things on its mind than watching the cars
    const seen = k.state === 'air' ? null : w.cars;
    queueRig(R, rig, k.x, k.y, z, rot, 1, w.time, k.index, k, seen, pose);
    return;
  }
  R.stack(art.prop(id, undefined, pose), k.x, k.y, z, rot);
}

/** A press's ram, as high as the sim says it is, shuddering just before it drops. */
function queuePress(R: StackSink, art: Art, w: World, s: StaticProp): void {
  const P = s.def.press!;
  const t = w.time;
  const shake = pressWarning(w, s) ? Math.sin(t * 90) * 0.5 : 0;
  R.stack(art.prop(P.plate), s.x + shake, s.y, 1 + P.lift * pressOpen(w, s), s.rot);
}

const STILL: readonly [number, number] = [0, 0];
const AFLOAT: [number, number, number] = [0, 0, 0];
const CALM = Math.hypot(BREEZE[0], BREEZE[1]);

/**
 * How far the wind has a tree over, for its phase `seed`: it rocks as it always has in the
 * breeze, and in a real wind (a gale's gust) it rocks harder, faster, and leans downwind.
 */
function sway(t: number, seed: number): readonly [number, number] {
  const gale = Math.max(0, Math.hypot(WIND[0], WIND[1]) / CALM - 1);
  const q = 1 + gale * 0.35;
  const rock =
    (Math.sin(t * 1.3 * q + seed) * 0.9 + Math.sin(t * 2.9 * q + seed * 2) * 0.3) *
    (1 + gale * 0.25);
  const lean = gale * 0.022;
  // (one pair for every swaying thing in view, every frame: read at once by the caller)
  SWAY[0] = rock + (WIND[0] - BREEZE[0]) * lean;
  SWAY[1] = rock * 0.4 + (WIND[1] - BREEZE[1]) * lean;
  return SWAY;
}
const SWAY: [number, number] = [0, 0];

/** cot of the camera pitch: how far north on the ground a thing at height 1 is drawn over. */
const OVER = 0.67;
/** How wide the shade beyond a deck's far edge is at full height, art px. */
const DECK_SHADE = 11;

/**
 * Is the player's car under this lifted piece (a crown, a deck), so that it would hide it? The
 * piece is drawn lifted on screen, so it hides what is a little north of it on the ground.
 */
function over(s: StaticProp, strip: Strip, lift: number, P: Car): boolean {
  if (P.z > lift) return false;
  const dx = P.x - s.x;
  const dy = P.y + lift * OVER - s.y;
  if (s.def.crown) return Math.hypot(dx, dy) < strip.cw / strip.res / 2 + 5;
  // a deck piece: thin out a stretch either side of the car, the whole width of the road
  const cs = Math.cos(s.rot);
  const sn = Math.sin(s.rot);
  return (
    Math.abs(dx * cs + dy * sn) < 22 && Math.abs(-dx * sn + dy * cs) < strip.ch / strip.res / 2
  );
}

/** How much bigger a car high in the air is drawn at most, and how high it is when it is (art px). */
const AIR_GROW = 0.3;
const AIR_FULL = 100;

function queueCar(R: StackSink, art: Art, w: World, fx: Effects, c: Car): void {
  // a swollen or shrunk car is the same car drawn with bigger or smaller pixels: everything about
  // it is laid out `k` times as far from its middle. One flattened by a bigger car is a little
  // is spread out like a pancake, `flat` times as tall.
  const flat = squashed(c);
  // going down a pit: it tips over the edge the way it went in, and gets small and dark
  const fall = falling(c);
  // (nor is there anything to draw of a ghost car that has gone away)
  if (fall >= 1 || away(c)) return;
  // high off a jump it is nearer the camera, so it is drawn bigger: you see it hang in the air
  // over its shadow on the ground
  const lift = 1 + Math.min(AIR_GROW, Math.max(0, c.z - c.deck) / AIR_FULL);
  const k = c.size * (1 + (1 - Math.min(1, flat)) * 0.95) * (1 - 0.8 * fall ** 1.5) * lift;
  if (!R.visible(c.x, c.y, 20 * k, 14 * k)) return;
  R.group(c.y);
  if (c.collar) queueCollar(R, art, fx, c);
  const from = R.rimOn && c === w.player && !c.wrecked ? R.mark?.() : undefined;
  R.zoom(k);
  // (the wheels lie on the ground; the body on its springs over them, and all that is bolted to it)
  R.tilt?.(lying(w, c, k));
  const A = fx.carArt(c);
  const body = fx.bodies[c.index]!;
  const D = c.def;
  const cs = Math.cos(c.h) * k;
  const sn = Math.sin(c.h) * k;
  // (a trick that makes the car safe from harm has a look of its own, not the blink)
  const alpha =
    fall > 0
      ? 1 - 0.85 * Math.max(0, (fall - 0.4) / 0.6)
      : trickAlpha(c) !== undefined
        ? trickAlpha(c)!
        : c.invuln > 0 && !((c.sunk ?? 0) > 0) && Math.floor(w.time * 12) % 2
          ? 0.4
          : 1;
  // the end that went over first drops and the other end kicks up
  const tip = Math.sin(Math.min(1, fall * 1.8) * Math.PI * 0.5) * 3.5;
  // (where a renderer cannot tip a thing, each slice is pushed a little further than the one below)
  const S = R.tilt ? fx.chassis[c.index] : undefined;
  const roll = R.tilt ? 0 : c.roll + (c.sunkTip?.[1] ?? 0) * tip;
  const lurch = R.tilt ? 0 : c.lurch + (c.sunkTip?.[0] ?? 0) * tip;
  const wheel = art.wheels[((Math.floor(c.wheelDist / 2.2 / k) % 3) + 3) % 3]!;
  const z = c.z + Math.sin(Math.min(1, fall * 2) * Math.PI) * 4;
  // the wheels go some of the way with a body that is tipping in
  const wtx = ((c.sunkTip?.[0] ?? 0) * cs - (c.sunkTip?.[1] ?? 0) * sn) * tip * 0.3;
  const wty = ((c.sunkTip?.[0] ?? 0) * sn + (c.sunkTip?.[1] ?? 0) * cs) * tip * 0.3;
  // wading: its wheels and the foot of its body are under the water
  const wet = !!fx.wetWas[c.index] && fall === 0 && !c.wrecked;
  for (const wh of wet ? [] : D.wheels)
    for (const sg of [-1, 1]) {
      const wx = wh[0];
      const wy = wh[1] * sg;
      const steer = wx > 0 && (!c.wrecked || c.haunt) ? c.steer * 0.45 : 0;
      R.stack(
        wheel,
        c.x + cs * wx - sn * wy + wtx,
        c.y + sn * wx + cs * wy + wty,
        z,
        c.h + steer,
        alpha,
      );
    }
  R.tilt?.(riding(w, c, k * flat, S, (c.sunkTip?.[0] ?? 0) * tip, (c.sunkTip?.[1] ?? 0) * tip));
  // the body
  const rx = -sn;
  const ry = cs;
  const up = k * flat;
  for (let i = wet ? Math.min(body.n - 1, Math.round(1.2 * body.res)) : 0; i < body.n; i++) {
    const t = i / (body.n - 1);
    const o = roll * t * flat;
    const l = lurch * t * flat;
    R.slice(
      body,
      i,
      c.x + rx * o + cs * l,
      c.y + ry * o + sn * l,
      z + (0.6 + i / body.res + c.bounce) * up,
      c.h,
      flat,
      alpha,
    );
  }
  const a = D.body.halfLength - 0.1;
  const o = roll * flat;
  const l = lurch * flat;
  const bz = z + (1.4 + c.bounce) * up;
  if (c.has.front && flat >= 1)
    R.stack(A.bumper, c.x + cs * a + rx * o * 0.15, c.y + sn * a + ry * o * 0.15, bz, c.h, alpha);
  if (c.has.rear && flat >= 1)
    R.stack(A.bumper, c.x - cs * a + rx * o * 0.15, c.y - sn * a + ry * o * 0.15, bz, c.h, alpha);
  // a blade on the nose, and coil springs under the wheels through a sprung leap
  if (c.blade) {
    const b = D.body.halfLength + 1.4;
    R.stack(
      art.prop(c.blade.def.id),
      c.x + cs * b,
      c.y + sn * b,
      z + (0.4 + c.bounce) * up,
      c.h,
      alpha,
    );
  }
  // the nose gun: a barrel on each side of the bonnet, the one that just fired kicked back. A car
  // with a second barrel fitted carries it over the first, set back a little, on each side
  if (c.gun && !c.wrecked && flat >= 1) {
    const gun = art.prop(c.gun.id);
    const [gx, gy, gz] = art.gunMount(D.id, D.body);
    const tiers = c.fit.barrel ? 2 : 1;
    for (const side of [-1, 1])
      for (let tier = 0; tier < tiers; tier++) {
        const lx = gx - fx.gunKick(c, side) * 2 - tier * 1.2;
        const ly = side * gy + roll * (0.6 + tier * 0.2);
        R.stack(
          gun,
          c.x + cs * lx - sn * ly,
          c.y + sn * lx + cs * ly,
          z + (0.5 + c.bounce + gz + tier * 2.3) * up,
          c.h,
          alpha,
        );
      }
  }
  queueGuards(R, art, w, fx, c, alpha, k, up, z);
  if (!c.wrecked && flat >= 1) queueTricks(R, art, w, c, alpha, k, up, z);
  if (c.springs && c.hop >= 0 && c.hop < 0.4) {
    const coil = art.prop(c.springs.def.id);
    const cz = Math.max(0, z - 4 * k);
    for (const wh of D.wheels)
      for (const sg of [-1, 1]) {
        const wx = wh[0];
        const wy = wh[1] * sg * 0.7;
        R.stack(coil, c.x + cs * wx - sn * wy, c.y + sn * wx + cs * wy, cz, c.h, alpha);
      }
  }
  // add-ons: each piece where the car's own shape puts it, at the size the car is just now; a
  // wreck's have been blown off it
  if (!c.wrecked && flat >= 1)
    for (const kind of fitted(c)) {
      const strip = art.prop(c.fit[kind]!.def.id);
      for (const m of mounts(c, kind, A.body)) {
        const [x, y, mz, rot] = place(c, m, k, up, z);
        R.stack(strip, x, y, mz + c.bounce * up, rot, alpha);
      }
    }
  if (c.has.top && flat >= 1)
    R.stack(
      A.top,
      c.x + cs * (D.top.x + l) + rx * o,
      c.y + sn * (D.top.x + l) + ry * o,
      z + (0.6 + D.top.z + c.bounce) * up,
      c.h,
      alpha,
    );
  R.zoom(1);
  R.tilt?.(null);
  // your own car, when it is dark enough to lose it: a pale line round the whole of it
  if (from !== undefined) R.rim?.(from, RIM);
}

const slope: Lie = { tx: 0, ty: 0, ax: 0, ay: 0, px: 0, py: 0, pz: 0, lift: 0 };

/** How a long thing standing on a slope lies along it (the way it points), or null on the flat. */
function sloped(w: World, s: StaticProp): Lie | null {
  const cs = Math.cos(s.rot);
  const sn = Math.sin(s.rot);
  const d = Math.max(3, s.def.radius);
  const g =
    (w.relief!.at(s.x + cs * d, s.y + sn * d) - w.relief!.at(s.x - cs * d, s.y - sn * d)) / (2 * d);
  if (Math.abs(g) < 0.02) return null;
  const k = Math.max(-0.6, Math.min(0.6, g));
  slope.tx = slope.ax = k * cs;
  slope.ty = slope.ay = k * sn;
  slope.px = s.x;
  slope.py = s.y;
  return slope;
}

/** How much more a car is drawn tipped than the ground under it slopes: it has to be seen. */
const TIP = 1.35;
/** The steepest a car is ever drawn lying, height per px. */
const TIP_MOST = 0.5;

const lie: Lie = { tx: 0, ty: 0, ax: 0, ay: 0, px: 0, py: 0, pz: 0, lift: 0 };

/**
 * How car c lies on the ground under it: tipped nose up or down and to one side as the sim has
 * it riding (`pitch`, `bank`), and lifted over whatever shape in the road its wheels are on.
 * Null when it lies level on level ground.
 */
export function lying(w: World, c: Car, k: number): Lie | null {
  const lift = w.mounds.length ? rideLift(w, c, k) : 0;
  const air = Math.max(0, c.z - c.deck);
  if (!c.pitch && !c.bank && !lift && !air) return null;
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  // (never so far over that it is drawn as a sliver: a car hung on a lip lies at the sim's limit)
  const far = Math.hypot(c.pitch, c.bank) * TIP;
  const tip = far > TIP_MOST ? (TIP * TIP_MOST) / far : TIP;
  lie.tx = (c.pitch * cs - c.bank * sn) * tip;
  lie.ty = (c.pitch * sn + c.bank * cs) * tip;
  // it stands on the ground under its middle (the stack batch sees to that), so all of how it
  // lies is ours to give
  lie.ax = lie.tx;
  lie.ay = lie.ty;
  lie.px = c.x;
  lie.py = c.y;
  lie.pz = c.z;
  lie.lift = lift;
  lie.air = air;
  return lie;
}

const ride: Lie = { tx: 0, ty: 0, ax: 0, ay: 0, px: 0, py: 0, pz: 0, lift: 0 };

/**
 * How a car's body rides over its wheels (chassis.ts): what the ground under it does, and its lean,
 * dive and bounce on its springs on top; `overX` and `overY` are how far over it is going into a
 * pit. It turns about the ground under its middle, lifted so its low side clears the road.
 */
function riding(
  w: World,
  c: Car,
  k: number,
  S: Chassis | undefined,
  overX: number,
  overY: number,
): Lie | null {
  const on = lying(w, c, k);
  const nose = (S?.lurch ?? 0) - overX / BODY_TALL;
  const side = (S?.roll ?? 0) - overY / BODY_TALL;
  const up = S?.bounce ?? 0;
  if (!nose && !side && !up) return on;
  const cs = Math.cos(c.h);
  const sn = Math.sin(c.h);
  ride.tx = (on?.tx ?? 0) + nose * cs - side * sn;
  ride.ty = (on?.ty ?? 0) + nose * sn + side * cs;
  ride.ax = ride.tx;
  ride.ay = ride.ty;
  ride.px = c.x;
  ride.py = c.y;
  ride.pz = c.z;
  const low =
    Math.abs(side) * c.def.body.halfWidth * 0.55 + Math.abs(nose) * c.def.body.halfLength * 0.3;
  ride.lift = (on?.lift ?? 0) + (up + low) * k;
  ride.air = on?.air ?? 0;
  return ride;
}
/** About how tall a car's body is, art px: a push of its roof is this much less of a lean. */
const BODY_TALL = 7;

/** How far the shapes in the road hold a car's body up (or let it down): what its axles are on. */
function rideLift(w: World, c: Car, k: number): number {
  const L = (c.def.body.halfLength - 2) * k;
  const dx = Math.cos(c.h) * L;
  const dy = Math.sin(c.h) * L;
  const mid = moundAt(w, c.x, c.y);
  // in the air its height is over the ground under its middle
  if (c.z > 0.6) return mid;
  const axles = (moundAt(w, c.x + dx, c.y + dy) + moundAt(w, c.x - dx, c.y - dy)) / 2;
  return Math.max(axles, mid * 0.7);
}

/** How far down a pit (or under deep water) a car is: 0 not at all, 1 out of sight. */
export function falling(c: Car): number {
  if (c.buried) return Math.min(1, c.wreckT / 0.5);
  if ((c.sunk ?? 0) > 0) return Math.min(1, ((c.sunkFrom ?? 0) - c.sunk!) / 0.5);
  // (going under in deep water is the same sight, slower: smaller and dimmer till it is gone)
  if ((c.drown ?? 0) > 0) return Math.min(0.97, (c.drown! / SINK_TIME) ** 1.4);
  return 0;
}

/** How tall a car stands for being flattened: 1 untouched, an eighth while flat, springing back at the end. */
function squashed(c: Car): number {
  if (c.squashT <= 0) return 1;
  if (c.squashT > 0.3) return 0.12;
  // it pops back up past its own height, and settles
  const t = 1 - c.squashT / 0.3;
  return 0.12 + 0.88 * t + Math.sin(t * Math.PI) * 0.45;
}

/** A lead collar's ball, dragged along the ground behind the car on its chain of links. */
function queueCollar(R: StackSink, art: Art, fx: Effects, c: Car): void {
  const B = fx.catchup.ball(c);
  const ball = art.prop(c.collar!.def.id);
  R.stack(ball, B.x, B.y, B.z, B.rot);
  // the chain: single dark links from the back bumper down to the ball's shackle
  const tail = c.def.body.halfLength * c.size;
  const ax = c.x - Math.cos(c.h) * tail;
  const ay = c.y - Math.sin(c.h) * tail;
  const n = 5;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    R.stack(art.link, ax + (B.x - ax) * t, ay + (B.y - ay) * t, c.z + 2 + (B.z + 4 - c.z) * t, c.h);
  }
}

function queueBot(R: StackSink, art: Art, fx: Effects, b: Bot): void {
  if (!b.alive || !R.visible(b.x, b.y, 10, 14)) return;
  R.group(b.y);
  const P = pose(fx.walkers[b.index]!);
  const A = art.bot(b.def.id, b.paint);
  for (const L of P.legs) {
    R.stack(A.foot, L.sole[0], L.sole[1], L.sole[2], L.rot);
    R.limb(A.limb, L.ankle, L.knee, 3);
    R.limb(A.limb, L.knee, L.hip, 3);
  }
  const z0 = P.pelvis[2] - 1;
  const a = P.heading + (P.hipsAngle - P.heading) * 0.6;
  R.stack(A.body, P.x, P.y, z0, a);
  R.stack(A.aerial, P.x - Math.cos(a) * 1.4, P.y - Math.sin(a) * 1.4, z0 + tall(A.body), a);
}

/** A soft shadow on the ground: centre, radii (art px) along and across `rot`, opacity; `box`: square. */
export type ShadowFn = (
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot: number,
  alpha: number,
  box?: boolean,
) => void;

/** Shadows under trees, cars and bots. */
export function queueShadows(
  R: Pick<StackSink, 'visible'>,
  art: Art,
  w: World,
  /** Scenery whose shadow is cast from its own shape elsewhere (the pixel engine's ShadowMap). */
  cast: ((s: StaticProp) => boolean) | null,
  /**
   * The sun's own shadow map is drawing every thing's shadow from its shape (the pixel engine's
   * SunShadow): only the shade beyond a deck's far edge is left to do here.
   */
  sun: boolean,
  shadow: ShadowFn,
  sky?: Ambient,
): void {
  const G = staticGrid(w, art);
  const seen = G?.seen((x, y, r, h) => R.visible(x, y, r, h));
  const S = w.statics;
  for (let k = 0, n = seen ? seen.n : S.length; k < n; k++) {
    const s = S[seen ? seen.list[k]! : k]!;
    if (s.def.float) {
      // a thing in the air: its shadow on the ground, off to the side the sun throws it
      floating(s, w.time, AFLOAT);
      const x = s.x + AFLOAT[0] + AFLOAT[2] * 0.28;
      const y = s.y + AFLOAT[1] + AFLOAT[2] * 0.2;
      if (!sun && !s.down && R.visible(x, y, 30)) {
        const st = art.prop(s.def.id);
        shadow(x, y, (st.cw / st.res) * 0.4, (st.ch / st.res) * 0.34, 0, 0.26);
      }
      continue;
    }
    if (s.down || cast?.(s)) continue;
    const lift = s.lift ?? 0;
    if (sun && (lift <= 0 || s.def.crown)) continue;
    if (lift > 0) {
      // things up high throw their shadow further off, so you can tell how high they are
      const x = s.x + 3 + lift * 0.3;
      const y = s.y + 2 + lift * 0.2;
      if (!R.visible(x, y, 40)) continue;
      const st = art.prop(s.def.id);
      if (s.def.crown) shadow(x, y, (st.cw / st.res) * 0.42, (st.ch / st.res) * 0.38, 0, 0.2);
      else {
        if (!sun) shadow(x, y, st.cw / st.res / 2, st.ch / st.res / 2 - 2, s.rot, 0.24, true);
        // and a deck is seen from this side only: the ground beyond its far edge lies in shade
        // just past what the deck hides, or nothing would tell the drop there
        const far = lift * OVER + DECK_SHADE * Math.min(1, lift / 14);
        shadow(s.x, s.y - far, st.cw / st.res / 2 + 1, st.ch / st.res / 2, s.rot, 0.34, true);
      }
      continue;
    }
    if (s.def.sway && R.visible(s.x, s.y, 14)) {
      const st = art.prop(s.def.id);
      shadow(s.x + 3, s.y + 2, (st.cw / st.res) * 0.45, (st.ch / st.res) * 0.4, 0, 0.22);
    }
  }
  if (sun) return;
  for (const c of w.cars)
    // a car up on a deck has its shadow on the deck, which the ground's shadows cannot reach
    if (c.deck < 4 && falling(c) === 0 && !away(c) && R.visible(c.x, c.y, 20))
      // (off the ground its shadow falls away from it, down and to the right, and thins: it is
      // how you see a car has left an edge and is in the air)
      shadow(
        c.x + 1.5 + c.z * 0.45,
        c.y + 1.5 + c.z * 0.3,
        (c.def.body.halfLength + 2) * (1 - Math.min(0.4, c.z / 80)) * c.size,
        (c.def.body.halfWidth + 1.9) * (1 - Math.min(0.3, c.z / 100)) * c.size,
        c.h,
        0.3 + Math.min(0.12, c.z / 150),
      );
  for (const b of w.bots) if (b.alive && R.visible(b.x, b.y, 8)) shadow(b.x, b.y, 4, 3, 0, 0.25);
  // an animal's shadow stays on the ground under it: it is how you see a bird is up in the air
  for (const k of w.critters)
    if (!k.gone && R.visible(k.x, k.y, 10)) {
      const r = k.def.radius * (k.state === 'fly' ? 1.5 : 1.15);
      shadow(k.x + 1 + k.z * 0.25, k.y + 1 + k.z * 0.2, r, r * 0.75, k.h, 0.28 / (1 + k.z / 60));
    }
  sky?.shadows(shadow, art);
  // what is falling out of the sky is seen coming by its shadow, which tightens as it nears
  for (const p of w.props)
    if (p.alive && p.z > 6 && R.visible(p.x, p.y, 12)) {
      const k = 1 + Math.min(1, p.z / 150);
      shadow(p.x, p.y, p.def.radius * 1.3 * k, p.def.radius * 0.9 * k, p.rot, 0.34 / k);
    }
}

/**
 * Which of a car's lamps are dark this instant: the ones smashed (the sim's), and, on a car that
 * is half way to scrap, each of the others for the blinks of a loose wire, more and longer the
 * worse it is hurt. A wreck's are all out.
 */
export function lampsOut(c: Car, time: number): number {
  if (c.wrecked) return 15;
  let out = c.lamps;
  if (c.hp >= FLICKER_AT) return out;
  const bad = 1 - Math.max(0, c.hp) / FLICKER_AT;
  for (let i = 0; i < 4; i++) {
    // two beats that drift past each other, so the blinks come in bursts and never in step
    const a = Math.sin(time * (17 + i * 3.1) + c.index * 5.3 + i * 1.7);
    const b = Math.sin(time * (2.3 + i * 0.4) + c.index * 1.9 + i);
    if (a * 0.5 + b * 0.5 > 0.62 - bad * 0.55) out |= 1 << i;
  }
  return out;
}
/** How long the glint sweep over a car takes, seconds. */
const SWEEP_TIME = 0.55;
/** What each car was last frame, to see it start a boost, land or finish. */
const sweeps = new WeakMap<Car, { boost: boolean; air: boolean; done: boolean; at: number }>();

/**
 * The glint that runs once over a car's glass and paint when it starts a boost, comes down from a
 * jump or crosses the finish: 0 for none, else 1 to 63 for how far across it has got (packed with
 * the lamps for the stack shader). Looks only, from the car's state frame to frame.
 */
export function glintSweep(c: Car, time: number): number {
  const air = c.z > 3;
  let s = sweeps.get(c);
  if (!s) {
    s = { boost: c.boosting, air, done: c.finished, at: -9 };
    sweeps.set(c, s);
  }
  if ((c.boosting && !s.boost) || (s.air && c.z <= 0.5) || (c.finished && !s.done)) s.at = time;
  s.boost = c.boosting;
  if (air || c.z <= 0.5) s.air = air;
  s.done = c.finished;
  const u = (time - s.at) / SWEEP_TIME;
  return u < 0 || u >= 1 || c.wrecked ? 0 : 1 + Math.floor(u * 62);
}
/** A car with less armour than this has lamps that flicker. */
const FLICKER_AT = 55;
