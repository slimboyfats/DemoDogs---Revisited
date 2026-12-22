import { linear, M, materialOf } from '../engine/materials';
import { meshVolume } from '../engine/mesher';
import type { Mat4, Vec3 } from '../engine/math';
import type { Handle, Renderer } from '../engine/renderer';
import { Volume } from '../engine/volume';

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
}

/** What something burning looks like as it cools. */
const COOLING = [
  M.fireHot,
  M.fireHot,
  M.fire,
  M.fire,
  M.fire,
  M.flame,
  M.flame,
  M.ember,
  M.char,
] as const;

const FIELDS = 18;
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
}

export class Cubes {
  private readonly cube: Handle;
  private readonly all: Float32Array;
  private n = 0;
  private dice = 1;
  private readonly mat: Mat4 = new Float32Array(16);

  constructor(
    r: Renderer,
    private readonly most = 3000,
    /** How high the ground is at a place. */
    private readonly floor: (x: number, y: number) => number = () => 0,
  ) {
    const v = new Volume(1, 1, 1);
    v.set(0, 0, 0, M.white);
    this.cube = r.upload(meshVolume(v));
    this.all = new Float32Array(most * FIELDS);
    this.mat[15] = 1;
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
    this.all.set(
      [
        c.x,
        c.y,
        c.z,
        c.vx,
        c.vy,
        c.vz,
        c.size,
        0,
        c.life,
        c.m,
        c.fall ?? 0,
        c.drag ?? 0,
        c.from ?? 1,
        c.glow ?? 0,
        this.roll() * 6.3,
        (this.roll() - 0.5) * (c.soft ? 2 : 8),
        c.soft ?? 0,
        c.burnt ?? -1,
      ],
      i * FIELDS,
    );
  }

  private readonly paints = new Map<number, Vec3>();

  private paint(m: number): Vec3 {
    let c = this.paints.get(m);
    if (!c) {
      const { color, glow = 0 } = materialOf(m);
      const [x, y, z] = linear(color);
      // fire gives light of its own
      const k = 1 + glow * 2;
      this.paints.set(m, (c = [x * k, y * k, z * k]));
    }
    return c;
  }

  step(dt: number): void {
    const { all } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * FIELDS;
      const age = (all[o + F.AGE]! += dt);
      if (age >= all[o + F.LIFE]!) {
        this.n--;
        all.copyWithin(o, this.n * FIELDS, (this.n + 1) * FIELDS);
        i--;
        continue;
      }
      const keep = Math.exp(-all[o + F.DRAG]! * dt);
      all[o + F.VX]! *= keep;
      all[o + F.VY]! *= keep;
      all[o + F.VZ] = all[o + F.VZ]! * keep - all[o + F.FALL]! * dt;
      all[o + F.X]! += all[o + F.VX]! * dt;
      all[o + F.Y]! += all[o + F.VY]! * dt;
      all[o + F.Z]! += all[o + F.VZ]! * dt;
      all[o + F.TURN]! += all[o + F.SPIN]! * dt;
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
    const { all, mat } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * FIELDS;
      const t = all[o + F.AGE]! / all[o + F.LIFE]!;
      const from = all[o + F.FROM]!;
      // swells quickly, stays, and is gone small
      const swell = from + (1 - from) * Math.min(1, t * 3.2);
      const s = all[o + F.SIZE]! * swell * Math.min(1, (1 - t) * 2.6);
      const a = all[o + F.TURN]!;
      const soft = all[o + F.SOFT]!;
      if (soft) {
        // smoke does not shrink away, it thins out
        r.soft(
          [all[o]!, all[o + 1]!, all[o + 2]!],
          all[o + F.SIZE]! * (from + (1 - from) * Math.sqrt(t)),
          this.paint(all[o + F.M]!),
          soft * Math.min(1, t * 8) * (1 - t) ** 1.3,
          a,
          a * 0.4,
        );
        continue;
      }
      const burnt = all[o + F.BURNT]!;
      const m =
        burnt < 0
          ? all[o + F.M]!
          : COOLING[Math.floor((burnt + t * (1 - burnt)) * COOLING.length)]!;
      const c = Math.cos(a) * s;
      const d = Math.sin(a) * s;
      const tip = 0.35 * s;
      mat[0] = c;
      mat[1] = d;
      mat[2] = tip;
      mat[4] = -d;
      mat[5] = c;
      mat[6] = 0;
      mat[8] = -tip * (c / s || 0);
      mat[9] = -tip * (d / s || 0);
      mat[10] = s;
      mat[12] = all[o]! - (mat[0]! + mat[4]! + mat[8]!) / 2;
      mat[13] = all[o + 1]! - (mat[1]! + mat[5]! + mat[9]!) / 2;
      mat[14] = all[o + 2]! - (mat[2]! + mat[6]! + mat[10]!) / 2;
      r.draw(this.cube, mat, m, all[o + F.GLOW]!);
    }
  }
}
