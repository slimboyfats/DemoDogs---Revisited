import type { Area } from '../engine/area';
import { RINGS } from '../engine/domes';
import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Camera, Renderer } from '../engine/renderer';
import { bang } from '../fx/arena';
import { around, type Arena, type Home, type Rules } from '../world/pitch';
import { turn, type Stand } from '../world/course';
import type { Solid } from '../world/solid';
import { eyeOf } from './chase';
import { Evens } from './evens';
import { Fetcher } from './fetcher';
import type { Game } from './game';
import { FULL, Load } from './load';
import type { Mind } from './minds';
import { Pads } from './pads';
import type { Planet } from './planet';
import { EDGE, PLANETS, Scrap } from './scrap';
import { Drops } from './drops';
import { Below } from './below';
import { Smash } from './smash';
import { Sums } from './sums';
import { Thieves } from './thieves';
import type { Prey, Tuned, Vehicle } from './vehicle';
import { wonderIn, type Wonder } from './wonder';

/** Seconds a round goes on for. */
const LASTS: Readonly<Record<Rules, number>> = { teams: 180, solo: 150 };
/** How many are on each side. */
const SIDE = 4;
/** Where each of a side stands in its dome before it begins, whoever drives first: in a wedge, that
 * one at its point, and how far apart and behind one another. */
const SEATS = [0, -1, 1, 2] as const;
const WEDGE = { on: 98, back: 36, aside: 47 } as const;
/** Where those who play together stand while they pick, one's own first: so far to the right of that
 * one in the picture, and so far behind it, so that all of them are seen. */
const BESIDE = [
  [0, 0],
  [-74, 48],
  [80, 92],
  [-34, 112],
  [34, 150],
  [-116, 108],
  [128, 142],
  [-20, 180],
] as const;
export const TEAMS = [
  { name: 'BLUE', color: '#2f7df0', dome: [0.16, 0.5, 1] },
  { name: 'ORANGE', color: '#ff8a1c', dome: [1, 0.5, 0.08] },
] as const;
/** How much of a dome is left where it stands before one's own vehicle, and within how many blocks of
 * its wall that begins; how long it flares up when something is brought home. */
const THIN = { least: 0.3, by: 70 } as const;
const FLARES = 0.5;

/** It is a long way from one end to the other: how much faster they are than on a road, and in how
 * many seconds a tank is full again if one finds nothing for it. */
const TUNED = { zip: 1.5, fills: 24 } as const;
/** How much of its speed a vehicle that is piled up to the top still has. */
const HEAVY = 0.72;
/** What each cube takes of its speed that it has to push out of its way. */
const PLOUGHS = 0.0032;
/** So many seconds after the last harm that was done to a vehicle it is whole again, by itself. */
const MENDS = 3.5;
/** How many cubes a second leave a vehicle in its own dome, and what part of all it has. */
const UNLOADS = { rate: 260, part: 0.9 } as const;
/** Seconds between two bites one has out of what the others have brought home, and what part of its
 * speed one keeps at the least; after how many without another one it is over, and from how many cubes
 * on it is told; and for how long whoever did it is pointed out to those it was done to. */
const RAIDS = { every: 0.09, keeps: 0.82, over: 0.7, least: 60, hunted: 12 } as const;
/** What a blast right beside it does to a pile (a part of it, and so many more), and how far that
 * goes, in its own size. */
const LOSES = { blast: 0.42, least: 20, reach: 3.4 } as const;
/** How much of the harm it could do something does to one that is covered all over, by how many
 * cubes that is so, and from what part of them on hardly a rocket gets through between them. */
const COVER = { least: 0.35, by: 420, gaps: 1.6 } as const;
/** How much of its harm a rival's blast does, and what of that, or of what it loosens as it runs into
 * them, is left if it is somebody at the wheel that it is done to. */
const GENTLE = 0.55;
const KIND = 0.62;
/** How much more of it than in a race a blast does: one is to be blown up here now and then, and is
 * back at once. */
const SORE = 1.9;
/** From how fast a ram on cubes fly, what part of them that is then, and by how much faster it is all
 * of them, and `most` at the most; what is left of it for one who has the other beside or behind it,
 * and not before its nose; and for how many seconds after one is left alone. */
const RAMS = { from: 55, least: 0.16, all: 560, most: 0.6, beside: 0.3, spares: 0.45 } as const;
/** What part of what one loses goes to whoever did that: to one who ran them down with its nose, or
 * let something go at them, or blew them up. The rest is for whoever comes first. */
