import { M } from '../engine/materials';
import { apply, chain, rotation, translation, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { burns, pops } from '../fx/arsenal';
import { glows, roars } from '../fx/tricks';
import type { Game } from '../game/game';
import type { Prey, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';
import { SHELL } from '../models/gear';
import { turn } from '../world/course';
import { blow, open, type Blow } from './blow';
import type { Gear } from './gear';
import { TRICKS } from './table';
import { Lasting, type Run } from './trick';

/** Its barrel glows for so long before it goes off: that is seen, and heard, by whoever it points at. */
const WARMS = 0.4;
/** The turret goes round to where they are; how far on from there it swings at the last moment, to where
 * they will be. */
const LEADS = 0.5;
/** How a shell flies: how fast, on top of how fast its tank goes; for how long at the most; how near to
 * somebody's hull it goes off, and no further under or over them than so; and how near to one in a bubble. */
const FLIES = { fast: 1000, for: 1.2, near: 15, over: 12, skin: 30 } as const;
/** What comes of it for whoever it strikes; and how big a blast it is for all about them. */
const BLOW: Blow = { part: 0.5, least: 38, hard: 340, spoils: 0.8, off: 460, up: 205, harm: 0.4 };
const BLAST = 25;
/** How hard it throws back the tank itself. */
const BACK = { on: 150, tips: -2.4 } as const;
/** How big it is drawn. */
const BIG = 1.3;

interface Shell {
  readonly by: Vehicle;
  /** Whom it was meant for, and how fast it goes. */
  readonly on: Vehicle | null;
  readonly v: Vec3;
  readonly a: number;
  x: number;
  y: number;
  z: number;
  age: number;
  /** How far beside its way it is shown, less and less: it leaves a tank that is shown where it will be. */
  offX: number;
  offY: number;
}

interface Shoots extends Run {
  done: boolean;
}

/** The gun of the tank, which nobody else has one of: one great shell, straight at whoever its turret has
 * turned to. */
export class Gun extends Lasting<Shoots> {
  readonly shells: Shell[] = [];

  constructor(
    game: Game,
    private readonly gear: Gear,
  ) {
    super(game);
  }

  lets(v: Vehicle): void {
    const { time } = this.game;
    this.all.push({ v, at: time, till: time + WARMS + 0.3, done: false });
    this.game.noise('charge', v.x, v.y, v === this.game.me ? 1 : 0.8);
  }

  protected goes(r: Shoots): void {
    if (r.done || this.age(r) < WARMS) return;
    r.done = true;
    this.shoots(r.v);
  }

  /** Whom the turret of one is turned to, if it is somebody. */
  private aimed({ prey }: Vehicle): Vehicle | null {
    return prey && 'load' in prey && prey.alive ? (prey as Vehicle) : null;
  }

  /** The turret is on somebody, and near enough to where they will be. */
  apt(v: Vehicle): boolean {
    const o = this.aimed(v);
    if (!o || !open(this.game, v, o)) return false;
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    const { least = 0, far: most } = TRICKS.tank.use;
    if (far < least || far > most) return false;
    return Math.abs(turn(v.a + v.aim, Math.atan2(o.y - v.y, o.x - v.x))) < LEADS;
  }

  /** Which way the turret of one has to point for a shell to be where somebody is by then. */
  private leads(v: Vehicle, o: Prey): number {
    const [dx, dy] = [o.x - v.x, o.y - v.y];
    const t = Math.max(0, Math.hypot(dx, dy) - v.spec.big.mouths[0]![0]) / FLIES.fast;
    const way = Math.atan2(dy + (o.vy - v.vy) * t, dx + (o.vx - v.vx) * t);
    const on = turn(v.a + v.aim, way);
    return v.aim + Math.max(-LEADS, Math.min(LEADS, on));
  }

  private shoots(v: Vehicle): void {
    const { game } = this;
    const { prey } = v;
    if (prey?.alive) v.aim = this.leads(v, prey);
    const [x, y, z] = v.muzzle(v.spec.big);
    const a = v.a + v.aim;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const far = prey?.alive ? Math.hypot(prey.x - x, prey.y - y) : 500;
    const up = prey?.alive ? prey.z + prey.spec.mid - z : 14 - z;
    const t = far / FLIES.fast;
    const [px, py] = v === game.me ? game.ahead.at(x, y) : [x, y];
    this.shells.push({
      by: v,
      on: this.aimed(v),
      v: [c * FLIES.fast + v.vx, s * FLIES.fast + v.vy, Math.max(-160, Math.min(260, up / t))],
      a,
      x,
      y,
      z,
      age: 0,
      offX: px - x,
      offY: py - y,
    });
    const { mass } = v.spec;
    v.knock(v.x, v.y, -c * BACK.on * mass, -s * BACK.on * mass);
    v.toss(34, BACK.tips * Math.cos(v.aim), 0);
    roars(game.fx, px, py, z, c, s, game.world.land.top(v.x, v.y));
    game.noise('blast', x, y, v === game.me ? 1 : 0.7);
    game.fx.jolt(x, y, 7);
    game.world.gust(x, y, 12, game.time);
    if (v === game.me) game.felt = 1;
  }

  override step(dt: number): void {
    super.step(dt);
    for (const m of [...this.shells]) this.flies(m, dt);
  }

  private flies(m: Shell, dt: number): void {
    const { game } = this;
    m.age += dt;
    const [ax, ay, az] = [m.x, m.y, m.z];
    const floor = game.world.surface(m.x, m.y) + 7;
    m.x += m.v[0] * dt;
    m.y += m.v[1] * dt;
    // it skims the ground rather than go into it
    m.z = Math.max(floor, m.z + m.v[2] * dt);
    [m.offX, m.offY] = [m.offX * 0.93, m.offY * 0.93];
    const met = game.meet(ax, ay, az, m.x, m.y, m.z, m.by);
    const near = this.near(m);
    if (met || near) {
      const t = met?.t ?? 1;
      const at: Vec3 = [ax + (m.x - ax) * t, ay + (m.y - ay) * t, az + (m.z - az) * t];
      const v = met && 'v' in met ? met.v : near;
      this.gone(m);
      this.strikes(m, v, at);
      return;
    }
    if (m.age > FLIES.for || game.bout!.arena.inside(m.x, m.y) < 4) {
      this.gone(m);
      pops(game.fx, m.x, m.y, m.z);
      game.noise('blast', m.x, m.y, 0.6);
      return;
    }
    if (!game.fx.seen(m.x, m.y)) return;
    const [c, s] = [Math.cos(m.a), Math.sin(m.a)];
    const at: Vec3 = [m.x + m.offX - c * 14, m.y + m.offY - s * 14, m.z];
    const [hue, flame] = [game.bout!.colour(m.by), game.sides.flame(m.by)];
    burns(game.fx, at, c, s, FLIES.fast * dt, hue, flame, 0.9);
  }

  private gone(m: Shell): void {
    this.shells.splice(this.shells.indexOf(m), 1);
  }

  /** Whoever it is near enough to: one jumps over it. */
  private near(m: Shell): Vehicle | null {
    for (const o of this.game.vehicles) {
      const { game } = this;
      if (!o.alive || o.safe > 0 || !game.foes(m.by, o) || game.bout!.housed(o, o.x, o.y)) continue;
      const { long, wide, high } = o.spec.hull;
      if (m.z < o.z - FLIES.over || m.z > o.z + high + FLIES.over) continue;
      const [dx, dy] = [m.x - o.x, m.y - o.y];
      const [c, s] = [Math.cos(o.a), Math.sin(o.a)];
      const [u, w] = [Math.abs(dx * c + dy * s) - long, Math.abs(dy * c - dx * s) - wide];
      // it does not get through the skin of a bubble
      const near = game.bout!.tricks.shields(o) ? FLIES.skin : FLIES.near;
      if (Math.max(u, w) < near) return o;
    }
    return null;
  }

  private strikes(m: Shell, v: Vehicle | null, [x, y, z]: Vec3): void {
    const { game } = this;
    game.blast(x, y, z, BLAST, m.by, v ?? undefined);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 8, 1.4);
    if (v) blow(game, m.by, v, BLOW, m.a);
    if (m.by === game.me) game.felt = Math.max(game.felt, 0.6);
  }

  /** One is on its way to somebody, or about to be: where from, and in how many seconds. */
  comes(v: Vehicle): Coming | null {
    let first: Coming | null = null;
    const tell = (x: number, y: number, t: number): void => {
      if (!first || t < first.in) first = { x, y, in: t };
    };
    for (const r of this.all)
      if (!r.done && this.aimed(r.v) === v) {
        const { x, y } = r.v;
        tell(x, y, WARMS - this.age(r) + Math.hypot(v.x - x, v.y - y) / FLIES.fast);
      }
    for (const m of this.shells) {
      if (m.on !== v) continue;
      const [dx, dy] = [v.x - m.x, v.y - m.y];
      const on = dx * Math.cos(m.a) + dy * Math.sin(m.a);
      if (on > 0) tell(m.x, m.y, on / FLIES.fast);
    }
    return first;
  }

  draw(r: Renderer): void {
    const { game, gear } = this;
    for (const k of this.all) {
      if (k.done) continue;
      const v = game.shown(k.v);
      const { part, mouths } = v.spec.big;
      const at = apply(v.settle().part(part).m, mouths[0]!);
      glows(r, game.fx, at, this.age(k) / WARMS, game.time);
    }
    for (const { x, y, z, a, age, offX, offY } of this.shells) {
      const m = chain(
        translation(x + offX, y + offY, z),
        rotation(2, a),
        rotation(0, age * 9),
        translation((-SHELL.long / 2) * BIG, (-SHELL.wide / 2) * BIG, (-SHELL.wide / 2) * BIG),
      );
      for (let i = 0; i < 12; i++) m[i]! *= BIG;
      r.draw(gear.piece('shell'), m);
      r.halos.add(x + offX, y + offY, z, 70, 0, 0, M.fireGold, 0.7);
    }
  }

  override *print(): Generator<number> {
    yield* super.print();
    for (const { x, y, z } of this.shells) {
      yield x;
      yield y;
      yield z;
    }
  }
}
