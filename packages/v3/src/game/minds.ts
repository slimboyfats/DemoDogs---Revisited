import { charge } from '../fx/cats';
import { turn } from '../world/course';
import type { Small } from './cats';
import type { Game } from './game';
import { Rival, type Sight } from './rival';
import type { GunSpec } from './specs';
import { idle, type Controls, type Vehicle } from './vehicle';
import { Way } from './way';

/** What somebody does with its hands, be it a dog or a cat. */
export interface Mind {
  drive(v: Vehicle, on: Sight): Controls;
  /** Forget what it was about: it was put somewhere else. */
  reset(): void;
}

/** How a cat shoots: the seconds it takes to make up its mind, those its muzzle lights up for, how
 * long it shoots then, and how long it is quiet after. */
export interface Manner {
  readonly sees: number;
  readonly warms: number;
  readonly bursts: number;
  readonly rests: number;
}

const TOWER: Manner = { sees: 0.5, warms: 0.5, bursts: 0.75, rests: 1.5 };
const PIT: Manner = { sees: 0.3, warms: 0.45, bursts: 1.05, rests: 1.3 };
const TANK: Manner = { sees: 0.5, warms: 0.4, bursts: 0.7, rests: 1.9 };
const WALKER: Manner = { sees: 0.4, warms: 0.4, bursts: 0.8, rests: 1.6 };
const BUGGY: Manner = { sees: 0.2, warms: 0.35, bursts: 0.6, rests: 1.3 };

/** Seconds a big gun lights up before it goes off. */
const WARNS = 0.7;

/** One that has made up its mind lets it be seen before it shoots. */
export class Paw {
  private quiet: number;
  private warm = 0;
  private left = 0;
  private said = false;

  constructor(
    private readonly game: Game,
    private readonly how: Manner,
    own: number,
  ) {
    this.quiet = how.sees + own * 0.6;
  }

  /** Whether it shoots now, at whoever its gun is turned to. */
  pull(
    v: Vehicle,
    on: Sight,
    gun: Pick<GunSpec, 'part' | 'mouths' | 'twin'> = v.spec.gun,
  ): boolean {
    const { how, game } = this;
    const { dt } = on;
    if (this.left > 0) {
      this.left -= dt;
      return true;
    }
    if (this.warm > 0) {
      this.warm -= dt;
      lights(game, v, gun, 1 - this.warm / how.warms, 3.4);
      if (this.warm <= 0) this.left = how.bursts;
      return false;
    }
    this.quiet -= dt;
    if (this.quiet > 0) return false;
    this.quiet = 0.15;
    if (!v.armed || !game.mission?.sees(v, on)) return false;
    this.quiet = (how.rests * (0.8 + game.roll() * 0.5)) / game.rivals;
    this.warm = how.warms;
    // a dog!
    if (!this.said) game.bark(v, 0.8);
    this.said = true;
    return false;
  }
}

/** Light gathers in the mouths of a gun. */
export function lights(
  game: Game,
  v: Vehicle,
  gun: Pick<GunSpec, 'part' | 'mouths' | 'twin'>,
  k: number,
  size: number,
): void {
  const n = Math.min(2, gun.mouths.length);
  for (let i = 0; i < n; i++) charge(game.fx, ...v.muzzle(gun), size, k, v.vx, v.vy);
}

/** In a tower or a pit: it looks round, and shoots. */
class Gunner implements Mind {
  private readonly paw: Paw;

  constructor(game: Game, how: Manner, own: number) {
    this.paw = new Paw(game, how, own);
  }

  reset(): void {}

  drive(v: Vehicle, on: Sight): Controls {
    return { ...idle(), fire: this.paw.pull(v, on) };
  }
}

/** How far a radar sees, seconds between two that it has thrown at whoever that is, how long one is
 * on its way, how big it is, and from how far off it comes. */
const CALLS = { sees: 600, every: 3.6, takes: 1.7, r: 15, far: 620, high: 170 } as const;

/** It sees whoever comes near, and has hairballs thrown at them from far away. */
class Spotter implements Mind {
  private next: number;

  constructor(
    private readonly game: Game,
    own: number,
  ) {
    this.next = 1.4 + own;
  }

