import { M } from '../engine/materials';
import type { Area, Renderer } from '../engine/renderer';
import { goesUp } from './bright';
import { Cubes, type Loose } from './cubes';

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

/** What dust off that looks like: of a lawn only the dry bits fly, or a green cloud would be a bush. */
export const LAWN: ReadonlySet<number> = new Set<number>([M.grass, M.grassLight, M.grassDark]);
const dusty = (m: number): number => (LAWN.has(m) ? M.chaff : m);

/** Dust as it is where nothing else is said. */
export const PALE = [M.puff, M.puffDark] as const;

/** What the fire is of that drives somebody on: as it comes out, a little further on, and at its end. */
export type Flame = readonly [hot: number, bright: number, deep: number];
/** How fast each of the three flies, how big it is, how long it is there and how much light it has. */
const JET = {
  fast: [120, 230, 330],
  size: [7, 7.5, 6],
  life: [0.09, 0.16, 0.26],
  glow: [1, 0.7, 0.5],
} as const;

/** A wave of pressed air that runs out over the ground: where from, how far, how hard. */
interface Wave {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly far: number;
  readonly much: number;
  readonly life: number;
  /** Seen on the ground only: the air above it does not bend. */
  readonly still?: boolean;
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

/** How many loose cubes there may be at once, beside the puffs. */
const MOST = 12000;

/** How far outside the picture small stuff still counts: it may fly into it. */
const ROOM = 110;

/** In an arena one sees past what flies about: of the crumbs only so many are there at all, big and few, as from
 * where one sits a cloud of small ones is grit; and all are gone after so many seconds, up to `more` later. What
 * one smashes is seen to go to pieces anyway (game/bursts.ts, splits.ts). Leaves are in the air for a little
 * longer, and there are fewer: a tree is all leaves, and one saw a cloud of them and no longer oneself. */
const CRUMBS = { some: 0.09, size: [3.2, 6], life: 0.26, more: 0.34 } as const;
const LEAVES = { some: 0.07, size: [4, 7.5], life: 0.5, more: 0.4 } as const;
/** And the rest of what is there for show alone: dust and smoke, and what flies off that nobody can have
 * (boards, panes, paper). How much of it is left where it is whoever drives' own business, for how much of
 * its time, and how big; of what is not there is less yet (`Effects.matters`). */
const LESS = {
  air: { some: 0.6, life: 0.6, big: 0.8 },
  bits: { some: 0.4, life: 0.6, big: 0.9 },
} as const;

/** So much matters what is there to be looked at and nothing else: the show once a round is over. */
export const ALL = 2;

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
  /** What the dust is of here: where it is light, and where it is dark. */
  dusts: readonly [light: number, dark: number] = PALE;
  /** The stretch of ground the picture shows, once there is a picture. */
  shown: Area | null = null;
  /** In an arena, how much what happens at a place matters to whoever drives here, 0 to 1, or `ALL`
   * (game/matters.ts): all that is only for show goes by it, and is out of the way soon. */
  matters: ((x: number, y: number) => number) | null = null;