const SPOILS = { ram: 0.8, blast: 0.6, wreck: 0.75 } as const;
/** The same for one that runs into what stands there. */
const JARS = { from: 130, all: 3400, most: 0.08 } as const;
/** How many cubes there are in a whole vehicle. */
const MADE_OF = 70;
/** Seconds between two clicks of cubes that come to a vehicle: more of them are one noise. They get
 * higher as it goes on, up to so many at one go. */
const CLICKS = 0.05;
const STREAK = 320;
/** So many at one go off somebody, or out of what the others have at home, are worth a fanfare. */
const JACKPOT = 100;
/** How far off, and how far to the side, whoever has something to let go looks for somebody to let it
 * go at. */
const LOOKS = { far: 700, side: 0.8 } as const;
/** What stands in an arena and nobody is after. */
const RIM =
  /^(wall|tyres|kerb|stand|corner-stand|board|fan|flag|tower|street|bench|hydrant|bush|hedge|crag|hut)/;
/** How many cubes a second a big magnet has off everybody who is near, and what part of all they
 * have; and how near that is. */
const RIPS = { rate: 90, part: 0.5, reach: 340 } as const;

/**
 * A round in an arena: everything that blows up goes to cubes, every vehicle is a magnet for them,
 * and whoever has the most of them when the time is up has won.
 */
export class Bout {
  left: number;
  /** How long it goes on beside one that is as long as they are. */
  readonly brief: number;
  /** Seconds since it was over. */
  after = 0;
  over = false;
  /** What each side had when the time was up: whatever flies about after that changes nothing. */
  private had: readonly number[] | null = null;
  /** How much harm was done to each when something last was, and when that was. */
  private readonly sores = new WeakMap<Vehicle, { much: number; at: number }>();
  /** How many each has brought home; and how many it got in all, and how many of those were on
   * somebody else before. */
  readonly brings: number[];
  readonly gets: number[];
  readonly steals: number[];
  /** What comes to the one here and what goes: to be looked at. */
  readonly sums: Sums;
  private clicked = 0;
  private readonly tuned: Tuned;
  readonly scrap: Scrap;
  readonly pads: Pads;
  readonly drops: Drops;
  readonly smash: Smash;
  readonly thieves: Thieves;
  readonly evens: Evens;
  private readonly below: Below;
  /** The one great thing that stands in the middle, where there is one. */
  readonly wonder: Wonder | null;
  /** Until when each is left alone after a ram. */
  private readonly spared = new WeakMap<Vehicle, number>();
  /** What each has had just now out of what the others have brought home, and when it last did. */
  private readonly loots: ({ readonly n: number; readonly at: number } | undefined)[] = [];
  private hunted: { readonly v: Vehicle; readonly till: number } | null = null;
  /** Where something went through each of the domes and when, and when each last got something: to be
   * looked at. */
  private readonly knocks: { x: number; y: number; z: number; at: number }[][];
  private readonly flared: number[];

  constructor(
    private readonly game: Game,
    readonly arena: Arena,
    readonly rules: Rules,
    /** How many there are, and how many of them people drive: the last ones. */
    private readonly all: number,
    private readonly people: number,
    /** For how many seconds it goes on. */
    lasts: number = LASTS[rules],
  ) {
    this.tuned = { ...TUNED, air: game.world.air };
    this.scrap = new Scrap(game, arena, rules === 'teams' ? arena.homes : []);
    this.pads = new Pads(game.r, game, arena.pads);
    this.drops = new Drops(game.r, game, this);
    this.smash = new Smash(game, this);
    this.thieves = new Thieves(game, this);
    this.evens = new Evens(game, this);
    this.wonder = wonderIn(game, this);
    this.below = new Below(game.r, game, this);
    this.sums = new Sums(game);
    this.left = lasts;
    this.brief = lasts / LASTS[rules];
    this.knocks = arena.homes.map(() => []);
    this.flared = arena.homes.map(() => -9);
    [this.brings, this.gets, this.steals] = [0, 1, 2].map(() =>
      Array.from({ length: all }, () => 0),
    ) as [number[], number[], number[]];
  }

  get teams(): boolean {
    return this.rules === 'teams';
  }

  /** What each side has brought home. */
  get planets(): readonly Planet[] {
    return this.scrap.planets;
  }

  // ---- who is there

  /** Which side the one is on that has this place in the list. */
  private side(i: number): number {
    if (!this.teams) return i;
    const first = this.all - this.people;
    // those who play together are on one side, or on both if they are too many
    if (i >= first) return Math.floor((i - first) / SIDE) % 2;
    // the others stand in the list by how heavy they are: some of each go to both
    const mates = Math.max(0, SIDE - this.people);
    const by = (k: number): number => Math.floor((k * mates) / first + 0.5);
    return by(i + 1) > by(i) ? 0 : 1;
  }

