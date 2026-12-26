import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Bits } from './bits';

/** Everything loose is a cube: dust, tyre smoke, sparks, bits knocked off. */
export interface Loose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** A side of it when it is at its biggest, in blocks. */
  size: number;
  /** Seconds it is there. */
  life: number;
  /** Its material. */
  m: number;
  /** What pulls it down, blocks a second squared; smoke has less than none and rises. */
  fall?: number;
  /** How much of its speed the air takes, a second. */
  drag?: number;
  /** From how big it starts, as a part of `size`. Smoke swells; a bit of metal does not. */
  from?: number;
  glow?: number;
  /** Not one cube but a heap of small ones that breaks up as it goes, and how thick that is, 0 to 1:
   * smoke, dust, and fire (engine/puffs.ts). `size` is then how wide it gets. */
  puff?: number;
  /** How far burnt down it starts, 0 to 1: it cools from white hot to a cinder as it goes. Under 0: it does not
   * burn. */
  burnt?: number;
  /** After how many seconds a burning puff is soot; from there on it turns to the smoke it is of. */
  cools?: number;
  /** Which way round it is, and stays: any other tumbles. */
  turn?: number;
  /** It flies so fast that one sees a streak of it: its way over so many seconds. */
  streak?: number;
  /** Seconds until it is there. */
  wait?: number;
  /** It burns, and leaves a trail of that behind it as it flies: how big the bits of it are. */
  trail?: number;
}

/** How many seconds soot takes to turn to smoke. */
const CLEARS = 0.3;

/** Fire in an arena (`Cubes.gilt`): how much of the heat that a puff of it has lost at first it has lost there, in
 * how many of its lives it would be soot, and in how much of one it has to be that to be smoke from the
 * start; and how far burnt down a single cube is that is no longer white hot. */
const GILT = { lost: 0.4, cools: 3.4, smoke: 0.5, gold: 0.12 } as const;
/** And what is of the colours of fire there. */
const GILDED: ReadonlyMap<number, number> = new Map(
  [M.flame, M.ember, M.cinder].map((m) => [m, M.fireGold]),
);

/** What burns stays white and gold until it is gone. */
function gilds(c: Loose): void {
  const { burnt, life, cools = life } = c;
  if (burnt === undefined) c.m = GILDED.get(c.m) ?? c.m;
  else if (!c.puff) {
    c.m = burnt < GILT.gold ? M.fireHot : M.fireGold;
    c.burnt = -1;
  } else if (cools < life * GILT.smoke) c.burnt = -1;
  else {
    c.burnt = burnt * GILT.lost;
    c.cools = life * GILT.cools;
  }
}

/** How far outside the picture a cube may throw a shadow into it. */
const SHADE = 40;

/** How much longer a cube that falls is there where it hardly pulls. */
const SLOW = 1.7;
/** How many bits a second a trail is made of. */
const BITS = 30;

/** How many puffs there may be, beside all the cubes. */
const PUFFS = 1600;

const FIELDS = 17;
const enum F {
  X,
  Y,
  Z,
  VX,
  VY,
  VZ,
  SIZE,
  AGE,
  LIFE,
  FALL,
  DRAG,
  M,
  FROM,
  DICE,
  THICK,
  BURNT,
  COOLS,
}

/** All that is loose: the cubes, that fly by themselves (fx/bits.ts), and the puffs. */
export class Cubes {
  readonly bits: Bits;
  /** The puffs, so many numbers each. */
  private readonly all: Float32Array;
  private n = 0;
  private dice = 1;
  /** How hard it pulls here, 1 being as everywhere: where it is less all that falls is there for
   * longer, or it would be gone before it is down. */
  pull = 1;

  constructor(
    most = 3000,
    /** How high the ground is at a place. */
    private readonly floor: (x: number, y: number) => number = () => 0,
    private readonly puffs = PUFFS,
  ) {
    this.bits = new Bits(most, floor);
    this.all = new Float32Array(puffs * FIELDS);
  }

  get count(): number {
    return this.n + this.bits.n;
  }

  /** The puffs there are: a row of so many numbers for each, its place first, then how fast it goes and
   * how big it is. */
  get rows(): { all: Float32Array; each: number; n: number } {
    return { all: this.all, each: FIELDS, n: this.n };
  }

  clear(): void {
    this.n = 0;
    this.dice = 1;
    this.bits.clear();
  }

  /** A number from 0 to 1, the same ones each time the scene is played. */
  roll(): number {
    this.dice = (Math.imul(this.dice, 1103515245) + 12345) & 0x7fffffff;
    return (this.dice >>> 8) / 0x7fffff;
  }

  /** In the middle of a round: whether smoke or dust that goes up somewhere is to be there, and how much of
   * it (`Effects.left`). Fire is none of that. */
  airs: ((c: Loose) => boolean) | null = null;

  /** In an arena nothing that burns turns orange, as that is a side's: whoever flew through fire was not to be told
   * from a foe. Nor does it turn to soot, which would be the darkest thing in the picture. */
  gilt = false;

