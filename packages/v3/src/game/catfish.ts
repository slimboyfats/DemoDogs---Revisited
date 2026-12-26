import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import { breaks, dives } from '../fx/cod';
import { poleAt, POLES } from '../models/catfish';
import { turn } from '../world/course';
import { Solid } from '../world/solid';
import type { Bone } from './bone';
import type { Bout } from './bout';
import { Look, REACH } from './catfish-look';
import { crushes } from './crushes';
import type { Game } from './game';
import type { Planet } from './planet';
import { smashes } from './smashes';
import { bump } from './touching';
import { Trail } from './trail';
import type { Vehicle } from './vehicle';
import type { Coming, Mark, Offer, WayOut, Wonder } from './wonder';

/** While it waits it goes round under the bait: how fast, how far off that, and how deep the line of
 * its spine lies. */
const WAITS = { fast: 175, round: 205, deep: 126 } as const;
/** Once it is after somebody the sail on its back cuts through the ice. It swims beside them, where
 * they see it: so far to the side of them and its neck so far ahead, and it looks so many seconds on.
 * It is so much faster for each block that it is behind that, but never slower than `least` nor
 * faster than `most`, and that so much more for each second somebody has the bait; one that is
 * further off than `far` sprints. How sharply it turns, in radians a second, and how fast it comes up
 * or goes down to where it swims. */
const HUNTS = {
  deep: 84,
  aside: 132,
  ahead: 125,
  looks: 0.5,
  closes: 1.1,
  least: 200,
  most: 540,
  more: 10,
  far: 230,
  sprints: 1.15,
  turns: 2.6,
  rises: 14,
  damps: 6,
} as const;
/** It comes up under them, `near` blocks off at the most: the first time so many seconds after they
 * have the bait (`handed`: when they have it off somebody else), then every so many, sooner each time.
 * How many seconds before that the ring is there to see, less each time; how much of the way they make
 * in those it reckons with; how far about its mouth reaches; and how far inside the edge that has to
 * be. */
export const LUNGES = {
  first: 2,
  handed: 1.4,
  every: 2.7,
  sooner: 0.35,
  least: 1,
  near: 420,
  takes: 1.1,
  less: 0.1,
  quick: 0.68,
  leads: 0.92,
  r: 62,
  inside: 58,
} as const;
/** Out it shoots, so fast, and falls back so hard; and on as fast as whoever it was after went, or
 * nearly, so that it leaps along beside one that got away. Its mouth is so far before its neck. */
const LEAPS = { up: 640, fall: 1090, on: 0.9, least: 180, most: 470, mouth: 85, over: 20 } as const;
/** Near the edge it leaps along that and not out over it: what is tried, one after another. */
const BENDS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4] as const;
/** Under a planet it comes up so much faster, and through that so many seconds after it is out of the
 * ice: what part of it that takes off, how many cubes at the most; and from how far off its middle on
 * whoever has the bait is there. */
const BITES = { up: 830, after: 0.11, part: 0.34, most: 760, near: 165, says: 'CHOMP!' } as const;
/** Whoever is higher up than that is out of its reach; those just outside of the ring are thrown up
 * and off, that hard; and it shoves aside whoever is in its way as it goes by, so far about it. */
const TOSSES = { high: 72, wide: 70, up: 95, out: 190, body: 40 } as const;
/** How much it breaks out of a house that it comes up under. */
const CUTS = { r: 44, high: 38, hard: 6 } as const;
/** How big the hole is that it leaves in the ice, and how much flatter than a ball. */
const HOLE = { r: 46, pressed: 0.3 } as const;

/** The bait: from how near one takes it off the hook, or up from where it lies; how long the line is
 * it drags on; how near somebody else has to come to that to have it; how many seconds nobody can
 * after it has just changed hands, and how many those cannot who had it just before; and for how many
 * it lies there until the catfish has it. */
const BAIT = {
  takes: 60,
  line: 62,
  r: 17,
  wide: 5,
  after: 0.9,
  back: 4,
  lies: 3.6,
  slows: 1.5,
} as const;
/** Gold falls off it for whoever has it, so many cubes a second; so many more each time the catfish
 * misses; and as many are home with it if they get it there. Where everybody is alone gold is all
 * there is in it, and one has a whole pile to lose: there is more of it. */
const GOLD = {
  teams: { rate: 12, dodged: 40 },
  solo: { rate: 30, dodged: 100 },
  home: 160,
} as const;
/** How many seconds after one is gone the next one jumps onto the hook, and how long that takes; in the
 * first of them the poles for it come up. */
export const COMES = { after: 10.5, takes: 1.6, poles: 0.6 } as const;
/** Whoever takes the bait off its hook has the poles fly off to both sides of their way, that far
 * round from it, so fast or so much faster, going along with them a little; up, and spinning. */
const YANKS = { wide: 1.15, out: 190, more: 120, on: 0.35, up: 170, spins: 5 } as const;

/** What those nobody drives see in it, in cubes: a planet for it to bite, or somebody to be rid of it
 * to; the bait on its hook, by what the others have at home, or where nobody has one; and to have it
 * off somebody who is that near to one's own home. */
const SEEMS = {
  smash: 1500,
  foe: 620,
  waits: 130,
  part: 0.45,
  alone: 330,
  saves: 480,
  near: 1150,
} as const;
/** For how many seconds they leave it to whoever drives, and their side does after it had it: the
 * longer if there is somebody on it who does drive. */
