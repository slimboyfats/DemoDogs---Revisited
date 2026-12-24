import { pow } from '../engine/exact';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { Swarm } from '../engine/swarm';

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
  /** See-through, and how thick then: 1 hides what is behind it. For smoke and dust. */
  soft?: number;
  /** How far burnt down it starts, 0 to 1: it cools from white hot to a cinder as it goes. */
  burnt?: number;
  /** Which way round it is, and stays: any other tumbles. */
  turn?: number;
  /** Seconds until it is there. */
  wait?: number;
  /** It burns, and leaves a trail of that behind it as it flies: how big the bits of it are. */
  trail?: number;
}

/** What something burning looks like as it cools. */
const COOLING = [
  M.fireHot,
  M.fireHot,
  M.fireGold,
  M.fireGold,
  M.fire,
  M.fire,
  M.flame,
  M.flame,
  M.ember,
  M.ember,
  M.cinder,
  M.char,
] as const;

/** What a puff of smoke is made of: small cubes about its middle, each with its place, how big it is
 * beside the others and its tone, the lowest dark and the highest light. */
const CLUSTER = Array.from({ length: 14 }, (_, i) => {
  const z = 1 - (2 * ((i * 5) % 14) + 1) / 14;
  const far = 0.45 + 0.55 * (((i * 9) % 14) / 14);
  const a = i * 2.39996;
  const flat = Math.sqrt(1 - z * z) * far;
  return {
    x: Math.cos(a) * flat,
    y: Math.sin(a) * flat,
    z: z * far * 0.8,
    size: 0.72 + 0.56 * (((i * 11) % 14) / 14),
    tone: z < -0.45 ? 0 : z < 0.05 ? 1 : z < 0.6 ? 2 : 3,
  };
});

/** How thick smoke still is as it goes, from when it is all there to its end. */
const THINS = Float32Array.from({ length: 65 }, (_, i) => pow(1 - i / 64, 0.6));

/** How far outside the picture a cube may throw a shadow into it. */
const SHADE = 40;

/** How much longer a cube that falls is there where it hardly pulls. */
const SLOW = 1.7;
/** How many bits a second a trail is made of. */
const BITS = 30;

const FIELDS = 19;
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
  M,
  FALL,
  DRAG,
  FROM,
  GLOW,
  TURN,
  SPIN,
  SOFT,
  BURNT,
  TRAIL,
}

export class Cubes {
  private readonly all: Float32Array;
  private n = 0;
  private dice = 1;
  /** How hard it pulls here, 1 being as everywhere: where it is less all that falls is there for
   * longer, or it would be gone before it is down. */
  pull = 1;

  constructor(
    private readonly most = 3000,
    /** How high the ground is at a place. */
    private readonly floor: (x: number, y: number) => number = () => 0,
  ) {
    this.all = new Float32Array(most * FIELDS);
  }

  get count(): number {
    return this.n;
  }

  clear(): void {
    this.n = 0;
    this.dice = 1;
  }

  /** A number from 0 to 1, the same ones each time the scene is played. */
  roll(): number {
    this.dice = (Math.imul(this.dice, 1103515245) + 12345) & 0x7fffffff;
    return (this.dice >>> 8) / 0x7fffff;
  }

  add(c: Loose): void {
    // when it is full the oldest make room
    const i = this.n < this.most ? this.n++ : Math.floor(this.roll() * this.most) % this.most;
    const { all } = this;
    const o = i * FIELDS;
    const soft = c.soft ?? 0;
    const slow = this.pull < 1 && (c.fall ?? 0) > 0;
    all[o + F.X] = c.x;
    all[o + F.Y] = c.y;
    all[o + F.Z] = c.z;
    all[o + F.VX] = c.vx;
    all[o + F.VY] = c.vy;
    all[o + F.VZ] = c.vz;
    all[o + F.SIZE] = c.size;
    all[o + F.AGE] = -(c.wait ?? 0);
    all[o + F.LIFE] = slow ? c.life * SLOW : c.life;
    all[o + F.M] = c.m;
    all[o + F.FALL] = (c.fall ?? 0) * (slow ? this.pull : 1);
    all[o + F.DRAG] = c.drag ?? 0;
    all[o + F.FROM] = c.from ?? 1;
    all[o + F.GLOW] = c.glow ?? 0;
    all[o + F.TURN] = c.turn ?? this.roll() * 6.3;
    all[o + F.SPIN] = c.turn === undefined ? (this.roll() - 0.5) * (soft ? 2 : 8) : 0;
    all[o + F.SOFT] = soft;
    all[o + F.BURNT] = c.burnt ?? -1;
    all[o + F.TRAIL] = c.trail ?? 0;
  }

  /** One more bit of the trail of what burns as it flies: that cools to soot, and hangs there. */
  private leave(o: number): void {
    const { all } = this;
    const t = all[o + F.AGE]! / all[o + F.LIFE]!;
    this.add({
      x: all[o + F.X]!,
      y: all[o + F.Y]!,
      z: all[o + F.Z]!,
      vx: all[o + F.VX]! * 0.08,
      vy: all[o + F.VY]! * 0.08,
      vz: 8 + this.roll() * 10,
      size: all[o + F.TRAIL]! * (1.1 - 0.6 * t) * (0.75 + this.roll() * 0.5),
      life: 0.45 + this.roll() * 0.3,
      m: M.fire,
      burnt: 0.3 + 0.5 * t,
      drag: 1.5,
    });
  }