  /** Something flies off; `sure`: it is to be there whatever it is of. */
  add(c: Loose, sure = false): void {
    const smoky = c.puff !== undefined && c.burnt === undefined && c.m !== M.fire;
    if (smoky && !sure && this.airs?.(c) === false) return;
    if (this.gilt) gilds(c);
    // when it is full some of them make room, whichever
    const full = (most: number): number => Math.floor(this.roll() * most) % most;
    const slow = this.pull < 1 && (c.fall ?? 0) > 0;
    const life = slow ? c.life * SLOW : c.life;
    const fall = (c.fall ?? 0) * (slow ? this.pull : 1);
    if (!c.puff) {
      const { bits } = this;
      const turn = c.streak ? Math.atan2(c.vy, c.vx) : c.turn;
      const spin = turn === undefined ? (this.roll() - 0.5) * 8 : 0;
      const at = bits.n < bits.most ? 0 : full(bits.most);
      const i = bits.add(c, life, fall, turn ?? this.roll() * 6.3, spin, at);
      if (c.trail) this.leaves(i, c.trail, life);
      return;
    }
    const i = this.n < this.puffs ? this.n++ : full(this.puffs);
    const { all } = this;
    const o = i * FIELDS;
    all[o + F.X] = c.x;
    all[o + F.Y] = c.y;
    all[o + F.Z] = c.z;
    all[o + F.VX] = c.vx;
    all[o + F.VY] = c.vy;
    all[o + F.VZ] = c.vz;
    all[o + F.AGE] = -(c.wait ?? 0);
    all[o + F.LIFE] = life;
    all[o + F.FALL] = fall;
    all[o + F.DRAG] = c.drag ?? 0;
    all[o + F.SIZE] = c.size;
    all[o + F.M] = c.m;
    all[o + F.FROM] = c.from ?? 1;
    all[o + F.DICE] = c.turn === undefined ? this.roll() : c.turn / 6.3;
    all[o + F.THICK] = c.puff;
    all[o + F.BURNT] = c.burnt ?? -1;
    all[o + F.COOLS] = c.cools ?? c.life;
  }

  /** The trail of what burns as it flies, all the way to where it comes down: bits that are there once
   * it has gone by, cool to soot, and hang in the air. */
  private leaves(i: number, size: number, life: number): void {
    const { bits } = this;
    const from = bits.now;
    const until = bits.until(i) - from;
    for (let s = 1 / BITS; s < until; s += 1 / BITS) {
      const [x, y, z, vx, vy] = bits.where(i, from + s);
      const t = s / life;
      this.add({
        x,
        y,
        z,
        vx: vx * 0.08,
        vy: vy * 0.08,
        vz: 8 + this.roll() * 10,
        size: size * (1.1 - 0.6 * t) * (0.75 + this.roll() * 0.5),
        life: 0.45 + this.roll() * 0.3,
        m: M.fire,
        burnt: 0.3 + 0.5 * t,
        drag: 1.5,
        wait: s,
      });
    }
  }

  /** A blast blows whatever is loose within `reach` of it away, smoke more than stones. */
  push(x: number, y: number, z: number, reach: number, hard: number): void {
    this.bits.push(x, y, z, reach, hard);
    const { all } = this;
    for (let i = 0, o = 0; i < this.n; i++, o += FIELDS) {
      const dx = all[o + F.X]! - x;
      const dy = all[o + F.Y]! - y;
      const dz = all[o + F.Z]! - z;
      const far2 = dx * dx + dy * dy + dz * dz;
      if (far2 >= reach * reach) continue;
      const far = Math.sqrt(far2) + 4;
      const v = (hard / far) * (1 - far2 / (reach * reach));
      all[o + F.VX]! += dx * v;
      all[o + F.VY]! += dy * v;
      all[o + F.VZ]! += (Math.max(dz, 0) + far * 0.18) * v;
    }
  }

  step(dt: number): void {
    this.bits.step(dt);
    const { all } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * FIELDS;
      const age = (all[o + F.AGE]! += dt);
      if (age < 0) continue;
      if (age >= all[o + F.LIFE]!) {
        this.n--;
        all.copyWithin(o, this.n * FIELDS, (this.n + 1) * FIELDS);
        i--;
        continue;
      }
      const fall = all[o + F.FALL]!;
      const keep = 1 / (1 + all[o + F.DRAG]! * dt);
      const vx = (all[o + F.VX]! *= keep);
      const vy = (all[o + F.VY]! *= keep);
      const vz = (all[o + F.VZ] = all[o + F.VZ]! * keep - fall * dt);
      all[o + F.X]! += vx * dt;
      all[o + F.Y]! += vy * dt;
      const z = (all[o + F.Z]! += vz * dt);
      const half = all[o + F.SIZE]! / 2;
      // over the highest meadow there is nothing to fall on
      if (fall <= 0 || vz >= 0 || z >= half + 11) continue;
      const low = half + this.floor(all[o + F.X]!, all[o + F.Y]!);
      if (z >= low) continue;
      // it comes to lie there
      all[o + F.Z] = low;
      all[o + F.VZ]! *= -0.38;
      all[o + F.VX]! *= 0.6;
      all[o + F.VY]! *= 0.6;
    }
  }

  draw(r: Renderer): void {
    r.flights.of = this.bits;
    const { all } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * FIELDS;
      const age = all[o + F.AGE]!;
      if (age < 0) continue;
      const t = age / all[o + F.LIFE]!;
      const from = all[o + F.FROM]!;
      const x = all[o + F.X]!;
      const y = all[o + F.Y]!;
      const z = all[o + F.Z]!;
      const wide = all[o + F.SIZE]! * (from + (1 - from) * Math.sqrt(t)) * 0.6;
      if (!r.sees(x, y, z, wide * 1.3 + SHADE)) continue;
      let heat = all[o + F.BURNT]!;
      if (heat >= 0) {
        const cools = all[o + F.COOLS]!;
        heat =
          age < cools ? heat + ((1 - heat) * age) / cools : Math.min(2, 1 + (age - cools) / CLEARS);
      }
      r.puffs.add(x, y, z, wide, all[o + F.DICE]!, t, heat, all[o + F.THICK]!, all[o + F.M]!);
    }
  }
}
