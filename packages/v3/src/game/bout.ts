import type { Area } from '../engine/area';
import { RINGS } from '../engine/domes';
import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Camera, Renderer } from '../engine/renderer';
import type { Arena, Home, Rules } from '../world/arena';
import { turn, type Stand } from '../world/course';
import type { Solid } from '../world/solid';
import { Fetcher } from './fetcher';
import type { Game } from './game';
import { FULL, Load } from './load';
import type { Mind } from './minds';
import { Pads } from './pads';
import { EDGE, Scrap } from './scrap';
import type { Prey, Tuned, Vehicle } from './vehicle';

/** Seconds a round goes on for. */
const LASTS: Readonly<Record<Rules, number>> = { teams: 180, solo: 150 };
/** How many are on each side. */
const SIDE = 4;
/** Where they stand who are all for themselves: about the middle, so far off it. */
const AROUND = { x: 2300, y: 1750 } as const;
/** Where each of a side stands in its dome before it begins, whoever drives first: in a wedge, that
 * one at its point, and how far apart and behind one another. */
const SEATS = [0, -1, 1, 2] as const;
const WEDGE = { on: 98, back: 36, aside: 47 } as const;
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
const TUNED: Tuned = { zip: 1.75, fills: 24 };
/** How much of its speed a vehicle that is piled up to the top still has. */
const HEAVY = 0.72;
/** What each cube takes of its speed that it has to push out of its way. */
const PLOUGHS = 0.0032;
/** So many seconds after one was mended at home it is again, if it has to be. */
const MENDS = 3;
/** How many cubes a second leave a vehicle in its own dome, how long each flies, and how far beside
 * the middle of the heap it comes down. */
const UNLOADS = { rate: 190, takes: 0.5, by: 430, wide: 15 } as const;
/** How many cubes a round knocks off, what a blast right beside it does to a pile (a part of it, and
 * so many more), and how far that goes, in its own size. */
const LOSES = { round: 1.7, blast: 0.42, least: 14, reach: 3.4 } as const;
/** How much of the harm it could do something does to one that is covered all over, and by how many
 * cubes that is so. */
const COVER = { least: 0.3, by: 170 } as const;
/** How much of its harm a rival's round or blast does. */
const GENTLE = 0.6;
/** From how fast a ram on cubes fly, and what part of them a very hard one takes; the same for one
 * that runs into what stands there. */
const RAMS = { from: 85, all: 640, most: 0.5 } as const;
const JARS = { from: 130, all: 2600, most: 0.12 } as const;
/** How many cubes there are in a whole vehicle. */
const MADE_OF = 64;
/** Seconds between two clicks of cubes that come to a vehicle: more of them are one noise. */
const CLICKS = 0.05;
/** Seconds until one has another rocket. */
const ROCKET = 3.4;
/** How far off, and how far to the side, a gun looks for something to shoot at: somebody, a thing. */
const LOOKS = { far: 560, side: 0.8, things: 340, aside: 0.45 } as const;
/** What stands in an arena and is of no use to shoot at. */
export const RIM =
  /^(wall|tyres|kerb|stand|corner-stand|board|fan|flag|tower|street|bench|hydrant|bush|hedge)/;
/** How many cubes a second a big magnet has off somebody who is near, and how near that is. */
const RIPS = { rate: 70, reach: 250 } as const;

/** Something that is not a vehicle, as whoever aims at it sees it. */
export class Mark implements Prey {
  readonly vx = 0;
  readonly vy = 0;
  readonly z = 0;

  constructor(readonly s: Solid) {}

  get x(): number {
    return this.s.x;
  }

  get y(): number {
    return this.s.y;
  }

  get spec(): Prey['spec'] {
    return { mid: Math.min(40, Math.max(8, this.s.z)) };
  }

  get alive(): boolean {
    return !this.s.gone;
  }
}

/** What lies in a dome, as those see it who would rather have it themselves. */
export class Heap implements Prey {
  readonly vx = 0;
  readonly vy = 0;
  readonly z = 0;

