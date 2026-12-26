import type { Bit, Weight } from '../engine/breaking';
import { cube, sq } from '../engine/exact';
import { chain, identity, translation, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { sent, spent } from '../engine/spent';
import { Volume } from '../engine/volume';
import { EARTH, type Air } from '../world/air';
import type { Kind } from '../world/kinds';
import { NO_BLOCKS, Solid, type Model } from '../world/solid';

/** How many pieces lie about at once; the oldest crumble to make room. */
const MOST = 70;
/** Seen from behind one's own vehicle none of them looks bigger than this, as far from its middle to
 * its edge as a part of how far off it is: an arm of a mech right before the eye hid half the
 * picture, and a layer of a rock tower two thirds of it from top to bottom. */
export const LOOMS = 0.13;

/**
 * Something loose that flies, tumbles and comes to lie: a crate that was run over, a tree's crown,
 * a wheel, a door's worth of a car. It touches the ground with its farthest blocks.
 */
export class Piece extends Solid {
  vx = 0;
  vy = 0;
  vz = 0;
  wx = 0;
  wy = 0;
  wz = 0;
  asleep = false;
  age = 0;
  /** One sees something else in its place (game/splits.ts). */
  unseen = false;
  /** Seconds until it goes up in flames, if it is going to. */
  fuse = Infinity;
  private still = 0;
  private chipped = 0;
  /** The middle of its weight: in its own blocks, and in the world. */
  private readonly mid: readonly [number, number, number];
  private readonly feet: Float32Array;
  px: number;
  py: number;
  pz: number;
  readonly mass: number;
  /** How hard it is to set spinning, for each unit of its mass. */
  private readonly lazy: number;

  constructor(
    model: Model,
    m: Mat4,
    weight: Weight,
    /** The picture that goes with it when it goes, if it is nobody else's. */
    private readonly mine: Handle | null,
    /** And the blocks it began with, those of them that are nobody else's. */
    private readonly lone: readonly Volume[],
  ) {
    super(model, m.slice());
    this.mid = weight.middle;
    this.feet = weight.feet;
    const [a, b, c] = this.mid;
    this.px = m[0]! * a + m[4]! * b + m[8]! * c + m[12]!;
    this.py = m[1]! * a + m[5]! * b + m[9]! * c + m[13]!;
    this.pz = m[2]! * a + m[6]! * b + m[10]! * c + m[14]!;
    const { scale, kind } = model;
    this.mass =
      kind.mass ??
      Math.max(0.015, Math.min(1.4, (weight.count * cube(scale) * (kind.light || 1)) / 30000));
    this.lazy = 0.4 * sq(this.reach * 0.62);
  }

  /** Push it at a place in the world: it moves off, and turns if it was not hit in its middle. */
  push(x: number, y: number, z: number, ix: number, iy: number, iz: number): void {
    this.asleep = false;
    this.still = 0;
    this.vx += ix / this.mass;
    this.vy += iy / this.mass;
    this.vz += iz / this.mass;
    const k = 1 / (this.mass * this.lazy);
    const [rx, ry, rz] = [x - this.px, y - this.py, z - this.pz];
    this.wx += (ry * iz - rz * iy) * k;
    this.wy += (rz * ix - rx * iz) * k;
    this.wz += (rx * iy - ry * ix) * k;
  }

  /** One step. `hard` is told where and how fast it struck the ground, if that was a real blow. */
  step(
    dt: number,
    height: (x: number, y: number) => number,
    hard: (p: Piece, x: number, y: number, z: number, v: number) => void,
    { fall }: Air = EARTH,
  ): void {
    this.age += dt;
    this.fuse -= dt;
    this.chipped -= dt;
    if (this.asleep) return;
    this.vz -= fall * dt;
    this.px += this.vx * dt;
    this.py += this.vy * dt;
    this.pz += this.vz * dt;
    this.turn(dt);
    const { m, feet, mid } = this;
    let deep = 0;
    let touch = 0;
    for (let i = 0; i < feet.length; i += 3) {
      const a = feet[i]! - mid[0];
      const b = feet[i + 1]! - mid[1];
      const c = feet[i + 2]! - mid[2];
      const rz = m[2]! * a + m[6]! * b + m[10]! * c;
      const z = this.pz + rz;
      // over the highest meadow there is nothing to touch
      if (z > 12) continue;
      const rx = m[0]! * a + m[4]! * b + m[8]! * c;
      const ry = m[1]! * a + m[5]! * b + m[9]! * c;
      const floor = height(this.px + rx, this.py + ry);
      if (z >= floor) continue;
      deep = Math.max(deep, floor - z);
      touch++;
      const vz = this.vz + this.wx * ry - this.wy * rx;
      if (vz < 0) {
        if (vz < (this.model.kind.brittle ? -40 : -120) && this.chipped <= 0) {
          this.chipped = 0.3;
          hard(this, this.px + rx, this.py + ry, z, -vz);
        }
        const bounce = vz < -30 ? 1.28 : 1;
        const j = (-vz * bounce) / (1 + (rx * rx + ry * ry) / this.lazy);
        this.vz += j;
        this.wx += (ry * j) / this.lazy;
        this.wy -= (rx * j) / this.lazy;
        // and it drags along the ground there
        const vx = this.vx + this.wy * rz - this.wz * ry;
        const vy = this.vy + this.wz * rx - this.wx * rz;
        const v = Math.hypot(vx, vy);
        if (v > 0.01) {
          const f = Math.min(0.55 * j, v / (1 + (rx * rx + ry * ry + rz * rz) / this.lazy)) / v;
          const [fx, fy] = [-vx * f, -vy * f];
          this.vx += fx;
          this.vy += fy;
          this.wx += (-rz * fy) / this.lazy;
          this.wy += (rz * fx) / this.lazy;
          this.wz += (rx * fy - ry * fx) / this.lazy;
        }
      }
    }
    if (touch) {
      this.pz += deep * 0.35;
      const keep = Math.exp(-1.6 * dt);
      this.wx *= keep;
      this.wy *= keep;
      this.wz *= keep;
      const stir =
        sq(this.vx) +
        sq(this.vy) +
        sq(this.vz) +
        (sq(this.wx) + sq(this.wy) + sq(this.wz)) * sq(this.reach) * 0.3;
      this.still = stir < 90 ? this.still + dt : 0;
      if (this.still > 0.35) this.sleep();
    }
    this.put();
  }

  private sleep(): void {
    this.asleep = true;
    this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0;
  }

  /** Turn by how fast it spins, and keep its axes straight and as long as they were. */
  private turn(dt: number): void {
    const { m, wx, wy, wz } = this;
    const { scale } = this.model;
    for (let c = 0; c < 12; c += 4) {
      const x = m[c]!;
      const y = m[c + 1]!;
      const z = m[c + 2]!;
      m[c] = x + (wy * z - wz * y) * dt;
      m[c + 1] = y + (wz * x - wx * z) * dt;
      m[c + 2] = z + (wx * y - wy * x) * dt;
    }
    let l = scale / Math.sqrt(m[0]! * m[0]! + m[1]! * m[1]! + m[2]! * m[2]!);
    for (let i = 0; i < 3; i++) m[i]! *= l;
    const d = (m[0]! * m[4]! + m[1]! * m[5]! + m[2]! * m[6]!) / (scale * scale);
    for (let i = 0; i < 3; i++) m[4 + i]! -= d * m[i]!;
    l = scale / Math.sqrt(m[4]! * m[4]! + m[5]! * m[5]! + m[6]! * m[6]!);
    for (let i = 0; i < 3; i++) m[4 + i]! *= l;
    m[8] = (m[1]! * m[6]! - m[2]! * m[5]!) / scale;
    m[9] = (m[2]! * m[4]! - m[0]! * m[6]!) / scale;
    m[10] = (m[0]! * m[5]! - m[1]! * m[4]!) / scale;
  }

  private put(): void {
    const { m } = this;
    const [a, b, c] = this.mid;
    m[12] = this.px - (m[0]! * a + m[4]! * b + m[8]! * c);
    m[13] = this.py - (m[1]! * a + m[5]! * b + m[9]! * c);
    m[14] = this.pz - (m[2]! * a + m[6]! * b + m[10]! * c);
    this.moved();
  }

  override free(r: Renderer): void {
    super.free(r);
    if (this.mine) r.release(this.mine);
    if (!this.lone.length) return;
    for (const { cells } of this.lone) spent(cells);
    this.vol = NO_BLOCKS;
    this.under = undefined;
  }
}

export class Pieces {
  readonly all: Piece[] = [];
  private readonly small: Mat4 = identity();

  constructor(private readonly r: Renderer) {}

  /** A piece that came away from something, from the builders; `under`: what that was without its coat
   * of paint, if it had one. */
  fromBit(
    bit: Bit,
    whole: Mat4,
    scale = 1,
    of: Partial<Kind> = {},
    under: Volume | undefined = undefined,
  ): Piece {
    const { brittle = false, light = 0 } = of;
    const vol = new Volume(...bit.size, bit.cells);
    const h = this.r.upload(bit.mesh, PASS.picture | PASS.sun);
    sent(bit.mesh);
    const bare = under?.part(bit.at, bit.size);
    const model: Model = {
      name: 'piece',
      vol,
      under: bare,
      h,
      rough: null,
      count: bit.count,
      kind: { hold: 'loose', brittle, light },
      scale,
    };
    const lone = bare ? [vol, bare] : [vol];
    return this.add(new Piece(model, chain(whole, translation(...bit.at)), bit, h, lone));
  }

  /** A whole thing that comes loose as it is: what it was is gone from where it stood. `kind`: how
   * it behaves from now on, if not as before. */
  fromSolid(s: Solid, kind = s.model.kind): Piece {
    const mine = s.own && s.h !== s.model.h ? s.h : null;
    const { vol, under, h, left: count } = s;
    const model: Model = { ...s.model, vol, under, h, rough: null, count, kind };
    const lone = s.own ? [vol] : [];
    if (under && under !== s.model.under) lone.push(under);
    const p = new Piece(model, s.m, s.weight, mine, lone);
    [p.per, p.due, p.by] = [s.per, s.due, s.by];
    // the picture of it goes with the piece, and its blocks; what is left behind has nothing of its own
    if (s.rough && s.rough !== s.model.rough) this.r.release(s.rough);
    s.gone = true;
    s.own = false;
    s.vol = s.model.vol;
    s.under = s.model.under;
    s.h = s.model.h;
    s.rough = s.model.rough;
    return this.add(p);
  }

  private add(p: Piece): Piece {
    this.all.push(p);
    return p;
  }

  /** The oldest ones there is no room for any more. */
  get spare(): Piece[] {
    const n = this.all.length - MOST;
    return n > 0 ? this.all.slice(0, n) : [];
  }

  tidy(): void {
    let k = 0;
    for (const p of this.all) {
      if (p.gone) p.free(this.r);
      else this.all[k++] = p;
    }
    this.all.length = k;
  }

  clear(): void {
    for (const p of this.all) p.gone = true;
    this.tidy();
  }

  /** `eye`: where the picture is taken from, if that is from behind a vehicle. */
  draw(r: Renderer, eye: Vec3 | null = null): void {
    for (const p of this.all) {
      if (p.gone || p.unseen) continue;
      const small = eye
        ? (Math.hypot(p.px - eye[0], p.py - eye[1], p.pz - eye[2]) * LOOMS) / p.reach
        : 1;
      r.cut = p.reach > 24 && r.before(p.x, p.y, p.reach);
      if (small < 1) r.draw(p.h, this.shrunk(p, small));
      else p.draw(r);
    }
    r.cut = false;
  }

  /** The same one about its middle, so much smaller. */
  private shrunk({ m, px, py, pz }: Piece, k: number): Mat4 {
    const { small } = this;
    for (let i = 0; i < 12; i++) small[i] = m[i]! * k;
    small[12] = px + (m[12]! - px) * k;
    small[13] = py + (m[13]! - py) * k;
    small[14] = pz + (m[14]! - pz) * k;
    return small;
  }
}
