import type { Area } from '../engine/area';
import { RINGS } from '../engine/domes';
import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Camera, Renderer } from '../engine/renderer';
import { bang, feast, touches } from '../fx/arena';
import { Showing } from '../fx/screens';
import { around, seat, type Arena, type Home, type Rules } from '../world/pitch';
import type { Air } from '../world/air';
import { turn, type Stand } from '../world/course';
import { airOf } from '../world/worlds';
import type { Solid } from '../world/solid';
import { eyeOf } from './chase';
import { Dawdler } from './dawdles';
import { domeOver, TEAMS } from './domes';
import { Evens } from './evens';
import { Fetcher } from './fetcher';
import { Finish } from './finish';
import type { Game } from './game';
import { Leashes, LINES } from './leash';
import { FULL, Load } from './load';
import { Lure } from './lures';
import type { Mind } from './minds';
import { Bone } from './bone';
import { Cans } from './cans';
import { Pads } from './pads';
import { finds } from './arms';
import { LIGHTS, type Planet } from './planet';
import { Present } from './present';
import { EDGE, PLANETS, Scrap } from './scrap';
import { Dodges } from './dodges';
import { Drops } from './drops';
import { Below } from './below';
import { Chains } from './chains';
import { Debts, DEBTS } from './debts';
import { Smash } from './smash';
import { Stage } from './stage';
import { Stakes } from './stakes';
import { Sums } from './sums';
import { Thieves } from './thieves';
import { Roads } from './roads';
import { Tears } from './tears';
import { Throws } from './throws';
import { Twists } from './twists';
import { Tricks } from '../tricks/tricks';
import type { Prey, Tuned, Vehicle } from './vehicle';
import { allOf } from './pair';
import { Jobs } from './jobs';
import { Wings } from './wings';
import { wonderIn, type Wonder } from './wonder';

/** Seconds a round goes on for. */
export const LASTS: Readonly<Record<Rules, number>> = { teams: 120, solo: 105 };
/** The last so many seconds are what a round is about: whatever is brought home then counts double. Where
 * there are no homes nothing does: that had whoever drove lose more often, and the lead change no more. */
const FINALE = { left: 20, times: 2 } as const;
/** And where there are none it is told that it is as good as over so many seconds before that. */
const LATE = 30;
/** So many brought home at one go are a feast there, and how many it takes for the greatest. */
const FEAST = { least: 120, most: 1100 } as const;
/** Where each of a side stands in its dome before it begins, whoever drives first: in a wedge, that
 * one at its point, and how far apart and behind one another. */
const SEATS = [0, -1, 1, 2] as const;
const WEDGE = { on: 98, back: 36, aside: 47 } as const;
/** Where those who play together stand while they pick, one's own first: so far to the right of that
 * one in the picture, and so far behind it, so that all of them are seen. */
export const BESIDE = [
  [0, 0],
  [-74, 48],
  [80, 92],
  [-34, 112],
  [34, 150],
  [-116, 108],
  [128, 142],
  [-20, 180],
] as const;
export { TEAMS };
/** How long a dome flares up when something is brought home. */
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
 * on it is told; and for how long whoever did it is pointed out to those it was done to. Where rounds are
 * easy to follow (`Game.calms`) neither is: that one is far off as a rule, and the count at the top says
 * how much is gone (ui/score.ts). */
const RAIDS = {
  ...{ every: 0.09, keeps: 0.82, over: 0.7, least: 60 },
  ...{ hunted: 12, told: 12 },
} as const;
/** Where rounds are easy to follow, whoever got away with cubes is pointed out only if it was so many, and
 * only as long as they are no further off than this. Before that there was an arrow over somebody who had
 * robbed one for more than half of a round, most of them for less than a tree has or from the other end of
 * the pitch, and nobody ever had any of it back. */
const CHASES = { least: 120, far: 900 } as const;
/** How much more of a planet one has at one go while there is no dome about it. */
const BARE = 1.6;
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
/** Each for themselves there is no home to bring anything to. All one has is what one has on, and that
 * has to last for more than a moment, or only the end of a round would count: of what comes off in
 * teams so much does there, and less and less the longer one has it on (`Load.sets`). */
const KEEPS = 0.42;
/** How much more of it than in a race a blast does: one is to be blown up here now and then, and is
 * back at once. */
const SORE = 1.9;
/** Whoever comes hard has something off somebody, and nobody else: from how fast a ram on cubes fly,
 * what part of them that is then, and by how much faster it is all of them, and `most` at the most;
 * how much of its way one must have its nose in the other, or it only rubs along them, and by how much
 * more it is right in them; what part of that speed must be its own; how much of the speed counts at
 * which the other one goes ahead of it, if it comes up at least `bumps` faster than that; for how many
 * seconds after one is left alone; and for how many time all but stops for whoever drives, at the least and by how much more
 * if a great part of a pile goes. */
const RAMS = {
  from: 240,
  least: 0.2,
  all: 750,
  most: 0.7,
  nose: 0.45,
  square: 0.35,
  own: 0.35,
  flees: 0.6,
  bumps: 110,
  spares: 0.6,
  stalls: 0.05,
  more: 0.12,
} as const;
/** Where one is struck counts for as much: into the side of somebody or from behind it is worth the
 * most. Nose to nose only the slower one loses anything, unless they are about as fast as one another
 * (by that part). */
const AIMED = { back: 1.6, side: 1.35, front: 0.8, even: 0.06 } as const;
/** Whoever drives has a thumb for it against those that nobody does: nose to nose they may be slower by
 * such a part of the speed. */
const EASES = 0.2;
/** Nose to nose both are thrown back, but nobody who drives faster than that. */
const BACK = 110;
/** And where nobody has a home, and all one has can be struck at any time, only so much of that. */
const ROAMS = 0.6;
/** What part of its own way whoever strikes goes on with, and the other one is sent off with at the
 * least; a little less of that if somebody drives it. */
