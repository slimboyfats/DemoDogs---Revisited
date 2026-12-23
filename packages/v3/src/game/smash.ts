import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { bang, clap, ribbon } from '../fx/arena';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Piece } from './pieces';
import type { Touch } from './touching';
import type { Controls, Vehicle } from './vehicle';

/** From how fast on things give way to whoever drives into them. */
const LEAST = 60;
/** What part of the speed its weight would cost one that something small or a tree does, and what a
 * tree weighs. */
const COSTS = 0.16;
const TREE = 0.7;
/** How hard one must come at a wall to go through it, and how much of its way each block of it takes
 * from it. */
export const WALLS = { breach: 60, each: 1.7 } as const;
/** The golden bone stands up to whoever drives into it, for so many rams by those who come faster than
 * `from`: one who is flat out counts for more, two by the same one come so many seconds after one
 * another. With each a bite of `r` is out of it and so many cubes fly. Whoever touches it is thrown
 * back that fast: so one who only keeps going at it rams it time and again. */
const RAMS = { all: 8, flat: 2, from: 110, every: 0.5, gives: 14, r: 10, back: 250 } as const;
/** How much of its speed what is run into gets, and so all that comes of it. */
const BLOWS = 0.85;
/** One that goes this much faster than it can without a boost is a rocket itself: whoever it hits
 * with its nose, so far to the side of that at the most, is blown to bits, and it goes on with so
 * much of its speed. */
const HOT = { from: 1.2, side: 0.9, keeps: 0.9 } as const;
/** Whoever goes for somebody on a boost is helped to: if that is no more than so far beside the way
 * they point, or beside their nose if they do not, and so many blocks off at the most. */
const AIMS = { points: 0.45, nose: 0.2, far: 640 } as const;
/** Along the boards one slides: so much of what goes at them comes back, and so soon the nose has
 * turned along them, if it does not point at them more than so much. */
const BOARDS = { back: 0.22, turns: 7, most: 1.15 } as const;

/**
 * There is no gun in an arena: what one has is the vehicle itself. Nothing there stops anybody who
 * comes with some speed. What is small or grows goes to cubes at once, what bursts goes up, and
 * through what is big one drives, and it comes down behind; and somebody who is flat out on a boost
 * blows up whoever is in the way.
 */
export class Smash {
  /** Those who are that fast now: for the clap as one gets there. */
  private readonly lit = new WeakSet<Vehicle>();
  /** Until when it does not count that somebody rams the golden bone once more. */
  private readonly rests = new WeakMap<Vehicle, number>();

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** A vehicle drives into something: whether that gave way. */
  through(v: Vehicle, s: Solid, t: Touch): boolean {
    const { hold, bursts, snaps, tough } = s.model.kind;
    if (tough) return this.rams(v, s, t, tough);
    if (hold === 'soft' || t.v < LEAST) return false;
    if (bursts) this.sets(v, s, t);
    else if (hold === 'loose' || snaps) this.strews(v, s, t);
    else return false;
    return true;
  }

  /** Into the golden bone: one bounces off it, with a handful out of it, until it bursts. */
  private rams(v: Vehicle, s: Solid, { x, y, z, nx, ny, v: speed }: Touch, tough: number): boolean {
    const { game, rests, bout } = this;
    const { fx, ruins } = game;
    if (game.time < (rests.get(v) ?? 0)) return false;
    rests.set(v, game.time + RAMS.every);
    const much = this.hot(v) ? RAMS.flat : 1;
    const [ox, oy] = [v.vx * 0.3 + nx * 120, v.vy * 0.3 + ny * 120];
    const back = RAMS.back - (v.vx * nx + v.vy * ny);
    v.vx += nx * back;
    v.vy += ny * back;
    if (speed < RAMS.from) return true;
    const fly = fx.seen(x, y) ? ruins.crumbs(s, 12, ox, oy) : undefined;
    // of the blocks that go now the first few are a cube each
    s.due += s.per * RAMS.gives * much;
    const told = bout.scrap.along(s, ox, oy, fly);
    if (s.bite(x - nx * 4, y - ny * 4, z + 8, RAMS.r, told)) game.mender.mend(s, 'floor');
    fx.jolt(x, y, 4);
    if (fx.seen(x, y)) fx.sparks(x, y, z + 6, 10, ox, oy);
    game.noise('punch', x, y, v === game.me ? 1 : 0.6);
    if (v === game.me) game.felt = Math.max(game.felt, 0.8);
    ruins.batter(s, (tough / RAMS.all) * much, v);
    return true;
  }

  /** It goes up right away. */
  private sets(v: Vehicle, s: Solid, { x, y }: Touch): void {
    const { game } = this;
    if ('fuse' in s) (s as Piece).fuse = Math.min((s as Piece).fuse, 0.03);
    else game.goUp(s, 0.02, v);
    this.slows(v, 1);
    if (v === game.me) game.felt = Math.max(game.felt, 0.7);
    game.fx.jolt(x, y, 3);
  }

  /** It goes to cubes, and those fly on ahead. */
  private strews(v: Vehicle, s: Solid, { x, y, z, v: speed }: Touch): void {
    const { game } = this;
    const { fx } = game;
    const tree = s.model.kind.snaps !== undefined;
    const mass = tree ? TREE : ((s as Partial<Piece>).mass ?? Math.min(1.4, s.bulk / 30000));
    [s.blowX, s.blowY] = [v.vx * BLOWS, v.vy * BLOWS];
    this.slows(v, mass);
    fx.jolt(x, y, 0.8 + mass * 2);
    game.noise('crash', x, y, Math.min(1, 0.3 + mass * 0.7));
    if (tree) {
      game.noise('leaves', x, y, 0.8);
      game.world.scare(x, y, 60);
      game.world.gust(x, y, Math.min(9, 3 + speed / 60), game.time);
    }
    if (fx.seen(x, y)) fx.sparks(x, y, z, 3, v.vx * 0.5, v.vy * 0.5);
    if (v === game.me) game.felt = Math.max(game.felt, Math.min(0.6, 0.2 + mass * 0.4));
    game.ruins.crumble(s);
  }

