import { DT } from '@demodogs/shared';
import type { World } from '@demodogs/sim';
import type { Camera } from './scene';
import type { Effects } from './effects';

/**
 * Motion as smooth as the screen (V3). The race runs at sixty ticks a second whatever the screen
 * does, and a phone that shows 120 pictures a second used to show every one of them twice. So the
 * picture is drawn between two ticks: before each tick where everything that moves stands is noted
 * (`note`), and a frame is drawn with all of it as far along from there to where it stands now as
 * the clock is into the next tick (`put`), and then put back to the last bit (`back`). The world
 * itself never knows: nothing is stepped, and what an online race hashes is what the ticks left.
 *
 * What flies on its own way (sparks, blocks, grains, gas) is not noted, there are thousands: it
 * is drawn `lag` seconds back along the way it is going.
 */

/** Seconds the frame being drawn is behind the last tick. */
export const BETWEEN = { lag: 0 };

type Mover = Record<string, number>;

/** What of a thing is slid from tick to tick, if it has it. */
const PLACES = ['x', 'y', 'z', 'deck', 'wheelDist', 'phase', 'hipZ', 'dx', 'dy'] as const;
/** The way it faces: slid round the short way. */
const WAYS = ['h', 'rot', 'heading', 'yaw'] as const;
/** How it leans and its own small clocks: slid unless they jump. */
const LEANS = [
  'roll',
  'lurch',
  'pitch',
  'bank',
  'bounce',
  'burn',
  'steer',
  'size',
  't',
  'age',
] as const;

/** Further than this in one tick (art px) it did not drive there: it was put there. */
export const JUMP = 26;
/** A lean or a small clock that changes more than this in a tick has been set, not run on. */
const SET = 0.4;
const TAU = Math.PI * 2;

const enum Kind {
  Place,
  Way,
  Lean,
}

/** The fields of one kind of thing that are slid, found once from the first of it. */
interface Shape {
  keys: string[];
  kinds: Kind[];
}

/** From `a` to `b`, `k` of the way, by what kind of number it is. */
export function slide(a: number, b: number, k: number, kind: number): number {
  let d = b - a;
  if (kind === Kind.Way) {
    d -= Math.round(d / TAU) * TAU;
    // (spun right round in a tick, or turned about: there is no telling which way it went)
    if (Math.abs(d) > 2.4) return b;
    return b - d * (1 - k);
  }
  if (Math.abs(d) > (kind === Kind.Place ? JUMP : SET)) return b;
  return b - d * (1 - k);
}

export class Between {
  private readonly things: Mover[] = [];
  private readonly shapes: Shape[] = [];
  private vals = new Float64Array(4096);
  private kept = new Float64Array(4096);
  private n = 0;
  private laid = false;
  private tick = 0;
  /** The lists of moving things, by who keeps them. */
  private readonly holders: { of: Record<string, unknown>; keys: string[] }[] = [];
  private readonly known = new Map<string, Shape | null>();
  private readonly cam0 = [0, 0, 0, 1, 0, 0];
  private readonly cam1 = [0, 0, 0, 1, 0, 0];
  private camAt = false;

  constructor(
    private readonly w: World,
    private readonly fx: Effects | null,
    private readonly cam: Camera,
  ) {
    const lists = (of: object, keys?: string[]) =>
      this.holders.push({
        of: of as Record<string, unknown>,
        keys: keys ?? Object.keys(of).filter((k) => Array.isArray((of as Mover)[k])),
      });
    lists(w, ['cars', 'bots', 'critters', 'props', 'rockets', 'hunters', 'mines', 'shots']);
    lists(w, ['pulses', 'howls', 'decoys', 'pickups', 'embers']);
    lists(w.arms);
    lists(w.arsenal);
    lists(w.wild);
    lists(w.gags);
    if (fx) {
      lists(fx, ['chassis', 'debris', 'toppling', 'walkers', 'ripples']);
      lists(fx.wreck, ['pieces', 'homing']);
      lists(fx.ambient, ['fliers']);
    }
  }

  /** Which fields of the things in list `name` are slid (looked up once a list). */
  private shape(name: string, o: object): Shape | null {
    let s = this.known.get(name);
    if (s === undefined) {
      const keys: string[] = [];
      const kinds: Kind[] = [];
      const add = (list: readonly string[], kind: Kind) => {
        for (const k of list)
          if (typeof (o as Mover)[k] === 'number') {
            keys.push(k);
            kinds.push(kind);
          }
      };
      add(PLACES, Kind.Place);
      add(WAYS, Kind.Way);
      add(LEANS, Kind.Lean);
      this.known.set(name, (s = keys.length ? { keys, kinds } : null));
    }
    return s;
  }

