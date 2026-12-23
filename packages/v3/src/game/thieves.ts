import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { theft } from '../fx/theft';
import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import { LIGHTS } from './planet';
import type { Prey, Vehicle } from './vehicle';

/** Whoever has somebody before its nose has hold of what that one carries: from so near, if it is
 * driven and if not, no further to the side of its nose, and no further up or down than that; and it
 * takes so many seconds until the first cube gives. */
const HOLD = { driver: 220, other: 165, side: 0.95, high: 64, waits: 0.3 } as const;
/** How many cubes a second come off then: so many, and such a part of all there are, but no more than
 * `most`; and what is left of that from as far off as it goes. */
const PULLS = { least: 45, part: 0.5, most: 330, far: 0.35 } as const;
/** What is left of it where nobody drives the thief, and where it is somebody who drives that it robs. */
const MILD = { others: 0.7, driver: 0.3 } as const;
/** Two that have hold of each other pull against each other: only the stronger of them has anything of
 * it, what it pulls more; and to become that it takes so many a second more. */
const STRONGER = 20;
/** How much faster one goes that has hold of somebody, or all they had to do was to drive on. */
const HANGS = 1.09;
/** So many seconds after the last of them it is told how many they were, if they were as many. */
const TELLS = { after: 0.9, least: 12 } as const;
/** And whoever is robbed is told of it as it begins, but not again within as many. */
const WARNS = 3.5;

/** One that has hold of another, and since when. */
interface Grip {
  readonly on: Vehicle;
  readonly since: number;
  /** What is due to come off, less than a cube. */
  due: number;
  /** It has been told that it has. */
  told: boolean;
  /** Something comes of it. */
  wins: boolean;
}

/** What one had of another of late. */
interface Loot {
  readonly by: Vehicle;
  readonly from: Vehicle;
  n: number;
  at: number;
}

/**
 * What one carries is not safe before it is home. Whoever keeps close behind somebody pulls it off
 * them, cube after cube, for as long as they do not get away: with a boost, a jump, round something
 * or into their own dome. A ram takes a good part of it at once, and who blows somebody up has most
 * of what they had. All of it is seen to fly from the one to the other.
 */
export class Thieves {
  /** By the thief's place in the list. */
  private readonly grips: (Grip | null)[] = [];
  /** Whom, or whose planet, each of those that nobody drives is after. */
  private readonly prey: (Prey | null)[] = [];
  private loots: Loot[] = [];
  private warned = -9;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** Whom one has hold of now, once cubes come off that one. */
  robs(who: number): Vehicle | null {
    const g = this.grips[who];
    return g?.wins ? g.on : null;
  }

  /** Who has hold of one now: the first of them. */
  robber(v: Vehicle): Vehicle | null {
    const i = this.grips.findIndex((g, k) => g?.on === v && this.robs(k));
    return this.game.vehicles[i] ?? null;
  }

  /** One of those that nobody drives makes up its mind to go for somebody, or for what a side has
   * brought home, or for neither. */
  goes(who: number, on: Prey | null): void {
    this.prey[who] = on;
  }

  /** How many others are after that already. */
  after(who: number, on: Prey): number {
    return this.prey.reduce((n, v, k) => n + Number(v === on && k !== who), 0);
  }

  /** How much faster one goes for it. */
  pace(who: number): number {
    return this.robs(who) ? HANGS : 1;
  }

  /** So many seconds on for one of them. */
  step(v: Vehicle, who: number, dt: number): void {
    const { game, bout, grips } = this;
    const was = grips[who];
    const on = v.load!.full ? null : this.before(v, who, was?.on);
    if (!on) {
      grips[who] = null;
      return;
    }
    const { time } = game;
    const g: Grip =
      was?.on === on ? was : (grips[who] = { on, since: time, due: 0, told: false, wins: false });
    if (time < g.since + HOLD.waits) return;
    const back = grips[game.who(on)];
    const against = back?.on === v && time >= back.since + HOLD.waits ? this.pull(on, v) : 0;
    const much = this.pull(v, on) - against;
    g.wins = much > (g.wins ? 0 : STRONGER);
    if (!g.wins) return;
    if (!g.told) this.grabs(v, on, g);
    g.due += much * dt;
    const n = Math.min(on.load!.n, Math.floor(g.due));
    if (!n) return;
    g.due -= n;
    bout.pulls(on, n, v);
    this.takes(v, on, n);
  }