  /** A vehicle joins, or is back: it has a side, and room for cubes. */
  joins(v: Vehicle, i: number): void {
    v.team = this.side(i);
    v.load = new Load(v);
    v.tuned = this.tuned;
    v.rockets = 0;
    v.rig.bare();
    const { parts } = v.rig;
    const all = parts.reduce((n, p) => n + (p.off ? 0 : p.model.count), 0);
    for (const p of parts) [p.per, p.whose] = [all / MADE_OF, i];
  }

  mind(i: number): Mind {
    return new Fetcher(this.game, this, i);
  }

  /** Whether something is only there to look at, or stands behind the edge, where nobody gets. */
  rim({ model, x, y }: Solid): boolean {
    return RIM.test(model.name) || this.arena.inside(x, y) < 0;
  }

  home(v: Vehicle): Home | null {
    return this.teams ? this.arena.homes[v.team]! : null;
  }

  /** Whether a place is in the dome of a vehicle's side. */
  housed(v: Vehicle, x: number, y: number, by = 6): boolean {
    const h = this.home(v);
    return h !== null && sq(x - h.x) + sq(y - h.y) < sq(h.r - by);
  }

  /** Where one sets out, and where it comes back to. */
  starts(i: number): Stand {
    const { all } = this;
    const team = this.side(i);
    if (this.teams) {
      const h = this.arena.homes[team]!;
      const on = h.x < 0 ? 1 : -1;
      const mates = this.mates(i);
      const seat = SEATS[mates.length - 1 - mates.indexOf(i)] ?? 0;
      return {
        x: h.x + on * (WEDGE.on - Math.abs(seat) * WEDGE.back),
        y: h.y + seat * WEDGE.aside,
        a: on > 0 ? 0 : Math.PI,
      };
    }
    return around(i / all);
  }

  /** Where whoever drives stands while a vehicle is picked: the one here (0) before the others. */
  poses(k: number): Stand {
    const { x, y, a, round } = this.arena.poses;
    const [right, behind] = BESIDE[k] ?? BESIDE[0];
    const [c, s] = [Math.cos(a + round), Math.sin(a + round)];
    return { x: x - s * right - c * behind, y: y + c * right - s * behind, a };
  }

  /** Those on the same side, by their places in the list. */
  private mates(i: number): number[] {
    return Array.from({ length: this.all }, (_, k) => k).filter(
      (k) => this.side(k) === this.side(i),
    );
  }

  /** How much room there is about a place for one of them, up to `most`. */
  private room(p: { x: number; y: number }, but: Vehicle | undefined, most = 900): number {
    let least = most;
    for (const o of this.game.vehicles)
      if (o !== but && o.alive) least = Math.min(least, Math.hypot(o.x - p.x, o.y - p.y));
    return least;
  }

  /** Where one that was blown up comes back: at home, or where there is nobody. */
  back(i: number): Stand {
    const v = this.game.vehicles[i];
    const own = this.starts(i);
    if (this.teams && this.room(own, v) > 70) return own;
    const all = this.teams ? this.mates(i) : Array.from({ length: this.all }, (_, k) => k);
    return all
      .map((k) => this.starts(k))
      .reduce((a, b) => (this.room(b, v) > this.room(a, v) ? b : a));
  }

  /** A free place near by for one that is stuck. */
  beside(v: Vehicle): Stand {
    const { world } = this.game;
    for (let k = 0; k < 40; k++) {
      const a = v.a + Math.PI + (k % 8) * (Math.PI / 4);
      const far = 46 + Math.floor(k / 8) * 34;
      const p = { x: v.x + Math.cos(a) * far, y: v.y + Math.sin(a) * far };
      if (this.arena.inside(p.x, p.y) < 50 || world.height(p.x, p.y) < -3) continue;
      let free = this.room(p, v, 90) > 50;
      world.near(p.x, p.y, 34, (o) => {
        if (o.model.kind.hold === 'fixed') free = false;
      });
      if (free) return { ...p, a: Math.atan2(-p.y, -p.x) };
    }
    return this.starts(this.game.vehicles.indexOf(v));
  }

  foes(a: Vehicle, b: Vehicle): boolean {
    return a !== b && a.team !== b.team;
  }

  // ---- how it stands

  /** What a side has: what lies in its dome, or is on that vehicle; or had when it was over. */
  score(team: number): number {
    if (this.had) return this.had[team]!;
    return this.teams ? this.planets[team]!.n : (this.game.vehicles[team]?.load?.n ?? 0);
  }