const RESTS = { first: 16, theirs: 36, ours: 50 } as const;
/** How much room one leaves about the ring. */
const SHUNS = { room: 34 } as const;
/** The drum there is while it is after whoever drives here: beats so far apart, so much more for each
 * second until it strikes, up to `most`. */
const DRUMS = { least: 0.17, more: 0.15, most: 0.62 } as const;
/** From how near to their planet on it is worth a word that somebody leads it there, and with how
 * much in it. */
const WARNS = { near: 1250, least: 160 } as const;

const TIPS = {
  // where there is a golden bone (bone.ts)
  bone: [
    'Whoever has the golden bone has the catfish after them',
    'A red ring? Get out: the catfish comes up there',
    'Lead the catfish into THEIR dome: it bites',
  ],
  teams: [
    'Grab the golden fish: a catfish comes after you',
    'Lead the catfish into THEIR dome: it bites',
    'A red ring? Get out, or RAM somebody',
  ],
  solo: [
    'Grab the golden fish: gold as long as you dare',
    'A red ring? Get out: the catfish comes up there',
    'RAM somebody and the catfish goes after them',
  ],
} as const;
const URGES = {
  bone: 'Dodge the red rings on your way home',
  teams: 'Dodge the red rings, and lead it into THEIR dome',
  solo: 'Dodge the red rings, or RAM somebody',
} as const;

const DOES = ['waits', 'hunts', 'lunges', 'leaps', 'away', 'comes'] as const;
const HAS = ['hangs', 'held', 'lies', 'gone'] as const;

/** Where it will come up, and all there is to know of the way there. */
interface Lunge {
  readonly x: number;
  readonly y: number;
  /** Seconds from the ring to its mouth. */
  readonly takes: number;
  /** From where, that fast, to where its neck is then, and that fast. */
  readonly from: Vec3;
  readonly was: Vec3;
  readonly to: Vec3;
  readonly out: Vec3;
  /** Whose planet is over it, if one is; and who led it there. */
  readonly planet: Planet | null;
  readonly who: number;
}

/**
 * The catfish under the ice. Whoever has the golden bone (bone.ts) has it after them: a sail that cuts
 * through the ice, then a red ring where it is about to come up, and whoever is still in that when it
 * does is swallowed, and the bone lies there. Led into the dome of the others it takes a great bite out of
 * their planet, and then it has had enough until the next one comes down.
 *
 * Where there is no golden bone it has a bait of its own: a golden fish on a hook over the hole in the
 * middle. Whoever takes that has it on a line from then on, and gold falls off it; home with it, or rid of
 * it by running into somebody else, for then it is after them.
 */
export class Catfish implements Wonder {
  /** What it is doing, and for how many seconds. */
  does: (typeof DOES)[number] = 'waits';
  t = 0;
  /** Where its neck is, which way its nose points, how fast it swims, and how fast it goes up. */
  x: number = WAITS.round;
  y = 0;
  z: number = -WAITS.deep;
  a = Math.PI / 2;
  speed: number = WAITS.fast;
  vz = 0;
  /** Where all of it has gone, from its neck to its tail. */
  readonly trail = new Trail(8, REACH);
  /** Where it comes up next, or just has. */
  lunge: Lunge | null = null;
  /** To which side of whoever it is after it swims: 1 is to their left. */
  private side: 1 | -1 = 1;
  /** Whether what is left to it of a leap is only to go under again. */
  private down = false;
  private bitten = false;