  constructor(
    private readonly bout: Bout,
    readonly k: number,
  ) {}

  private get home(): Home {
    return this.bout.arena.homes[this.k]!;
  }

  get x(): number {
    return this.home.x;
  }

  get y(): number {
    return this.home.y;
  }

  get spec(): Prey['spec'] {
    return { mid: Math.max(6, this.bout.scrap.heap(this.x, this.y) * 0.5) };
  }

  get alive(): boolean {
    return this.bout.scrap.held[this.k]! > 30;
  }
}

/**
 * A round in an arena: everything that blows up goes to cubes, every vehicle is a magnet for them,
 * and whoever has the most of them when the time is up has won.
 */
export class Bout {
  left: number;
  /** Seconds since it was over. */
  after = 0;
  over = false;
  readonly heaps: readonly Heap[];
  /** Seconds until each has another rocket, and how many cubes each has got since it was last said. */
  private readonly loads: number[] = [];
  /** When each was last mended at home. */
  private readonly mended = new WeakMap<Vehicle, number>();
  /** How many each has brought home. */
  readonly brings: number[];
  private brought = 0;
  private quiet = 0;
  private clicked = 0;
  readonly scrap: Scrap;
  readonly pads: Pads;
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
  ) {
    this.scrap = new Scrap(game, arena);
    this.pads = new Pads(game.r, game, arena.pads);
    this.left = LASTS[rules];
    this.heaps = arena.homes.map((_, k) => new Heap(this, k));
    this.knocks = arena.homes.map(() => []);
    this.flared = arena.homes.map(() => -9);
    this.brings = Array.from({ length: all }, () => 0);
  }

  get teams(): boolean {
    return this.rules === 'teams';
  }

  // ---- who is there

  /** Which side the one is on that has this place in the list. */
  private side(i: number): number {
    if (!this.teams) return i;
    const first = this.all - this.people;
    // those who play together are on one side, or on both if they are too many
    if (i >= first) return Math.floor((i - first) / SIDE) % 2;
    return i < SIDE - this.people ? 0 : 1;
  }

  /** A vehicle joins, or is back: it has a side, and room for cubes. */
  joins(v: Vehicle, i: number): void {
    v.team = this.side(i);
    v.load = new Load(v);
    v.tuned = TUNED;
    const { parts } = v.rig;
    const all = parts.reduce((n, p) => n + p.model.count, 0);
    for (const p of parts) p.per = all / MADE_OF;
  }

  mind(i: number): Mind {
    return new Fetcher(this.game, this, i);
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
    const a = (i / all) * Math.PI * 2 + 0.3;
    const [x, y] = [Math.cos(a) * AROUND.x, Math.sin(a) * AROUND.y];
    return { x, y, a: Math.atan2(-y, -x) };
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

  /** What a side has: what lies in its dome, or is on that vehicle. */
  score(team: number): number {
    return this.teams ? this.scrap.held[team]! : (this.game.vehicles[team]?.load?.n ?? 0);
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

  /** One more cube is on a vehicle: a click, the higher the more it has. */
  got(v: Vehicle): void {
    const { game } = this;
    if (v !== game.me || game.time < this.clicked + CLICKS) return;
    this.clicked = game.time;
    game.noise('stick', v.x, v.y, 0.7, v.load!.n / FULL);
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
      this.keeps(v);
      if (game.waiting || !game.race.running || this.over) continue;
      v.help = 1 - (1 - HEAVY) * (load.n / FULL);
      if (v.leapt) this.leaps(v);
      if ((tick + i) % 4 === 0) {
        scrap.pull(v, i);
        this.rips(v, i, dt * 4);
        this.pads.meets(v);
      }
      if ((tick + i) % 2 === 0) {
        const n = scrap.plough(v);
        if (n) this.wades(v, n);
        this.unloads(v, i, dt * 2);
      }
      this.arms(v, i, dt);
    }
    if (game.waiting || !game.race.running) return;
    if (this.over) {
      this.after += dt;
      return;
    }
    const was = this.left;
    this.left = Math.max(0, was - dt);
    this.tells(was, dt);
    if (this.left <= 0) this.ends();
  }

  /** What there is to say about it. */
  private tells(was: number, dt: number): void {
    const { game, left } = this;
    const at = (t: number): boolean => was > t && left <= t;
    if (at(60)) game.news.push({ text: 'ONE MINUTE', big: true });
    if (at(30)) game.news.push({ text: '30 SECONDS', big: true });
    if (left < 10 && Math.ceil(was) !== Math.ceil(left) && left > 0) {
      game.noise('lamp', game.me.x, game.me.y);
      game.news.push({ text: String(Math.ceil(left)), big: true });
    }
    this.quiet -= dt;
    if (this.brought > 0 && this.quiet < 0) {
      game.news.push({ text: `+${this.brought} HOME`, tone: 'good' });
      this.brought = 0;
    }
  }

  private ends(): void {
    const { game } = this;
    this.over = true;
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

  /** Nobody gets out, wall or no wall. */
  private keeps(v: Vehicle): void {
    const { inside } = this.arena;
    const deep = inside(v.x, v.y) - v.spec.hull.wide;
    if (deep > 0) return;
    const [dx, dy] = [
      inside(v.x + 1, v.y) - inside(v.x - 1, v.y),
      inside(v.x, v.y + 1) - inside(v.x, v.y - 1),
    ];
    const l = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / l, dy / l];
    v.x -= c * deep * 0.3;
    v.y -= s * deep * 0.3;
    const out = v.vx * c + v.vy * s;
    if (out >= 0) return;
    v.vx -= c * out * 1.2;
    v.vy -= s * out * 1.2;
  }

  private arms(v: Vehicle, i: number, dt: number): void {
    this.loads[i] = (this.loads[i] ?? ROCKET) - dt;
    if (this.loads[i]! > 0) return;
    this.loads[i] = ROCKET;
    if (v.rockets < v.spec.big.holds) v.rockets++;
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
  private rips(v: Vehicle, who: number, dt: number): void {
    if (v.special?.kind !== 'magnet' || !v.special.on || v.load!.full) return;
    const { game, scrap } = this;
    for (const o of game.vehicles) {
      const { load } = o;
      if (!load?.n || !o.alive || o.safe > 0 || !this.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const near = 1 - far / (RIPS.reach + load.reach);
      if (near <= 0) continue;
      const rate = RIPS.rate * Math.min(1, near * 2.2 + 0.25) * (v.driven ? 1 : GENTLE);
      for (let n = Math.min(load.n, Math.floor(rate * dt + game.roll())); n > 0; n--) {
        const i = load.nearest(o, v.x, v.y, v.z + 30);
        const at = load.place(o, i);
        const { m, own } = load.loses(i);
        scrap.sends(who, ...at, m, own);
      }
    }
  }

  /** Through a heap: it takes some speed. */
  private wades(v: Vehicle, n: number): void {
    const own = this.housed(v, v.x, v.y, 0);
    const keep = Math.max(0.6, 1 - (n * PLOUGHS * (own ? 0.3 : 1)) / v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
    this.game.noise('stick', v.x, v.y, 0.6);
    if (v === this.game.me && n > 6) this.game.fx.jolt(v.x, v.y, Math.min(3, n * 0.06));
  }

  /** At home all that is on it flies on to the heap, and it is mended. */
  private unloads(v: Vehicle, who: number, dt: number): void {
    const { load } = v;
    const { game, scrap } = this;
    if (!load || !this.housed(v, v.x, v.y)) return;
    if (v.hurt && game.time > (this.mended.get(v) ?? -9) + MENDS) {
      this.mended.set(v, game.time);
      game.give(v, 'repair');
    }
    if (!load.n) return;
    const h = this.home(v)!;
    const n = Math.min(load.n, Math.max(1, Math.round(UNLOADS.rate * dt * (0.5 + game.roll()))));
    for (let k = 0; k < n; k++) {
      const at = load.place(v, load.n - 1);
      const { m, own } = load.loses(load.n - 1);
      const a = game.roll() * Math.PI * 2;
      const far = Math.sqrt(game.roll()) * UNLOADS.wide;
      const [dx, dy] = [h.x + Math.cos(a) * far - at[0], h.y + Math.sin(a) * far - at[1]];
      const top = scrap.heap(h.x, h.y) + EDGE;
      const t = UNLOADS.takes + Math.hypot(dx, dy) / UNLOADS.by;
      scrap.add(...at, dx / t, dy / t, (top - at[2]) / t + 150 * t, m, own);
    }
    this.flared[v.team] = game.time;
    this.brings[who]! += n;
    if (v !== game.me) return;
    this.brought += n;
    this.quiet = 0.5;
    game.noise('stack', v.x, v.y, 0.5);
  }

  // ---- what is done to those who carry

  /** How much of the harm it could do something does to a vehicle: its pile takes the rest. */
  covers(v: Vehicle): number {
    return 1 - (1 - COVER.least) * Math.min(1, (v.load?.n ?? 0) / COVER.by);
  }

  /** The same for a blow by somebody: nobody hurts those of their own side. */
  bears(v: Vehicle, by: Vehicle | null): number {
    if (by && by !== v && !this.foes(v, by)) return 0;
    return this.covers(v) * (by && !by.driven ? GENTLE : 1);
  }

  /** How much of its harm a round of those does whom nobody drives. */
  get power(): number {
    return GENTLE;
  }

  /** So many cubes are knocked off a vehicle about a place, away from it. */
  sheds(v: Vehicle, n: number, x: number, y: number, z: number, hard: number): void {
    const { game, scrap } = this;
    const { load } = v;
    if (!load) return;
    for (let k = Math.min(n, load.n); k > 0; k--) {
      const i = load.nearest(v, x, y, z);
      const at = load.place(v, i);
      const { m, own } = load.loses(i);
      const [dx, dy] = [at[0] - v.x, at[1] - v.y];
      const l = Math.hypot(dx, dy) || 1;
      const out = hard * (0.4 + game.roll() * 0.8);
      scrap.add(
        ...at,
        v.vx * 0.55 + (dx / l) * out + (game.roll() - 0.5) * 60,
        v.vy * 0.55 + (dy / l) * out + (game.roll() - 0.5) * 60,
        70 + game.roll() * (60 + hard * 0.6),
        m,
        own,
        0.6,
      );
    }
  }

  /** A round strikes what a vehicle carries. */
  shot(v: Vehicle, x: number, y: number, z: number, hurt: number, by: Vehicle): void {
    const { game } = this;
    const n = LOSES.round * Math.max(0.6, hurt);
    this.sheds(v, Math.floor(n + game.roll()), x, y, z, 90);
    if (v === game.me || by === game.me) game.noise('hit', x, y, 0.4);
  }

  /** A round strikes a heap: some of it hops off. */
  chips(x: number, y: number, z: number, dx: number, dy: number, hurt: number): void {
    const n = LOSES.round * Math.max(0.6, hurt);
    this.scrap.chip(x, y, z, Math.floor(n + this.game.roll()), dx, dy);
  }

  /** A blast near it takes a good part of it. */
  blown(v: Vehicle, x: number, y: number, z: number, r: number): void {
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
    );
  }

  /** Two that are against each other ran into one another: whoever was slower loses more. */
  rammed(a: Vehicle, b: Vehicle, x: number, y: number, z: number, speed: number): void {
    if (speed < RAMS.from) return;
    const hard = Math.min(RAMS.most, (speed - RAMS.from) / RAMS.all);
    const [p, q] = [a.spec.mass * (40 + a.speed), b.spec.mass * (40 + b.speed)];
    for (const [v, k] of [
      [a, (2 * q) / (p + q)],
      [b, (2 * p) / (p + q)],
    ] as const) {
      const n = Math.floor((v.load!.n * hard + 3) * Math.min(1.6, k * k));
      this.sheds(v, n, x, y, z, 120 + speed * 0.4);
    }
  }

  /** One ran into something that stands there: some of it goes on. */
  jarred(v: Vehicle, x: number, y: number, z: number, speed: number): void {
    if (speed < JARS.from || !v.load?.n) return;
    const hard = Math.min(JARS.most, (speed - JARS.from) / JARS.all);
    this.sheds(v, Math.floor(v.load.n * hard + 2), x, y, z, 80 + speed * 0.3);
  }

  /** One is blown up: all that was on it goes everywhere. */
  spills(v: Vehicle): void {
    const { load } = v;
    if (!load?.n) return;
    const { game } = this;
    if (v === game.me) game.news.push({ text: `${load.n} LOST`, tone: 'bad' });
    game.noise('spill', v.x, v.y, Math.min(1, 0.3 + load.n / 300));
    this.sheds(v, load.n, v.x, v.y, v.z + 40, 230);
  }

  // ---- whom and what a gun turns to

  /** Whoever is most nearly ahead, or what stands there and is worth something. */
  prey(v: Vehicle): Prey | null {
    let best: Prey | null = null;
    let least = 1.2;
    const weigh = (o: Prey, far: number, more: number, side: number): void => {
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (off > side) return;
      const score = off * 0.9 + far / 900 + more - (o === v.prey ? 0.12 : 0);
      if (score < least) [best, least] = [o, score];
    };
    for (const o of this.game.vehicles) {
      if (!this.foes(v, o) || !o.alive || o.safe > 0) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far < LOOKS.far) weigh(o, far, 0, LOOKS.side);
    }
    for (const h of this.teams ? this.heaps : []) {
      const far = Math.hypot(h.x - v.x, h.y - v.y);
      if (h.k !== v.team && h.alive && far < LOOKS.far) weigh(h, far, 0.15, LOOKS.side);
    }
    if (best) return best;
    if (v.prey instanceof Mark && v.prey.alive) weigh(v.prey, 0, 0.3, LOOKS.aside);
    const [c, s] = [Math.cos(v.a) * 130, Math.sin(v.a) * 130];
    this.game.world.near(v.x + c, v.y + s, LOOKS.things - 130, (o) => {
      if (RIM.test(o.model.name) || this.housed(v, o.x, o.y)) return;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (off < LOOKS.aside && off * 0.9 + far / 900 + 0.5 < least) weigh(new Mark(o), far, 0.5, 9);
    });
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
    if (!load || load.n < 12) return Infinity;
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

  /** The same for a heap that is not one's own side's. */
  piled(
    by: Vehicle,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    y: number,
    bz: number,
  ): number {
    const { scrap } = this;
    const long = Math.hypot(bx - ax, y - ay, bz - az);
    const n = Math.max(1, Math.ceil(long / EDGE));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const [px, py, pz] = [ax + (bx - ax) * t, ay + (y - ay) * t, az + (bz - az) * t];
      if (pz > 90 || this.housed(by, px, py, -8)) continue;
      const top = scrap.heap(px, py);
      // a single one that lies there stops nothing
      if (top > pz && top > EDGE * 2) return t;
    }
    return Infinity;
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
    this.pads.draw(r, area);
    if (!this.teams) return;
    const { game } = this;
    const { time } = game;
    const me = game.shown();
    const { at, away, tilt, heading = 0 } = cam;
    const back = away * Math.cos(tilt);
    const eye = { x: at[0] - Math.sin(heading) * back, y: at[1] - Math.cos(heading) * back };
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
    for (const v of this.game.vehicles) yield v.load?.n ?? 0;
  }
}