  /** What one of them has done for that: what they brought home, or have on. */
  share(i: number): number {
    return this.teams ? this.brings[i]! : this.score(i);
  }

  /** The sides, the one that has the most first. */
  get order(): readonly number[] {
    const n = this.teams ? 2 : this.game.vehicles.length;
    return Array.from({ length: n }, (_, k) => k).sort((a, b) => this.score(b) - this.score(a));
  }

  /** Whether the first two have as much as one another. */
  get even(): boolean {
    const [a, b] = this.order;
    return this.score(a!) === this.score(b!);
  }

  /** Whether the one here is on the side that has the most. */
  get won(): boolean {
    return !this.even && this.order[0] === this.game.me.team;
  }

  /** Who carries the most: everybody knows. */
  get richest(): Vehicle | null {
    let best: Vehicle | null = null;
    for (const v of this.game.vehicles) if (v.alive && v.load!.n > (best?.load!.n ?? 60)) best = v;
    return best;
  }

  /** The one thing everybody is to see and go for, how high up it reaches: the golden bone, or where
   * all that great thing in the middle was made of comes down. */
  get gold(): { readonly x: number; readonly y: number; readonly top: number } | null {
    const rain = this.wonder?.rain;
    return this.drops.prize ?? (rain ? { ...rain, top: 40 } : null);
  }

  /** One more cube is on a vehicle, that somebody lost, or nobody (-1), or that was in a planet: a
   * click, the higher the more it has. */
  got(v: Vehicle, who: number, from: number): void {
    const { game } = this;
    this.gets[who]!++;
    const stolen = from >= 0 && from !== who;
    if (stolen) this.steals[who]!++;
    if (v !== game.me) return;
    const raided = from === PLANETS;
    this.sums.add('got', 1, stolen ? 'stolen' : raided ? 'raided' : null);
    game.did(v, 'got');
    if (stolen || raided) game.did(v, 'stolen');
    if (game.time < this.clicked + CLICKS) return;
    this.clicked = game.time;
    // the longer it goes on, the higher
    const { n } = this.sums.all.got;
    game.noise(stolen ? 'snatch' : 'stick', v.x, v.y, 0.7, Math.min(1, n / STREAK));
  }

  // ---- so many seconds on