  /** Before a tick: note where everything stands. */
  note(): void {
    const { things, shapes } = this;
    let n = 0;
    things.length = shapes.length = 0;
    for (let i = 0; i < this.holders.length; i++) {
      const { of, keys } = this.holders[i]!;
      for (const key of keys) {
        const list = of[key] as readonly Mover[] | undefined;
        if (!list || list.length === 0 || typeof list[0] !== 'object' || !list[0]) continue;
        const s = this.shape(`${i}.${key}`, list[0]);
        if (!s) continue;
        for (const o of list) {
          if (n + s.keys.length > this.vals.length) this.grow();
          things.push(o);
          shapes.push(s);
          for (const k of s.keys) this.vals[n++] = o[k] ?? Number.NaN;
        }
      }
    }
    this.n = n;
    this.camera(this.cam0);
    this.camAt = false;
  }

  /** After a tick's camera has moved: where it stands now (moved by hand since, it is not slid). */
  noteCamera(): void {
    this.camera(this.cam1);
    this.camAt = true;
  }

  private camera(out: number[]): void {
    const c = this.cam;
    out[0] = c.x;
    out[1] = c.y;
    out[2] = c.yaw ?? 0;
    out[3] = c.zoom ?? 1;
    out[4] = c.blur ?? 0;
    out[5] = c.mix ?? 0;
  }

  /** Draw from here on `k` of the way from the last tick but one to the last (1: as it stands). */
  put(k: number): void {
    if (this.laid) this.back();
    if (!(k < 1) || !this.camAt) return;
    const { things, shapes, vals } = this;
    if (this.kept.length < vals.length) this.kept = new Float64Array(vals.length);
    const kept = this.kept;
    let n = 0;
    for (let i = 0; i < things.length; i++) {
      const o = things[i]!;
      const { keys, kinds } = shapes[i]!;
      // (put somewhere else since: it is there, whole, and not half way to it)
      const at = n;
      const far =
        Math.abs((o.x ?? 0) - (keys[0] === 'x' ? vals[at]! : (o.x ?? 0))) > JUMP ||
        Math.abs((o.y ?? 0) - (keys[1] === 'y' ? vals[at + 1]! : (o.y ?? 0))) > JUMP;
      for (let j = 0; j < keys.length; j++, n++) {
        const now = o[keys[j]!]!;
        kept[n] = now;
        const was = vals[n]!;
        if (!far && was !== now && was === was) o[keys[j]!] = slide(was, now, k, kinds[j]!);
      }
    }
    const c = this.cam;
    const [a, b] = [this.cam0, this.cam1];
    // (the track creator and the range move the camera by hand, a cut puts it elsewhere)
    if (c.x === b[0] && c.y === b[1] && Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) < JUMP * 1.5) {
      c.x = a[0]! + (b[0]! - a[0]!) * k;
      c.y = a[1]! + (b[1]! - a[1]!) * k;
      // (a cut of the ROAD view goes over at once)
      if (c.yaw !== undefined && Math.abs(b[2]! - a[2]!) < 0.3)
        c.yaw = slide(a[2]!, b[2]!, k, Kind.Way);
      if (c.zoom !== undefined) c.zoom = a[3]! + (b[3]! - a[3]!) * k;
      if (c.blur !== undefined) c.blur = a[4]! + (b[4]! - a[4]!) * k;
      if (c.mix !== undefined) c.mix = slide(a[5]!, b[5]!, k, Kind.Lean);
    } else this.camAt = false;
    // everything told from the race's clock (water, wheels of a train, a swinging ball) goes with it
    this.tick = this.w.tick;
    this.w.tick = this.tick - 1 + k;
    BETWEEN.lag = (1 - k) * DT;
    this.laid = true;
  }

  /** The frame is drawn: everything back to exactly where the last tick left it. */
  back(): void {
    if (!this.laid) return;
    this.laid = false;
    BETWEEN.lag = 0;
    const { things, shapes, kept } = this;
    // (last first: a thing in two lists was kept as it stood by the first of them)
    let n = this.n;
    for (let i = things.length - 1; i >= 0; i--) {
      const o = things[i]!;
      const keys = shapes[i]!.keys;
      for (let j = keys.length - 1; j >= 0; j--) {
        const v = kept[--n]!;
        // (one it does not have is left out, not made up)
        if (v === v) o[keys[j]!] = v;
      }
    }
    this.w.tick = this.tick;
    if (!this.camAt) {
      this.camAt = true;
      return;
    }
    const c = this.cam;
    const b = this.cam1;
    c.x = b[0]!;
    c.y = b[1]!;
    if (c.yaw !== undefined) c.yaw = b[2]!;
    if (c.zoom !== undefined) c.zoom = b[3]!;
    if (c.blur !== undefined) c.blur = b[4]!;
    if (c.mix !== undefined) c.mix = b[5]!;
  }

  private grow(): void {
    const more = new Float64Array(this.vals.length * 2);
    more.set(this.vals);
    this.vals = more;
  }
}