  constructor(floor: (x: number, y: number) => number) {
    this.cubes = new Cubes(MOST, floor);
    this.cubes.airs = (c) => this.left(c, LESS.air);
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
      const far = w.far * (0.18 + 0.82 * out);
      r.pools.wave(w.x, w.y, w.z, far, w.far * 0.11, w.much * (1 - t));
      // not at once: as long as it is small it would be a ball of glass over what is to be seen there;
      // and no longer than one sees it, as the whole picture costs an eighth more while any air is bent
      const hard = w.still ? 0 : w.much * (1 - t) * (1 - t) * Math.min(1, t * 5);
      if (hard > 0.02) r.bend(w.x, w.y, w.z + 6, far, hard);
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

  /** A ring of pressed air runs out over the ground from a place, so far and so bold, 0 to 1. `still`: it
   * is only seen on the ground, and the air above does not bend: for what happens all the time. */
  ring(x: number, y: number, z: number, far: number, much: number, still = false): void {
    this.waves.push({ x, y, z, far, much, life: 0.6, age: 0, still });
  }

  /** How much what happens at a place matters, 0 to 1: as much as can be where nobody says. */
  much(x: number, y: number): number {
    return Math.min(1, this.matters?.(x, y) ?? 1);
  }

  /** Whether there is something to follow at a place, so that what is only for show has to be brief. */
  brief(x: number, y: number): boolean {
    return (this.matters?.(x, y) ?? ALL) < ALL;
  }

  /** Some dust: single cubes of it (what goes up as a puff is asked about by the cubes themselves). */
  air(c: Loose): void {
    if (this.left(c, LESS.air)) this.cubes.add(c, true);
  }

  /** A bit of something, that nobody can have. */
  bit(c: Loose): void {
    if (this.left(c, LESS.bits)) this.cubes.add(c, true);
  }

  /** Whether something that is only for show is to be there at all: smaller and briefer, where there is
   * something to follow. */
  private left(c: Loose, { some, life, big }: (typeof LESS)['air' | 'bits']): boolean {
    if (!this.brief(c.x, c.y)) return true;
    if (this.p > some * this.much(c.x, c.y)) return false;
    c.life *= life;
    c.size *= big;
    return true;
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
    const brief = this.brief(x, y);
    const leaf = LEAFY.has(m);
    const few = leaf ? LEAVES : CRUMBS;
    if (brief && this.p > few.some) return;
    const wide = big > 1 ? big * (0.65 + this.p * 0.35) : 1.4 + this.p * 1.7;
    const [least, most] = few.size;
    const size = brief ? Math.max(wide, least + this.p * (most - least)) : wide;
    // (and of the small ones some stay lying about, in a race)
    const long = leaf ? 1.1 + this.p * 1.5 : 0.7 + this.p * 1.1;
    const soon = few.life + this.p * few.more;
    const life = brief ? soon : long + (leaf || big > 1 || this.p > 0.4 ? 0 : 1.8);
    this.cubes.add({
      x,
      y,
      z,
      vx: vx + this.n * 110 * hard,
      vy: vy + this.n * 110 * hard,
      vz: 30 + this.p * 110 * hard,
      size,
      // a leaf is carried on the air for a while, and rocks as it comes down
      life,
      m,
      fall: leaf ? 110 : 300,
      drag: leaf ? 1.7 : 0,
    });
  }

  /** Tyre smoke: big pale cubes roll out from under the wheel and shrink away, each by itself, so that one
   * sees the ground between them. As thick heaps they lay behind a car like two walls of stone. */
  skid(x: number, y: number, z: number, vx: number, vy: number): void {
    this.air({
      x: x + this.n * 8,
      y: y + this.n * 8,
      z: z + 4 + this.p * 3,
      vx: vx * 0.26 + this.n * 64,
      vy: vy * 0.26 + this.n * 64,
      vz: 16 + this.p * 40,
      size: 6 + this.p * 7,
      life: 0.45 + this.p * 0.5,
      m: this.dusts[0],
      fall: -8,
      drag: 2.2,
      from: 0.35,
    });
  }

  /** What wheels stir up off the road at speed: it hangs low behind them, small and light. */
  stirs(x: number, y: number, z: number, vx: number, vy: number): void {
    this.air({
      x: x + this.n * 6,
      y: y + this.n * 6,
      z: z + 3 + this.p * 2,
      vx: vx * 0.42 + this.n * 44,
      vy: vy * 0.42 + this.n * 44,
      vz: 8 + this.p * 22,
      size: 5 + this.p * 5,
      life: 0.35 + this.p * 0.45,
      m: this.dusts[0],
      fall: -4,
      drag: 2.6,
      from: 0.3,
    });
  }

  /** Dust off the ground, in its colour: cubes that hang in the air for a moment, each by itself. As a
   * heap of them each it lay behind the wheels like a row of stones. */
  dust(x: number, y: number, z: number, m: number, size = 5): void {
    this.air({
      x,
      y,
      z: z + 2,
      vx: this.n * 56,
      vy: this.n * 56,
      vz: 14 + this.p * 34,
      size: size * (0.8 + this.p * 0.7),
      life: 0.4 + this.p * 0.5,
      m: dusty(m),
      fall: 6,
      drag: 2.2,
      from: 0.4,
    });
  }

  /** What a cushion of air blows out from under itself, low over the ground: haze in the colour of
   * what lies there, and some of that itself. */
  wash(x: number, y: number, z: number, m: number, vx: number, vy: number, loose: boolean): void {
    const soft = this.p < 0.6;
    this.air({
      x,
      y,
      z: z + 1 + this.p * 3,
      vx: vx + this.n * 44,
      vy: vy + this.n * 44,
      vz: 8 + this.p * 22,
      size: soft ? 5 + this.p * 7 : 1.8 + this.p * 3,
      life: soft ? 0.4 + this.p * 0.5 : 0.25 + this.p * 0.4,
      m: loose || this.p > 0.3 ? (soft ? dusty(m) : m) : this.dusts[1],
      fall: soft ? -6 : 40,
      drag: 2.8,
      from: 0.4,
      ...(soft ? { puff: 0.7 } : {}),
    });
  }

  /** A ring of dust where something heavy came down; on a lawn, `m`, it is bits of that more than
   * dust. */
  thump(x: number, y: number, z: number, much: number, m = 0): void {
    const n = Math.round(8 + much * 0.08);
    const lawn = LAWN.has(m);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.n;
      const v = 40 + much * 0.35;
      if (lawn) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.chip(x + c * 14, y + s * 14, z + 2, m, c * v, s * v, 0.8);
        if (i % 3) continue;
      }
      this.air({
        x: x + Math.cos(a) * 14,
        y: y + Math.sin(a) * 14,
        z: z + 2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 8 + this.p * 20,
        size: 6 + this.p * 6,
        life: 0.5 + this.p * 0.5,
        m: lawn ? dusty(m) : this.dusts[1],
        fall: -4,
        drag: 3,
        from: 0.4,
        puff: 0.8,
      });
    }
  }

  /** What flies where something as big as a house is broken: lumps of what it was made of, and a little
   * pale dust that rolls outwards low over the ground and is soon gone. One is to see the lumps, the hole
   * and whoever drives through it: it was nearly all dust before, and hid all three. `of` says what the
   * next lump is made of. */
  cloud(x: number, y: number, z: number, of: () => number, wide: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const soft = i % 4 === 0;
      const a = this.p * Math.PI * 2;
      // the dust comes from its rim, the lumps from all over it
      const far = (soft ? 0.7 + this.p * 0.5 : Math.sqrt(this.p)) * wide;
      const v = soft ? 90 + this.p * 90 : 60 + this.p * 130;
      const c: Loose = {
        x: x + Math.cos(a) * far,
        y: y + Math.sin(a) * far,
        z: z + (soft ? 2 + this.p * 5 : 3 + this.p * 14),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: soft ? 6 + this.p * 18 : 60 + this.p * 90,
        size: soft ? 15 + this.p * 13 : 4 + this.p * 6,
        life: soft ? 0.5 + this.p * 0.5 : 0.7 + this.p * 0.8,
        m: soft ? this.dusts[this.p > 0.45 ? 0 : 1] : of(),
        fall: soft ? -4 : 300,
        drag: soft ? 2.6 : 0.4,
        ...(soft ? { from: 0.4, puff: 0.9 } : {}),
      };
      if (soft) this.air(c);
      else this.bit(c);
    }
  }

  /** A piece of a pane that burst, so many times as big as a small one: it glints as it flies. */
  shard(x: number, y: number, z: number, vx: number, vy: number, big = 1): void {
    this.bit({
      x,
      y,
      z,
      vx: vx + this.n * 110,
      vy: vy + this.n * 110,
      vz: 20 + this.p * 150,
      size: (1.6 + this.p * 2.4) * big,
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
      puff: 0.7,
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
        puff: 0.8,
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
        puff: 0.8,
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
      this.air({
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
        puff: 0.9,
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
        size: 1 + this.p * 0.7,
        life: 0.2 + this.p * 0.35,
        m: this.p > 0.4 ? M.fireHot : M.ember,
        fall: 300,
        streak: 0.03,
      });
  }

  /** Flames out of a pipe that points along `dx`, `dy`: white at its mouth, and then what it is of. */
  jet(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    vx: number,
    vy: number,
    of: Flame,
  ): void {
    for (const [i, m] of of.entries()) {
      // the cooler, the further it gets
      const go = JET.fast[i]! * (0.75 + this.p * 0.5);
      this.cubes.add({
        x: x + dx * go * 0.012,
        y: y + dy * go * 0.012,
        z,
        vx: vx + dx * go + this.n * 22,
        vy: vy + dy * go + this.n * 22,
        vz: 4 + this.n * 18,
        size: JET.size[i]! * (0.8 + this.p * 0.4),
        life: JET.life[i]! * (0.8 + this.p * 0.4),
        m,
        from: 1.3,
        glow: JET.glow[i]!,
      });
    }
  }

  /** One shoots off: a ring of fire flies out from behind it and is left there, and dust with it. */
  kick(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    vx: number,
    vy: number,
    of: Flame,
  ): void {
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
        m: of[1 + (i % 2)]!,
        drag: 2.2,
        glow: 0.6,
      });
      if (i % 4) continue;
      this.air({
        x: x + this.n * 14,
        y: y + this.n * 14,
        z: z + 1,
        vx: vx * 0.3 + dx * 70 + this.n * 110,
        vy: vy * 0.3 + dy * 70 + this.n * 110,
        vz: 10 + this.p * 26,
        size: 11 + this.p * 9,
        life: 0.5 + this.p * 0.5,
        m: this.dusts[0],
        fall: -8,
        drag: 2.4,
        from: 0.3,
        puff: 0.85,
      });
    }
    this.glow(x, y, z + 5, 58, 0.7, 0.16, of[1]);
  }

  /** The air streams by whoever goes fast along `dx`, `dy`: a short line of it. */
  wind(x: number, y: number, z: number, dx: number, dy: number, speed: number): void {
    const go = speed * (0.3 + this.p * 0.25);
    this.cubes.add({
      x,
      y,
      z,
      vx: -dx * go,
      vy: -dy * go,
      vz: 0,
      size: 0.5 + this.p * 0.35,
      life: 0.2 + this.p * 0.1,
      m: M.white,
      glow: 0.42,
      from: 0.4,
      streak: 0.09 + this.p * 0.07,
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

  /** What somebody loses who was struck so hard that they fly: sparks, and a trail of smoke. */
  reels(x: number, y: number, z: number, vx: number, vy: number, wide: number): void {
    const [ox, oy] = [this.n * wide * 1.6, this.n * wide * 1.6];
    if (this.p < 0.7) this.sparks(x + ox, y + oy, z + this.n * 8, 2, vx * 0.35, vy * 0.35);
    if (this.p > 0.45) return;
    this.air({
      x: x + ox,
      y: y + oy,
      z: z + this.n * 6,
      vx: vx * 0.12 + this.n * 22,
      vy: vy * 0.12 + this.n * 22,
      vz: 10 + this.p * 18,
      size: 9 + this.p * 8,
      life: 0.55 + this.p * 0.5,
      m: this.p > 0.4 ? M.puffDark : M.smoke,
      fall: -10,
      drag: 1.6,
      from: 0.4,
      burnt: 0.45 + this.p * 0.3,
      cools: 0.2,
      puff: 0.7,
    });
  }

  /** What a rocket leaves behind it. */
  trail(x: number, y: number, z: number): void {
    this.air({
      x,
      y,
      z,
      vx: this.n * 16,
      vy: this.n * 16,
      vz: 6 + this.p * 10,
      size: 6 + this.p * 5,
      life: 0.5 + this.p * 0.5,
      m: M.puff,
      fall: -10,
      drag: 1.5,
      from: 0.35,
      puff: 0.7,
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
      this.bit({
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

  /** A can of a row that somebody flies through: a few big cubes that go along with them. */
  pops(x: number, y: number, z: number, vx: number, vy: number): void {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + this.p;
      const out = 60 + this.p * 60;
      this.bit({
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 8,
        z: z + this.n * 8,
        vx: vx * 0.8 + Math.cos(a) * out,
        vy: vy * 0.8 + Math.sin(a) * out,
        vz: 30 + this.p * 90,
        size: 4.5 + this.p * 3,
        life: 0.34 + this.p * 0.16,
        m: i % 3 ? M.petalYellow : M.white,
        fall: 160,
      });
    }
  }

  /** Coloured paper over the finish. */
  confetti(x: number, y: number, z: number, n: number): void {
    const looks = [M.kerbRed, M.petalYellow, M.blue, M.green, M.white, M.pink, M.orange];
    for (let i = 0; i < n; i++) {
      const a = this.p * Math.PI * 2;
      const v = this.p * 120;
      this.bit({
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
        size: 9 + this.p * 10,
        life: 0.26 + this.p * 0.26,
        m: M.smoke,
        fall: -60,
        drag: 1.5,
        from: 0.2,
        burnt: this.p * 0.25,
        puff: 0.8,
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
        puff: 0.8,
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
      size: (6 + this.p * 6) * big,
      life: 0.3 + this.p * 0.34,
      m: M.smoke,
      from: 0.5,
      burnt: 0.1 + this.p * 0.3,
      puff: 0.6,
    });
    if (this.p > 0.22) return;
    this.air({
      x,
      y,
      z: z + 8,
      vx: vx * 0.4 + this.n * 20,
      vy: vy * 0.4 + this.n * 20,
      vz: 46 + this.p * 40,
      size: (9 + this.p * 11) * big,
      life: 0.8 + this.p * 0.9,
      m: M.smoke,
      fall: -10,
      drag: 1,
      from: 0.3,
      puff: 0.85,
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
    this.air({
      x: x + Math.cos(a) * 12,
      y: y + Math.sin(a) * 12,
      z: z + 1,
      vx: Math.cos(a) * 60 - Math.sin(a) * 110,
      vy: Math.sin(a) * 60 + Math.cos(a) * 110,
      vz: 8 + this.p * 18,
      size: 5 + this.p * 4,
      life: 0.3 + this.p * 0.3,
      m: dusty(m),
      fall: -4,
      drag: 2.6,
      from: 0.4,
      puff: 0.7,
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
    this.air({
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
      puff: 0.8,
    });
  }

  /** One that is hurt badly: black smoke goes up from its top and is gone before it hides who drives it.
   * With hardly anything left of it (`burns`) flames stand on it, for all to see: one more blow and it
   * goes up. */
  ails(x: number, y: number, z: number, vx: number, vy: number, burns: boolean): void {
    // in an arena it is only the flames that say so: they are what one has to know
    if (!this.matters)
      this.cubes.add({
        x: x + this.n * 9,
        y: y + this.n * 9,
        z: z + this.p * 4,
        // it is torn along for a while: what stays behind lies between the eye and the vehicle
        vx: vx * 0.86 + this.n * 26,
        vy: vy * 0.86 + this.n * 26,
        vz: 90 + this.p * 55,
        size: 7 + this.p * 6,
        life: 0.42 + this.p * 0.3,
        m: this.p > 0.35 ? M.char : M.smoke,
        fall: -20,
        drag: 0.7,
        from: 0.5,
      });
    if (!burns) return;
    this.cubes.add({
      x: x + this.n * 13,
      y: y + this.n * 13,
      z: z - 2,
      vx,
      vy,
      vz: 44 + this.p * 50,
      size: 13 + this.p * 8,
      life: 0.24 + this.p * 0.18,
      m: M.smoke,
      from: 0.6,
      burnt: 0.04 + this.p * 0.22,
      puff: 0.6,
    });
  }

  /**
   * A blast, and what comes when: a white star that is gone in a few pictures; a fat ball of fire that
   * is there at once, stands for a moment and goes from gold to red to soot; burning bits that fly off
   * in long arcs with a trail behind them; black smoke that boils up after it and is gone within a
   * second or so; and a wave that sweeps the dust out over the ground. Few big cubes and not many small
   * ones: from where one sits the small ones are grit, and each costs as much as a big one.
   */
  blast(x: number, y: number, z: number, r: number, earth: number, much?: number): void {
    const matters = much ?? this.much(x, y);
    this.jolt(x, y, (2 + r * 0.32) * matters);
    if (!this.seen(x, y)) return;
    if (this.matters) {
      goesUp(this, x, y, z, r, earth, dusty(earth), matters);
      return;
    }
    const k = r / 17;
    const big = Math.sqrt(k);
    // where a lot goes up at once each has its ball of fire, but less that flies about
    const calm = this.calms(1);
    // water swallows most of the fire and the smoke
    const wet = earth === M.foam;
    // what is in the air already is blown out of the way
    this.cubes.push(x, y, z, r * 6.5, 210 * k);
    this.star(x, y, z + r * 0.7, r, Math.round(5 + 5 * calm));
    this.glow(x, y, z + r * 0.8, r * 3.6, 0.5, 0.45);
    this.waves.push({ x, y, z, far: r * 6.4, much: 0.3 + 0.6 * calm, life: 0.42, age: 0 });
    this.ball(x, y, z, r * 2.5, wet ? 0.5 : 0.5 + 0.5 * calm, wet);
    this.column(x, y, z, r * 2, wet, 0.35 + 0.65 * calm);
    // bits of it that shoot off burning
    const bits = Math.round((2.5 + 2.5 * k) * calm * calm);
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
        size: (4.4 + this.p * 2.6) * big,
        life: 0.95 + this.p * 0.4,
        m: M.fire,
        fall: 300,
        burnt: 0.1,
        trail: 5 * big,
      });
    }
    // the ground it stood on: a few clods, and some crumbs
    for (let i = 0; i < 27 * k * calm; i++) {
      const a = this.p * Math.PI * 2;
      const v = (50 + this.p * 130) * big;
      this.cubes.add({
        x: x + Math.cos(a) * r * 0.5,
        y: y + Math.sin(a) * r * 0.5,
        z: z + 3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: (110 + this.p * 130) * big,
        size: i % 3 ? 2 + this.p * 1.6 : 4 + this.p * 3.5,
        life: 1.1 + this.p * 0.9,
        m: this.p > 0.3 ? earth : M.char,
        fall: 300,
      });
    }
    // dust that is swept along by the wave
    const n = Math.round(15 * big * (0.4 + 0.6 * calm));
    for (let i = 0; i < n; i++) {
      const a = ((i + this.p * 0.6) / n) * Math.PI * 2;
      const v = (520 + this.p * 120) * big;
      this.cubes.add({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        z: z + 2 + this.p * 3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 8 + this.p * 14,
        size: (13 + this.p * 8) * big,
        life: 0.4 + this.p * 0.25,
        m: dusty(earth),
        drag: 7,
        from: 0.4,
        puff: 0.55,
      });
    }
  }

  /** How much there is to be of what goes off now, 0 to 1: the less, the more did so a moment ago.
   * `much`: how much this one counts for the next. */
  calms(much: number): number {
    const calm = 1 / (1 + this.busy * 1.4);
    this.busy += much;
    return calm;
  }

  /** The flash of a blast or of a blow: one white block in the middle and long points of light all round
   * it, all there at once, as time may stand still just then, and gone after a few pictures. (In the middle
   * of a round they are shorter: near the eye they were golden planks across the picture.) */
  star(x: number, y: number, z: number, r: number, points: number): void {
    const brief = this.brief(x, y);
    const big = Math.sqrt(r / 17) * (brief ? 0.75 : 1);
    this.glow(x, y, z, r * 3, 0.5, 0.07, M.white);
    this.cubes.add({
      ...{ x, y, z, vx: 0, vy: 0, vz: 0, size: r * 2, life: 0.075, m: M.fireHot, turn: 0.785 },
      glow: 0.6,
    });
    const round = this.p * 6.3;
    for (let i = 0; i < points; i++) {
      const a = round + (i / points) * Math.PI * 2 + this.n * 0.3;
      const up = 0.12 + 0.8 * ((i * 0.618) % 1);
      const flat = Math.sqrt(1 - up * up);
      const v = r * (48 + this.p * 30);
      this.cubes.add({
        x: x + Math.cos(a) * flat * r * 1.5,
        y: y + Math.sin(a) * flat * r * 1.5,
        z: z + up * r * 1.3,
        vx: Math.cos(a) * flat * v,
        vy: Math.sin(a) * flat * v,
        vz: up * v,
        size: (5 + this.p * 3) * big,
        life: 0.12 + this.p * 0.06,
        m: i % 3 ? M.fireGold : M.fireHot,
        drag: 7,
        glow: 0.5,
        streak: brief ? 0.035 : 0.07,
      });
    }
  }

  /** The ball of fire of a blast, out to `r`: lumps that shoot out from its middle and stand there,
   * white hot, then gold, then red, and that are soot after a moment and gone soon after. */
  private ball(x: number, y: number, z: number, r: number, much: number, wet: boolean): void {
    const lumps = Math.round((7 + r * 0.16) * much);
    const round = this.p * 6.3;
    /** How soon it is as big as it gets. */
    const pops = 11;
    for (let i = 0; i < lumps; i++) {
      // the first right on top, the others round about it lower and lower
      const up = 1 - ((i + 0.3) / lumps) * 0.98;
      const a = round + i * 2.39996;
      const flat = Math.sqrt(1 - up * up);
      const far = i % 3 ? 0.55 + this.p * 0.14 : 0.2 + this.p * 0.2;
      const [ox, oy, oz] = [Math.cos(a) * flat * far, Math.sin(a) * flat * far, up * far];
      this.cubes.add({
        x: x + ox * r * 0.25,
        y: y + oy * r * 0.25,
        z: z + 3 + oz * r * 0.25,
        vx: ox * r * 0.76 * pops,
        vy: oy * r * 0.76 * pops,
        vz: oz * r * 0.95 * pops,
        size: r * (0.84 + this.p * 0.2 - far * 0.2),
        life: 0.8 + this.p * 0.3 + up * 0.12,
        m: wet ? M.foam : M.char,
        fall: -110 - up * 90,
        drag: pops * 0.5,
        from: 0.55,
        // white and gold at its foot, red on top: one sees how round it is
        burnt: 0.02 + up * 0.26 + this.p * 0.08,
        cools: 0.62 + this.p * 0.1 - up * 0.16,
        puff: 1,
      });
    }
  }

  /** What boils up out of a blast's ball as that goes out: a column of black smoke that rises, bends and
   * is gone before it hides what goes on. */
  private column(x: number, y: number, z: number, r: number, wet: boolean, much: number): void {
    const n = Math.round((wet ? 0.1 : 0.15) * r * much);
    for (let i = 0; i < n; i++) {
      const late = i / n;
      const a = i * 2.39996 + this.p;
      const out = Math.sqrt(this.p);
      const wide = r * (0.5 - 0.24 * late) * out;
      this.cubes.add({
        x: x + Math.cos(a) * wide,
        y: y + Math.sin(a) * wide,
        z: z + r * (0.7 - 0.4 * out + 0.2 * this.p),
        vx: Math.cos(a) * out * 24,
        vy: Math.sin(a) * out * 24,
        vz: 84 + (1 - out) * 56 + late * 34,
        size: r * (0.5 + this.p * 0.2),
        life: 0.66 + this.p * 0.4,
        m: wet ? M.foam : late < 0.6 ? M.char : M.smoke,
        fall: -12,
        drag: 1.3,
        from: 0.35,
        wait: 0.2 + late * 0.28,
        ...(wet ? {} : { burnt: 0.5 + 0.3 * late, cools: 0.2 }),
        puff: 1,
      });
    }
  }
}