const SENDS = { on: 0.55, off: 0.85, kind: 0.6 } as const;
/** Whoever was struck has a moment to get away, or one who is down is robbed again and again. What has
 * begun goes on for so long yet, as a laser burns on and one rocket comes after another; then nothing
 * is done to them for so long. It takes such a part of what they carry, all in all, to count, or
 * `alone` where less comes off as nobody has a home. */
const MERCY = { goes: 0.8, lasts: 2.2, part: 0.12, alone: 0.05, room: 40 } as const;
/** What part of what one loses goes to whoever did that: to one who ran them down, or let something
 * go at them, or blew them up. The rest is for whoever comes first. */
const SPOILS = { ram: 0.85, blast: 0.65, wreck: 0.8 } as const;
/** How many cubes there are in a whole vehicle. */
const MADE_OF = 70;
/** Seconds between two clicks of cubes that come to a vehicle: more of them are one noise. They get
 * higher as it goes on, up to so many at one go. */
const CLICKS = 0.05;
const STREAK = 320;
/** So many at one go off somebody, or out of what the others have at home, are worth a fanfare. */
const JACKPOT = 100;
/** Whoever is back after they were blown up is told how much they still have, from so much on. */
const TELLS = 60;
/** How far to the side whoever has something to let go looks for somebody to let it go at; and how
 * much rather it is one who carries a lot, a part of 1 for so many cubes, up to `most`. */
const LOOKS = { side: 0.8, loot: 2600, most: 0.2 } as const;
/** For so many seconds time all but stands still once the time is up. */
const ENDS = 0.85;
/** What stands in an arena and nobody is after. */
const RIM =
  /^(wall|tyres|kerb|stand|corner-stand|board|fan|flag|tower|street|bench|hydrant|bush|hedge|crag|hut)/;

/** What something that strikes a vehicle does to what that carries: what part of it comes off, and how
 * many cubes more; how hard they fly; and what part of them is for whoever let it go. */
export interface Hit {
  readonly part: number;
  readonly least: number;
  readonly hard: number;
  readonly spoils: number;
}

/** Which of two sides the one is on that has this place in a list of so many, the last of whom people
 * drive. */
