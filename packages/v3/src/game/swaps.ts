import { sq } from '../engine/exact';
import { moved, type Mat4, translation } from '../engine/math';
import type { Camera, Renderer } from '../engine/renderer';
import type { Volume } from '../engine/volume';
import type { Effects } from '../fx/effects';
import { gearIn } from '../tricks/gear';
import { TRICKS } from '../tricks/table';
import type { Scene } from '../world/scene';
import { eyeOf } from './chase';
import { lookOn, type Look } from './fines';
import type { Make } from './garage';
import type { Hats } from './hats';
import type { Hat } from './prizes';
import type { Sign } from '../models/signs';
import type { RigPart, Stock } from './rig';
import type { Pups } from './pups';
import { shades } from './shade';
import type { Vehicle } from './vehicle';

/** One that is picked comes down from so high up, or from so far over the roof of the one that stands there,
 * faster and faster, in so many seconds; and so fast it sits down on its springs. They take all of that:
 * faster, and it would hop. */
const COMES = { up: 76, over: 14, takes: 0.24, sits: 66 } as const;
/** What stands there is pressed down under it, and as there is only such a part of its height left it bursts
 * into so many cubes of what it was made of: how big, how fast out and up, what pulls them down, and for how
 * many seconds they are there. Few and big ones, that fly low and past whoever looks at it. */
const GOES = {
  at: 0.36,
  bits: 52,
  size: [3.4, 6.4],
  out: [150, 360],
  up: [30, 130],
  fall: 420,
  life: [0.24, 0.46],
} as const;
/** None of them flies further towards the eye than by so much of its way: it would be as big as the picture. */
const TOWARDS = 0.1;

/** Where one is picked: in a game, or in an arena before there is one (opening.ts). */
export interface Stand {
  readonly r: Renderer;
  readonly world: Pick<Scene, 'height'>;
  readonly fx: Effects;
  readonly pups: Pups;
  readonly time: number;
  /** The one that whoever is here drives by now. */
  readonly me: Vehicle;
}

/** One that is on its way down, or was: from how high up, and for how long. */
interface Falls {
  readonly from: number;
  t: number;
}
/** How high up it is by now. */
const height = ({ from, t }: Falls): number => from * (1 - sq(Math.min(1, t / COMES.takes)));

/** One that makes room for another, which parts of it are there, and what it has on. */
interface Leaves extends Falls {
  readonly v: Vehicle;
  readonly parts: readonly RigPart[];
  readonly hat: Hat | Sign | null;
  readonly geared: boolean;
}

const AT: Mat4 = translation(0, 0, 0);
const lerp = ([a, b]: readonly [number, number], t: number): number => a + (b - a) * t;

/**
 * Another vehicle is picked: it comes down whole, with its dog, its hat and all else it has on, right on to
 * the one that stands there, and that goes to pieces. So there is one to be seen all the while, and never one
 * that is put together before one's eyes: whatever comes later than the rest of it looks as if it did not
 * belong to it. As far as the rules know it stands there; this has it higher up for a moment.
 */
export class Swaps {
  private was: Leaves | null = null;
  private now: Vehicle | null = null;
  private falls: Falls = { from: 0, t: 0 };

  /** `sees`: what the picture is taken with; `lands` is told of one that is down. */
  constructor(
    private readonly at: Stand,
    private readonly hats: () => Hats,
    private readonly sees: () => Camera,
    private readonly lands: (v: Vehicle) => void,
  ) {}

  /** Whether one is on its way down. */
  get on(): boolean {
    return this.now !== null && this.now === this.at.me;
  }

  /** What the one looks like that makes room: that is needed for as long as it stands there. */
  get stays(): Stock | null {
    return this.was?.v.stock ?? null;
  }

  /** And of what pieces it and all it has on are, if it is there: it goes as it stood there. */
  get looks(): readonly Look[] {
    const { was } = this;
    return was && this.on ? [lookOn(was.v, was.hat, !was.geared)] : [];
  }

  /** How much of the height of the one that makes room there is left under the other. */
  private get much(): number {
    const { was, falls } = this;
    return was ? Math.min(1, (height(falls) - height(was)) / was.v.high) : 0;
  }

  clear(): void {
    this.was = this.now = null;
  }

  /** The one that is there is to make room for another: this is what it has on. */
  leaves(v: Vehicle, hat: Hat | Sign | null, geared: boolean): void {
    // whoever is in a hurry never sees the one down that has just set off: the last one stands there yet
    if (this.on && this.was && this.much === 1) return;
    if (this.on && this.was) this.bursts(this.was);
    // and one that is nearly down gets there with the next one over it
    const falls = this.on ? this.falls : { from: 0, t: 0 };
    this.was = { v, parts: v.rig.parts.filter((p) => !p.gone), hat, geared, ...falls };
    this.now = null;
  }