  /** Where the bait is and how fast it goes, who has it in the order of the game's vehicles or -1,
   * and who they have it from. */
  bait: (typeof HAS)[number] = 'hangs';
  bx = 0;
  by = 0;
  private bvx = 0;
  private bvy = 0;
  has = -1;
  private gave = -1;
  /** Since when they have it, since when anybody does, and since when nobody does. */
  private since = 0;
  private taken = 0;
  private gone = 0;
  /** How often it has come up under those who had this one, and when it may again. */
  private n = 0;
  private next = 0;
  private drips = 0;
  private warned = false;
  /** When the next beat of the drum is: that is only there to be heard. */
  private beat = 0;
  private tick = 0;
  private clock = 0;
  /** The golden bone it has had its bite for: the how many-th one that was. */
  private fed = 0;
  /** Until when none of a side goes for the bait whom nobody drives; and who of those means to have
   * it, in the order of the game's vehicles. */
  private readonly rests: number[] = [];
  private readonly means: boolean[] = [];
  private readonly look: Look;
  /** How the poles stand. */
  readonly stand: Mat4;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    /** The poles the bait hangs from, while they do. */
    private poles: Solid | null,
  ) {
    this.stand = poles?.m.slice() ?? new Float32Array(16);
    if (game.boned) {
      if (poles) game.world.remove(poles);
      this.poles = null;
      this.bait = 'gone';
    }
    this.trail.starts([this.x, this.y, this.z], this.a);
    this.look = new Look(game, this);
  }

  // ---- how it is with it

  readonly deed = 'bait';
  get tips(): readonly string[] {
    const { bone, teams } = this.bout;
    if (bone) return teams ? TIPS.bone : TIPS.bone.slice(0, 2);
    return teams ? TIPS.teams : TIPS.solo;
  }

  get urges(): string | null {
    if (this.holder !== this.game.me) return null;
    const { bone, teams } = this.bout;
    return teams ? URGES[bone ? 'bone' : 'teams'] : URGES.solo;
  }

  /** What it eats is gone. */
  readonly rain = null;

  /** What there is in it for whoever has the bait. */
  private get gold(): { readonly rate: number; readonly dodged: number } {
    return this.bout.teams ? GOLD.teams : GOLD.solo;
  }

  /** Whoever has the bait. */
  get holder(): Vehicle | null {
    return this.game.vehicles[this.has] ?? null;
  }

  /** While there is a ring somewhere: over it is somebody's planet, or not. */
  get bound(): number | null {
    return this.does === 'lunges' ? (this.lunge!.planet?.k ?? -1) : null;
  }

  get going(): boolean {
    return this.bait === 'held' || this.bait === 'lies' || this.does === 'lunges';
  }

  still(x: number, y: number): boolean {
    return this.bait === 'hangs' ? x === 0 && y === 0 : this.bait !== 'gone';
  }

  *marks(): Generator<Mark> {
    const { bait, bx, by, x, y, has, does } = this;
    // it is never far from the golden bone
    const told = this.bout.bone !== null;
    if (bait === 'hangs') yield { x: 0, y: 0, r: 3, whose: -1, does: 'waits' };
    if ((bait === 'held' || bait === 'lies') && !told)
      yield { x: bx, y: by, r: 1.9, whose: has, does: 'next' };
    if (does === 'hunts' || does === 'lunges' || does === 'leaps')
      yield { x, y, r: 4.4, whose: has, does: 'loose', told };
  }

  comes(v: Vehicle): Coming | null {
    const { does, lunge, t } = this;
    if (does === 'lunges' && this.off(v) < LUNGES.r + v.spec.hull.long)
      return { x: lunge!.x, y: lunge!.y, in: lunge!.takes - t };
    if (does !== 'hunts' || v !== this.holder) return null;
    const { x, y } = this;
    return { x, y, in: Math.hypot(x - v.x, y - v.y) / LUNGES.near };
  }

  /** How far from the middle of the ring somebody will be when it comes up there, as things are. */
  private off(v: Vehicle): number {
    const { x, y, takes } = this.lunge!;
    const left = Math.max(0, takes - this.t);
    return Math.hypot(v.x + v.vx * left - x, v.y + v.vy * left - y);
  }

  dodges(v: Vehicle): WayOut | null {
    if (this.does !== 'lunges' || this.lunge!.planet) return null;
    if (this.off(v) > LUNGES.r + v.spec.hull.long + SHUNS.room) return null;
    const { x, y, takes } = this.lunge!;
    const left = Math.max(0, takes - this.t);
    // out of it to that side where there is less of it
    const way = v.speed > 40 ? Math.atan2(v.vy, v.vx) : v.a;
    const [dx, dy] = [v.x + v.vx * left - x, v.y + v.vy * left - y];
    const side = dy * Math.cos(way) - dx * Math.sin(way) < 0 ? -1 : 1;
    return { a: way + side * 1.2, knows: v === this.holder };
  }

  bars(from: Vec3, to: Vec3): boolean {
    return this.look.bars(from, to);
  }

  // ---- what those make of it whom nobody drives

  /** Where everybody is alone they all take turns. */
  private lot(v: Vehicle): number {
    return this.bout.teams ? v.team : 0;
  }

  offers(v: Vehicle): Offer | null {
    const { bout, game, bait } = this;
    // that they are after of themselves
    if (bout.bone) return null;
    const who = game.vehicles.indexOf(v);
    this.means[who] = false;
    if (bait === 'held') return who === this.has ? this.leads(v) : this.saves(v, who);
    if (bait !== 'hangs' || this.does !== 'waits' || this.clock < RESTS.first) return null;
    if (game.time < (this.rests[this.lot(v)] ?? 0)) return null;
    const bites = (n: number): number => Math.min(BITES.most, n * BITES.part) * SEEMS.part;
    const cubes = bout.teams ? SEEMS.waits + bites(bout.planets[1 - v.team]!.n) : SEEMS.alone;
    this.means[who] = true;
    return { x: 0, y: 0, cubes, lit: false };
  }

  /** One that has the bait takes the catfish where it is worth the most. */
  private leads(v: Vehicle): Offer | null {
    const { bout, game } = this;
    if (bout.teams) {
      const { x, y } = bout.planets[1 - v.team]!;
      return { x, y, cubes: SEEMS.smash, lit: false };
    }
    let is: Vehicle | null = null;
    let least = Infinity;
    for (const o of game.vehicles) {
      if (!o.alive || o.away || o.safe > 0 || !bout.foes(v, o)) continue;
      // rather to somebody who has a good deal on
      const far = Math.hypot(o.x - v.x, o.y - v.y) - (o.load?.n ?? 0) * 0.6;
      if (far < least) [is, least] = [o, far];
    }
    return is && { x: is.x, y: is.y, cubes: SEEMS.foe, lit: false };
  }

  /** One of the others is on its way to one's own planet with it: it is taken off them. */
  private saves(v: Vehicle, who: number): Offer | null {
    const { bout } = this;
    const by = this.holder!;
    if (!bout.teams || !bout.foes(v, by) || bout.planets[v.team]!.n < WARNS.least) return null;
    const { x, y } = bout.home(v)!;
    if (Math.hypot(by.x - x, by.y - y) > SEEMS.near) return null;
    if (Math.hypot(by.x - v.x, by.y - v.y) > SEEMS.near) return null;
    this.means[who] = true;
    const t = 0.5;
    return { x: by.x + by.vx * t, y: by.y + by.vy * t, cubes: SEEMS.saves, lit: false };
  }

  // ---- the bait

  /** One drives into the poles: they give way, as there is nothing to them. */
  rammed(): boolean {
    return false;
  }

  hit(): void {}

  /** Where there is a golden bone that is what it is after: whoever has that on the roof. */
  private follows(bone: Bone): void {
    const { game } = this;
    const nth = bone.told.comes;
    const held = bone.state === 'held' && this.fed !== nth && !this.bout.over;
    const who = held ? game.who(bone.holder) : -1;
    [this.bx, this.by] = [bone.x, bone.y];
    if (who === this.has) {
      if (who < 0 && this.bait === 'lies' && (!bone.out || this.fed === nth)) this.loses();
      return;
    }
    const { time, me, vehicles } = game;
    if (who < 0) {
      [this.gave, this.has, this.bait, this.since] = [this.has, -1, 'lies', time];
      return;
    }
    const v = vehicles[who]!;
    const first = this.bait === 'gone';
    if (first) [this.taken, this.n] = [time, 0];
    [this.has, this.since, this.bait] = [who, time, 'held'];
    if (this.does === 'waits' || this.does === 'away') this.now('hunts');
    this.next = Math.max(this.next, time + (first ? LUNGES.first : LUNGES.handed));
    game.did(v, 'bait');
    game.noise('roar', this.x, this.y, v === me ? 1 : 0.5);
  }

  /** Somebody has the bait now, off the hook (`from` being -1) or off somebody else. */
  private takes(v: Vehicle, who: number, from: number): void {
    const { game, bout } = this;
    const { me, news, time, vehicles } = game;
    const was = vehicles[from];
    [this.has, this.gave, this.since] = [who, from, time];
    game.did(v, 'bait');
    if (this.bait === 'hangs') {
      [this.taken, this.n, this.warned] = [time, 0, false];
      this.yanks(v, who);
    }
    this.bait = 'held';
    if (this.does === 'waits') this.now('hunts');
    this.next = Math.max(this.next, time + (was ? LUNGES.handed : LUNGES.first));
    const ours = !bout.foes(v, me);
    if (!v.driven) {
      const some = vehicles.some((o) => o.driven && !bout.foes(o, v));
      this.rests[this.lot(v)] = time + (some ? RESTS.ours : RESTS.theirs);
    }
    game.noise('snatch', v.x, v.y);
    game.noise('roar', this.x, this.y, v === me ? 1 : 0.5);
    const saved = was && this.warned && bout.foes(was, v);
    this.warned = false;
    if (v === me) {
      game.felt = Math.max(game.felt, 0.7);
      // what to do about it is said for as long as they have it (`urges`)
      if (saved) news.push({ text: 'SAVED!', big: true, tone: 'good' });
      news.push({ text: 'THE CATFISH IS AFTER YOU!', big: !saved, tone: 'bad' });
    } else if (was === me)
      news.push({ text: 'IT IS AFTER THEM!', big: true, tone: 'good', extra: true });
    else if (saved)
      news.push({
        text: ours ? 'SAVED!' : 'THEY STOPPED IT!',
        big: true,
        tone: ours ? 'good' : 'bad',
        extra: !ours,
      });
    else if (bout.teams)
      news.push({
        text: `${game.called(v)} HAS THE GOLDEN FISH`,
        tone: ours ? 'good' : 'bad',
        who: v,
        extra: true,
      });
  }

  /** The poles are pulled down with it: they fly apart, and what they are made of is for whoever did. */
  private yanks(v: Vehicle, who: number): void {
    const { game, poles, stand } = this;
    if (!poles) return;
    const { world, pieces, fx } = game;
    this.poles = null;
    world.remove(poles);
    const way = v.speed > 40 ? Math.atan2(v.vy, v.vx) : v.a;
    const c = POLES.wide / 2;
    const { wide, out, more, on, up, spins } = YANKS;
    const spin = (): number => (game.roll() * 2 - 1) * spins;
    for (let k = 0; k < 3; k++) {
      const a = poleAt(k);
      const as = chain(
        stand,
        translation(c, c, 0),
        rotation(2, a - poleAt(0)),
        translation(-c, -c, 0),
      );
      const p = pieces.fromSolid(new Solid(world.model('bait-pole'), as));
      const to = way + (Math.sin(a - way) < 0 ? -wide : wide);
      const fast = out + game.roll() * more;
      p.vx = v.vx * on + Math.cos(to) * fast;
      p.vy = v.vy * on + Math.sin(to) * fast;
      p.vz = up + game.roll() * 90;
      [p.wx, p.wy, p.wz] = [spin(), spin(), spin()];
      p.by = who;
    }
    game.noise('crack', 0, 0);
    if (!fx.seen(0, 0)) return;
    const high = poles.top;
    for (let i = 0; i < 26; i++)
      fx.chip(
        0,
        0,
        high * (0.5 + 0.5 * game.chance()),
        i % 3 ? M.wood : M.yellow,
        v.vx * 0.4,
        v.vy * 0.4,
        1.3,
        3,
      );
  }

  /** Whoever comes by it takes it: off the hook, up from the ice, or off whoever has it. Those whom
   * nobody drives only have it off the hook if they mean to. Once the catfish is on its way up under
   * a planet it is too late for that. */
  private changes(): void {
    const { game, bout, bait, bx, by } = this;
    const { vehicles, time } = game;
    if (bait === 'gone' || bout.over || this.does === 'comes') return;
    if (this.does === 'lunges' && this.lunge!.planet) return;
    const from = this.holder;
    if (from && time < this.since + BAIT.after) return;
    for (const [i, v] of vehicles.entries()) {
      if (!v.alive || v.away || v.safe > 0 || v === from) continue;
      if (from && !bout.foes(from, v)) continue;
      // no taking it back at once, or it goes to and fro between two of them
      if (from && i === this.gave && time < this.since + BAIT.back) continue;
      const off = Math.hypot(v.x - bx, v.y - by);
      const near = from
        ? off < BAIT.r + v.spec.hull.wide || bump(from, v, 26, BAIT.wide) !== null
        : off < BAIT.takes && (v.driven || bait === 'lies' || this.means[i]);
      if (!near) continue;
      this.takes(v, i, this.has);
      return;
    }
  }

  /** It is dragged along on its line, and gold falls off it; or it slides until it lies still. */
  private drags(dt: number): void {
    const { game, holder: v, bout } = this;
    if (!v) {
      if (this.bait !== 'lies') return;
      const keep = Math.max(0, 1 - BAIT.slows * dt);
      this.bvx *= keep;
      this.bvy *= keep;
      this.bx += this.bvx * dt;
      this.by += this.bvy * dt;
      return;
    }
    const long = v.spec.hull.long * 0.9;
    const [px, py] = [v.x - Math.cos(v.a) * long, v.y - Math.sin(v.a) * long];
    const [dx, dy] = [this.bx - px, this.by - py];
    const far = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, BAIT.line / far);
    const [nx, ny] = [px + dx * k, py + dy * k];
    this.bvx = (nx - this.bx) / dt;
    this.bvy = (ny - this.by) / dt;
    [this.bx, this.by] = [nx, ny];
    this.drips += dt * this.gold.rate;
    for (; this.drips >= 1; this.drips--) {
      const wild = (): number => (game.roll() - 0.5) * 90;
      bout.scrap.throws(
        [nx, ny, 14],
        [v.vx * 0.6 + wild(), v.vy * 0.6 + wild(), 60 + game.roll() * 70],
        M.gold,
        undefined,
        0.06 + game.roll() * 0.12,
        -1,
        this.has,
      );
    }
  }

  /** Whoever had it is gone: it lies there. */
  private lets(): void {
    this.bait = 'lies';
    this.since = this.game.time;
    const fast = Math.hypot(this.bvx, this.bvy) || 1;
    const most = Math.min(1, 260 / fast);
    this.bvx *= most;
    this.bvy *= most;
    [this.gave, this.has] = [this.has, -1];
  }

  /** There is none any more, for a while. */
  private loses(): void {
    [this.bait, this.has, this.gave, this.gone] = ['gone', -1, -1, this.game.time];
    if (this.does === 'hunts') this.now('away');
  }

  /** Home with it: the line snaps, and it is all theirs. */
  private brings(v: Vehicle, p: Planet): void {
    const { game, bout, bx, by } = this;
    for (let i = 0; i < GOLD.home; i++)
      p.takes(bx, by, 14, i % 4 ? M.gold : M.goldLight, Math.floor(game.roll() * 256));
    bout.rolled(this.has, GOLD.home);
    game.noise('jackpot', p.x, p.y);
    if (!bout.foes(v, game.me))
      game.news.push({
        text: `GOLDEN FISH HOME! +${GOLD.home * bout.times}`,
        big: true,
        tone: 'good',
      });
    this.loses();
  }

  /** It is after whoever drives here, and about to strike: one hears that. */
  private drums(): void {
    const { game, does, lunge } = this;
    const { me, time } = game;
    if (this.holder !== me || time < this.beat || lunge?.planet) return;
    if (does !== 'hunts' && does !== 'lunges') return;
    const left = does === 'lunges' ? lunge!.takes - this.t : this.next - time + LUNGES.takes;
    const { least, more, most } = DRUMS;
    this.beat = time + Math.max(least, Math.min(most, least + left * more));
    game.noise('drum', me.x, me.y, 1 - 0.14 * Math.min(4, Math.max(0, left)));
  }

  // ---- so many seconds on

  private now(does: Catfish['does']): void {
    [this.does, this.t] = [does, 0];
  }

  step(dt: number): void {
    const { bout } = this;
    this.clock += dt;
    this.t += dt;
    this.tick++;
    if (bout.bone) this.follows(bout.bone);
    else this.baits(dt);
    if (this.does === 'lunges') this.lunges();
    else if (this.does === 'leaps') this.leaps(dt);
    else if (this.does === 'hunts') this.hunts(dt);
    else this.rounds(dt);
    this.trail.goes([this.x, this.y, this.z]);
    if (this.tick % 3 === 0) this.shoves();
    this.drums();
  }

  /** What becomes of the bait it has of its own. */
  private baits(dt: number): void {
    const { game, bout, holder: v } = this;
    if (v && (!v.alive || v.away)) this.lets();
    if (bout.over && this.bait !== 'gone') this.loses();
    this.drags(dt);
    if (this.tick % 2) this.changes();
    if (bout.teams && this.holder) this.visits(this.holder);
    if (this.bait === 'lies' && this.does === 'hunts' && game.time > this.since + BAIT.lies)
      this.next = Math.min(this.next, game.time);
  }

  /** Whoever has the bait is at home with it, or gets near to that of the others. */
  private visits(v: Vehicle): void {
    const { game, bout } = this;
    if (bout.domed(v, v.x, v.y, 20)) {
      this.brings(v, bout.planets[v.team]!);
      return;
    }
    const p = bout.planets[1 - v.team]!;
    if (this.warned || p.n < WARNS.least) return;
    if (Math.hypot(p.x - v.x, p.y - v.y) > WARNS.near) return;
    this.warned = true;
    if (p.k !== game.me.team || !bout.foes(v, game.me)) return;
    game.news.push({ text: 'CATFISH COMING!', big: true, tone: 'bad' });
    game.noise('alarm', game.me.x, game.me.y, 0.8);
  }

  /** On through the water, that way and that fast, no sharper round than it can. */
  private swims(dt: number, x: number, y: number, fast: number, deep: number): void {
    this.speed += (fast - this.speed) * Math.min(1, dt * 2.6);
    const by = turn(this.a, Math.atan2(y - this.y, x - this.x));
    const most = HUNTS.turns * dt;
    this.a += Math.max(-most, Math.min(most, by));
    this.x += Math.cos(this.a) * this.speed * dt;
    this.y += Math.sin(this.a) * this.speed * dt;
    this.vz += ((-deep - this.z) * HUNTS.rises - this.vz * HUNTS.damps) * dt;
    this.z += this.vz * dt;
  }

  /** Round and round under the hole. When there is no bait there it looks for the next one. */
  private rounds(dt: number): void {
    const { x, y, game } = this;
    const far = Math.hypot(x, y);
    const on = Math.atan2(y, x) + 0.6;
    const { round, deep } = WAITS;
    const back = far > round * 2;
    const [tx, ty] = back ? [0, 0] : [Math.cos(on) * round, Math.sin(on) * round];
    this.swims(dt, tx, ty, back ? HUNTS.most : WAITS.fast, deep);
    if (this.does === 'away') {
      if (this.bout.bone) {
        if (!back) this.now('waits');
        return;
      }
      if (game.time < this.gone + COMES.after || this.bout.over || back) return;
      this.now('comes');
      [this.bait, this.bx, this.by] = ['hangs', 0, 0];
      dives(game.fx, 0, 0, 26);
      game.noise('splash', 0, 0, 0.6);
    } else if (this.does === 'comes' && this.t > COMES.takes) {
      this.now('waits');
      this.poles = new Solid(game.world.model('bait-poles'), this.stand.slice());
      game.world.adds(this.poles);
    }
  }

  /** After whoever has the bait, or after that where it lies. */
  private hunts(dt: number): void {
    const { game, bout, holder: v } = this;
    const at = v ?? { x: this.bx, y: this.by, vx: this.bvx, vy: this.bvy, a: this.a, speed: 0 };
    const [dx, dy] = [this.x - at.x, this.y - at.y];
    const far = Math.hypot(dx, dy);
    const { least, most, more, aside, ahead, looks, closes, deep, sprints } = HUNTS;
    const on = at.speed > 60 ? Math.atan2(at.vy, at.vx) : at.a;
    const [c, s] = [Math.cos(on), Math.sin(on)];
    const off = dy * c - dx * s;
    if (Math.abs(off) > aside * 0.4) this.side = off < 0 ? -1 : 1;
    const { arena } = bout;
    const room = (side: number): number =>
      arena.inside(at.x + c * ahead - s * aside * side, at.y + s * ahead + c * aside * side);
    if (room(this.side) < 50 && room(-this.side) > 50) this.side = this.side > 0 ? -1 : 1;
    // the place beside them, and how far it is behind that
    const wide = aside * this.side;
    const behind = ahead - (dx * c + dy * s);
    const held = game.time - this.taken;
    const top = most + more * held + Math.max(0, far - HUNTS.far) * sprints;
    const fast = Math.max(least, Math.min(top, at.speed + behind * closes));
    const next = ahead + looks * Math.max(at.speed, least);
    this.swims(dt, at.x + c * next - s * wide, at.y + s * next + c * wide, fast, deep);
    const p = v && bout.teams ? bout.planets[1 - v.team]! : null;
    if (p && Math.hypot(p.x - v!.x, p.y - v!.y) < BITES.near) {
      this.under(p, Math.max(0.8, Math.min(1.5, far / 900)));
      return;
    }
    if (game.time < this.next || far > LUNGES.near) return;
    // a bone is not to be eaten: it goes round that until somebody has it
    if (!v && bout.bone) return;
    const takes = Math.max(LUNGES.quick, LUNGES.takes - LUNGES.less * this.n);
    const lead = takes * LUNGES.leads;
    const [x, y] = this.within(at.x + at.vx * lead, at.y + at.vy * lead);
    if (v && bout.housed(v, x, y, -LUNGES.r)) return;
    // they are about to be where it is to come up all the same
    if (p && Math.hypot(p.x - x, p.y - y) < BITES.near) {
      this.under(p, takes);
      return;
    }
    const along = Math.max(LEAPS.least, Math.min(LEAPS.most, at.speed * LEAPS.on));
    const way = at.speed > 60 ? on : Math.atan2(y - this.y, x - this.x);
    this.aims(x, y, takes, this.stays(x, y, way, along), along, LEAPS.up, null);
  }

  /** That way from there, or as near to it as one that leaps so fast comes down before the edge. */
  private stays(x: number, y: number, way: number, along: number): number {
    const { arena } = this.bout;
    const far = (along * 2 * LEAPS.up) / LEAPS.fall + LEAPS.mouth;
    for (const by of BENDS)
      if (arena.inside(x + Math.cos(way + by) * far, y + Math.sin(way + by) * far) > LUNGES.inside)
        return way + by;
    return way;
  }

  /** There, or as near to it as there is room for its mouth inside the edge. */
  private within(x: number, y: number): readonly [number, number] {
    const { arena } = this.bout;
    const short = LUNGES.inside - arena.inside(x, y);
    if (short <= 0) return [x, y];
    const u = arena.inside(x + 2, y) - arena.inside(x - 2, y);
    const v = arena.inside(x, y + 2) - arena.inside(x, y - 2);
    const l = Math.hypot(u, v) || 1;
    return [x + (u / l) * short, y + (v / l) * short];
  }

  /** Up under what the others have brought home. */
  private under(p: Planet, takes: number): void {
    const way = Math.atan2(p.y - this.y, p.x - this.x);
    this.aims(p.x, p.y, takes, way, LEAPS.least, BITES.up, p);
  }

  /** It is about to come up there: with its mouth right in the ring, going that way and that fast. */
  private aims(
    x: number,
    y: number,
    takes: number,
    way: number,
    on: number,
    up: number,
    planet: Planet | null,
  ): void {
    const { game, a, speed } = this;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const steep = Math.hypot(on, up);
    const [flat, high] = [(on / steep) * LEAPS.mouth, (up / steep) * LEAPS.mouth];
    this.lunge = {
      x,
      y,
      takes,
      from: [this.x, this.y, this.z],
      was: [Math.cos(a) * speed, Math.sin(a) * speed, this.vz],
      to: [x - c * flat, y - s * flat, LEAPS.over - high],
      out: [c * on, s * on, up],
      planet,
      who: this.has,
    };
    this.n++;
    this.bitten = false;
    this.now('lunges');
    game.noise('crack', x, y);
    const { me } = game;
    if (Math.hypot(me.x - x, me.y - y) < 500) game.noise('rumble', x, y, 0.8);
  }

  /** On its way up: a bow through the deep that ends in the ring, straight up. */
  private lunges(): void {
    const { from, was, to, out, takes } = this.lunge!;
    const k = Math.min(1, this.t / takes);
    const [k2, k3] = [k * k, k * k * k];
    const [h0, h1, h2, h3] = [2 * k3 - 3 * k2 + 1, k3 - 2 * k2 + k, 3 * k2 - 2 * k3, k3 - k2];
    const [d0, d1, d2, d3] = [6 * k2 - 6 * k, 3 * k2 - 4 * k + 1, 6 * k - 6 * k2, 3 * k2 - 2 * k];
    const at = (i: 0 | 1 | 2): number =>
      h0 * from[i] + h1 * takes * was[i] + h2 * to[i] + h3 * takes * out[i];
    const by = (i: 0 | 1 | 2): number =>
      (d0 * from[i] + d2 * to[i]) / takes + d1 * was[i] + d3 * out[i];
    [this.x, this.y, this.z] = [at(0), at(1), at(2)];
    const [vx, vy] = [by(0), by(1)];
    this.speed = Math.hypot(vx, vy);
    if (this.speed > 30) this.a = Math.atan2(vy, vx);
    this.vz = by(2);
    if (k >= 1) this.breaks();
  }

  /** Out it comes, through the ice: whoever is in the ring is in its mouth. */
  private breaks(): void {
    const { game, bout } = this;
    const { x, y, planet, who, out } = this.lunge!;
    const { fx, me, vehicles } = game;
    this.now('leaps');
    this.down = false;
    this.bursts(x, y, HOLE.r, out[0], out[1], 1);
    const held = this.holder;
    const eats: number[] = [];
    for (const [i, v] of vehicles.entries()) {
      if (!v.alive || v.away || v.safe > 0) continue;
      const [dx, dy] = [v.x - x, v.y - y];
      const far = Math.hypot(dx, dy) || 1;
      const reach = LUNGES.r + v.spec.hull.wide * 0.5;
      const safe = planet !== null || bout.housed(v, v.x, v.y);
      if (far < reach && !safe && v.up < TOSSES.high) {
        eats.push(i);
        continue;
      }
      if (far > reach + TOSSES.wide || v.up > TOSSES.high) continue;
      const k = TOSSES.out * (1 - (far - reach) / (TOSSES.wide * 2));
      v.vx += (dx / far) * k;
      v.vy += (dy / far) * k;
      v.toss(TOSSES.up, 0, (dy * out[0] - dx * out[1] < 0 ? -1 : 1) * 1.6);
      if (v === me) game.felt = Math.max(game.felt, 0.7);
    }
    for (const i of eats) this.eats(vehicles[i]!, i);
    const { bone } = bout;
    if (this.bait === 'lies' && !bone && Math.hypot(this.bx - x, this.by - y) < LUNGES.r + 20)
      this.loses();
    const late = LUNGES.every - LUNGES.sooner * this.n;
    this.next = game.time + LEAPS.up / LEAPS.fall + Math.max(LUNGES.least, late);
    if (held && held === this.holder && !planet) this.missed(held, x, y);
    if (planet && this.bait === 'held' && this.has === who) {
      this.fed = bone?.told.comes ?? 0;
      this.loses();
    }
    if (Math.hypot(me.x - x, me.y - y) < 420) fx.jolt(x, y, 4);
  }

  /** One goes down in one bite. All that was on it is for whoever it has the catfish from. */
  private eats(v: Vehicle, who: number): void {
    const { game, bout } = this;
    const held = who === this.has;
    const from = game.vehicles[held ? this.gave : this.has] ?? null;
    const by = from && bout.foes(from, v) ? from : null;
    if (held && !bout.bone) this.loses();
    [v.vx, v.vy] = [v.vx * 0.2, v.vy * 0.2];
    game.noise('gulp', v.x, v.y);
    game.wreck(v, by, 'SWALLOWED');
    if (v === game.me || by === game.me) game.felt = 1;
  }

  /** Whoever it was after got away: it spits gold after them. */
  private missed(v: Vehicle, x: number, y: number): void {
    const { game, bout } = this;
    if (Math.hypot(v.x - x, v.y - y) > 420) return;
    const { dodged } = this.gold;
    for (let i = 0; i < dodged; i++) {
      const a = game.roll() * Math.PI * 2;
      const out = 40 + game.roll() * 150;
      bout.scrap.throws(
        [x, y, 20 + game.roll() * 50],
        [v.vx * 0.5 + Math.cos(a) * out, v.vy * 0.5 + Math.sin(a) * out, 160 + game.roll() * 260],
        i % 3 ? M.gold : M.goldLight,
        undefined,
        bout.scrap.shies(),
        -1,
        this.has,
      );
    }
    if (v !== game.me) return;
    game.news.push({ text: `DODGED! +${dodged}`, big: true, tone: 'good' });
    game.noise('jackpot', v.x, v.y, 0.6);
  }

  /** Through the air, and under again. */
  private leaps(dt: number): void {
    const { game, lunge } = this;
    const { planet, who } = lunge!;
    this.vz -= LEAPS.fall * dt;
    this.x += Math.cos(this.a) * this.speed * dt;
    this.y += Math.sin(this.a) * this.speed * dt;
    this.z += this.vz * dt;
    if (planet && !this.bitten && this.t > BITES.after) {
      this.bitten = true;
      const [c, s] = [Math.cos(this.a), Math.sin(this.a)];
      const n = smashes(game, planet, who, c * 160, s * 160, BITES);
      if (n) game.noise('gulp', planet.x, planet.y);
    }
    const steep = Math.atan2(this.vz, this.speed);
    const nose = this.z + Math.sin(steep) * LEAPS.mouth;
    if (!this.down && this.vz < 0 && nose < 0) {
      this.down = true;
      const on = Math.cos(steep) * LEAPS.mouth;
      const [px, py] = [this.x + Math.cos(this.a) * on, this.y + Math.sin(this.a) * on];
      this.bursts(px, py, HOLE.r * 0.9, Math.cos(this.a) * 200, Math.sin(this.a) * 200, 0.8);
    }
    if (this.down && this.z < -HUNTS.deep) this.now(this.bait === 'gone' ? 'away' : 'hunts');
  }

  /** The ice bursts there: what stands on it goes to pieces, and there is a hole. */
  private bursts(x: number, y: number, r: number, vx: number, vy: number, much: number): void {
    const { game, bout } = this;
    const { world, fx } = game;
    breaks(fx, x, y, r, vx, vy, much);
    if (bout.arena.inside(x, y) > 0) {
      const under = {
        x,
        y,
        r,
        is: (px: number, py: number, half: number) => sq(px - x) + sq(py - y) < sq(r + half),
      };
      crushes(game, this.has, under, CUTS, [vx, vy]);
      if (!world.wet(x, y)) {
        game.digs(x, y, 0, r, HOLE.pressed);
        bout.scrap.wake(x, y, r + 8);
      }
      bout.scrap.blast(x, y, 0, r * 0.7, this.holder);
    }
    world.gust(x, y, 22 * much, game.time);
    world.scare(x, y, 190);
    fx.jolt(x, y, 6 * much);
    game.noise('splash', x, y, much);
    game.noise('ice', x, y, much);
    game.noise('land', x, y, 0.6 * much);
  }

  /** Whoever is in the way of it as it goes by is shoved aside. */
  private shoves(): void {
    const { game, trail } = this;
    if (this.z < -HUNTS.deep - 30 && this.does !== 'leaps') return;
    for (const far of [20, 90, 180]) {
      const [x, y, z] = trail.back(far);
      // only its sail is out of the ice while it swims
      if (z < (far === 20 ? -HUNTS.deep - 10 : -20)) continue;
      const wide = z < -20 ? TOSSES.body * 0.4 : TOSSES.body;
      for (const v of game.vehicles) {
        if (!v.alive || v.away || v.safe > 0 || v.up > z + 70) continue;
        const [dx, dy] = [v.x - x || 0.01, v.y - y];
        const off = Math.hypot(dx, dy);
        const room = wide + v.spec.hull.wide;
        if (off > room) continue;
        const [c, s] = [dx / off, dy / off];
        v.x += c * (room - off) * 0.4;
        v.y += s * (room - off) * 0.4;
        const more = TOSSES.out * 0.7 - (v.vx * c + v.vy * s);
        if (more <= 0) continue;
        v.vx += c * more;
        v.vy += s * more;
      }
    }
  }

  draw(r: Renderer): void {
    this.look.draw(r);
  }

  *print(): Generator<number> {
    yield this.x + this.y + this.z + this.t + DOES.indexOf(this.does);
    yield this.bx + this.by + this.has + this.gave + HAS.indexOf(this.bait);
    yield this.n + this.next + this.drips;
  }
}
