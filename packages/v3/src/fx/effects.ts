import { M } from '../engine/materials';
import type { Area, Renderer } from '../engine/renderer';
import { Cubes } from './cubes';

/** What floats down rather than falls. */
export const LEAFY: ReadonlySet<number> = new Set<number>([
  M.leaf,
  M.leafLight,
  M.leafDark,
  M.leafPale,
  M.blossom,
  M.pine,
  M.pineLight,
  M.pineDark,
  M.petalRed,
  M.petalWhite,
  M.petalYellow,
]);

/** A wave of pressed air that runs out over the ground: where from, how far, how hard. */
interface Wave {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly far: number;
  readonly much: number;
  readonly life: number;
  age: number;
}

interface Glow {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly much: number;
  readonly life: number;
  readonly m: number;
  age: number;
}

/** How far outside the picture small stuff still counts: it may fly into it. */
const ROOM = 110;

/** What water that is thrown up looks like, by a dice: white for the most part. */
const sprayed = (dice: number): number =>
  dice > 0.5 ? M.foam : dice > 0.14 ? M.water : M.waterDark;

/**
 * Everything that flies about for show: dust, smoke, sparks, flames, crumbs of what was hit. The
 * rules of the game never look at it.
 */
export class Effects {
  readonly cubes: Cubes;
  /** The glow in the air about what burns: where, how wide, how bright, how old, for how long. */
  private readonly glows: Glow[] = [];
  private readonly waves: Wave[] = [];
  /** How much is going up just now: each blast adds one, and that is forgotten within two seconds. */
  private busy = 0;
  /** How hard the picture shakes, falling off by itself. */
  shake = 0;
  /** Where the driver looks: shaking is felt less from further off. */
  eye = { x: 0, y: 0 };
  /** The stretch of ground the picture shows, once there is a picture. */
  shown: Area | null = null;

  constructor(floor: (x: number, y: number) => number) {
    this.cubes = new Cubes(4000, floor);
  }

  clear(): void {
    this.cubes.clear();
    this.glows.length = this.waves.length = 0;
    this.shake = this.busy = 0;
  }

  draw(r: Renderer): void {
    this.cubes.draw(r);
    for (const g of this.glows) {
      const t = 1 - g.age / g.life;
      r.halos.add(g.x, g.y, g.z, g.size * (0.75 + 0.25 * t), 0, 0, g.m, g.much * t * t);
    }
    for (const w of this.waves) {
      const t = w.age / w.life;
      // quick at first, and weaker the wider it gets
      const out = 1 - (1 - t) * (1 - t);
      r.pools.wave(w.x, w.y, w.z, w.far * (0.18 + 0.82 * out), w.far * 0.11, w.much * (1 - t));
    }
  }

  /** The air glows about a place for a moment. */
  glow(
    x: number,
    y: number,
    z: number,
    size: number,
    much: number,
    life: number,
    m = M.flame,
  ): void {
    this.glows.push({ x, y, z, size, much, age: 0, life, m });
  }

  private get n(): number {
    return this.cubes.roll() - 0.5;
  }

  private get p(): number {
    return this.cubes.roll();
  }

  step(dt: number): void {
    this.cubes.step(dt);
    this.shake *= Math.exp(-7 * dt);
    this.busy *= Math.exp(-1.6 * dt);
    const { glows } = this;
    let k = 0;
    for (const g of glows) if ((g.age += dt) < g.life) glows[k++] = g;
    glows.length = k;
    const { waves } = this;
    k = 0;
    for (const w of waves) if ((w.age += dt) < w.life) waves[k++] = w;
    waves.length = k;
  }

  jolt(x: number, y: number, much: number): void {
    const far = Math.hypot(x - this.eye.x, y - this.eye.y);
    this.shake = Math.min(14, this.shake + much * Math.max(0, 1 - far / 700));
  }

  /** Whether a place is near enough to the picture for its small stuff to matter. */
  seen(x: number, y: number): boolean {
    const { shown: a, eye } = this;
    if (!a) return Math.abs(x - eye.x) < 560 && Math.abs(y - eye.y) < 420;
    return x > a.x0 - ROOM && x < a.x1 + ROOM && y > a.y0 - ROOM && y < a.y1 + ROOM;
  }

  /** One block of something, knocked loose; `big`: a side of it, if that is more than usual. */
  chip(x: number, y: number, z: number, m: number, vx = 0, vy = 0, hard = 1, big = 1): void {
    const size = big > 1 ? big * (0.65 + this.p * 0.35) : 1.4 + this.p * 1.7;
    const leaf = LEAFY.has(m);
    this.cubes.add({
      x,
      y,
      z,
      vx: vx + this.n * 110 * hard,
      vy: vy + this.n * 110 * hard,
      vz: 30 + this.p * 110 * hard,
      size,
      // a leaf is carried on the air for a while, and rocks as it comes down
      life: leaf ? 1.1 + this.p * 1.5 : 0.7 + this.p * 1.1,
      m,
      fall: leaf ? 110 : 300,
      drag: leaf ? 1.7 : 0,
    });
  }