  /** How many a second one pulls off another that it has hold of. */
  private pull(v: Vehicle, on: Vehicle): number {
    const k = 1 - Math.hypot(on.x - v.x, on.y - v.y) / this.reach(v);
    const near = PULLS.far + (1 - PULLS.far) * Math.max(0, Math.min(1, k * 1.7));
    const mild = v.driven ? 1 : on.driven ? MILD.driver : MILD.others;
    const much = Math.min(PULLS.most, PULLS.least + PULLS.part * on.load!.n);
    return much * near * mild * this.bout.evens.robs(on, v);
  }

  /** The first cubes are about to give: that is heard, and the one they are taken off is told. */
  private grabs(v: Vehicle, on: Vehicle, g: Grip): void {
    const { game } = this;
    const { me, time } = game;
    g.told = true;
    game.noise('grip', on.x, on.y, v === me || on === me ? 1 : 0.4, on === me ? 0.6 : 1);
    if (on !== me) return;
    game.felt = Math.max(game.felt, 0.5);
    if (time < this.warned + WARNS) return;
    this.warned = time;
    game.news.push({ text: `${game.called(v)} IS ROBBING YOU!`, tone: 'bad' });
  }

  private reach(v: Vehicle): number {
    return v.driven ? HOLD.driver : HOLD.other;
  }

  /** Whom one has before its nose, near enough, with something on them. Of those that nobody drives
   * no more than one at a time has hold of somebody who does. */
  private before(v: Vehicle, who: number, was?: Vehicle): Vehicle | null {
    const { game, bout, grips } = this;
    const reach = this.reach(v);
    if (v.safe > 0) return null;
    let best: Vehicle | null = null;
    let least = Infinity;
    for (const o of game.vehicles) {
      if (!o.load?.n || !o.alive || o.safe > 0 || !bout.foes(v, o)) continue;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      if (sq(dx) + sq(dy) > sq(reach) || Math.abs(o.z - v.z) > HOLD.high) continue;
      const off = Math.abs(turn(v.a, Math.atan2(dy, dx)));
      if (off > HOLD.side || bout.housed(o, o.x, o.y)) continue;
      if (o.driven && !v.driven && grips.some((g, k) => g?.on === o && k !== who)) continue;
      // it stays with the one it has
      const much = Math.hypot(dx, dy) * (1 + off) * (o === was ? 0.7 : 1);
      if (much < least) [best, least] = [o, much];
    }
    return best;
  }

  /** So many cubes were taken off one by another, in whatever way: that is told in one go. */
  takes(by: Vehicle, from: Vehicle, n: number): void {
    const { me, time } = this.game;
    if (n <= 0 || (by !== me && from !== me)) return;
    const loot = this.loots.find((l) => l.by === by && l.from === from);
    if (!loot) this.loots.push({ by, from, n, at: time });
    else [loot.n, loot.at] = [loot.n + n, time];
  }

  /** What there is to say about it. */
  tells(): void {
    const { game } = this;
    const { me, time } = game;
    this.loots = this.loots.filter(({ by, from, n, at }) => {
      if (time < at + TELLS.after) return true;
      if (n >= TELLS.least)
        game.news.push(
          by === me
            ? { text: `${n} STOLEN FROM ${game.called(from)}`, tone: 'good' }
            : { text: `${game.called(by)} STOLE ${n}`, tone: 'bad' },
        );
      return false;
    });
  }

  /** Everybody sees who robs whom. */
  draw(r: Renderer): void {
    const { game, bout } = this;
    const { me, time, vehicles } = game;
    const at = (v: Vehicle): Vehicle => (v === me ? game.shown() : v);
    for (const [who, g] of this.grips.entries()) {
      const by = this.robs(who) && vehicles[who];
      if (!g || !by || !by.alive || !g.on.alive || !g.on.load!.n) continue;
      const [a, b] = [at(g.on), at(by)];
      const high = Math.max(a.spec.hull.high, a.load!.box[3] * 0.6);
      const wide = Math.max(a.spec.hull.long, a.load!.reach);
      const nose = b.spec.hull.long * 0.8;
      const m = bout.teams ? LIGHTS[by.team]! : by === me ? M.fireGold : M.catShot;
      const to = [b.x + Math.cos(b.a) * nose, b.y + Math.sin(b.a) * nose, b.z + 16] as const;
      theft(r, [a.x, a.y, a.z + high * 0.7], [...to], wide, m, time);
    }
  }

  *print(): Generator<number> {
    for (const g of this.grips) yield g ? this.game.vehicles.indexOf(g.on) + g.due : -1;
  }
}