export function sideOf(i: number, all: number, people: number): number {
  const [first, each] = [all - people, all / 2];
  // those who play together are on one side, or on both if they are too many
  if (i >= first) return Math.floor((i - first) / each) % 2;
  // the others stand in the list by how heavy they are: some of each go to both
  const mates = Math.max(0, each - people);
  const by = (k: number): number => Math.floor((k * mates) / first + 0.5);
  return by(i + 1) > by(i) ? 0 : 1;
}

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
  private tuned: { -readonly [K in keyof Tuned]: Tuned[K] };
  readonly scrap: Scrap;
  readonly pads: Pads;
  readonly cans: Cans;
  readonly tears: Tears;
  readonly dodges: Dodges;
  readonly drops: Drops;
  readonly smash: Smash;
  readonly thieves: Thieves;
  /** What one lets go of all at once, and gets back. */
  readonly throws: Throws;
  /** What one drives on up there. */
  readonly roads: Roads;
  /** Who smashes one thing after another, and who owes whom. */
  readonly chains: Chains;
  readonly debts: Debts;
  readonly evens: Evens;
  /** What may begin before the eyes of whoever drives. */
  readonly stage: Stage;
  /** What there is to be won and lost all the while. */
  readonly stakes: Stakes;
  /** The one thing everybody is after, unless it is left out (`?bone=none`). */
  readonly bone: Bone | null;
  /** What whoever drives and a mate have between them, and who keeps by whom for it (`?leash=none`: neither). */
  readonly leashes: Leashes | null;
  readonly wings: Wings;
  /** What each of those who are against people is there for (jobs.ts). */
  readonly jobs: Jobs;
  /** What brings whoever is new here something new, if this round does (unpacks.ts). */
  readonly present: Present | null;
  /** What is to be seen before the very first round of somebody. */
  readonly lure: Lure | null;
  /** How it comes to its end. */
  readonly finish: Finish;
  /** What happens in this round and did not in the last one. */
  readonly twists: Twists;
  /** What each make can do that no other can. */
  readonly tricks: Tricks;
  private readonly below: Below;
  private readonly showing: Showing;
  /** The one great thing that stands in the middle, where there is one. */
  readonly wonder: Wonder | null;
  /** That and whatever goes through the arena beside it: for whoever asks what there is. */
  readonly great: Wonder | null;
  /** Until when each is left alone after a ram. */
  private readonly spared = new WeakMap<Vehicle, number>();
  /** What part of what they had each has lost to somebody just now, when it last was, and when there
   * is an end to it. */
  private readonly struck = new WeakMap<Vehicle, { part: number; last: number; ends: number }>();
  /** What each has had just now out of what the others have brought home, and when it last did. */
  private readonly loots: ({ readonly n: number; readonly at: number } | undefined)[] = [];
  /** When whoever plays here was last told, by the alarm, that somebody is in their planet. */
  private wailed = -Infinity;
  private hunted: { readonly v: Vehicle; readonly till: number } | null = null;
  /** How much each of the others has had out of the planet at home since that was last told, and when
   * it was. */
  private readonly told: { n: number; at: number }[] = [];
  /** Where something went through each of the domes and when, and when each last got something: to be
   * looked at. */
  private readonly knocks: { x: number; y: number; z: number; at: number }[][];
  private readonly flared: number[];
  /** How many each has brought home at the go that is on. */
  private readonly hauls: number[];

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
    // a round before this one may have left it otherwise
    game.world.air = airOf(game.world.name);
    this.tuned = { ...TUNED, air: game.world.air };
    this.scrap = new Scrap(game, arena, rules === 'teams' ? arena.homes : []);
    this.pads = new Pads(game.r, game, arena.pads);
    this.cans = new Cans(game.r, game, this, arena.rows);
    this.tears = new Tears(game, this);
    this.dodges = new Dodges(game, this);
    this.drops = new Drops(game.r, game, this);
    this.smash = new Smash(game, this);
    this.thieves = new Thieves();
    this.throws = new Throws(game, this);
    this.roads = new Roads(game, this);
    this.chains = new Chains(game, this);
    this.debts = new Debts(game);
    this.evens = new Evens(game, this);
    this.stage = new Stage(game, this);
    this.stakes = new Stakes(game, this, all);
    this.finish = new Finish(game, this);
    this.wonder = wonderIn(game, this);
    this.great = allOf(game, this, this.wonder);
    this.twists = new Twists(game, this);
    this.tricks = new Tricks(game, this);
    this.below = new Below(game.r, game, this);
    this.sums = new Sums(game);
    this.left = lasts;
    this.brief = lasts / LASTS[rules];
    this.bone = game.boned ? new Bone(game, this) : null;
    this.wings = new Wings(game, this);
    this.jobs = new Jobs(game, this);
    this.leashes = game.leashed && rules === 'teams' ? new Leashes(game, this) : null;
    const { wraps, first } = game.box;
    this.present = wraps ? new Present(game, this, wraps, this.starts(all - 1)) : null;
    this.lure = first ? new Lure(game, this) : null;
    this.knocks = arena.homes.map(() => []);
    this.flared = arena.homes.map(() => -9);
    [this.brings, this.gets, this.steals, this.hauls] = [0, 1, 2, 3].map(() =>
      Array.from({ length: all }, () => 0),
    ) as [number[], number[], number[], number[]];
    this.showing = new Showing(game, this, game.r.screens);
  }

  get teams(): boolean {
    return this.rules === 'teams';
  }

  /** Whether it is as good as over: that is told, and the clock says so. */
  get late(): boolean {
    return this.left <= (this.teams ? FINALE.left : LATE);
  }

  /** How many each one counts for that is brought home now: in somebody's very first round one is one until
   * it is over, or who was far ahead of them loses it in the last seconds and never knows why. */
  get times(): number {
    return this.teams && this.late && !this.game.box.first ? FINALE.times : 1;
  }

  /** What each side has brought home. */
  get planets(): readonly Planet[] {
    return this.scrap.planets;
  }

  // ---- who is there

  /** Which side the one is on that has this place in the list. */
  side(i: number): number {
    return this.teams ? sideOf(i, this.all, this.people) : i;
  }

  /** A vehicle joins, or is back: it has a side, and room for cubes. */
  joins(v: Vehicle, i: number): void {
    v.team = this.side(i);
    v.load = new Load(v);
    this.chains.joins(i);
    this.tricks.joins(i);
    v.tuned = this.tuned;
    v.rockets = 0;
    v.rig.bare();
    const { parts } = v.rig;
    const all = parts.reduce((n, p) => n + (p.off ? 0 : p.model.count), 0);
    for (const p of parts) [p.per, p.whose] = [all / MADE_OF, i];
  }

  /** One that was blown up is back, in place of the one before: with what held on that. */
  returns(v: Vehicle, was: Vehicle): void {
    const { game } = this;
    if (!was.load?.n) return;
    v.load!.follows(v, was.load);
    if (was === game.me && v.load!.n > TELLS)
      game.news.push({ text: `${v.load!.n} BLOCKS HELD ON`, tone: 'good' });
  }

  mind(i: number): Mind {
    const { game } = this;
    const mind = new Fetcher(game, this, i);
    const first = game.vehicles.findIndex((v) => this.foes(v, game.people[0]!));
    return game.box.first && i === first ? new Dawdler(game, this, mind) : mind;
  }

  /** Whether something is only there to look at, or stands behind the edge, where nobody gets. */
  rim({ model, x, y }: Solid): boolean {
    return RIM.test(model.name) || this.arena.inside(x, y) < 0;
  }

  home(v: Vehicle): Home | null {
    return this.teams ? this.arena.homes[v.team]! : null;
  }

  /** From now on it is like that off the ground. */
  airs(air: Air): void {
    this.game.world.air = air;
    this.tuned = { ...this.tuned, air };
    for (const v of this.game.vehicles) v.tuned = this.tuned;
  }

  /** Whether one is safe there: in the dome of its side, unless those are down. */
  housed(v: Vehicle, x: number, y: number, by = 6): boolean {
    return !this.twists.is('raid') && this.domed(v, x, y, by);
  }

  /** Whether a place is where the dome of a vehicle's side is. */
  domed(v: Vehicle, x: number, y: number, by = 6): boolean {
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
    return around(seat(i, all));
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

  /** The one thing everybody is to see and go for, how high up it reaches: the golden bone, where all
   * that great thing in the middle was made of comes down, or what somebody makes off with; `told`:
   * one sees that in the picture as it is, so an arrow is only there while it is out of it. */
  get gold(): {
    readonly x: number;
    readonly y: number;
    readonly top: number;
    readonly told?: boolean;
  } | null {
    const { hoard, rain = null } = this.great ?? {};
    const falls = rain ?? this.twists.rain;
    const { bone } = this;
    if (bone?.calls) return { x: bone.x, y: bone.y, top: bone.top, told: Boolean(bone.holder) };
    if (this.drops.prize) return this.drops.prize;
    if (falls) return { ...falls, top: 40 };
    return hoard ? { x: hoard.x, y: hoard.y, top: hoard.z, told: true } : null;
  }

  /** One more cube is on a vehicle, that somebody lost, or nobody (-1), or that was in a planet: a
   * click, the higher the more it has. */
  got(v: Vehicle, who: number, from: number): void {
    const { game } = this;
    this.gets[who]!++;
    const stolen = from >= 0 && from !== who;
    if (stolen) this.steals[who]!++;
    if (stolen || from === PLANETS) this.stakes.has(who);
    if (v !== game.me) return;
    const raided = from === PLANETS;
    const back = stolen && this.debts.paid(who, from);
    this.sums.add('got', 1, back ? 'back' : stolen ? 'stolen' : raided ? 'raided' : null);
    game.did(v, 'got');
    if (stolen || raided) game.did(v, 'stolen');
    // (what a mate sends comes all the while: one sees that, and hears what one gets oneself)
    if (from === LINES || game.time < this.clicked + CLICKS) return;
    this.clicked = game.time;
    // the longer it goes on, the higher
    const high = Math.min(1, this.sums.now('got') / STREAK);
    game.noise(stolen ? 'snatch' : 'stick', v.x, v.y, 0.7, high);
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
      const heavy = 1 - (1 - HEAVY) * Math.min(1, load.on / FULL);
      v.help = heavy * this.evens.pace(v) * this.tricks.pace(v) * (this.bone?.pace(v) ?? 1);
      if (this.leashes) v.help *= this.wings.pace(v);
      if (!this.teams) load.sets(dt);
      if (v.leapt) this.leaps(v);
      if (v.lands) this.lands(v);
      if (v.dives) this.smash.dives(v);
      if (v.strain) this.mends(v);
      this.spares(v);
      if ((tick + i) % 4 === 0) {
        scrap.pull(v, i);
        this.pads.meets(v);
        this.cans.meets(v, i);
        this.tears.step(v, i, dt * 4);
        this.dodges.step(v, i);
      }
      if ((tick + i) % 2 === 0) {
        const n = scrap.plough(v);
        if (n) this.wades(v, n);
        this.unloads(v, i, dt * 2);
        this.raids(v, i);
      }
    }
    if (game.waiting) this.lure?.step(dt);
    if (game.waiting || !game.race.running) return;
    this.tricks.step(dt);
    this.great?.step(dt);
    if (tick % 2) this.throws.step(dt * 2);
    if (tick % 2) this.bone?.step(dt * 2);
    if (tick % 2) this.wings.step(dt * 2);
    if (tick % 2) this.leashes?.step(dt * 2);
    this.present?.step(dt);
    if (this.over) {
      this.after += dt;
      return;
    }
    const was = this.left;
    this.left = Math.max(0, was - dt);
    for (const p of this.planets) p.times = this.times;
    this.evens.step();
    this.stage.step(dt);
    this.stakes.step(dt);
    this.finish.step(dt);
    this.tuned.fills = TUNED.fills * this.finish.tank;
    this.twists.step(dt, was);
    this.drops.step(dt, was);
    this.tells(was);
    if (this.left <= 0 && !this.finish.holds()) this.ends();
  }

  /** What there is to say about it. */
  private tells(was: number): void {
    const { game, left } = this;
    const at = (t: number): boolean => was > t && left <= t;
    if (at(60)) game.news.push({ text: 'ONE MINUTE', big: true, extra: true });
    if (at(FINALE.left) && this.times > 1) {
      game.news.push({ text: 'HOME COUNTS DOUBLE!', big: true, tone: 'good' });
      game.noise('prize', game.me.x, game.me.y);
    }
    if (!this.teams && at(LATE)) game.news.push({ text: '30 SECONDS', big: true });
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
        const n = v.load.n * this.times;
        has[v.team]! += n;
        this.brings[i]! += n;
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
    // who has won is told by what each of them has, stacked up under them (game/stacks.ts)
    const { poses, sees, whole } = this.arena;
    if (sees) game.world.land.expects(poses.x, poses.y, whole);
    game.news.push({ text: 'TIME!', big: true });
    game.noise('time', game.me.x, game.me.y);
    game.behold(ENDS);
  }

  /** One goes up into the air. */
  private leaps(v: Vehicle): void {
    v.leapt = false;
    const { game } = this;
    const flips = v.flips > 0;
    if (flips) this.throws.lets(v);
    game.noise(flips ? 'dive' : 'jump', v.x, v.y, (v === game.me ? 0.9 : 0.4) * (flips ? 0.6 : 1));
    if (!game.fx.seen(v.x, v.y)) return;
    const m = game.world.land.top(v.x, v.y);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const r = v.spec.hull.wide;
      game.fx.dust(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r, v.z, v.z < 8 ? m : M.puff, 7);
    }
  }

  /** One is down again after a jump, well or badly: dust to both sides, or gold for one who rolls on. */
  private lands(v: Vehicle): void {
    const well = v.lands > 0;
    v.lands = 0;
    const { game } = this;
    if (well && v === game.me) game.noise('boost', v.x, v.y, 0.5);
    if (!game.fx.seen(v.x, v.y)) return;
    touches(game.fx, v.x, v.y, v.z, v.a, v.spec.hull, v.vx, v.vy, well);
  }

  /** Through a heap: it takes some speed. */
  private wades(v: Vehicle, n: number): void {
    const keep = Math.max(0.6, 1 - (n * PLOUGHS) / v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
    this.game.noise('stick', v.x, v.y, 0.6);
    if (v === this.game.me && n > 6) this.game.fx.jolt(v.x, v.y, Math.min(3, n * 0.06));
  }

  /** Somebody has struck one, for such a part of what that has. */
  private strikes(v: Vehicle, part: number): void {
    const { time } = this.game;
    this.thieves.meets(v, time);
    const was = this.struck.get(v);
    const s = was && time < was.last + MERCY.goes ? was : { part: 0, last: 0, ends: 0 };
    s.part += part;
    s.last = time;
    if (!s.ends && s.part > (this.teams ? MERCY.part : MERCY.alone)) s.ends = time + MERCY.goes;
    this.struck.set(v, s);
  }

  /** When somebody was struck last, in the game's own time, or long ago. */
  hurt(v: Vehicle): number {
    return this.struck.get(v)?.last ?? -99;
  }

  /** And in a moment that one is left alone. */
  private spares(v: Vehicle): void {
    const { ends = 0 } = this.struck.get(v) ?? {};
    if (!ends || this.game.time < ends) return;
    this.struck.delete(v);
    v.safe = Math.max(v.safe, MERCY.lasts);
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
    if (!load?.n || !this.domed(v, v.x, v.y)) {
      this.feasts(v, who);
      return;
    }
    // what is still out there has to come back first
    if (load.out) return;
    this.jobs.keeps(who);
    // a tune for one who drives here, and the more of it the more that is
    if (v === game.me && !this.hauls[who]) game.noise('home', v.x, v.y, 1, load.n * this.times);
    const rate = UNLOADS.rate + UNLOADS.part * load.n;
    const n = Math.min(load.n, Math.max(1, Math.round(rate * dt * (0.5 + game.roll()))));
    this.stores(v, who, n, load.n);
  }

  /** So many of what one has are home, the last of them first, out of so many at one go: from where they
   * are, and as fast along as whoever had them, unless they came by themselves. */
  stores(v: Vehicle, who: number, n: number, of: number, vx = v.vx, vy = v.vy): void {
    const { game } = this;
    const load = v.load!;
    this.stakes.brings(who, of);
    const planet = this.planets[v.team]!;
    for (let k = 0; k < n; k++) {
      const at = load.place(v, load.n - 1);
      const { m, own } = load.loses(load.n - 1);
      planet.takes(...at, m, own, vx, vy);
    }
    this.flared[v.team] = game.time;
    const counts = n * this.times;
    this.brings[who]! += counts;
    this.hauls[who]! += counts;
    if (v !== game.me) return;
    this.sums.add('home', counts);
    game.noise('stack', v.x, v.y, 0.4, 0.01);
  }

  /** All that one had is home: the more that was, the more of a feast it is there. */
  private feasts(v: Vehicle, who: number): void {
    const { game, hauls } = this;
    const more = this.stakes.hauled(who);
    if (more) this.adds(v, who, more);
    const n = hauls[who]!;
    hauls[who] = 0;
    if (n < FEAST.least) return;
    const { k, x, y, high, r } = this.planets[v.team]!;
    const big = Math.min(1, n / FEAST.most);
    this.planets[k]!.feast(big);
    game.world.gust(x, y, 8 + 14 * big, game.time);
    feast(game.fx, x, y, high, r, LIGHTS[k]!, big);
    if (v === game.me) game.fx.jolt(v.x, v.y, 1.5 + 2.5 * big);
  }

  /** So many more are home for how many it was at one go: in gold. */
  private adds(v: Vehicle, who: number, n: number): void {
    const { game } = this;
    const planet = this.planets[v.team]!;
    for (let k = 0; k < n; k++)
      planet.takes(v.x, v.y, v.z + 40, k % 3 ? M.gold : M.goldLight, k & 255);
    this.brings[who]! += n;
    this.hauls[who]! += n;
    if (v !== game.me) return;
    this.sums.add('home', n);
    game.news.push({ text: `BIG HAUL! +${n}`, big: true, tone: 'good' });
  }

  /** What all that one has on would count for if it were home now. */
  carries(v: Vehicle): number {
    return (v.load?.n ?? 0) * this.times + (this.bone?.worth(v) ?? 0);
  }

  /** One had something great roll home, so many cubes of it. */
  rolled(who: number, n: number): void {
    const { game } = this;
    const v = game.vehicles[who]!;
    n *= this.times;
    this.brings[who]! += n;
    this.flared[v.team] = game.time;
    if (v === game.me) this.sums.add('home', n);
  }

  /** One has brought home what everybody is after, and that is worth so many: nobody has a greater feast. */
  crowns(v: Vehicle, n: number): void {
    const { game } = this;
    this.rolled(game.who(v), n);
    const { k, x, y, high, r } = this.planets[v.team]!;
    feast(game.fx, x, y, high, r, LIGHTS[k]!, 1);
    if (v !== game.me) {
      game.noise('jackpot', x, y);
      return;
    }
    game.noise('home', v.x, v.y, 1, n);
    game.fx.jolt(v.x, v.y, 4);
  }

  /** One goes for what the others have brought home: it costs some speed, and is felt. */
  private raids(v: Vehicle, who: number): void {
    const { game, loots } = this;
    const { me, time } = game;
    const loot = loots[who];
    if (!this.teams || (loot && time < loot.at + RAIDS.every)) return;
    const deep = v.taken?.deep ?? 1;
    if (!deep) return;
    const bare = this.twists.is('raid') ? BARE : 1;
    const n = this.scrap.raids(v, who, bare * this.tricks.digs(v), deep);
    if (!n) return;
    loots[who] = { n: (loot?.n ?? 0) + n, at: time };
    this.jobs.took(who, n);
    const keep = Math.max(RAIDS.keeps, 1 - (n * PLOUGHS * 0.5) / v.spec.mass);
    v.vx *= keep;
    v.vy *= keep;
    const { x, y, z } = v;
    game.noise('crash', x, y, Math.min(1, 0.4 + n / 200));
    game.noise('spill', x, y, Math.min(0.8, n / 200));
    game.fx.jolt(x, y, Math.min(7, 1 + n * 0.04));
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 34, 0.8);
    if (v === me) game.felt = 1;
    // once in a while is enough to be told, and whoever is at home sees it
    if (loot || v.team === me.team || time < this.wailed + RAIDS.told) return;
    if (this.housed(me, me.x, me.y)) return;
    this.wailed = time;
    game.noise('alarm', me.x, me.y, 0.7);
  }

  /** One is done with that, and has had so many cubes out of it. */
  private raided(who: number, n: number): void {
    const { game } = this;
    const v = game.vehicles[who]!;
    if (n < RAIDS.least) return;
    // how many one has oneself is counted beside one's vehicle
    if (v === game.me) game.noise('jackpot', v.x, v.y);
    else if (v.team !== game.me.team) {
      this.hunted = { v, till: game.time + RAIDS.hunted };
      const told = (this.told[who] ??= { n: 0, at: -RAIDS.told });
      told.n += n;
      if (game.time < told.at + RAIDS.told) return;
      game.news.push({
        text: `${game.called(v)} TOOK ${told.n} FROM YOUR PLANET`,
        tone: 'bad',
        who: v,
        extra: true,
      });
      this.told[who] = { n: 0, at: game.time };
    }
  }

  /** Whoever has what the one here had until just now, or their side at home, for as long as it can best be had back. */
  get robber(): Vehicle | null {
    const { debts, jobs } = this;
    const { me, calms } = this.game;
    const near = (by: Vehicle | null): Vehicle | null => {
      if (!by || this.housed(by, by.x, by.y)) return null;
      return calms && Math.hypot(by.x - me.x, by.y - me.y) > CHASES.far ? null : by;
    };
    return (
      near(debts.robber(me, calms ? CHASES.least : DEBTS.least)) ?? near(jobs.thief(CHASES.least))
    );
  }

  /** Whoever has just had a piece of the planet at home, for as long as it can still be had back. */
  get thief(): Vehicle | null {
    const { v, till } = this.hunted ?? {};
    const { calms, time } = this.game;
    if (calms || !v?.alive || time > till! || v.load!.n < RAIDS.least) return null;
    return this.housed(v, v.x, v.y) ? null : v;
  }

  // ---- what is done to those who carry

  /** What one weighs to all that stands in its way. */
  weighs(v: Vehicle): number {
    return v.spec.mass * this.tricks.weighs(v);
  }

  /** How much of the harm it could do something does to a vehicle: its pile takes the rest. */
  covers(v: Vehicle): number {
    return 1 - (1 - COVER.least) * Math.min(1, (v.load?.on ?? 0) / COVER.by);
  }

  /** The same for a blow by somebody: nobody hurts themselves, nor those of their own side. */
  bears(v: Vehicle, by: Vehicle | null): number {
    if (!by) return this.covers(v);
    if (!this.foes(v, by) || this.tricks.shields(v)) return 0;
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
    if (!load || ((safe || this.tricks.shields(v)) && v.alive)) return;
    // whoever is caught on the way home from a raid gives back all of that
    const back = this.jobs.caught(v, by);
    if (back > n) [n, part] = [back, 1];
    if (v.alive) load.heap.struck(v, x, y, Math.min(1, 0.45 + n / 90));
    const [who, to] = [game.who(v), safe ? -1 : game.who(by)];
    const roll = (): number => game.roll();
    const from = load.out ?? v;
    let theirs = 0;
    if (by && v.alive) {
      // (one who is robbed less for being behind has had as much of it as anybody)
      this.strikes(v, n / Math.max(load.n, MERCY.room) / Math.min(1, this.evens.robs(v, by)));
      this.stakes.struck(v, by, n, load.n);
      game.pups.glares(by, v);
      this.bone?.struck(v, by, n / Math.max(load.n, MERCY.room), part >= 1);
    }
    if (v === game.me && !safe) this.sums.add('lost', Math.min(n, load.n));
    const { tall } = game.world.air;
    // (there may be a thousand of them: nothing is made here for each)
    for (let k = Math.min(n, load.n); k > 0; k--) {
      const i = load.loosest(v, x, y, z, roll);
      const at = load.place(v, i);
      const { m, own } = load.loses(i);
      const [dx, dy] = [at[0] - from.x, at[1] - from.y];
      const l = Math.hypot(dx, dy) || 1;
      const out = hard * (0.4 + roll() * 0.8);
      const mine = to >= 0 && roll() < part;
      if (mine) theirs++;
      const vx = v.vx * 0.55 + (dx / l) * out + (roll() - 0.5) * 60;
      const vy = v.vy * 0.55 + (dy / l) * out + (roll() - 0.5) * 60;
      const vz = (70 + roll() * (60 + hard * 0.6)) * tall;
      const shy = mine ? scrap.shies() : safe ? 0.15 : 0.5;
      scrap.add(at[0], at[1], at[2], vx, vy, vz, m, own, shy, who, mine ? to : -1);
    }
    if (by && !safe) this.debts.owes(v, by, theirs);
    if (by) this.stakes.robs(v, by, theirs);
    if (by && v === game.me) this.sums.takes(by, theirs);
  }

  /** Something that somebody let go strikes a vehicle: a good part of what that carries comes off,
   * `k` times as much as is usual. */
  hits(
    v: Vehicle,
    by: Vehicle,
    { part, least, hard, spoils }: Hit,
    x: number,
    y: number,
    z: number,
    k = 1,
  ): void {
    const n = ((v.load?.n ?? 0) * part + least) * k * this.mild(v, by);
    this.sheds(v, Math.floor(n + this.game.roll()), x, y, z, hard, by, spoils);
  }

  /** How much of what it could cost one something that another does costs them: less for who drives
   * and is behind, and if it was a rival; and less for everybody where nobody has a home. */
  mild(v: Vehicle, by: Vehicle): number {
    const kind = v.driven && !by.driven ? KIND : 1;
    return kind * (this.teams ? 1 : KEEPS * v.load!.loose) * this.evens.robs(v, by);
  }

  /** A blast near it takes a good part of it. */
  blown(v: Vehicle, x: number, y: number, z: number, r: number, by: Vehicle | null = null): void {
    const { load } = v;
    const out = load?.out;
    const far = Math.min(
      Math.hypot(v.x - x, v.y - y, v.z + 12 - z) - (load?.reach ?? 0),
      out ? Math.hypot(out.x - x, out.y - y, out.z - z) - out.r : Infinity,
    );
    const k = Math.max(0, 1 - far / (r * LOSES.reach)) * (r / 17);
    if (!load || k <= 0) return;
    this.sheds(
      v,
      Math.floor(
        (load.n * LOSES.blast + LOSES.least) * Math.min(1.4, k) * (by ? this.mild(v, by) : 1),
      ),
      x,
      y,
      z,
      210,
      by,
      SPOILS.blast,
    );
  }

  /** Two that are against each other ran into one another: if that was hard, whoever had its nose in
   * the other knocks a great part of what that one carried loose, and has most of it. `came`: how fast
   * each of them came at the other. */
  rammed(
    a: Vehicle,
    b: Vehicle,
    x: number,
    y: number,
    z: number,
    speed: number,
    came: readonly [number, number],
  ): void {
    const { spared, game } = this;
    const { me, time } = game;
    for (const v of [a, b]) this.thieves.meets(v, time);
    // (in the first rounds of somebody less of theirs is enough: unpacks.ts)
    const knocks = a.driven === b.driven ? 1 : game.box.knocks;
    if (speed < RAMS.bumps * knocks) return;
    const [p, q] = came.map((v, k) => [a, b][k]!.spec.mass * (40 + Math.max(0, v))) as [
      number,
      number,
    ];
    /** How much of its way one has its nose in the other. */
    const nose = (v: Vehicle, o: Vehicle): number =>
      Math.cos(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
    const noses = [nose(a, b), nose(b, a)] as const;
    const both = noses[0] > RAMS.nose && noses[1] > RAMS.nose;
    let felt = -1;
    for (const [v, by, heavy, on, its, own, other] of [
      [a, b, (2 * q) / (p + q), noses[1], noses[0], came[1], came[0]],
      [b, a, (2 * p) / (p + q), noses[0], noses[1], came[0], came[1]],
    ] as const) {
      // from behind it is a hard one, too, though the other is on the way there itself
      const fast = speed + Math.max(0, -other) * RAMS.flees;
      const eased = by.driven && !v.driven;
      const spoilt = v.driven && !by.driven;
      const from = RAMS.from * (eased ? knocks : 1);
      if (fast < from || on < RAMS.nose || own < speed * RAMS.own) continue;
      const even = spoilt ? -EASES : eased ? EASES : AIMED.even;
      if (both && own < other - speed * even) continue;
      if (v.safe > 0 || time < (spared.get(v) ?? 0)) continue;
      spared.set(v, time + RAMS.spares);
      const { back, side, front } = AIMED;
      const aimed = its < 0 ? side + (back - side) * -its : side + (front - side) * its;
      const square = Math.min(1, 0.25 + (on - RAMS.nose) / RAMS.square);
      const where = square * aimed * (this.teams ? 1 : ROAMS);
      const k = where * Math.max(0.5, Math.min(1.4, heavy)) * this.mild(v, by);
      const hard = Math.min(RAMS.most, RAMS.least + Math.max(0, fast - from) / RAMS.all);
      const { n: had } = v.load!;
      const part = Math.min(RAMS.most, hard * k * this.debts.settles(by, v));
      const n = Math.min(Math.ceil(had * RAMS.most), Math.floor(had * part + 10 * k));
      // (whoever has nothing else on them has that to lose)
      this.bone?.struck(v, by, 1, true);
      this.sheds(v, n, x, y, z, 130 + speed * 0.5, by, SPOILS.ram);
      this.pays(by, v, n);
      if (!both) this.sends(v, by, own);
      felt = Math.max(felt, part);
    }
    if (both)
      for (const [v, o] of [
        [a, b],
        [b, a],
      ] as const)
        if (v.driven) this.holds(v, o);
    if (felt < 0) return;
    // it is to be seen, heard and felt that this was one of those
    const mine = a === me || b === me;
    game.noise('punch', x, y, mine ? 1 : 0.6);
    game.fx.jolt(x, y, 2 + speed * 0.005 + felt * 5);
    if (game.fx.seen(x, y)) bang(game.fx, x, y, z + 10, 0.5 + felt * 1.3);
    if (!mine) return;
    game.felt = 1;
    game.stalls(RAMS.stalls + RAMS.more * felt);
  }

  /** Whoever struck another goes on through, and the other one is sent off that way: so it is plain
   * who it was that hit whom. `own`: how fast it came. */
  private sends(v: Vehicle, by: Vehicle, own: number): void {
    const far = Math.hypot(v.x - by.x, v.y - by.y) || 1;
    const [c, s] = [(v.x - by.x) / far, (v.y - by.y) / far];
    const off = v.vx * c + v.vy * s;
    const more = Math.max(0, own * SENDS.off * (v.driven ? SENDS.kind : 1) - off);
    v.vx += c * more;
    v.vy += s * more;
    // and never so fast that it runs into it again right away
    const on = Math.min(own * SENDS.on, off + more - 20) - (by.vx * c + by.vy * s);
    if (on <= 0) return;
    by.vx += c * on;
    by.vy += s * on;
  }

  /** One that ran into another goes no faster away from it than so. */
  private holds(v: Vehicle, o: Vehicle): void {
    const far = Math.hypot(v.x - o.x, v.y - o.y) || 1;
    const [c, s] = [(v.x - o.x) / far, (v.y - o.y) / far];
    const more = v.vx * c + v.vy * s - BACK;
    if (more <= 0) return;
    v.vx -= c * more;
    v.vy -= s * more;
  }

  /** Whoever smashed one with `n` cubes on it has some of gold on top, if that was not the first smash
   * in a row. */
  pays(by: Vehicle, v: Vehicle, n: number): void {
    const { game, scrap } = this;
    const to = game.who(by);
    for (let k = this.chains.foe(by, n); k > 0; k--) {
      const a = game.roll() * Math.PI * 2;
      const out = 60 + game.roll() * 220;
      scrap.throws(
        [v.x, v.y, v.z + 14 + game.roll() * 12],
        [v.vx * 0.5 + Math.cos(a) * out, v.vy * 0.5 + Math.sin(a) * out, 120 + game.roll() * 160],
        M.gold,
        undefined,
        scrap.shies(),
        -1,
        to,
      );
    }
  }

  /** One is blown up: all that was on it, and it itself, goes everywhere, and most of that to whoever
   * did it. Each for themselves that would be the end of a round for whoever drives, as all they have
   * is on them: so they have what held yet when they are back. */
  spills(v: Vehicle, by: Vehicle | null = null): void {
    const { load } = v;
    const { game } = this;
    const foe = by && this.foes(v, by) ? by : null;
    for (const s of v.rig.parts) s.by = game.who(foe);
    if (foe) this.stakes.struck(v, foe, 0, 0, true);
    this.bone?.off(v, foe);
    if (!load?.n) return;
    const n = v.driven && !this.teams ? Math.ceil(load.n * load.loose) : load.n;
    if (this.housed(v, v.x, v.y)) {
      this.sheds(v, load.n, v.x, v.y, v.z + 40, 90);
      return;
    }
    if (foe === game.me && n >= JACKPOT) {
      game.news.push({ text: `JACKPOT! ${n}`, big: true, tone: 'good' });
      game.noise('jackpot', foe.x, foe.y);
    }
    game.noise('spill', v.x, v.y, Math.min(1, 0.3 + n / 300));
    this.sheds(v, n, v.x, v.y, v.z + 40, 230, foe, SPOILS.wreck);
  }

  // ---- whom what one lets go is for

  /** Whoever is most nearly ahead of one that has something to let go at somebody. */
  prey(v: Vehicle): Prey | null {
    const { tricks } = this;
    const held = v.special && !tricks.first(v) ? finds(v.special) : 0;
    const reach = Math.max(held ?? 0, tricks.finds(v));
    if (!reach) return null;
    let best: Prey | null = null;
    let least = Infinity;
    const weigh = (o: Prey, more: number): void => {
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (off > LOOKS.side || far > reach) return;
      const score = off * 0.9 + far / 1100 + more - (o === v.prey ? 0.12 : 0);
      if (score < least) [best, least] = [o, score];
    };
    for (const o of this.game.vehicles) {
      // whoever is at home loses nothing
      if (!this.foes(v, o) || !o.alive || o.safe > 0 || this.housed(o, o.x, o.y)) continue;
      weigh(o, -Math.min(LOOKS.most, o.load!.n / LOOKS.loot));
    }
    for (const p of this.planets) if (p.k !== v.team && p.alive) weigh(p, 0.15);
    return best;
  }

  /** What light whoever is on a side is known by: its own, or gold for the one here and red for all
   * the others. */
  colour(v: Vehicle): number {
    if (this.teams) return LIGHTS[v.team]!;
    return v === this.game.me ? M.fireGold : M.catShot;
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
    if (!load?.on || load.on < COVER.by * COVER.gaps * this.game.roll()) return Infinity;
    const [front, back, side, high] = load.box;
    const c = Math.cos(v.a);
    const s = Math.sin(v.a);
    const to = (x: number, y: number): [number, number] => {
      const dx = x - v.x;
      const dy = y - v.y;
      return [dx * c + dy * s, dy * c - dx * s];
    };
    const [au, aw] = to(ax, ay);
    const [bu, bw] = to(bx, by);
    let from = 0;
    let till = 1;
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
      const p = (lo - a) / d;
      const q = (hi - a) / d;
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
    this.showing.draw(r);
    const { game } = this;
    const { time, stacks } = game;
    const from = eyeOf(cam);
    if (!stacks) {
      this.scrap.draw(r, cam);
      if (!game.waiting) {
        this.pads.draw(r, area);
        this.cans.draw(r, area, from);
      }
      this.drops.draw(r);
      this.twists.draw(r);
      this.throws.draw(r);
      this.roads.draw(r);
      this.bone?.draw(r);
      this.leashes?.draw(r);
      this.present?.draw(r);
      this.great?.draw(r);
      if (!game.waiting) this.below.draw(r);
    }
    if (!this.teams) return;
    const me = game.shown();
    const up = me.spec.hull.high * 0.6 + (me.load?.box[3] ?? 0) * 0.3;
    // what was in them is stacked up by then
    if (!stacks) for (const p of this.planets) p.draw(r, from, [me.x, me.y, me.z + up]);
    if (this.twists.is('raid')) return;
    for (const [k, h] of this.arena.homes.entries()) {
      r.domes.add({
        ...domeOver(k, h, me, from),
        flares: Math.max(0, 1 - (time - this.flared[k]!) / FLARES),
        knocks: this.knocks[k]!.filter((n) => time - n.at < RINGS).map(
          (n) => [n.x, n.y, n.z, time - n.at] as const,
        ),
      });
    }
  }

  *print(): Generator<number> {
    yield this.left;
    yield this.finish.run;
    for (const p of this.pads.all) yield p.back;
    yield* this.cans.print();
    yield* this.tears.print();
    yield* this.dodges.print();
    yield* this.scrap.print();
    yield* this.drops.print();
    yield* this.stakes.print();
    yield* this.stage.print();
    yield* this.twists.print();
    yield* this.tricks.print();
    if (this.great) yield* this.great.print();
    yield* this.chains.print();
    yield* this.debts.print();
    yield* this.throws.print();
    yield* this.roads.print();
    if (this.bone) yield* this.bone.print();
    yield* this.wings.print();
    yield* this.jobs.print();
    if (this.leashes) yield* this.leashes.print();
    if (this.present) yield* this.present.print();
    for (const v of this.game.vehicles) yield v.load?.n ?? 0;
  }
}