  /** And this is the other one. */
  comes(v: Vehicle): void {
    // whoever lines up others gives back all there was of the last ones
    const { was } = this;
    for (const p of was?.parts ?? []) p.renew(this.at.r);
    this.now = v;
    const roof = was ? height(was) + was.v.high : 0;
    this.falls = { from: Math.max(COMES.up, roof + COMES.over), t: 0 };
    this.step(0);
  }

  /** So many seconds on. */
  step(dt: number): void {
    const { now, was, at } = this;
    if (!now) return;
    // somebody else was lined up meanwhile
    if (!this.on) return this.clear();
    const floor = at.world.height(now.x, now.y);
    this.falls.t += dt;
    if (was) {
      was.t += dt;
      was.v.z = floor + height(was);
      if (this.much <= GOES.at) {
        this.bursts(was);
        this.was = null;
      }
    }
    now.z = floor + height(this.falls);
    now.vz = 0;
    if (this.falls.t < COMES.takes) return;
    this.now = null;
    now.vz = -COMES.sits;
    this.lands(now);
  }

  /** The one that stands there yet. */
  draw(r: Renderer): void {
    if (!this.was || !this.on) return;
    const { v, parts, hat, geared } = this.was;
    const { world, time, pups } = this.at;
    const rig = v.settle();
    // all it has on goes by where its parts are
    for (const { m } of parts) this.presses(m, v.z);
    rig.draw(r, v.running, pups.on);
    this.hats().draw(v, v, hat, 0, 0, pups.draw(v, v, hat !== null));
    if (geared) gearIn(r).wears(r, TRICKS[v.name as Make].kind, v, time, true);
    shades(r, v, world.height(v.x, v.y), true);
    v.unsettle();
  }

  /** What is there is that much lower, all the way down to its wheels. */
  private presses(m: Mat4, wheels: number): void {
    const { much } = this;
    for (let i = 2; i < 12; i += 4) m[i]! *= much;
    m[14] = wheels + (m[14]! - wheels) * much;
  }

  /** It bursts: outwards and low over the ground, in its own colours. */
  private bursts({ v, parts }: Leaves): void {
    const { cubes } = this.at.fx;
    const roll = (): number => cubes.roll();
    v.settle();
    for (const { m } of parts) this.presses(m, v.z);
    const all = parts.reduce((n, p) => n + p.left, 0);
    const eye = eyeOf(this.sees());
    const far = Math.hypot(eye[0] - v.x, eye[1] - v.y) || 1;
    const [ex, ey] = [(eye[0] - v.x) / far, (eye[1] - v.y) / far];
    for (let i = 0; i < GOES.bits; i++) {
      let which = roll() * all;
      const part = parts.find((p) => (which -= p.left) < 0) ?? parts[0]!;
      const found = skin(part.vol, roll);
      if (!found) continue;
      const [x, y, z] = moved(part.m, found.x, found.y, found.z, AT).subarray(12, 15);
      const a = Math.atan2(y! - v.y, x! - v.x) + (roll() - 0.5) * 0.9;
      let [dx, dy] = [Math.cos(a), Math.sin(a)];
      const on = dx * ex + dy * ey;
      if (on > TOWARDS) [dx, dy] = [dx - (2 * on - TOWARDS) * ex, dy - (2 * on - TOWARDS) * ey];
      const fast = lerp(GOES.out, roll());
      cubes.add({
        x: x!,
        y: y!,
        z: z!,
        vx: dx * fast,
        vy: dy * fast,
        vz: lerp(GOES.up, roll()),
        size: lerp(GOES.size, roll()),
        life: lerp(GOES.life, roll()),
        m: found.m,
        fall: GOES.fall,
      });
    }
  }
}

/** Some block of it that one sees from outside, by dice: the first one on a straight way into it from any
 * side but from below. */
function skin(
  vol: Volume,
  roll: () => number,
): { x: number; y: number; z: number; m: number } | null {
  const size = [vol.sx, vol.sy, vol.sz] as const;
  for (let tries = 0; tries < 8; tries++) {
    const at = size.map((n) => Math.floor(roll() * n)) as [number, number, number];
    const axis = Math.floor(roll() * 3) as 0 | 1 | 2;
    const by = axis === 2 || roll() < 0.5 ? -1 : 1;
    for (at[axis] = by < 0 ? size[axis] - 1 : 0; vol.inside(...at); at[axis] += by) {
      const m = vol.get(...at);
      if (m) return { x: at[0] + 0.5, y: at[1] + 0.5, z: at[2] + 0.5, m };
    }
  }
  return null;
}