  /** Tyre smoke: it rolls out from under the wheel thick and white, and hangs over the road. */
  skid(x: number, y: number, z: number, vx: number, vy: number): void {
    for (let i = 0; i < 2; i++)
      this.cubes.add({
        x: x + this.n * 6,
        y: y + this.n * 6,
        z: z + 1.5 + this.p * 3,
        vx: vx * 0.34 + this.n * 62,
        vy: vy * 0.34 + this.n * 62,
        vz: 14 + this.p * 34,
        size: 1.8 + this.p * 3.2,
        life: 0.25 + this.p * 0.5,
        m: M.puff,
        fall: 8,
        drag: 2.6,
        from: 0.5,
      });
    this.cubes.add({
      x: x + this.n * 7,
      y: y + this.n * 7,
      z: z + 3 + this.p * 3,
      vx: vx * 0.26 + this.n * 40,
      vy: vy * 0.26 + this.n * 40,
      vz: 10 + this.p * 22,
      size: 9 + this.p * 11,
      life: 0.7 + this.p * 0.9,
      m: M.puff,
      fall: -12,
      drag: 2.2,
      from: 0.3,
      soft: 0.52,
    });
  }

  /** What wheels stir up off the road at speed: it hangs low behind them, thin and light. */
  stirs(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x: x + this.n * 6,
      y: y + this.n * 6,
      z: z + 2 + this.p * 2,
      vx: vx * 0.42 + this.n * 34,
      vy: vy * 0.42 + this.n * 34,
      vz: 5 + this.p * 14,
      size: 5 + this.p * 7,
      life: 0.4 + this.p * 0.5,
      m: M.puff,
      fall: -6,
      drag: 2.6,
      from: 0.25,
      soft: 0.34,
    });
  }

  /** Dust off the ground, in its colour. */
  dust(x: number, y: number, z: number, m: number, size = 5, thick = 0.4): void {
    this.cubes.add({
      x,
      y,
      z: z + 2,
      vx: this.n * 40,
      vy: this.n * 40,
      vz: 10 + this.p * 24,
      size: size * (0.7 + this.p * 0.8),
      life: 0.45 + this.p * 0.6,
      m,
      fall: -5,
      drag: 2.2,
      from: 0.35,
      soft: thick,
    });
  }

  /** What a cushion of air blows out from under itself, low over the ground: haze in the colour of
   * what lies there, and some of that itself. */
  wash(x: number, y: number, z: number, m: number, vx: number, vy: number, loose: boolean): void {
    const soft = this.p < 0.6;
    this.cubes.add({
      x,
      y,
      z: z + 1 + this.p * 3,
      vx: vx + this.n * 44,
      vy: vy + this.n * 44,
      vz: 8 + this.p * 22,
      size: soft ? 5 + this.p * 7 : 1.8 + this.p * 3,
      life: soft ? 0.4 + this.p * 0.5 : 0.25 + this.p * 0.4,
      m: loose || this.p > 0.3 ? m : M.puffDark,
      fall: soft ? -6 : 40,
      drag: 2.8,
      from: 0.4,
      ...(soft ? { soft: 0.45 } : {}),
    });
  }

  /** A ring of dust where something heavy came down. */
  thump(x: number, y: number, z: number, much: number): void {
    const n = Math.round(8 + much * 0.08);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.n;
      const v = 40 + much * 0.35;
      this.cubes.add({
        x: x + Math.cos(a) * 14,
        y: y + Math.sin(a) * 14,
        z: z + 2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 8 + this.p * 20,
        size: 3.5 + this.p * 6,
        life: 0.5 + this.p * 0.5,
        m: M.puffDark,
        fall: -4,
        drag: 3,
        from: 0.4,
        soft: 0.5,
      });
    }
  }

  /** The cloud where something as big as a house came down: pale dust that rolls outwards low over the
   * ground and hangs there for a while, and in it small bits of what it was made of. One sees by the
   * bits what that was: with the dust in its colours too it all was one heap of coloured glass. */
  cloud(x: number, y: number, z: number, m: number, wide: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = this.p * Math.PI * 2;
      const far = Math.sqrt(this.p) * wide;
      const v = 30 + this.p * 90;
      const soft = i % 3 > 0;
      this.cubes.add({
        x: x + Math.cos(a) * far,
        y: y + Math.sin(a) * far,
        z: z + 3 + this.p * 14,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 14 + this.p * 46,
        size: soft ? 16 + this.p * 26 : 5 + this.p * 10,
        life: 0.9 + this.p * 1.7,
        m: !soft ? m : this.p > 0.45 ? M.puff : M.puffDark,
        fall: soft ? -4 : 60,
        drag: 2.1,
        from: 0.3,
        ...(soft ? { soft: 0.5 } : {}),
      });
    }
  }

  /** A piece of a pane that burst: it glints as it flies. */
  shard(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: vx + this.n * 110,
      vy: vy + this.n * 110,
      vz: 20 + this.p * 150,
      size: 1.6 + this.p * 2.4,
      life: 0.7 + this.p * 1,
      m: this.p > 0.3 ? M.shard : M.white,
      fall: 300,
    });
  }

  /** Water that comes up out of a pipe, `much` (0 to 1) of it, and splashes about. */
  water(x: number, y: number, z: number, much: number): void {
    for (let i = 0; i < 2; i++)
      this.cubes.add({
        x: x + this.n * 5,
        y: y + this.n * 5,
        z: z + 3,
        vx: this.n * 44,
        vy: this.n * 44,
        vz: (120 + this.p * 90) * (0.4 + 0.6 * much),
        size: 2.2 + this.p * 3.4,
        life: 0.9 + this.p * 0.5,
        m: this.p > 0.4 ? M.water : M.white,
        fall: 260,
      });
  }

  /** A front wheel goes through water and throws a wing of it up, out to its own side `ox`, `oy`:
   * the faster (`much`, 0 to 1), the wider and the higher. */
  wing(
    x: number,
    y: number,
    z: number,
    ox: number,
    oy: number,
    vx: number,
    vy: number,
    much: number,
  ): void {
    for (let n = 0.5 + much * 4.6; n > this.p; n--) {
      const out = this.p;
      const go = 24 + (70 + 150 * out) * much;
      const back = 0.5 - 0.32 * out;
      this.cubes.add({
        x: x + ox * 4 + this.n * 5,
        y: y + oy * 4 + this.n * 5,
        z: z + 1,
        vx: vx * back + ox * go + this.n * 26,
        vy: vy * back + oy * go + this.n * 26,
        vz: 22 + (56 + 92 * (1 - out * 0.6)) * much + this.p * 26,
        size: 1.3 + this.p * (1.3 + 1.5 * much),
        life: 0.3 + this.p * 0.36,
        m: sprayed(this.p),
        fall: 330,
        from: 0.7,
      });
    }
    if (this.p > 0.1 + much * 0.3) return;
    this.cubes.add({
      x: x + ox * 9,
      y: y + oy * 9,
      z: z + 5,
      vx: vx * 0.34 + ox * (30 + 90 * much) + this.n * 30,
      vy: vy * 0.34 + oy * (30 + 90 * much) + this.n * 30,
      vz: 18 + 46 * much,
      size: 7 + this.p * 9,
      life: 0.35 + this.p * 0.4,
      m: M.foam,
      fall: 60,
      drag: 1.8,
      from: 0.4,
      soft: 0.42,
    });
  }

  /** What a wheel at the back throws up behind it. */
  tail(x: number, y: number, z: number, vx: number, vy: number, much: number): void {
    for (let n = 0.2 + much * 1.5; n > this.p; n--)
      this.cubes.add({
        x: x + this.n * 5,
        y: y + this.n * 5,
        z: z + 1,
        vx: vx * (0.12 + this.p * 0.5) + this.n * 50,
        vy: vy * (0.12 + this.p * 0.5) + this.n * 50,
        vz: 26 + this.p * 130 * much,
        size: 1.4 + this.p * 2.6,
        life: 0.3 + this.p * 0.45,
        m: sprayed(this.p),
        fall: 320,
        from: 0.7,
      });
  }

  /** Foam that a wheel leaves on the water: it lies there for a while and drifts apart; `long`:
   * how much longer than that. */
  foam(
    x: number,
    y: number,
    z: number,
    ox: number,
    oy: number,
    vx: number,
    vy: number,
    long = 1,
  ): void {
    const go = 6 + this.p * 22;
    this.cubes.add({
      x: x + this.n * 7,
      y: y + this.n * 7,
      z: z - 0.4,
      vx: vx * 0.05 + ox * go + this.n * 10,
      vy: vy * 0.05 + oy * go + this.n * 10,
      vz: 0,
      size: 1.8 + this.p * 2.2,
      life: (0.7 + this.p * 1.1) * long,
      m: M.foam,
      drag: 1.6,
      from: 0.8,
    });
  }

  /** One comes into the water with a splash: it parts before it, and closes again behind. */
  plunge(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    much: number,
    wide: number,
  ): void {
    const v = Math.hypot(vx, vy) || 1;
    const [dx, dy] = [vx / v, vy / v];
    const n = Math.round(26 + 64 * much);
    for (let i = 0; i < n; i++) {
      // a fan of it, from one side round before the nose to the other
      const a = (this.p - 0.5) * 2.9;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [ux, uy] = [dx * c - dy * s, dy * c + dx * s];
      const go = (60 + this.p * 130) * (0.35 + 0.65 * much);
      this.cubes.add({
        x: x + dx * 16 + ux * wide,
        y: y + dy * 16 + uy * wide,
        z: z + 1,
        vx: vx * 0.42 + ux * go,
        vy: vy * 0.42 + uy * go,
        vz: 40 + (40 + this.p * 150) * much,
        size: 1.7 + this.p * 3.6,
        life: 0.4 + this.p * 0.5,
        m: sprayed(this.p),
        fall: 330,
        from: 0.7,
      });
    }
    for (let i = 0; i < 4 + 7 * much; i++)
      this.cubes.add({
        x: x + dx * 14 + this.n * wide * 2,
        y: y + dy * 14 + this.n * wide * 2,
        z: z + 6,
        vx: vx * 0.3 + this.n * 110,
        vy: vy * 0.3 + this.n * 110,
        vz: 24 + this.p * 50,
        size: 9 + this.p * 11,
        life: 0.45 + this.p * 0.5,
        m: M.foam,
        fall: 40,
        drag: 2,
        from: 0.35,
        soft: 0.45,
      });
  }

  /** A blast, or something heavy, in water: a column of it goes up, and a crown all round. */
  spout(x: number, y: number, z: number, r: number): void {
    const k = r / 17;
    const big = Math.sqrt(k);
    for (let i = 0; i < 150 * k; i++) {
      // the nearer the middle, the higher
      const far = this.p;
      const a = this.p * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const go = (16 + 46 * far) * big;
      this.cubes.add({
        x: x + c * r * 0.5 * far,
        y: y + s * r * 0.5 * far,
        z: z + this.p * 6,
        vx: c * go,
        vy: s * go,
        vz: (120 + (1 - far) * 250 * (0.5 + this.p * 0.5)) * big,
        size: (2 + (1 - far) * 3.4 + this.p * 2.4) * big,
        life: 0.8 + this.p * 0.7,
        m: sprayed(this.p),
        fall: 330,
        from: 0.6,
      });
    }
    for (let i = 0; i < 84 * k; i++) {
      const a = this.p * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const go = (90 + this.p * 110) * big;
      this.cubes.add({
        x: x + c * r * 0.8,
        y: y + s * r * 0.8,
        z,
        vx: c * go,
        vy: s * go,
        vz: (70 + this.p * 110) * big,
        size: 1.6 + this.p * 3.2,
        life: 0.5 + this.p * 0.6,
        m: sprayed(this.p),
        fall: 330,
      });
    }
    // the mist that hangs over it, and the foam that is left
    for (let i = 0; i < 20 * k; i++) {
      const a = this.p * Math.PI * 2;
      const far = r * this.p;
      this.cubes.add({
        x: x + Math.cos(a) * far,
        y: y + Math.sin(a) * far,
        z: z + 8 + this.p * 34 * big,
        vx: Math.cos(a) * 34,
        vy: Math.sin(a) * 34,
        vz: 40 + this.p * 60,
        size: (10 + this.p * 12) * big,
        life: 0.8 + this.p * 0.9,
        m: M.foam,
        fall: 26,
        drag: 1.4,
        from: 0.3,
        soft: 0.4,
      });
    }
    for (let i = 0; i < 70 * k; i++) {
      const a = this.p * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const far = r * (0.3 + this.p * 1.5);
      this.foam(x + c * far, y + s * far, z, c, s, c * 200, s * 200, 1.8);
    }
  }

  /** A shot goes into the water, or a stone. */
  plop(x: number, y: number, z: number): void {
    for (let i = 0; i < 7; i++)
      this.cubes.add({
        x: x + this.n * 3,
        y: y + this.n * 3,
        z,
        vx: this.n * 60,
        vy: this.n * 60,
        vz: 60 + this.p * 90,
        size: 1.4 + this.p * 1.8,
        life: 0.3 + this.p * 0.3,
        m: sprayed(this.p),
        fall: 330,
      });
  }

  /** Water that runs off somebody. */
  drop(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: vx * 0.8 + this.n * 16,
      vy: vy * 0.8 + this.n * 16,
      vz: 0,
      size: 1.2 + this.p * 1.1,
      life: 0.4 + this.p * 0.2,
      m: this.p > 0.4 ? M.water : M.foam,
      fall: 300,
    });
  }

  /** Fire that is put out: a cloud of white. */
  steam(x: number, y: number, z: number, vx: number, vy: number): void {
    for (let i = 0; i < 16; i++)
      this.cubes.add({
        x: x + this.n * 34,
        y: y + this.n * 34,
        z: z + this.n * 8,
        vx: vx * 0.6 + this.n * 50,
        vy: vy * 0.6 + this.n * 50,
        vz: 30 + this.p * 60,
        size: 8 + this.p * 12,
        life: 0.6 + this.p * 0.8,
        m: M.foam,
        fall: -20,
        drag: 1.6,
        from: 0.3,
        soft: 0.55,
      });
  }

  /** The fire out of a gun's mouth, there and gone: a star with one long point, along `dx`, `dy`. */
  flash(x: number, y: number, z: number, dx: number, dy: number, vx: number, vy: number): void {
    const put = (on: number, off: number, up: number, size: number, m: number): void =>
      this.cubes.add({
        x: x + dx * on - dy * off,
        y: y + dy * on + dx * off,
        z: z + up,
        vx,
        vy,
        vz: 0,
        size: size * (0.85 + this.p * 0.4),
        life: 0.05,
        m,
      });
    put(1, 0, 0, 6.4, M.fireHot);
    for (let i = 1; i < 4; i++)
      put(1 + i * 3.6, this.n, this.n, 5.4 - i * 1.1, i < 2 ? M.fireHot : M.fireGold);
    const wide = 3.6 + this.p * 2;
    put(2.5, wide, 0, 3, M.fireGold);
    put(2.5, -wide, 0, 3, M.fireGold);
    put(2.5, 0, wide, 2.6, M.fireGold);
    this.glow(x + dx * 5, y + dy * 5, z, 22, 0.6, 0.06, M.fireGold);
  }

  /** The empty case of a round, thrown out of the side of a gun. */
  shell(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: vx + this.n * 24,
      vy: vy + this.n * 24,
      vz: 50 + this.p * 50,
      size: 1.5 + this.p * 0.5,
      life: 0.6 + this.p * 0.5,
      m: M.brass,
      fall: 300,
    });
  }

  sparks(x: number, y: number, z: number, n: number, vx = 0, vy = 0): void {
    for (let i = 0; i < n; i++)
      this.cubes.add({
        x,
        y,
        z,
        vx: vx + this.n * 200,
        vy: vy + this.n * 200,
        vz: 30 + this.p * 130,
        size: 1 + this.p * 0.9,
        life: 0.2 + this.p * 0.35,
        m: this.p > 0.4 ? M.fireHot : M.ember,
        fall: 300,
      });
  }

  /** Flames out of a pipe that points along `dx`, `dy`: white at its mouth, then gold, then red. */
  jet(x: number, y: number, z: number, dx: number, dy: number, vx: number, vy: number): void {
    for (let i = 0; i < 2; i++) {
      const go = 60 + this.p * 200;
      this.cubes.add({
        x,
        y,
        z,
        vx: vx + dx * go + this.n * 30,
        vy: vy + dy * go + this.n * 30,
        vz: 4 + this.n * 24,
        size: 3.2 + this.p * 4.6,
        life: 0.1 + this.p * 0.16,
        m: M.fireHot,
        from: 0.7,
        burnt: this.p * 0.35,
      });
    }
  }

  /** One shoots off: a ring of fire flies out from behind it and is left there, and dust with it. */
  kick(x: number, y: number, z: number, dx: number, dy: number, vx: number, vy: number): void {
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const out = 105 + this.p * 25;
      const side = Math.cos(a) * out;
      this.cubes.add({
        x,
        y,
        z: z + 5,
        vx: vx * 0.5 + dx * 40 - dy * side,
        vy: vy * 0.5 + dy * 40 + dx * side,
        vz: Math.sin(a) * out * 0.8 + 24,
        size: 3.2 + this.p * 3,
        life: 0.2 + this.p * 0.18,
        m: M.fireHot,
        drag: 2.2,
        burnt: this.p * 0.4,
      });
      if (i % 4) continue;
      this.cubes.add({
        x: x + this.n * 14,
        y: y + this.n * 14,
        z: z + 1,
        vx: vx * 0.3 + dx * 70 + this.n * 110,
        vy: vy * 0.3 + dy * 70 + this.n * 110,
        vz: 10 + this.p * 26,
        size: 10 + this.p * 10,
        life: 0.5 + this.p * 0.5,
        m: M.puff,
        fall: -8,
        drag: 2.4,
        from: 0.3,
        soft: 0.5,
      });
    }
    this.glow(x, y, z + 5, 58, 0.7, 0.16, M.fireGold);
  }

  /** The air streams by whoever goes fast along `dx`, `dy`: a short line of it. */
  wind(x: number, y: number, z: number, dx: number, dy: number, speed: number): void {
    const n = 10 + Math.floor(this.p * 8);
    const go = speed * (0.3 + this.p * 0.25);
    for (let i = 0; i < n; i++)
      this.cubes.add({
        x: x + dx * i * 3.1,
        y: y + dy * i * 3.1,
        z,
        vx: -dx * go,
        vy: -dy * go,
        vz: 0,
        size: 3.3 - (i / n) * 2.2,
        life: 0.3 - (i / n) * 0.12,
        m: M.white,
        soft: 0.62,
      });
  }

  /** Fire from under a tyre that has slid for a while: bold, it says that there is something in it. */
  grind(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x: x + this.n * 5,
      y: y + this.n * 5,
      z: z + 1.5,
      vx: vx * 0.35 + this.n * 120,
      vy: vy * 0.35 + this.n * 120,
      vz: 30 + this.p * 90,
      size: 2 + this.p * 2.6,
      life: 0.16 + this.p * 0.3,
      m: M.fire,
      fall: 300,
      burnt: this.p * 0.45,
    });
  }

  /** Air torn along by one that flies past at full boost, or that hangs in the wake of another. */
  rush(x: number, y: number, z: number, vx: number, vy: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: vx * 0.55 + this.n * 14,
      vy: vy * 0.55 + this.n * 14,
      vz: 4 + this.p * 8,
      size: 1.4 + this.p * 1.6,
      life: 0.18 + this.p * 0.2,
      m: M.puff,
      drag: 1.4,
    });
  }

  /** What a rocket leaves behind it. */
  trail(x: number, y: number, z: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: this.n * 16,
      vy: this.n * 16,
      vz: 6 + this.p * 10,
      size: 6 + this.p * 6,
      life: 0.5 + this.p * 0.5,
      m: M.puff,
      fall: -10,
      drag: 1.5,
      from: 0.35,
      soft: 0.34,
    });
    this.cubes.add({
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 4.5,
      life: 0.07,
      m: M.fire,
    });
  }

  /** A block that comes flying from somewhere about and is there in `life` seconds. */
  gather(x: number, y: number, z: number, m: number, life: number, vx: number, vy: number): void {
    const [ox, oy, oz] = [this.n * 90, this.n * 90, 14 + this.p * 50];
    this.cubes.add({
      x: x + ox,
      y: y + oy,
      z: z + oz,
      vx: vx - ox / life,
      vy: vy - oy / life,
      vz: -oz / life,
      size: 1.8 + this.p * 1.6,
      life: life * 1.05,
      m,
    });
  }

  /** A crate that was driven through: its boards fly on with whoever took it. */
  open(x: number, y: number, z: number, looks: readonly number[], vx: number, vy: number): void {
    for (let i = 0; i < 46; i++) {
      const a = this.p * Math.PI * 2;
      const v = 30 + this.p * 90;
      this.cubes.add({
        x: x + this.n * 16,
        y: y + this.n * 16,
        z: z + this.n * 16,
        vx: vx * 0.75 + Math.cos(a) * v,
        vy: vy * 0.75 + Math.sin(a) * v,
        vz: 50 + this.p * 120,
        size: 2 + this.p * 3.4,
        life: 0.5 + this.p * 0.7,
        m: looks[i % looks.length]!,
        fall: 300,
      });
    }
  }

  /** Coloured paper over the finish. */
  confetti(x: number, y: number, z: number, n: number): void {
    const looks = [M.kerbRed, M.petalYellow, M.blue, M.green, M.white, M.pink, M.orange];
    for (let i = 0; i < n; i++) {
      const a = this.p * Math.PI * 2;
      const v = this.p * 120;
      this.cubes.add({
        x: x + this.n * 14,
        y: y + this.n * 14,
        z,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 110 + this.p * 150,
        size: 2 + this.p * 2.2,
        life: 1.8 + this.p * 2,
        m: looks[i % looks.length]!,
        fall: 95,
        drag: 1.1,
      });
    }
  }

  /** Fire out of a hose, thrown `vx`, `vy` far: white hot at its mouth, in great blocks further on. */
  flame(x: number, y: number, z: number, vx: number, vy: number): void {
    for (let i = 0; i < 3; i++) {
      const far = this.p;
      this.cubes.add({
        x: x + this.n * 3,
        y: y + this.n * 3,
        z: z + this.n * 3,
        vx: vx * (0.8 + far * 0.35) + this.n * 90,
        vy: vy * (0.8 + far * 0.35) + this.n * 90,
        vz: -8 + this.p * 34,
        size: 7 + this.p * 10,
        life: 0.26 + this.p * 0.26,
        m: M.fire,
        fall: -60,
        drag: 1.5,
        from: 0.2,
        burnt: this.p * 0.34,
      });
    }
    if (this.p < 0.4)
      this.cubes.add({
        x: x + vx * 0.24,
        y: y + vy * 0.24,
        z: z + 12,
        vx: vx * 0.32 + this.n * 60,
        vy: vy * 0.32 + this.n * 60,
        vz: 50 + this.p * 40,
        size: 14 + this.p * 14,
        life: 0.6 + this.p * 0.7,
        m: M.smoke,
        fall: -14,
        drag: 1.6,
        from: 0.25,
        soft: 0.4,
      });
  }

  /** Flames that lick up from a place on something that burns, and now and then its smoke. */
  burn(x: number, y: number, z: number, vx = 0, vy = 0, big = 1): void {
    this.cubes.add({
      x: x + this.n * 5,
      y: y + this.n * 5,
      z,
      vx: vx + this.n * 26,
      vy: vy + this.n * 26,
      vz: 34 + this.p * 46,
      size: (4 + this.p * 6) * big,
      life: 0.28 + this.p * 0.34,
      m: M.fire,
      from: 0.5,
      burnt: 0.1 + this.p * 0.4,
    });
    if (this.p > 0.22) return;
    this.cubes.add({
      x,
      y,
      z: z + 8,
      vx: vx * 0.4 + this.n * 20,
      vy: vy * 0.4 + this.n * 20,
      vz: 46 + this.p * 40,
      size: (9 + this.p * 11) * big,
      life: 0.8 + this.p * 0.9,
      m: this.p > 0.4 ? M.smoke : M.char,
      fall: -10,
      drag: 1,
      from: 0.3,
      soft: 0.42,
    });
  }

  /** A leaf that burns, up on the hot air and away. */
  ember(x: number, y: number, z: number, big = 1): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: this.n * 60,
      vy: this.n * 60,
      vz: 40 + this.p * 70,
      size: big * (0.7 + this.p * 0.6),
      life: 0.8 + this.p * 1.1,
      m: M.fire,
      fall: 10,
      drag: 1.1,
      burnt: 0.25 + this.p * 0.4,
    });
  }

  /** Dust off the ground under something that spins right over it. */
  whirl(x: number, y: number, z: number, m: number): void {
    const a = this.p * Math.PI * 2;
    this.cubes.add({
      x: x + Math.cos(a) * 12,
      y: y + Math.sin(a) * 12,
      z: z + 1,
      vx: Math.cos(a) * 60 - Math.sin(a) * 110,
      vy: Math.sin(a) * 60 + Math.cos(a) * 110,
      vz: 8 + this.p * 18,
      size: 3 + this.p * 4,
      life: 0.3 + this.p * 0.3,
      m,
      fall: -4,
      drag: 2.6,
      from: 0.4,
      soft: 0.42,
    });
  }

  /** A red light on its way up, and what it leaves behind it. */
  flare(x: number, y: number, z: number): void {
    this.cubes.add({
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 9,
      life: 0.06,
      m: M.signalRed,
      glow: 0.6,
    });
    this.cubes.add({
      x: x + this.n * 3,
      y: y + this.n * 3,
      z: z - 4,
      vx: this.n * 20,
      vy: this.n * 20,
      vz: -10,
      size: 6 + this.p * 6,
      life: 0.8 + this.p * 0.7,
      m: this.p > 0.4 ? M.pink : M.puff,
      drag: 1.2,
      from: 0.4,
      soft: 0.5,
    });
  }

  /** Smoke and small flames off something that burns. */
  smoulder(x: number, y: number, z: number, vx = 0, vy = 0, fire = 0.4): void {
    if (this.p < fire)
      this.cubes.add({
        x: x + this.n * 8,
        y: y + this.n * 8,
        z,
        vx,
        vy,
        vz: 26 + this.p * 26,
        size: 3 + this.p * 4,
        life: 0.25 + this.p * 0.25,
        m: M.fire,
        burnt: 0.1 + this.p * 0.4,
      });
    this.cubes.add({
      x: x + this.n * 8,
      y: y + this.n * 8,
      z: z + 4,
      vx: vx * 0.4 + this.n * 14,
      vy: vy * 0.4 + this.n * 14,
      vz: 34 + this.p * 26,
      size: 8 + this.p * 8,
      life: 0.7 + this.p * 0.8,
      m: M.smoke,
      fall: -10,
      drag: 1,
      from: 0.3,
      soft: 0.4,
    });
  }

  /**
   * A blast: a flash, a ball of fire that pops up in lumps and stands there for a moment, burning
   * bits that fly off in long arcs with a trail behind them, a column of smoke, and a wave that runs
   * out over the ground. All that is in the ball cools at one pace, white in the middle and red at
   * its rim: thrown together by a dice it was a heap of confetti.
   */
  blast(x: number, y: number, z: number, r: number, earth: number): void {
    this.jolt(x, y, 2 + r * 0.32);
    if (!this.seen(x, y)) return;
    const k = r / 17;
    const big = Math.sqrt(k);
    // where a lot goes up at once each has its ball of fire, but less that flies about
    const calm = 1 / (1 + this.busy * 1.4);
    this.busy++;
    // water swallows most of the fire and the smoke
    const wet = earth === M.foam;
    // what is in the air already is blown out of the way
    this.cubes.push(x, y, z, r * 6.5, 210 * k);
    this.glow(x, y, z + r * 0.8, r * 6.5, 1, 0.17, M.white);
    this.glow(x, y, z + r * 0.8, r * 5.2, 0.8, 0.62);
    this.waves.push({ x, y, z, far: r * 6.4, much: 0.3 + 0.6 * calm, life: 0.42, age: 0 });
    this.ball(x, y, z, r * 2, wet ? 0.5 : 1);
    this.column(x, y, z, r * 2, wet, 0.35 + 0.65 * calm);
    // bits of it that shoot off burning
    const bits = Math.round((3 + 3 * k) * calm * calm);
    for (let i = 0; i < bits; i++) {
      const a = ((i + this.p * 0.8) / bits) * Math.PI * 2;
      const v = (95 + this.p * 110) * big;
      this.cubes.add({
        x,
        y,
        z: z + r * 0.5,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: (120 + this.p * 110) * big,
        size: (3 + this.p * 2.4) * big,
        life: 0.95 + this.p * 0.5,
        m: M.fire,
        fall: 300,
        burnt: 0.1,
        trail: 4.2 * big,
      });
    }
    // sparks, gone at once
    for (let i = 0; i < 26 * calm; i++) {
      const a = this.p * Math.PI * 2;
      const up = 0.1 + this.p * 0.8;
      const v = (240 + this.p * 200) * big;
      this.cubes.add({
        x,
        y,
        z: z + r * 0.4,
        vx: Math.cos(a) * v * (1 - up * 0.5),
        vy: Math.sin(a) * v * (1 - up * 0.5),
        vz: v * up,
        size: 1.4 + this.p * 1.6,
        life: 0.22 + this.p * 0.25,
        m: M.fireGold,
        drag: 1.6,
        glow: 0.6,
      });
    }
    // the ground it stood on
    for (let i = 0; i < 24 * k * calm; i++) {
      const a = this.p * Math.PI * 2;
      const v = (50 + this.p * 130) * big;
      this.cubes.add({
        x: x + Math.cos(a) * r * 0.5,
        y: y + Math.sin(a) * r * 0.5,
        z: z + 3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: (110 + this.p * 130) * big,
        size: 1.8 + this.p * 3.4,
        life: 1.1 + this.p * 1.2,
        m: this.p > 0.3 ? earth : M.char,
        fall: 300,
      });
    }
    this.thump(x, y, z, 160 * k);
    // dust that is swept along by the wave
    const n = Math.round(48 * big * calm);
    for (let i = 0; i < n; i++) {
      const a = ((i + this.p) / n) * Math.PI * 2;
      const v = (620 + this.p * 160) * big;
      this.cubes.add({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        z: z + 1.5 + this.p * 3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 8 + this.p * 14,
        size: 3 + this.p * this.p * 6,
        life: 0.4 + this.p * 0.35,
        m: M.puff,
        drag: 7,
        from: 0.45,
      });
    }
  }

  /** The ball of fire of a blast, out to `r`: lumps all over it, each of them a heap of blocks. */
  private ball(x: number, y: number, z: number, r: number, much: number): void {
    const lumps = 13;
    const each = Math.round((6 + r * 0.14) * much);
    const round = this.p * 6.3;
    /** How soon it is as big as it gets. */
    const pops = 9;
    for (let i = 0; i < lumps; i++) {
      // the first right on top, the others round about it lower and lower
      const up = 1 - (i / lumps) * 0.96;
      const a = round + i * 2.39996;
      const flat = Math.sqrt(1 - up * up);
      const [lx, ly, lz] = [Math.cos(a) * flat * 0.6, Math.sin(a) * flat * 0.6, up * 0.62];
      // some of them are hotter than others, or one would not tell one from the next
      const cool = (((i * 5) % lumps) / lumps) * 0.24;
      for (let j = 0; j < each; j++) {
        const b = this.p * Math.PI * 2;
        const h = this.n * 2;
        const w = Math.sqrt(1 - h * h) * (0.25 + this.p * 0.2);
        const [ox, oy, oz] = [
          lx + Math.cos(b) * w,
          ly + Math.sin(b) * w,
          Math.max(lz + h * 0.42, 0),
        ];
        // how far out in it: white hot in the middle, red at its rim
        const far = Math.min(1, Math.hypot(ox, oy, oz * 0.85));
        this.cubes.add({
          x: x + ox * r * 0.2,
          y: y + oy * r * 0.2,
          z: z + 3 + oz * r * 0.2,
          vx: ox * r * 0.8 * pops,
          vy: oy * r * 0.8 * pops,
          vz: oz * r * 0.8 * pops,
          size: r * (0.33 - far * 0.13 + this.p * 0.07),
          life: 0.56 + (1 - far) * 0.16 + this.p * 0.1,
          m: M.fire,
          fall: -190,
          drag: pops,
          from: 0.55,
          burnt: far * far * 0.24 + cool + this.p * 0.04,
        });
      }
    }
  }

  /** The smoke of a blast: it boils up out of the ball as that goes out, black at first, and rises. */
  private column(x: number, y: number, z: number, r: number, wet: boolean, much: number): void {
    const n = Math.round((wet ? 0.6 : 1.7) * r * much);
    for (let i = 0; i < n; i++) {
      const late = i / n;
      const a = i * 2.39996 + this.p;
      const out = Math.sqrt(this.p);
      const wide = r * (0.66 - 0.3 * late) * out;
      // every third is a heap of small ones that one sees through, to hold them together
      const soft = i % 3 === 0;
      this.cubes.add({
        x: x + Math.cos(a) * wide,
        y: y + Math.sin(a) * wide,
        z: z + r * (0.95 - 0.55 * out + 0.2 * this.p),
        vx: Math.cos(a) * out * 34,
        vy: Math.sin(a) * out * 34,
        vz: 62 + (1 - out) * 46 + late * 34,
        size: r * (soft ? 0.5 + this.p * 0.25 : 0.12 + this.p * 0.13),
        life: 1 + this.p * 0.9,
        m: wet ? M.foam : late < 0.4 && !soft ? M.char : late < 0.8 ? M.smoke : M.puffDark,
        fall: -12,
        drag: 1.4,
        from: 0.3,
        wait: 0.2 + late * 0.4,
        ...(soft ? { soft: 0.5 } : {}),
      });
    }
  }
}
