import type { Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { bows, sinks as foams } from '../fx/breaker';
import { breaks } from '../fx/cod';
import { HELM, HULL } from '../models/breaker';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bout } from './bout';
import { Look } from './breaker-look';
import { crushes } from './crushes';
import type { Game } from './game';
import { BOARDS, Ship } from './ship';
import { smashes } from './smashes';
import type { Vehicle } from './vehicle';
import type { Coming, Mark, Offer, WayOut, Wonder } from './wonder';

/** Every so far it breaks the ice, so big a hole each time, and so much flatter than a ball. */
const OPENS = { each: 78, r: 62, pressed: 0.32 } as const;
/** How big a bite its bow takes out of a house, how high up, and how many rounds that is worth to what
 * is built to last. */
const CUTS = { r: 64, high: 44, hard: 1000 } as const;
/** From how fast on it runs over whoever is before it; how fast it shoves aside whom it does not, and
 * for how many seconds it leaves those alone then. */
const FLATTENS = { from: 140, shoves: 250, spares: 0.5 } as const;
/** What it knocks out of the others' planet, and how many seconds later it may again. */
const RAMS = { part: 0.22, most: 460, says: 'PLANET RAMMED!', every: 4, near: 46 } as const;
/** Whoever is that fast on a boost and rams its side, or has something go up beside it, has so much of
 * its coal burn off: how it can be stopped. */
const STRUCK = { from: 190, by: 0.2, every: 0.6 } as const;
/** One leaps off over its bow at the end: so much faster than it, and so high; so much is in the tank
 * at the least, and for so many seconds nobody gets at them. */
const LEAPS = { fast: 110, up: 235, tank: 0.5, safe: 0.9 } as const;
/** How it goes down: in how many seconds, how deep, how far its bow comes up. */
const SINKS = { for: 2.4, slows: 1.6, deep: 190, rears: 0.62 } as const;
/** After so many seconds the next one comes up through the ice where it lay at first: that cracks for
 * so long before, and so fast it comes. How far it pushes whoever is there, and how hard. */
const RISES = { after: 13, warns: 1.1, for: 0.75, reach: 270, hard: 900, throws: 330 } as const;
/** What those nobody drives see in it: how many cubes; from how many seconds on, and until how many
 * before the end; how full they may be; how long each side leaves it alone after one was taken, by
 * whoever drives, by somebody else, by one of their own; how much less it is worth to a side for each
 * turn it had more than the other, and how much more at the most for one it had less. */
const SEEMS = {
  ...{ cubes: 260, first: 22, last: 12, full: 170, driver: 3, others: 9, own: 24 },
  ...{ even: 0.45, most: 1.35 },
} as const;
/** Where one of those steers it: what part of a planet that is worth to them, and how many cubes at the
 * most; how many somebody is worth beside what they have on, and how much of that if somebody drives
 * them; how far they look for things to run down, and what is worth that. */
const AIMS = {
  ...{ planet: 0.25, most: 480, foe: 60, driven: 0.6, sees: 900, worth: 60, turns: 1.3 },
  ...{ least: 200 },
} as const;
/** From how many seconds away one gets out of its way, and how much room one leaves. */
const SHUNS = { from: 1.3, room: 26, sees: 2.2 } as const;
/** Each is asked for this often, in steps. */
const EACH = 4;

const DOES = ['waits', 'boards', 'sails', 'sinks', 'away', 'rises'] as const;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/**
 * The icebreakers of the lake, one in each half, frozen in. Whoever drives into one has it: up they go
 * on its bridge, and for some seconds it goes where they point. It breaks the ice as it goes, runs down
 * whatever is in its way, and with its bow it takes a good piece out of the others' planet; what it
 * breaks is whoever's that steers it. When its coal is burnt they leap off over its bow and it goes
 * down, and some time later the next one comes up through the ice where it lay.
 */
