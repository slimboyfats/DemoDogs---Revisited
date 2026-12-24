import { grown, within, type Area } from '../engine/area';
import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { glitter } from '../fx/cats';
import { RING } from '../models/arms';
import { thing } from '../work/shelf';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** What can be thrown. */
type Ball = 'hairball' | 'wool' | 'bomb';

/** Something thrown in a high arc: it comes down where there is a ring on the ground. */
interface Lob {
  /** None: somebody will come down there himself, and there is only the ring. */
  readonly ball: Ball | null;
  readonly by: Vehicle | null;
  readonly from: Vec3;
  readonly to: Vec3;
  /** How high it goes over the straight way, how many seconds it takes, and how big a blast it is. */
  readonly up: number;
  readonly takes: number;
  readonly r: number;
  t: number;
}

/** Half a side of a hairball, and of the ring it comes down in, in the blocks that is made of. */
const HALF = 7.5;
const RIM = (RING.wide * RING.fine) / 2;
/** How big one is drawn for each block of its blast. */
const BIG = 1 / 14;

const lies: Mat4 = new Float32Array(16);

/** The ring on the ground where something will come down, `k` (0 to 1) of the way there: it draws in
 * as that comes nearer. */
export function ring(
  r: Renderer,
  look: Handle,
  [x, y, z]: Vec3,
  k: number,
  t: number,
  big = 1,
): void {
  const wide = ((1 + (1 - Math.min(1, k * 1.4)) * 0.9) * big) / RING.fine;
  const [c, s] = [Math.cos(t * 1.6) * wide, Math.sin(t * 1.6) * wide];
  lies.set([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0]);
  lies.set([x - (c - s) * RIM, y - (s + c) * RIM, z + 0.4, 1], 12);
  r.draw(look, lies);
}

/** What the cats throw over everything that stands between: hairballs and wool, and they go off. */
export class Lobs {
  private readonly all: Lob[] = [];
  private readonly balls: Readonly<Record<Ball, Handle>>;
  private readonly target: Handle;

  constructor(
    r: Renderer,
    private readonly game: Game,
  ) {
    const ball = (name: Ball): Handle =>
      r.upload(thing(`round-${name}`).mesh, PASS.picture | PASS.sun);
    this.balls = { hairball: ball('hairball'), wool: ball('wool'), bomb: ball('bomb') };
    this.target = r.upload(thing('arms-target').mesh, PASS.picture);
  }

  clear(): void {
    this.all.length = 0;
  }

  /** One is on its way: `takes` seconds from here to there. */
  throw(
    by: Vehicle,
    from: Vec3,
    x: number,
    y: number,
    takes: number,
    r: number,
    ball: Ball = 'hairball',
  ): void {
    const { game } = this;
    const to: Vec3 = [x, y, game.world.height(x, y)];
    this.all.push({ ball, by, from, to, up: 40 + takes * 70, takes, r, t: 0 });
  }

  /** Something so big comes down there in so many seconds, and it is not one of these. */
  marks(x: number, y: number, takes: number, r: number): void {
    const to: Vec3 = [x, y, this.game.world.height(x, y)];
    this.all.push({ ball: null, by: null, from: to, to, up: 0, takes, r, t: 0 });
  }

  step(dt: number): void {
    const { game } = this;
    for (let i = this.all.length - 1; i >= 0; i--) {
      const l = this.all[i]!;
      const heard = l.takes - l.t > 0.8;
      l.t += dt;
      if (heard && l.takes - l.t <= 0.8) game.noise('whistle', l.to[0], l.to[1], 0.7);
      if (l.t < l.takes) {
        const [x, y, z] = this.at(l);
        if (l.ball && game.fx.seen(x, y)) glitter(game.fx, x, y, z, l.r * 0.5);
        continue;
      }
      this.all.splice(i, 1);
      if (l.ball) game.blast(l.to[0], l.to[1], l.to[2] + 4, l.r, l.by);
    }
  }

  private at({ from, to, up, takes, t }: Lob): Vec3 {
    const k = t / takes;
    return [
      from[0] + (to[0] - from[0]) * k,
      from[1] + (to[1] - from[1]) * k,
      from[2] + (to[2] - from[2]) * k + 4 * up * k * (1 - k),
    ];
  }

  draw(r: Renderer, area: Area): void {
    const near = grown(area, 190);
    const { time } = this.game;
    for (const l of this.all) {
      if (within(near, l.to[0], l.to[1])) ring(r, this.target, l.to, l.t / l.takes, time, l.r / 15);
      if (!l.ball) continue;
      const [x, y, z] = this.at(l);
      if (!within(near, x, y)) continue;
      const big = Math.max(0.7, l.r * BIG);
      const m = chain(
        translation(x, y, z),
        rotation(2, l.t * 3),
        rotation(1, l.t * 7),
        translation(-HALF * big, -HALF * big, -HALF * big),
      );
      for (let i = 0; i < 12; i++) m[i]! *= big;
      r.draw(this.balls[l.ball], m);
    }
  }
}