  reset(): void {}

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    this.next -= on.dt;
    if (this.next > 0) return idle();
    this.next = 0.4;
    const o = game.mission?.nearest(v, CALLS.sees);
    if (!o) return idle();
    this.next = CALLS.every * (0.8 + game.roll() * 0.4);
    // to where one will be who goes on as they do, or not quite
    const soon = CALLS.takes * (0.55 + game.roll() * 0.5);
    const wild = (): number => (game.roll() - 0.5) * 70;
    const [x, y] = [o.x + o.vx * soon + wild(), o.y + o.vy * soon + wild()];
    const a = game.roll() * Math.PI;
    game.lobs.throw(
      v,
      [x + Math.cos(a) * CALLS.far, y + Math.sin(a) * CALLS.far, CALLS.high],
      x,
      y,
      CALLS.takes,
      CALLS.r,
    );
    game.mission?.warns('seen', { text: 'THE RADAR SEES YOU', tone: 'bad' });
    return idle();
  }
}

/** How far a tank and a walker would like to be from whom they fight, and how far they go from where
 * they were put. */
const KEEPS = { tank: 185, mech: 165, least: 0.72, home: 300 } as const;

/** Keeps watch over a place: it comes for whoever is about, but not far. */
abstract class Guard implements Mind {
  protected readonly way: Way;
  private readonly home: readonly [number, number];
  protected side: number;
  private turns = 2;

  constructor(
    protected readonly game: Game,
    v: Vehicle,
    protected readonly keeps: number,
    own: number,
  ) {
    this.way = new Way(game);
    this.home = [v.x, v.y];
    this.side = own < 0.5 ? -1 : 1;
  }

  reset(): void {
    this.way.reset();
  }

  /** Round about whom it fights, neither too near nor too far. */
  protected prowl(v: Vehicle, o: Vehicle | null, on: Sight, fast: number): Controls {
    const { game } = this;
    const [hx, hy] = this.home;
    const out = Math.hypot(v.x - hx, v.y - hy);
    if (!o || out > KEEPS.home)
      return out > 50 ? this.way.go(v, hx, hy, fast * 0.7, on.dt) : idle();
    this.turns -= on.dt;
    if (this.turns < 0) {
      this.turns = 2.5 + game.roll() * 3;
      this.side = -this.side;
    }
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    const to = Math.atan2(o.y - v.y, o.x - v.x);
    // straight at it from far off, round it when it is near enough, away when it is too near
    const near = Math.max(-1, Math.min(1, (this.keeps - far) / 70));
    const a = to + this.side * (Math.PI / 2 + near * 1.1);
    const [x, y] = [v.x + Math.cos(a) * 120, v.y + Math.sin(a) * 120];
    return this.way.go(v, x, y, far < this.keeps * KEEPS.least ? fast : fast * 0.8, on.dt);
  }

  abstract drive(v: Vehicle, on: Sight): Controls;
}

/** A tank with a tail: bursts out of the small gun, and now and then the big one, which one can see
 * coming. */
class Prowler extends Guard {
  private readonly paw: Paw;
  private warm = 0;
  private next: number;

  constructor(game: Game, v: Vehicle, own: number) {
    super(game, v, KEEPS.tank, own);
    this.paw = new Paw(game, TANK, own);
    this.next = 1.5 + own * 1.5;
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    const o = game.mission?.sees(v, on) ?? null;
    const c = this.prowl(v, o, on, this.warm > 0 ? 20 : 95);
    c.fire = this.paw.pull(v, on);
    this.next -= on.dt;
    if (this.warm > 0) {
      this.warm -= on.dt;
      lights(game, v, v.spec.big, 1 - this.warm / WARNS, 6);
      c.big = this.warm <= 0;
    } else if (o && this.next < 0 && v.has(v.spec.big.part)) {
      const off = Math.abs(turn(v.a + v.aim, Math.atan2(o.y - v.y, o.x - v.x)));
      if (off > 0.4) return c;
      this.next = 3.4 + game.roll() * 1.6;
      this.warm = WARNS;
    }
    return c;
  }
}

/** A walker: three rockets at a time, and it jumps over what is in its way. */
class Stalker extends Guard {
  private readonly paw: Paw;
  private warm = 0;
  private left = 0;
  private next: number;
  private leaps = 3;