export class Breakers implements Wonder {
  readonly tips = ['Drive into the ship: it is yours to steer'] as const;
  readonly rain = null;
  readonly all: readonly Ship[];
  private readonly look: Look;
  /** Which of them each of those nobody drives is after, in the order of the game's vehicles; until
   * when each side leaves them alone, and how many turns it has had. */
  private readonly means: (Ship | null)[] = [];
  private readonly rests: number[] = Array.from({ length: 8 }, () => SEEMS.first);
  private readonly turns: number[] = Array.from({ length: 8 }, () => 0);
  /** Until when each is not shoved once more, and each ship not struck. */
  private readonly spared: number[] = [];
  private readonly held = new WeakMap<Ship, number>();
  private tick = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    hulls: readonly Solid[],
  ) {
    const inside = (x: number, y: number): number => bout.arena.inside(x, y);
    this.all = hulls.map((s) => {
      const { x, y, m } = s;
      return new Ship(s, { x, y, a: Math.atan2(m[1]!, m[0]!) }, inside);
    });
    this.look = new Look(game);
  }

  // ---- how it is with them

  get movers(): readonly object[] {
    return this.all;
  }

  private get sailing(): Ship | undefined {
    return this.all.find((o) => o.does === 'sails');
  }

  get bound(): number | null {
    return this.sailing ? -1 : null;
  }

  get going(): boolean {
    return this.all.some((o) => o.does === 'sails' || o.does === 'boards');
  }

  get urges(): string | null {
    const { me, deeds } = this.game;
    if (!(me.taken instanceof Ship) || deeds.of('sail') > 2) return null;
    return this.bout.teams ? 'Steer it into their planet' : 'Run them all down';
  }

  *marks(): Generator<Mark> {
    for (const { does, x, y, who } of this.all) {
      if (does === 'waits') yield { x, y, r: 3.4, whose: -1, does };
      else if (does === 'boards' || does === 'sails')
        yield { x, y, r: 4.8, whose: who, does: 'loose' };
    }
  }

  // ---- what those make of it whom nobody drives

  offers(v: Vehicle): Offer | null {
    const { game, bout, means } = this;
    const who = game.vehicles.indexOf(v);
    means[who] = null;
    const { clock } = game.race;
    if (clock < this.rests[v.team]! || bout.left < SEEMS.last || this.going) return null;
    if (bout.teams && v.load!.n > SEEMS.full) return null;
    let least = Infinity;
    let is: Ship | null = null;
    for (const o of this.all) {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (o.does === 'waits' && far < least) [is, least] = [o, far];
    }
    const cubes = SEEMS.cubes * (bout.teams ? this.fair(v.team) : 1);
    if (!is || cubes <= 0) return null;
    means[who] = is;
    return { x: is.x, y: is.y, cubes, lit: false };
  }

  /** How much of what it is worth it is to a side, so that each has about as many turns at it. */
  private fair(team: number): number {
    const more = this.turns[team]! - this.turns[1 - team]!;
    return clamp(1 - SEEMS.even * more, 0, SEEMS.most);
  }

  still(x: number, y: number): boolean {
    return this.all.some((o) => o.does === 'waits' && Math.hypot(o.x - x, o.y - y) < 60);
  }

  /** The ship that is about to run somebody down: in how many seconds, and how far off to the side of
   * its way they are. */
  private before(v: Vehicle, room: number): { ship: Ship; in: number; off: number } | null {
    for (const ship of this.all) {
      if (ship.does !== 'sails' || !this.bout.foes(ship.by!, v)) continue;
      const [on, off] = ship.sees(v.x, v.y);
      const far = on - HULL.bow;
      if (on < 0 || Math.abs(off) > HULL.half + v.spec.hull.long + room) continue;
      const secs = Math.max(0, far) / Math.max(80, ship.v);
      if (secs < SHUNS.sees) return { ship, in: secs, off };
    }
    return null;
  }

  comes(v: Vehicle): Coming | null {
    const at = this.before(v, 0);
    return at && { x: at.ship.x, y: at.ship.y, in: at.in };
  }

  dodges(v: Vehicle): WayOut | null {
    const at = this.before(v, SHUNS.room);
    if (!at || at.in > SHUNS.from) return null;
    return { a: at.ship.a + (at.off < 0 ? -1 : 1) * 1.25 };
  }

  /** Whether one of them is in the way from one place to another. Whoever steers it stands on top. */
  bars([x, y, z]: Vec3, [tx, ty, tz]: Vec3): boolean {
    for (const ship of this.all) {
      if (ship.does === 'away' || ship.by === this.game.me || ship.z < -60) continue;
      if (Math.hypot(ship.x - x, ship.y - y) > 520) continue;
      const n = 12;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const [on, off] = ship.sees(x + (tx - x) * k, y + (ty - y) * k);
        const pz = z + (tz - z) * k - ship.z;
        if (Math.abs(off) > Ship.half(on)) continue;
        if (pz < (on < 0 && on > -140 ? HELM.high : 58)) return true;
      }
    }
    return false;
  }

  // ---- who takes one, and where they go with it

  rammed(v: Vehicle, speed: number, s: Solid): boolean {
    const ship = this.all.find((o) => o.hull === s);
    const who = this.game.vehicles.indexOf(v);
    if (!ship || ship.does !== 'waits' || this.bout.over || !v.alive || v.taken) return false;
    if (!v.driven && (this.means[who] !== ship || this.going)) return false;
    if (speed < 25) return false;
    const { game } = this;
    game.world.remove(ship.hull);
    ship.takes(v, who);
    this.turns[v.team]!++;
    for (const [k, until] of this.rests.entries()) {
      const rests = v.driven ? SEEMS.driver : k === v.team ? SEEMS.own : SEEMS.others;
      this.rests[k] = Math.max(until, game.race.clock + rests);
    }
    this.off(ship);
    game.did(v, 'sail');
    game.noise('foghorn', ship.x, ship.y);
    game.noise('ice', ship.x, ship.y);
    game.fx.jolt(ship.x, ship.y, 5);
    if (v === game.me) game.felt = Math.max(game.felt, 0.7);
    return true;
  }

  hit(): void {
    // it is of iron
  }

  /** The ice that held it flies off to all sides. */
  private off(ship: Ship): void {
    const { game } = this;
    game.world.near(ship.x, ship.y, 60, (o) => {
      if (o.model.name === 'breaker-ice') game.world.remove(o);
    });
    for (const on of [-150, -60, 30, 120])
      for (const s of [-1, 1]) {
        const [x, y] = ship.at(on, s * Ship.half(on));
        breaks(game.fx, x, y, 30, 0, 0, 0.32);
      }
  }

  /** There was a blast: it costs whoever steers one that is near some of their coal. */
  blown(x: number, y: number, _z: number, r: number, by: Vehicle | null): void {
    for (const ship of this.all) {
      if (ship.does !== 'sails') continue;
      if (by && !this.bout.foes(by, ship.by!)) continue;
      const [on, off] = ship.sees(x, y);
      const far = Math.max(Math.abs(on) - HULL.bow, Math.abs(off) - HULL.half);
      if (far < r) this.struck(ship, x, y);
    }
  }

  private struck(ship: Ship, x: number, y: number): void {
    const { game } = this;
    if (game.time < (this.held.get(ship) ?? 0)) return;
    this.held.set(ship, game.time + STRUCK.every);
    const v = ship.by!;
    v.boost = Math.max(0, v.boost - STRUCK.by);
    const slower = 0.6;
    [v.vx, v.vy] = [v.vx * slower, v.vy * slower];
    game.noise('clang', x, y);
    game.fx.jolt(x, y, 5);
    if (game.fx.seen(x, y)) game.fx.sparks(x, y, 30, 18, 0, 0);
    if (v === game.me) game.felt = 1;
  }

  /** Where one of those nobody drives goes with it: to what there is the most to be had of, the sooner
   * the better. */
  private aims(ship: Ship): void {
    const { game, bout } = this;
    const v = ship.by!;
    let best = 0;
    let to: number | null = null;
    const weighs = (x: number, y: number, cubes: number): void => {
      const a = Math.atan2(y - ship.y, x - ship.x);
      const far = Math.hypot(x - ship.x, y - ship.y);
      const off = Math.abs(turn(ship.a, a));
      // what is beside it is not to be got at
      if (far < 380 && off > 0.9) return;
      const worth = cubes / (0.7 + far / 330 + off * AIMS.turns);
      if (worth > best) [best, to] = [worth, a];
    };
    for (const p of bout.planets)
      if (p.k !== v.team && p.n > AIMS.least && game.time > ship.raided + RAMS.every)
        weighs(p.x, p.y, Math.min(AIMS.most, p.n * AIMS.planet) + 60);
    for (const o of game.vehicles) {
      if (!o.alive || o.taken || o.safe > 0 || !bout.foes(v, o)) continue;
      const t = Math.min(1.6, Math.hypot(o.x - ship.x, o.y - ship.y) / 380);
      const [x, y] = [o.x + o.vx * t, o.y + o.vy * t];
      if (bout.housed(o, x, y)) continue;
      weighs(x, y, (o.load!.n + AIMS.foe) * (o.driven ? AIMS.driven : 1));
    }
    game.world.near(ship.x, ship.y, AIMS.sees, (o) => {
      const { hold, launches } = o.model.kind;
      if (o.gone || hold === 'none' || launches || bout.rim(o)) return;
      const worth = bout.scrap.worth(o);
      if (worth > AIMS.worth) weighs(o.x, o.y, worth);
    });
    if (to !== null) ship.want = to;
  }

  // ---- so many seconds on

  step(dt: number): void {
    this.tick++;
    for (const ship of this.all) {
      ship.t += dt;
      const { does, t } = ship;
      if (does === 'boards') {
        if (ship.by!.held >= BOARDS.for) this.sets(ship);
      } else if (does === 'sails') this.sails(ship, dt);
      else if (does === 'sinks') this.sinks(ship, dt);
      else if (does === 'away' && t > RISES.after) this.cracks(ship, dt);
      else if (does === 'rises') this.rises(ship);
    }
  }

  /** Off it goes. */
  private sets(ship: Ship): void {
    ship.want = ship.a;
    ship.to('sails');
    const { x, y } = ship;
    this.game.noise('foghorn', x, y, 1, 2);
    this.opens(ship, -80);
    this.opens(ship, 40);
  }

  private sails(ship: Ship, dt: number): void {
    const v = ship.by!;
    if (!v.alive) {
      this.goes(ship);
      return;
    }
    v.safe = Math.max(v.safe, 0.05);
    ship.follows();
    ship.s += ship.v * dt;
    if (ship.s > OPENS.each) {
      ship.s -= OPENS.each;
      this.opens(ship, 40);
    }
    if (this.tick % EACH === 0) this.ploughs(ship);
    this.meets(ship);
    this.raids(ship);
    if (!v.driven && this.tick % 24 === 0) this.aims(ship);
    if (v.boost <= 0 || ship.asks) this.leaves(ship);
  }

  /** The ice breaks under it. */
  private opens(ship: Ship, on: number): void {
    const { game } = this;
    const [x, y] = ship.at(on);
    if (this.bout.arena.inside(x, y) < OPENS.r + 20) return;
    game.digs(x, y, 0, OPENS.r, OPENS.pressed);
    this.bout.scrap.wake(x, y, OPENS.r + 8);
    const [bx, by] = ship.at(HULL.bow * 0.86);
    const [c, s] = [Math.cos(ship.a), Math.sin(ship.a)];
    bows(game.fx, bx, by, HULL.half, c * ship.v, s * ship.v);
    game.noise('ice', x, y, 0.5, 0.8);
    game.world.scare(bx, by, 160);
  }

  /** Whatever stands or lies before its bow goes to pieces. */
  private ploughs(ship: Ship): void {
    const { game, who } = { game: this.game, who: ship.who };
    const is = (x: number, y: number, half: number): boolean => {
      const [on, off] = ship.sees(x, y);
      return on > -60 && on < HULL.bow + half && Math.abs(off) < Ship.half(on - half) + half * 0.7;
    };
    const [x, y] = ship.at(60);
    const { r, high, hard } = CUTS;
    const v = ship.by!;
    const into = (o: { x: number; y: number }): readonly [number, number] => {
      const [on, off] = ship.sees(o.x, o.y);
      return ship.at(Math.min(HULL.bow, on), clamp(off, -HULL.half, HULL.half));
    };
    crushes(game, who, { x, y, r: 230, is }, { r, high, hard }, [v.vx, v.vy], into);
  }

  /** Those who are in its way, or beside it. */
  private meets(ship: Ship): void {
    const { game, bout } = this;
    const by = ship.by!;
    const c = Math.cos(ship.a);
    const s = Math.sin(ship.a);
    for (const [i, o] of game.vehicles.entries()) {
      if (o === by || !o.alive || o.away || o.taken || o.up > 56) continue;
      if (Math.abs(o.x - ship.x) > 280 || Math.abs(o.y - ship.y) > 280) continue;
      const [on, off] = ship.sees(o.x, o.y);
      const { wide, long } = o.spec.hull;
      const half = Ship.half(on - wide) + wide;
      if (on > HULL.bow + wide || on < -200 - wide || Math.abs(off) > half) continue;
      const side = off < 0 ? -1 : 1;
      const foe = bout.foes(by, o) && !bout.housed(o, o.x, o.y);
      // how fast they come at its side by themselves
      const own = -side * (o.vy * c - o.vx * s);
      if (foe && own > STRUCK.from && on < HULL.bow * 0.7 && bout.smash.hot(o)) {
        this.struck(ship, o.x, o.y);
        this.shoves(ship, o, i, side, 1);
      } else if (foe && ship.v > FLATTENS.from && on > 0 && o.safe <= 0) this.flattens(ship, o);
      else if (game.time > (this.spared[i] ?? 0)) this.shoves(ship, o, i, side, 0.6);
      else {
        // it goes by them
        const out = half - Math.abs(off) + long * 0.02;
        o.x -= s * side * out * 0.5;
        o.y += c * side * out * 0.5;
      }
    }
  }

  private flattens(ship: Ship, o: Vehicle): void {
    const { game } = this;
    const by = ship.by!;
    if (game.fx.seen(o.x, o.y)) bang(game.fx, o.x, o.y, o.z + 10, 1.4);
    game.noise('punch', o.x, o.y);
    [o.vx, o.vy] = [by.vx * 0.9, by.vy * 0.9];
    game.wreck(o, by, 'RUN DOWN');
    if (by === game.me) game.felt = 1;
  }

  private shoves(ship: Ship, o: Vehicle, i: number, side: number, loud: number): void {
    const { game } = this;
    const [c, s] = [Math.cos(ship.a), Math.sin(ship.a)];
    const { shoves, spares } = FLATTENS;
    o.vx = c * ship.v * 0.5 - s * side * shoves;
    o.vy = s * ship.v * 0.5 + c * side * shoves;
    o.toss(60, 0, side * 1.1);
    this.spared[i] = game.time + spares;
    game.noise('crash', o.x, o.y, loud);
    if (o === game.me) game.felt = Math.max(game.felt, 0.6);
  }

  /** Its bow goes into what the others have at home. */
  private raids(ship: Ship): void {
    const { game, bout } = this;
    const v = ship.by!;
    if (game.time < ship.raided + RAMS.every) return;
    const [x, y] = ship.at(HULL.bow * 0.7);
    for (const p of bout.planets) {
      if (p.k === v.team || !p.n || Math.hypot(p.x - x, p.y - y) > p.r + RAMS.near) continue;
      ship.raided = game.time;
      const [c, s] = [Math.cos(ship.a), Math.sin(ship.a)];
      smashes(game, p, ship.who, c * 330, s * 330, RAMS);
    }
  }

  /** Its coal is burnt, or they have had enough of it: off they leap, over its bow. */
  private leaves(ship: Ship): void {
    const { game } = this;
    const v = ship.by!;
    const fast = ship.v + LEAPS.fast;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    [v.vx, v.vy, v.vz] = [c * fast, s * fast, LEAPS.up];
    v.z = v.up = HELM.high + 4;
    v.flying = true;
    v.boost = Math.max(ship.tank, LEAPS.tank);
    v.safe = Math.max(v.safe, LEAPS.safe);
    game.noise('jump', v.x, v.y);
    this.goes(ship);
  }

  /** It is nobody's any more, and goes down. */
  private goes(ship: Ship): void {
    const { game } = this;
    const v = ship.by!;
    [v.taken, v.held, v.spin] = [null, 0, 0];
    ship.by = null;
    ship.to('sinks');
    this.opens(ship, -100);
    this.opens(ship, 110);
    game.noise('foghorn', ship.x, ship.y, 0.8, 0.8);
  }

  private sinks(ship: Ship, dt: number): void {
    const { game } = this;
    const { for: takes, slows, deep, rears } = SINKS;
    ship.v *= 1 - slows * dt;
    if (this.bout.arena.inside(...ship.at(HULL.bow)) < 40) ship.v = 0;
    ship.x += Math.cos(ship.a) * ship.v * dt;
    ship.y += Math.sin(ship.a) * ship.v * dt;
    const k = clamp((ship.t - 0.3) / (takes - 0.3), 0, 1);
    ship.z = -deep * k * k;
    ship.pitch = -rears * k;
    if (this.tick % 12 === 0) foams(game.fx, ...ship.at(-90 + 240 * k), 60);
    if (this.tick % 60 === 1) game.noise('splash', ship.x, ship.y, 0.8);
    if (ship.t < takes) return;
    ship.who = -1;
    ship.to('away');
  }

  /** Something big is under the ice where the next one comes up: whoever is there had better not be. */
  private cracks(ship: Ship, dt: number): void {
    const { game } = this;
    const { x, y, a } = ship.home;
    if (ship.t - dt <= RISES.after) {
      [ship.x, ship.y, ship.a, ship.pitch, ship.z] = [x, y, a, 0, -SINKS.deep];
      game.noise('ice', x, y);
    }
    const much = (ship.t - RISES.after) / RISES.warns;
    if (this.tick % 9 === 0) {
      const [px, py] = ship.at((game.roll() - 0.5) * 320, (game.roll() - 0.5) * 90);
      breaks(game.fx, px, py, 16, 0, 0, 0.1 + much * 0.1);
      game.fx.jolt(x, y, 1.5);
    }
    this.pushes(ship, RISES.hard * much * dt);
    if (much >= 1) this.breaksOut(ship);
  }

  private pushes(ship: Ship, hard: number): void {
    for (const v of this.game.vehicles) {
      if (!v.alive || v.away || v.up > 60) continue;
      const [on, off] = ship.sees(v.x, v.y);
      if (Math.abs(on) > RISES.reach || Math.abs(off) > HULL.half + 70) continue;
      const side = off < 0 ? -1 : 1;
      v.vx -= Math.sin(ship.a) * side * hard;
      v.vy += Math.cos(ship.a) * side * hard;
    }
  }

  /** Up it comes, and whoever is still there goes up with the ice. */
  private breaksOut(ship: Ship): void {
    const { game } = this;
    const { world } = game;
    for (const v of game.vehicles) {
      if (!v.alive || v.away || v.up > 60) continue;
      const [on, off] = ship.sees(v.x, v.y);
      if (Math.abs(on) > 220 || Math.abs(off) > HULL.half + 24) continue;
      const side = off < 0 ? -1 : 1;
      const hard = RISES.throws * Math.sqrt(v.spec.mass);
      v.knock(v.x, v.y, -Math.sin(ship.a) * side * hard, Math.cos(ship.a) * side * hard);
      v.toss(130, 0, 0);
      if (v === game.me) game.felt = 1;
    }
    const under: Solid[] = [];
    world.near(ship.x, ship.y, 210, (o) => {
      const [on, off] = ship.sees(o.x, o.y);
      if (o.model.kind.hold === 'none' || Math.abs(off) > Ship.half(on) + 14) return;
      under.push(o);
    });
    for (const o of game.pieces.all) {
      const [on, off] = ship.sees(o.px, o.py);
      if (!o.gone && Math.abs(off) < Ship.half(on) + 14) under.push(o);
    }
    for (const o of under) game.ruins.crumble(o);
    this.off(ship);
    game.fx.jolt(ship.x, ship.y, 6);
    game.noise('landing', ship.x, ship.y, 0.8);
    game.noise('foghorn', ship.x, ship.y, 0.6);
    ship.to('rises');
  }

  private rises(ship: Ship): void {
    const { game } = this;
    const { world } = game;
    const k = Math.min(1, ship.t / RISES.for);
    // a little too far, and back
    ship.z = -SINKS.deep * (1 - k) * (1 - k) + Math.sin(k * Math.PI) * 16;
    ship.pitch = -0.34 * (1 - k);
    if (k < 1) return;
    [ship.z, ship.pitch] = [0, 0];
    ship.to('waits');
    ship.hull = new Solid(world.model('icebreaker'), ship.frame());
    world.adds(ship.hull);
    world.land.fill(ship.x, ship.y, 40);
    game.noise('land', ship.x, ship.y);
  }

  draw(r: Renderer): void {
    for (const ship of this.all) this.look.draw(r, ship);
  }

  *print(): Generator<number> {
    yield this.rests[0]! + this.turns[0]! - this.turns[1]!;
    for (const { does, t, x, y, a, s } of this.all) {
      yield DOES.indexOf(does);
      yield t + a + s;
      yield x + y;
    }
  }
}