  /** A blast blows whatever is loose within `reach` of it away, smoke more than stones. */
  push(x: number, y: number, z: number, reach: number, hard: number): void {
    const { all } = this;
    for (let i = 0, o = 0; i < this.n; i++, o += FIELDS) {
      const dx = all[o + F.X]! - x;
      const dy = all[o + F.Y]! - y;
      const dz = all[o + F.Z]! - z;
      const far2 = dx * dx + dy * dy + dz * dz;
      if (far2 >= reach * reach) continue;
      const far = Math.sqrt(far2) + 4;
      const light = all[o + F.SOFT]! > 0 || all[o + F.DRAG]! > 0 ? 1 : 0.45;
      const v = ((hard * light) / far) * (1 - far2 / (reach * reach));
      all[o + F.VX]! += dx * v;
      all[o + F.VY]! += dy * v;
      all[o + F.VZ]! += (Math.max(dz, 0) + far * 0.18) * v;
    }
  }

  step(dt: number): void {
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
      const keep = 1 / (1 + all[o + F.DRAG]! * dt);
      all[o + F.VX]! *= keep;
      all[o + F.VY]! *= keep;
      all[o + F.VZ] = all[o + F.VZ]! * keep - all[o + F.FALL]! * dt;
      all[o + F.X]! += all[o + F.VX]! * dt;
      all[o + F.Y]! += all[o + F.VY]! * dt;
      all[o + F.Z]! += all[o + F.VZ]! * dt;
      all[o + F.TURN]! += all[o + F.SPIN]! * dt;
      if (all[o + F.TRAIL] && Math.floor(age * BITS) > Math.floor((age - dt) * BITS)) this.leave(o);
      let low = all[o + F.SIZE]! / 2;
      // over the highest meadow there is nothing to fall on
      if (all[o + F.FALL]! > 0 && all[o + F.Z]! < low + 11 && all[o + F.VZ]! < 0)
        low += this.floor(all[o + F.X]!, all[o + F.Y]!);
      else continue;
      if (all[o + F.Z]! < low) {
        // it bounces, lower each time, and comes to lie flat
        all[o + F.Z] = low;
        all[o + F.VZ]! *= -0.38;
        all[o + F.VX]! *= 0.6;
        all[o + F.VY]! *= 0.6;
        all[o + F.SPIN]! *= 0.5;
      }
    }
  }

  draw(r: Renderer): void {
    const { all } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * FIELDS;
      const t = all[o + F.AGE]! / all[o + F.LIFE]!;
      if (t < 0) continue;
      const from = all[o + F.FROM]!;
      const turn = all[o + F.TURN]!;
      const soft = all[o + F.SOFT]!;
      const x = all[o + F.X]!;
      const y = all[o + F.Y]!;
      const z = all[o + F.Z]!;
      if (soft) {
        // smoke swells and thins out: a heap of small cubes that drift apart as they go
        const wide = all[o + F.SIZE]! * (from + (1 - from) * Math.sqrt(t));
        if (!r.sees(x, y, z, wide * 1.4)) continue;
        const n = all[o + F.SIZE]! < 3 ? 1 : Math.max(4, Math.min(14, Math.round(2 + wide * 0.5)));
        const size = wide * Math.sqrt(1.25 / n) * Math.min(1, (1 - t) * 1.7);
        const thick = Math.min(0.92, soft * 1.5) * Math.min(1, t * 9) * THINS[Math.floor(t * 64)]!;
        const c = Math.cos(turn) * wide * 0.62;
        const s = Math.sin(turn) * wide * 0.62;
        for (let k = 0; k < n; k++) {
          const q = CLUSTER[k]!;
          r.softs.add(
            x + q.x * c - q.y * s,
            y + q.x * s + q.y * c,
            z + q.z * wide * 0.62,
            size * q.size,
            turn + k,
            turn * 0.4 + k * 0.7,
            all[o + F.M]!,
            thick,
            q.tone,
          );
        }
        continue;
      }
      if (!r.sees(x, y, z, all[o + F.SIZE]! + SHADE)) continue;
      // swells quickly, stays, and is gone small
      const swell = from + (1 - from) * Math.min(1, t * 3.2);
      const size = all[o + F.SIZE]! * swell * Math.min(1, (1 - t) * 2.6);
      const burnt = all[o + F.BURNT]!;
      const m =
        burnt < 0
          ? all[o + F.M]!
          : COOLING[Math.floor((burnt + t * (1 - burnt)) * COOLING.length)]!;
      r.cubes.add(
        x,
        y,
        z,
        size,
        turn,
        // what swells is smoke or fire, and that has no worn edges: told by tipping it the other way
        from < 1 ? -0.35 : all[o + F.SPIN] ? 0.35 : 0,
        m,
        (Swarm.glow(m) + all[o + F.GLOW]!) / 2,
        1 + (i % 3),
      );
    }
  }
}