  constructor(game: Game, v: Vehicle, own: number) {
    super(game, v, KEEPS.mech, own);
    this.paw = new Paw(game, WALKER, own);
    this.next = 2 + own * 2;
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    const o = game.mission?.sees(v, on) ?? null;
    const c = this.prowl(v, o, on, 130);
    c.fire = this.paw.pull(v, on);
    this.next -= on.dt;
    this.leaps -= on.dt;
    if (this.left > 0) {
      c.big = v.reload <= 0;
      if (c.big) this.left--;
    } else if (this.warm > 0) {
      this.warm -= on.dt;
      lights(game, v, v.spec.big, 1 - this.warm / WARNS, 5);
      if (this.warm <= 0) this.left = 3;
    } else if (o && this.next < 0 && v.has(v.spec.big.part)) {
      this.next = 4.4 + game.roll() * 2;
      this.warm = WARNS;
    }
    if (o && this.leaps < 0 && !v.flying) {
      this.leaps = 3.5 + game.roll() * 3;
      c.boost = true;
      v.boost = 1;
    }
    return c;
  }
}

/** How far beside whom it hunts a buggy would like to be, how far ahead, how far it sees, and for how
 * long it stays on one side. */
const HUNTS = { beside: 88, ahead: 40, far: 1100, stays: 3.5 } as const;

/** After the driver, wherever they go: it draws level, shoots, and changes sides. */
class Hunter implements Mind {
  private readonly paw: Paw;
  private readonly way: Way;
  private side: number;
  private left: number;

  constructor(
    private readonly game: Game,
    own: number,
  ) {
    this.paw = new Paw(game, BUGGY, own);
    this.way = new Way(game);
    this.side = own < 0.5 ? -1 : 1;
    this.left = HUNTS.stays * (0.6 + own);
  }

  reset(): void {
    this.way.reset();
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    const o = game.mission?.nearest(v, HUNTS.far);
    if (!o) return idle();
    this.left -= on.dt;
    if (this.left < 0) {
      this.left = HUNTS.stays * (0.7 + game.roll() * 0.8);
      this.side = -this.side;
    }
    const far = Math.hypot(o.x - v.x, o.y - v.y);
    // beside whoever drives, round whoever stands
    const a = o.speed > 70 ? Math.atan2(o.vy, o.vx) : Math.atan2(v.y - o.y, v.x - o.x) + this.side;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [f, w] = o.speed > 70 ? [HUNTS.ahead, HUNTS.beside * this.side] : [HUNTS.beside * 1.3, 0];
    const soon = Math.min(0.7, far / 500);
    const [x, y] = [o.x + o.vx * soon + c * f - s * w, o.y + o.vy * soon + s * f + c * w];
    // it is quicker while it has to catch up
    v.help = far > 330 ? 1.25 : 1;
    const h = this.way.go(v, x, y, Math.max(120, o.speed + (far - 70) * 1.2), on.dt);
    h.boost = far > 300 && Math.abs(turn(v.a, h.want ?? v.a)) < 0.4;
    h.fire = this.paw.pull(v, on);
    return h;
  }
}

/** How near one must come before a lorry sets off, and which part of its speed it goes at. */
const FLEES = { near: 430, pace: 0.96 } as const;
/** What it lets go behind it for whoever follows it so near: a mouse every so many seconds, while
 * fewer than so many of its own are about. */
const DROPS = { near: 260, every: 3.2, most: 2, behind: 62 } as const;

/** Drives the milk along the road once somebody is after it, and lets mice go behind it. */
class Carter implements Mind {
  private readonly rival: Rival;
  private off = false;
  private next = 1.2;
  private mice: Vehicle[] = [];

  constructor(
    private readonly game: Game,
    seed: number,
  ) {
    this.rival = new Rival(seed + 40, { fierce: 0, rough: 0.2, sharp: 0.9 });
  }

  reset(): void {
    this.rival.reset();
  }

  drive(v: Vehicle, on: Sight): Controls {
    if (!this.off) {
      if (!this.game.mission?.nearest(v, FLEES.near) && v.strain <= 0) return idle();
      this.off = true;
      this.game.bark(v);
    }
    this.lets(v, on.dt);
    const c = this.rival.drive(v, { ...on, pace: FLEES.pace });
    c.fire = c.big = c.mine = false;
    return c;
  }