  step(dt: number, tick: number): void {
    const { game, scrap } = this;
    if (tick % 2) scrap.step(dt * 2);
    const { vehicles } = game;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i]!;
      const { load } = v;
      if (!load) continue;
      if (tick % 2) {
        load.step(v, dt * 2);
        for (const [part, up] of load.lifts()) v.raise(part, up, dt * 2);
      }
      if (!v.alive) continue;
      this.smash.keeps(v, dt);
      if (game.waiting || !game.race.running || this.over) continue;
      v.help =
        (1 - (1 - HEAVY) * Math.min(1, load.n / FULL)) * this.evens.pace(v) * this.thieves.pace(i);
      if (v.leapt) this.leaps(v);
      if (v.dives) this.smash.dives(v);
      if (v.strain) this.mends(v);
      if ((tick + i) % 4 === 0) {
        scrap.pull(v, i);
        this.thieves.step(v, i, dt * 4);
        this.rips(v, dt * 4);
        this.pads.meets(v);
      }
      if ((tick + i) % 2 === 0) {
        const n = scrap.plough(v);
        if (n) this.wades(v, n);
        this.unloads(v, i, dt * 2);
        this.raids(v, i);
      }
    }
    if (game.waiting || !game.race.running) return;
    this.wonder?.step(dt);
    if (this.over) {
      this.after += dt;
      return;
    }
    const was = this.left;
    this.left = Math.max(0, was - dt);
    this.evens.step();
    this.thieves.tells();
    this.drops.step(dt, was);
    this.tells(was);
    if (this.left <= 0) this.ends();
  }

  /** What there is to say about it. */
  private tells(was: number): void {
    const { game, left } = this;
    const at = (t: number): boolean => was > t && left <= t;
    if (at(60)) game.news.push({ text: 'ONE MINUTE', big: true });
    if (at(30)) game.news.push({ text: '30 SECONDS', big: true });
    if (left < 10 && Math.ceil(was) !== Math.ceil(left) && left > 0) {
      game.noise('lamp', game.me.x, game.me.y);
      game.news.push({ text: String(Math.ceil(left)), big: true });
    }
    for (const [who, r] of this.loots.entries())
      if (r && game.time > r.at + RAIDS.over) {
        this.loots[who] = undefined;
        this.raided(who, r.n);
      }
  }

  /** The time is up: what counts is counted. One who has made it home by then has brought all of
   * that home, whether it has come off them yet or not. */
  private counts(): void {
    const { vehicles } = this.game;
    const has = Array.from({ length: this.teams ? 2 : this.all }, (_, k) => this.score(k));
    if (this.teams)
      for (const [i, v] of vehicles.entries()) {
        if (!v.alive || !v.load || !this.housed(v, v.x, v.y)) continue;
        has[v.team]! += v.load.n;
        this.brings[i]! += v.load.n;
      }
    this.had = has;
  }

  private ends(): void {
    const { game } = this;
    this.counts();
    this.over = true;
    game.did(game.me, 'round');
    if (this.won) game.did(game.me, 'win');
    game.rest((i) => this.mind(i));
    const { won, even } = this;
    const says = even
      ? 'A DRAW!'
      : this.teams
        ? `${TEAMS[this.order[0]!]!.name} WINS`
        : won
          ? 'TOP DOG!'
          : `${game.called(game.vehicles[this.order[0]!]!)} WINS`;
    game.news.push({ text: says, big: true, tone: won ? 'good' : 'bad' });
    game.noise('finish', game.me.x, game.me.y);
    for (const v of game.vehicles)
      if (!even && v.team === this.order[0] && v.alive) game.fx.confetti(v.x, v.y, v.z + 40, 60);
  }

  /** One goes up into the air. */
  private leaps(v: Vehicle): void {
    v.leapt = false;
    const { game } = this;
    game.noise('jump', v.x, v.y, v === game.me ? 0.9 : 0.4);
    if (!game.fx.seen(v.x, v.y)) return;
    const m = game.world.land.top(v.x, v.y);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const r = v.spec.hull.wide;
      game.fx.dust(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r, v.z, v.z < 8 ? m : M.puff, 7, 0.5);
    }
  }

  /** A big magnet that is on has what others carry off them, a cube at a time. */
  private rips(v: Vehicle, dt: number): void {
    if (v.special?.kind !== 'magnet' || !v.special.on || v.load!.full) return;
    const { game } = this;
    for (const o of game.vehicles) {
      const { load } = o;
      if (!load?.n || !o.alive || o.safe > 0 || !this.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const near = 1 - far / (RIPS.reach + load.reach);
      if (near <= 0) continue;
      const rate =
        (RIPS.rate + RIPS.part * load.n) * Math.min(1, near * 2.2 + 0.25) * (v.driven ? 1 : GENTLE);
      const n = Math.min(load.n, Math.floor(rate * dt + game.roll()));
      this.pulls(o, n, v);
      this.thieves.takes(v, o, n);
    }
  }

  /** So many cubes come off one, on the side where somebody is who has hold of them, and fly over
   * there. */
  pulls(v: Vehicle, n: number, by: Vehicle): void {
    const { game, scrap } = this;
    const load = v.load!;
    const [who, to] = [game.who(v), game.who(by)];
    const roll = (): number => game.roll();
    const [dx, dy] = [by.x - v.x, by.y - v.y];
    const far = Math.hypot(dx, dy) || 1;
    for (let k = Math.min(n, load.n); k > 0; k--) {
      const i = load.loosest(v, by.x, by.y, by.z + 40, roll);
      const at = load.place(v, i);
      const { m, own } = load.loses(i);
      if (v === game.me) this.sums.add('lost', 1);
      const wild = (): number => (game.roll() - 0.5) * 130;
      scrap.throws(
        at,
        [v.vx + (dx / far) * 70 + wild(), v.vy + (dy / far) * 70 + wild(), 60 + game.roll() * 90],
        m,
        own,
        0.03 + game.roll() * 0.09,
        who,
        to,
      );
    }
  }

  /** Through a heap: it takes some speed. */
  private wades(v: Vehicle, n: number): void {
    const keep = Math.max(0.6, 1 - (n * PLOUGHS) / v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
    this.game.noise('stick', v.x, v.y, 0.6);
    if (v === this.game.me && n > 6) this.game.fx.jolt(v.x, v.y, Math.min(3, n * 0.06));
  }

  /** One that is left alone for a while is whole again. */
  private mends(v: Vehicle): void {
    const { game, sores } = this;
    const last = sores.get(v);
    if (!last || v.strain > last.much) sores.set(v, { much: v.strain, at: game.time });
    else if (game.time > last.at + MENDS) {
      sores.delete(v);
      game.mends(v);
    }
  }

  /** At home all that is on it flies up to what is there already. */
  private unloads(v: Vehicle, who: number, dt: number): void {
    const { load } = v;
    const { game } = this;
    if (!load?.n || !this.housed(v, v.x, v.y)) return;
    const planet = this.planets[v.team]!;
    const rate = UNLOADS.rate + UNLOADS.part * load.n;
    const n = Math.min(load.n, Math.max(1, Math.round(rate * dt * (0.5 + game.roll()))));
    for (let k = 0; k < n; k++) {
      const at = load.place(v, load.n - 1);
      const { m, own } = load.loses(load.n - 1);
      planet.takes(...at, m, own);
    }
    this.flared[v.team] = game.time;
    this.brings[who]! += n;
    if (v !== game.me) return;
    this.sums.add('home', n);
    game.noise('stack', v.x, v.y, 0.5, Math.min(1, this.sums.all.home.n / STREAK));
  }

  /** One had something great roll home, so many cubes of it. */
  rolled(who: number, n: number): void {
    const { game } = this;
    const v = game.vehicles[who]!;
    this.brings[who]! += n;
    this.flared[v.team] = game.time;
    if (v === game.me) this.sums.add('home', n);
  }

  /** One goes for what the others have brought home: it costs some speed, and is felt. */
  private raids(v: Vehicle, who: number): void {
    const { game, loots } = this;
    const { me, time } = game;
    const loot = loots[who];
    if (!this.teams || (loot && time < loot.at + RAIDS.every)) return;
    const n = this.scrap.raids(v, who);
    if (!n) return;
    loots[who] = { n: (loot?.n ?? 0) + n, at: time };
    const keep = Math.max(RAIDS.keeps, 1 - (n * PLOUGHS * 0.5) / v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
    const { x, y, z } = v;
    game.noise('crash', x, y, Math.min(1, 0.4 + n / 200));
    game.noise('spill', x, y, Math.min(0.8, n / 200));
    game.fx.jolt(x, y, Math.min(7, 1 + n * 0.04));
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 34, 0.8);
    if (v === me) game.felt = 1;
    if (loot || v.team === me.team) return;
    game.noise('alarm', me.x, me.y, 0.7);
    game.news.push({ text: 'THEY RAID YOUR PLANET!', big: true, tone: 'bad' });
  }

  /** One is done with that, and has had so many cubes out of it. */
  private raided(who: number, n: number): void {
    const { game } = this;
    const v = game.vehicles[who]!;
    if (n < RAIDS.least) return;
    // how many one has oneself is counted beside one's vehicle
    if (v === game.me) game.noise('jackpot', v.x, v.y);
    else if (v.team !== game.me.team) {
      game.news.push({ text: `${game.called(v)} TOOK ${n} OF IT`, tone: 'bad' });
      this.hunted = { v, till: game.time + RAIDS.hunted };
    }
  }

  /** Whoever has just had a piece of the planet at home, for as long as it can still be had back. */
  get thief(): Vehicle | null {
    const { v, till } = this.hunted ?? {};
    if (!v?.alive || this.game.time > till! || v.load!.n < RAIDS.least) return null;
    return this.housed(v, v.x, v.y) ? null : v;
  }

  // ---- what is done to those who carry

  /** How much of the harm it could do something does to a vehicle: its pile takes the rest. */
  covers(v: Vehicle): number {
    return 1 - (1 - COVER.least) * Math.min(1, (v.load?.n ?? 0) / COVER.by);
  }

  /** The same for a blow by somebody: nobody hurts themselves, nor those of their own side. */
  bears(v: Vehicle, by: Vehicle | null): number {
    if (!by) return this.covers(v);
    if (!this.foes(v, by)) return 0;
    const kind = by.driven ? 1 : v.driven ? GENTLE * KIND : GENTLE;
    return this.covers(v) * SORE * kind;
  }

  /** So many cubes are knocked off a vehicle about a place, away from it. If that was somebody's
   * work, such a part of them comes to that one. Under one's own dome nothing comes off: and if one is
   * blown up there, all of it is home. */
  sheds(
    v: Vehicle,
    n: number,
    x: number,
    y: number,
    z: number,
    hard: number,
    by: Vehicle | null = null,
    part = 0,
  ): void {
    const { game, scrap } = this;
    const { load } = v;
    const safe = this.housed(v, v.x, v.y);
    if (!load || (safe && v.alive)) return;
    const [who, to] = [game.who(v), safe ? -1 : game.who(by)];
    const roll = (): number => game.roll();
    let theirs = 0;
    if (v === game.me && !safe) this.sums.add('lost', Math.min(n, load.n));
    for (let k = Math.min(n, load.n); k > 0; k--) {
      const i = load.loosest(v, x, y, z, roll);
      const at = load.place(v, i);
      const { m, own } = load.loses(i);
      const [dx, dy] = [at[0] - v.x, at[1] - v.y];
      const l = Math.hypot(dx, dy) || 1;
      const out = hard * (0.4 + game.roll() * 0.8);
      const mine = to >= 0 && game.roll() < part;
      if (mine) theirs++;
      scrap.throws(
        at,
        [
          v.vx * 0.55 + (dx / l) * out + (game.roll() - 0.5) * 60,
          v.vy * 0.55 + (dy / l) * out + (game.roll() - 0.5) * 60,
          70 + game.roll() * (60 + hard * 0.6),
        ],
        m,
        own,
        mine ? scrap.shies() : safe ? 0.15 : 0.5,
        who,
        mine ? to : -1,
      );
    }
    if (by) this.thieves.takes(by, v, theirs);
  }

  /** A blast near it takes a good part of it. */
  blown(v: Vehicle, x: number, y: number, z: number, r: number, by: Vehicle | null = null): void {
    const { load } = v;
    const far = Math.hypot(v.x - x, v.y - y, v.z + 12 - z) - (load?.reach ?? 0);
    const k = Math.max(0, 1 - far / (r * LOSES.reach)) * (r / 17);
    if (!load || k <= 0) return;
    this.sheds(
      v,
      Math.floor((load.n * LOSES.blast + LOSES.least) * Math.min(1.4, k)),
      x,
      y,
      z,
      210,
      by,
      SPOILS.blast,
    );
  }

  /** Two that are against each other ran into one another: whoever had its nose in the other has a
   * good part of what that one carried, and the harder that was the more. */
  rammed(a: Vehicle, b: Vehicle, x: number, y: number, z: number, speed: number): void {
    if (speed < RAMS.from) return;
    const { spared, game } = this;
    const hard = Math.min(RAMS.most, RAMS.least + (speed - RAMS.from) / RAMS.all);
    const [p, q] = [a.spec.mass * (40 + a.speed), b.spec.mass * (40 + b.speed)];
    for (const [v, by, k] of [
      [a, b, (2 * q) / (p + q)],
      [b, a, (2 * p) / (p + q)],
    ] as const) {
      if (!v.load!.n || game.time < (spared.get(v) ?? 0)) continue;
      spared.set(v, game.time + RAMS.spares);
      const nose = Math.cos(turn(by.a, Math.atan2(v.y - by.y, v.x - by.x)));
      const on = Math.max(RAMS.beside, Math.min(1, nose * 1.6 - 0.2));
      const kind = (v.driven && !by.driven ? KIND : 1) * this.evens.robs(v, by);
      const n = Math.floor((v.load!.n * hard * kind + 6) * Math.max(0.5, Math.min(1.4, k)) * on);
      this.sheds(v, n, x, y, z, 120 + speed * 0.4, by, SPOILS.ram * on);
    }
  }

  /** One ran into something that stands there: some of it goes on. */
  jarred(v: Vehicle, x: number, y: number, z: number, speed: number): void {
    if (speed < JARS.from || !v.load?.n) return;
    const hard = Math.min(JARS.most, (speed - JARS.from) / JARS.all);
    this.sheds(v, Math.floor(v.load.n * hard + 2), x, y, z, 80 + speed * 0.3);
  }

  /** One is blown up: all that was on it, and it itself, goes everywhere, and most of that to whoever
   * did it. */
  spills(v: Vehicle, by: Vehicle | null = null): void {
    const { load } = v;
    const { game } = this;
    const foe = by && this.foes(v, by) ? by : null;
    for (const s of v.rig.parts) s.by = game.who(foe);
    if (!load?.n) return;
    if (this.housed(v, v.x, v.y)) {
      this.sheds(v, load.n, v.x, v.y, v.z + 40, 90);
      return;
    }
    if (v === game.me) game.news.push({ text: `${load.n} LOST`, tone: 'bad' });
    else if (foe === game.me && load.n >= JACKPOT) {
      game.news.push({ text: `JACKPOT! ${load.n}`, big: true, tone: 'good' });
      game.noise('jackpot', foe.x, foe.y);
    }
    game.noise('spill', v.x, v.y, Math.min(1, 0.3 + load.n / 300));
    this.sheds(v, load.n, v.x, v.y, v.z + 40, 230, foe, SPOILS.wreck);
  }

  // ---- whom what one lets go is for

  /** Whoever is most nearly ahead of one that has something to let go. */
  prey(v: Vehicle): Prey | null {
    let best: Prey | null = null;
    let least = 1.4;
    if (!v.special) return null;
    const weigh = (o: Prey, more: number): void => {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (off > LOOKS.side || far > LOOKS.far) return;
      const score = off * 0.9 + far / 900 + more - (o === v.prey ? 0.12 : 0);
      if (score < least) [best, least] = [o, score];
    };
    for (const o of this.game.vehicles) if (this.foes(v, o) && o.alive && o.safe <= 0) weigh(o, 0);
    for (const p of this.planets) if (p.k !== v.team && p.alive) weigh(p, 0.15);
    return best;
  }

  /** How far along its way, 0 to 1, a round strikes what a vehicle carries. */
  meets(
    v: Vehicle,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ): number {
    const { load } = v;
    // the fewer there are, the more often one gets through between them
    if (!load?.n || load.n < COVER.by * COVER.gaps * this.game.roll()) return Infinity;
    const [front, back, side, high] = load.box;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const to = (x: number, y: number): [number, number] => {
      const [dx, dy] = [x - v.x, y - v.y];
      return [dx * c + dy * s, dy * c - dx * s];
    };
    const [au, aw] = to(ax, ay);
    const [bu, bw] = to(bx, by);
    let [from, till] = [0, 1];
    // the pile is round, the box about it is not: a little less of that will do
    for (const [a, b, lo, hi] of [
      [au, bu, -back * 0.92, front * 0.92],
      [aw, bw, -side * 0.9, side * 0.9],
      [az - v.z, bz - v.z, 6, high * 0.9],
    ] as const) {
      const d = b - a;
      if (Math.abs(d) < 1e-6) {
        if (a < lo || a > hi) return Infinity;
        continue;
      }
      const [p, q] = [(lo - a) / d, (hi - a) / d];
      from = Math.max(from, Math.min(p, q));
      till = Math.min(till, Math.max(p, q));
    }
    return from < till ? from : Infinity;
  }

  /** The same for what others have brought home, and for a heap that lies there. */
  piled(
    by: Vehicle,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    y: number,
    bz: number,
  ): number {
    let least = Infinity;
    for (const p of this.planets)
      if (p.k !== by.team) least = Math.min(least, p.meets(ax, ay, az, bx, y, bz));
    const { scrap } = this;
    const long = Math.hypot(bx - ax, y - ay, bz - az);
    const n = Math.max(1, Math.ceil(long / EDGE));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const [px, py, pz] = [ax + (bx - ax) * t, ay + (y - ay) * t, az + (bz - az) * t];
      if (pz > 90 || this.housed(by, px, py, -8)) continue;
      const top = scrap.heap(px, py);
      // a single one that lies there stops nothing
      if (top > pz && top > EDGE * 2) return Math.min(least, t);
    }
    return least;
  }

  // ---- the picture

  /** One went through the skin of a dome, in or out. */
  crossed(k: number, x: number, y: number, z: number): void {
    const { time } = this.game;
    const l = this.knocks[k]!;
    // a few at once are one
    if (l.length && time - l.at(-1)!.at < 0.07) return;
    l.push({ x, y, z, at: time });
    if (l.length > 6) l.shift();
  }

  draw(r: Renderer, area: Area, cam: Camera): void {
    this.scrap.draw(r, cam);
    if (!this.game.podium) this.pads.draw(r, area);
    this.drops.draw(r);
    this.wonder?.draw(r);
    this.below.draw(r);
    this.thieves.draw(r);
    if (!this.teams) return;
    const { game } = this;
    const { time } = game;
    const me = game.shown();
    const from = eyeOf(cam);
    const eye = { x: from[0], y: from[1] };
    const up = me.spec.hull.high * 0.6 + (me.load?.box[3] ?? 0) * 0.3;
    for (const p of this.planets) p.draw(r, from, [me.x, me.y, me.z + up]);
    for (const [k, h] of this.arena.homes.entries()) {
      const near = Math.min(...[me, eye].map((p) => Math.hypot(p.x - h.x, p.y - h.y))) - h.r;
      const thin = Math.max(0, Math.min(1, near / THIN.by));
      r.domes.add({
        ...h,
        z: 0,
        color: TEAMS[k]!.dome,
        flares: Math.max(0, 1 - (time - this.flared[k]!) / FLARES),
        thin: THIN.least + (1 - THIN.least) * thin,
        knocks: this.knocks[k]!.filter((n) => time - n.at < RINGS).map(
          (n) => [n.x, n.y, n.z, time - n.at] as const,
        ),
      });
    }
  }

  *print(): Generator<number> {
    yield this.left;
    for (const p of this.pads.all) yield p.back;
    yield* this.scrap.print();
    yield* this.drops.print();
    yield* this.thieves.print();
    if (this.wonder) yield* this.wonder.print();
    for (const v of this.game.vehicles) yield v.load?.n ?? 0;
  }
}
