import { about } from '../engine/area';
import { MARK } from '../engine/marks';
import { sq } from '../engine/exact';
import { chain, rotation, scaling, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { churns } from '../fx/wheel';
import { sizeOf } from '../models/things';
import { AXLE, BALLOONS, GONDOLA, TYRE, WAY, WHEEL } from '../models/wheel';
import type { Game } from './game';
import { ring } from './lobs';
import type { Wheel } from './wheel';

const SCALE = sizeOf('wheel');
/** How far it reaches from its axle, half as thick as it is, and how high its axle lies in the
 * stand. */
export const R = WHEEL.r * SCALE;
export const THICK = (WHEEL.wide * SCALE) / 2;
export const STANDS = AXLE * SCALE;
/** How far out of its middle the gondolas hang, and how hard they are flung out as it turns, beside
 * what pulls them down. */
const HANGS = WHEEL.hangs * SCALE;
const FALL = 300;
/** The arrows on the ground before it: how far apart they lie, how many there are, and how much
 * bigger they are than the wheel's blocks. */
const WAYS = { apart: 96, n: 6, first: 84, big: 1.15 } as const;
/** The balloons the next one hangs on: how many, how far over it, how far about, and for how many
 * seconds they are seen to fly off when it is down. */
const AIR = { n: 15, over: 120, wide: 66, gone: 5 } as const;
/** The same where one looks at the stand before there is a wheel in it: from so high up it comes down into
 * that, in so many seconds. */
const FIRST = { from: 330, takes: 2.2 } as const;
/** How big the ring is about where it falls, beside the one that is drawn. */
const RING = R / 18.5;
/** The marks of its two rims in the sand: how far off its middle, how broad, how dark, and how long
 * each piece of them is. */
const TRAIL = { off: 18, wide: 9, dark: 0.34, long: 34 } as const;

/** Whose colours something wears that somebody sent off: those of a side; or one's own where everybody
 * is alone, or not one's own. */
export function ownerOf({ vehicles, bout, me }: Game, whose: number): number {
  const by = vehicles[whose];
  if (!by) return 3;
  if (bout!.teams) return by.team;
  return by === me ? 2 : 3;
}

/** What there is to be seen of the giant wheel: it and what hangs in it, whose it is and where it
 * goes, and the balloons the next one comes down on. */
export class Look {
  /** How fast the gondolas are swung round, which takes them a moment. */
  private whirl = 0;
  private was = 0;
  private freed = -99;
  /** Where the last piece of its marks in the sand ends. */
  private last: readonly [number, number] | null = null;

  constructor(
    private readonly game: Game,
    private readonly wheel: Wheel,
    /** How what it hangs in stands there. */
    private readonly m: Mat4,
    /** Where it stands. */
    readonly at: readonly [number, number],
  ) {}

  /** How high over its place it is still to be seen, where one has looked at that without it. */
  private get over(): number {
    const k = (this.game.time - this.game.since) / FIRST.takes;
    return k < 1 ? FIRST.from * sq(1 - Math.max(0, k)) : 0;
  }

  /** Its middle, turned the way its disc lies: all of it hangs on that. */
  private get frame(): Mat4 {
    const { a, lean, axle, middle } = this.wheel;
    return chain(translation(...middle, axle + this.over), rotation(2, a), rotation(0, lean));
  }

  private static disc(frame: Mat4, spin: number, half: number, big: number): Mat4 {
    return chain(
      frame,
      rotation(1, spin),
      scaling(big),
      translation(-half, -WHEEL.wide / 2, -half),
    );
  }

  /** Where in the world a place in its blocks is now. */
  places(): (a: number, b: number, c: number) => Vec3 {
    const m = Look.disc(this.frame, this.wheel.spin, WHEEL.r, SCALE);
    return (a, b, c) => [
      m[0]! * a + m[4]! * b + m[8]! * c + m[12]!,
      m[1]! * a + m[5]! * b + m[9]! * c + m[13]!,
      m[2]! * a + m[6]! * b + m[10]! * c + m[14]!,
    ];
  }

  /** The balloons are let go. */
  lets(): void {
    this.freed = this.game.time;
  }

  draw(r: Renderer): void {
    const { wheel, game } = this;
    const { does } = wheel;
    const dt = Math.max(0, Math.min(0.1, game.time - this.was));
    this.was = game.time;
    const { over } = this;
    if (over) this.freed = game.time;
    if (game.time < this.freed + AIR.gone)
      this.balloons(r, STANDS + R + over, game.time - this.freed);
    if (does === 'away') {
      this.last = null;
      return;
    }
    const { vx, vy, a, spin, axle, middle } = wheel;
    const [x, y] = middle;
    const turns = (vx * Math.cos(a) + vy * Math.sin(a)) / R;
    this.whirl += (turns - this.whirl) * Math.min(1, dt * 5);
    const near = r.knows(about(x, y, R), axle + R);
    r.cut = near && r.before(x, y, R);
    const frame = this.frame;
    const puts = (name: string, m: Mat4): void => {
      const model = game.world.model(name);
      if (near) r.draw(model.h, m);
      else game.world.afar(model, model.h, m, x, y);
    };
    puts('wheel', Look.disc(frame, spin, WHEEL.r, SCALE));
    const { gondolas } = WHEEL;
    for (let k = 0; k < gondolas; k++) {
      const b = (k / gondolas) * Math.PI * 2 - spin;
      const [c, s] = [Math.cos(b), Math.sin(b)];
      // down is where they are flung and what they weigh together
      const out = this.whirl * this.whirl * HANGS;
      const [dx, dz] = [c * out, s * out - FALL * Math.cos(wheel.lean)];
      puts(
        `gondola${k}`,
        chain(
          frame,
          translation(c * HANGS, 0, s * HANGS),
          rotation(1, Math.atan2(-dx, -dz)),
          translation(-GONDOLA.long / 2, -GONDOLA.wide / 2, -GONDOLA.hung),
        ),
      );
    }
    if (does === 'comes') {
      const m = this.m.slice();
      m[14]! += wheel.above;
      puts('wheel-stand', m);
    }
    const rolls = does === 'rolls' || does === 'falls';
    if (rolls) puts(`wheel-tyre${this.owner}`, Look.disc(frame, spin, TYRE, SCALE * 1.008));
    r.cut = false;
    if (does === 'comes') this.balloons(r, axle + R, 0);
    if (rolls) this.leaves(r);
    else this.last = null;
  }

  private get owner(): number {
    return ownerOf(this.game, this.wheel.whose);
  }

  /** What it does to the ground, and what lies there before it. */
  private leaves(r: Renderer): void {
    const { game, wheel } = this;
    const { x, y, vx, vy, does, side, a, high, t } = wheel;
    const { world, time, fx } = game;
    const speed = wheel.speed || 1;
    const [c, s] = [vx / speed, vy / speed];
    if (does === 'falls') {
      const [px, py] = [x + Math.sin(a) * R * side, y - Math.cos(a) * R * side];
      const look = world.model('arms-target').h;
      ring(r, look, [px, py, world.height(px, py)], t, time, RING);
    } else this.arrows(r, c, s);
    if (high > 1) {
      this.last = null;
      return;
    }
    if (fx.seen(x, y)) churns(fx, x, y, THICK, world.land.top(x, y), vx, vy);
    const { last } = this;
    if (last && Math.hypot(x - last[0], y - last[1]) < TRAIL.long) return;
    this.last = [x, y];
    if (!last || Math.hypot(x - last[0], y - last[1]) > TRAIL.long * 3) return;
    for (const off of [-TRAIL.off, TRAIL.off]) {
      const [ox, oy] = [-s * off, c * off];
      const [px, py] = last;
      r.marks.lay(px + ox, py + oy, x + ox, y + oy, TRAIL.wide, TRAIL.dark, MARK.earth);
    }
  }

  /** Arrows on the ground: this is where it goes. They lie still, and it rolls over them. */
  private arrows(r: Renderer, c: number, s: number): void {
    const { game, wheel } = this;
    const { x, y, gone } = wheel;
    const { world, bout } = game;
    const { apart, n, first, big } = WAYS;
    const look = world.model(`wheel-way${this.owner}`).h;
    const far = first + n * apart;
    for (let on = apart - (gone % apart); on < far; on += apart) {
      if (on < first) continue;
      const [px, py] = [x + c * on, y + s * on];
      if (bout!.arena.inside(px, py) < 24) return;
      // the furthest are smaller: they grow as it comes nearer
      const k = SCALE * big * Math.min(1, (far - on) / (apart * 2.4));
      const m = chain(
        translation(px, py, world.height(px, py) + 0.5),
        rotation(2, Math.atan2(s, c)),
        scaling(k, k, 1),
        translation(-WAY.long / 2, -WAY.wide / 2, 0),
      );
      r.draw(look, m);
    }
  }

  /** The bunch it hangs on, `top` being as high as that reaches itself; `t`: for how many seconds it
   * has been let go. */
  private balloons(r: Renderer, top: number, t: number): void {
    const { at } = this;
    const { time, world } = this.game;
    const size = sizeOf('balloon');
    const string = world.model('wheel-string').h;
    for (let i = 0; i < AIR.n; i++) {
      const b = i * 2.39996;
      const wide = AIR.wide * Math.sqrt((i + 0.5) / AIR.n);
      const apart = 1 + t * 0.5;
      const sway = Math.sin(time * 1.3 + i) * 4;
      const [px, py] = [
        at[0] + Math.cos(b) * wide * apart + sway + t * t * 9,
        at[1] + Math.sin(b) * wide * apart + sway * 0.6,
      ];
      const pz =
        top +
        AIR.over -
        (wide * wide) / 90 +
        ((i * 7) % 5) * 13 +
        t * 90 +
        t * t * (70 + (i % 4) * 14);
      const model = world.model(`balloon${i % BALLOONS}`);
      const m = chain(
        translation(px, py, pz),
        rotation(0, sway * 0.02),
        rotation(1, sway * 0.025),
        scaling(size),
        translation(-6.5, -6.5, 0),
      );
      world.afar(model, model.h, m, px, py);
      if (t > 0.6) continue;
      // its string, down to the top of the wheel
      const [dx, dy, dz] = [px - at[0], py - at[1], pz - top];
      const long = Math.hypot(dx, dy, dz);
      const flat = Math.hypot(dx, dy);
      r.far(
        string,
        chain(
          translation(at[0], at[1], top),
          rotation(2, Math.atan2(dy, dx)),
          rotation(1, Math.atan2(flat, dz)),
          scaling(1.6, 1.6, long),
          translation(-0.5, -0.5, 0),
        ),
      );
    }
  }
}