  private lets(v: Vehicle, dt: number): void {
    const { mission } = this.game;
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 0.4;
    const o = mission?.nearest(v, DROPS.near);
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    if (!o || v.ahead < 90 || (o.x - v.x) * c + (o.y - v.y) * s > -50) return;
    this.mice = this.mice.filter((m) => m.alive);
    if (this.mice.length >= DROPS.most) return;
    this.next = DROPS.every * (0.8 + this.game.roll() * 0.5);
    const m = mission!.adds('cat-mouse', v.x - c * DROPS.behind, v.y - s * DROPS.behind, v.a);
    // it is not to be run over by who lets it go, nor to be there all at once
    m.vx = v.vx * 0.6;
    m.vy = v.vy * 0.6;
    this.mice.push(m);
  }
}

/** From how near a mouse runs at somebody, how near it goes off, and for how many seconds its spring
 * lasts. */
const WOUND = { sees: 300, off: 34, lasts: 8 } as const;

/** Wound up and let go: it runs at the nearest dog, and it is full of powder. */
class Clockwork implements Mind {
  private readonly way: Way;
  private left: number = WOUND.lasts;
  private runs = false;
  private next = 0;

  constructor(private readonly game: Game) {
    this.way = new Way(game);
  }

  reset(): void {
    this.way.reset();
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    const o = game.mission?.nearest(v, this.runs ? 900 : WOUND.sees);
    if (!o) return idle();
    if (!this.runs) {
      this.runs = true;
      game.noise('squeak', v.x, v.y);
    }
    this.left -= on.dt;
    const far = Math.hypot(o.x - v.x, o.y - v.y) - o.spec.hull.wide;
    if (far < WOUND.off || this.left < 0) {
      game.wreck(v, v);
      return idle();
    }
    this.next -= on.dt;
    if (this.next < 0) {
      // it squeaks faster and faster
      this.next = Math.max(0.16, far / 420);
      game.noise('squeak', v.x, v.y, 0.5);
      lights(game, v, { part: 'body', mouths: [[18, 12, 16]] }, 0.9, 4);
    }
    const soon = Math.min(0.5, far / 400);
    return this.way.go(v, o.x + o.vx * soon, o.y + o.vy * soon, 999, on.dt);
  }
}

/** How one breaks out of the house it hid in: how big a hole it blows in the front of it, how far
 * from its own middle that is, how fast it comes then, and for how many seconds it only drives on. */
const LURKS = { hole: 16, front: 44, fast: 165, on: 0.75 } as const;

/** Behind a front door until somebody is near enough (mission.ts): then out it comes through the wall,
 * and once it is out it is as any other. */
export class Lurker implements Mind {
  private left: number = LURKS.on;
  private then: Mind | null = null;

  constructor(
    private readonly game: Game,
    private readonly cat: Small,
    private readonly seed: number,
  ) {}

  reset(): void {
    this.then?.reset();
  }

  drive(v: Vehicle, on: Sight): Controls {
    const { game } = this;
    if (this.then) return this.then.drive(v, on);
    if (this.left === LURKS.on) {
      game.bark(v);
      const { hole, front } = LURKS;
      const [x, y] = [v.x + Math.cos(v.a) * front, v.y + Math.sin(v.a) * front];
      game.blast(x, y, v.z + hole, hole, v, v);
      game.mission?.warns('hidden', { text: 'THEY HIDE IN THE HOUSES!', tone: 'bad' });
    }
    this.left -= on.dt;
    if (this.left <= 0) this.then = mindOf(this.cat, game, v, this.seed);
    // a wall takes some of it, not all
    const fast = Math.max(LURKS.fast * 0.75, v.speed);
    v.vx = Math.cos(v.a) * fast;
    v.vy = Math.sin(v.a) * fast;
    return { ...idle(), gas: 1, want: v.a };
  }
}

/** Who sits in one of the cats' machines; what the big ones do is in files of their own (boss.ts). */
export function mindOf(cat: Small, game: Game, v: Vehicle, seed: number): Mind {
  const own = (((seed * 0.618 + 0.2) % 1) + 1) % 1;
  switch (cat) {
    case 'cat-tower':
      return new Gunner(game, TOWER, own);
    case 'cat-turret':
      return new Gunner(game, PIT, own);
    case 'cat-radar':
      return new Spotter(game, own);
    case 'cat-tank':
      return new Prowler(game, v, own);
    case 'cat-mech':
      return new Stalker(game, v, own);
    case 'cat-buggy':
      return new Hunter(game, own);
    case 'cat-truck':
      return new Carter(game, seed);
    case 'cat-mouse':
      return new Clockwork(game);
  }
}