  private slows(v: Vehicle, mass: number): void {
    const keep = 1 - (COSTS * mass) / (mass + v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
  }

  // ---- into one another

  /** Whether one goes so fast that it blows up whoever it hits. */
  hot(v: Vehicle): boolean {
    return v.ahead > v.spec.top * (v.tuned?.zip ?? 1) * HOT.from;
  }

  /** What hands mean that hold the boost and point about at somebody: right at where that one will
   * be. Thumbs are not that exact. */
  aims(v: Vehicle, c: Controls): Controls {
    if (!v.driven || !c.boost || c.brake || v.boost <= 0) return c;
    if (c.want === null && c.steer) return c;
    const to = c.want ?? v.a;
    let least: number = c.want === null ? AIMS.nose : AIMS.points;
    let want: number | null = null;
    for (const o of this.game.vehicles) {
      if (!o.alive || o.safe > 0 || !this.bout.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far > AIMS.far) continue;
      const t = far / Math.max(260, v.speed);
      const a = Math.atan2(o.y + o.vy * t - v.y, o.x + o.vx * t - v.x);
      const off = Math.abs(turn(to, a));
      if (off < least) [want, least] = [a, off];
    }
    return want === null ? c : { ...c, want };
  }

  /** What there is to see of one that is that fast: a clap as it gets there, and then two bright
   * ribbons behind it. `v`: it as it is shown. */
  trails(is: Vehicle, v: Vehicle): void {
    const { fx } = this.game;
    if (!this.hot(is)) {
      this.lit.delete(is);
      return;
    }
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { long, wide } = v.spec.hull;
    if (!this.lit.has(is)) {
      this.lit.add(is);
      clap(fx, v.x - c * long, v.y - s * long, v.z + 12, v.a, v.vx, v.vy);
      this.game.noise('boost', v.x, v.y, is === this.game.me ? 1 : 0.6);
    }
    const m = !this.bout.teams ? M.fireGold : v.team ? M.orange : M.sky;
    for (const side of [-wide, wide])
      ribbon(fx, v.x - c * long * 0.8 - s * side, v.y - s * long * 0.8 + c * side, v.z + 4, m);
  }

  /** Two of them meet: whether that was the end of one. */
  strikes(a: Vehicle, b: Vehicle, x: number, y: number, z: number): boolean {
    const [p, q] = [this.at(a, b), this.at(b, a)];
    if (!p && !q) return false;
    // of two that come at each other like that the faster one has it
    const [by, hit] = p && (!q || a.speed >= b.speed) ? [a, b] : [b, a];
    const { game } = this;
    if (game.fx.seen(x, y)) {
      bang(game.fx, x, y, z + 8, 1.3);
      game.fx.blast(x, y, z + 6, 16, M.puff);
    }
    game.noise('punch', x, y, by === game.me || hit === game.me ? 1 : 0.6);
    // all of it flies on the way it was hit
    [hit.vx, hit.vy] = [hit.vx * 0.3 + by.vx * 0.8, hit.vy * 0.3 + by.vy * 0.8];
    game.wreck(hit, by);
    by.vx *= HOT.keeps;
    by.vy *= HOT.keeps;
    return true;
  }

  /** Whether one is that fast and has the other before its nose. */
  private at(v: Vehicle, o: Vehicle): boolean {
    if (!this.hot(v) || o.safe > 0 || v.safe > 0 || !this.bout.foes(v, o)) return false;
    return Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x))) < HOT.side;
  }

  // ---- against the boards

  /** Nobody gets out: one slides along the edge, and its nose comes round to go along it. */
  keeps(v: Vehicle, dt: number): void {
    const { inside } = this.bout.arena;
    const { long, wide } = v.spec.hull;
    if (inside(v.x, v.y) > long + wide) return;
    const [dx, dy] = [
      inside(v.x + 1, v.y) - inside(v.x - 1, v.y),
      inside(v.x, v.y + 1) - inside(v.x, v.y - 1),
    ];
    const l = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / l, dy / l];
    // how far its hull reaches that way
    const [fx, fy] = [Math.cos(v.a), Math.sin(v.a)];
    const nose = fx * c + fy * s;
    const deep = inside(v.x, v.y) - Math.abs(nose) * long - Math.sqrt(1 - sq(nose)) * wide;
    if (deep > 0) return;
    v.x -= c * deep * 0.3;
    v.y -= s * deep * 0.3;
    const out = v.vx * c + v.vy * s;
    if (out < 0) {
      v.vx -= c * out * (1 + BOARDS.back);
      v.vy -= s * out * (1 + BOARDS.back);
      if (out < -120) {
        this.game.noise('crash', v.x, v.y, Math.min(1, -out / 500));
        this.game.fx.jolt(v.x, v.y, Math.min(4, -out * 0.01));
        this.bout.jarred(v, v.x - c * long, v.y - s * long, v.z + 10, -out);
      }
    }
    const along = turn(v.a, Math.atan2(c, -s));
    const by = Math.abs(along) < Math.PI / 2 ? along : turn(v.a, Math.atan2(-c, s));
    if (nose < 0 && Math.abs(by) < BOARDS.most) v.a += by * Math.min(1, dt * BOARDS.turns);
  }
}
