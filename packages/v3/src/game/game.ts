import { M, tough } from '../engine/materials';
import { chain, rotation, scaling, translation, type Vec3 } from '../engine/math';
import { PASS, type Area, type Camera, type Handle, type Renderer } from '../engine/renderer';
import { grown, within } from '../engine/area';
import { cube, pow, sq } from '../engine/exact';
import { glitter, quake, spit, splat } from '../fx/cats';
import { blares, cheers, type From } from '../fx/cheers';
import { SURFACE } from '../engine/water';
import { ALL, Effects, LAWN, LEAFY, PALE } from '../fx/effects';
import { scrapes } from '../fx/ice';
import { Shows } from '../fx/shows';
import { leaves, ring, tailOf } from '../fx/trails';
import { ARENA_ARMS, CALM_ARMS, CARGO_LOOKS, type Cargo } from '../models/pickups';
import { TRACER } from '../models/shots';
import type { Sign } from '../models/signs';
import { Errands } from '../work/errands';
import type { Pool } from '../work/pool';
import { isPainted, thing } from '../work/shelf';
import { type Juts, jutsOf } from '../tricks/gear';
import { EARTH } from '../world/air';
import { turn, type Stand } from '../world/course';
import { Days } from '../world/moods';
import { Scene } from '../world/scene';
import { Mender, type Solid, type Told } from '../world/solid';
import { HALF } from '../world/track';
import { worldOf } from '../world/worlds';
import { Ahead } from './ahead';
import { Arms, CALLED } from './arms';
import { Between } from './between';
import { Bout, LASTS, sideOf } from './bout';
import { eyeOf } from './chase';
import { Crates, type Crate } from './crates';
import { GARAGE, type Kin, type Make } from './garage';
import { Feud, type Grudges } from './feud';
import { evened, fieldOf } from './field';
import { Finery } from './finery';
import { Bursts } from './bursts';
import { besides, Fines, HATTED, lookOf, lookOn, type Look } from './fines';
import { Freezes } from './freezes';
import { Healing } from './healing';
import { glows } from './heap';
import { Lobs } from './lobs';
import { Mines, type Mine } from './mines';
import { FALLS, Mission } from './mission';
import type { Mind } from './minds';
import { berth, pace } from './pack';
import { LOOMS, Pieces, type Piece } from './pieces';
import { Deeds, HORNS, type Deed, type Hat } from './prizes';
import { drones, matters } from './matters';
import { Podium } from './podium';
import { Pups } from './pups';
import { Race, type Entry } from './race';
import type { RigPart, Stock } from './rig';
import { shades } from './shade';
import { Sides } from './sides';
import { Splits } from './splits';
import { CUTS, Stacks } from './stacks';
import { Starts } from './starts';
import { called, Stocks } from './stocks';
import { Swaps } from './swaps';
import { Rival, type Nature, type Sight } from './rival';
import { Rolling } from './rolling';
import { Ruins, SLAB } from './ruins';
import { WALLS } from './smash';
import { bump, touch, type Touch } from './touching';
import { Tracks } from './tracks';
import type { Twist } from './twists';
import { EVERYTHING, type New, type Unpacked } from './unpacks';
import { FALL, idle, STRIDE, Vehicle, type Controls, type Floor, type Prey } from './vehicle';
import { Ears } from './ears';
import { Veil } from './veil';
import { View } from './view';
import { Wading } from './wading';

/** The game goes in steps, each of them this many seconds for whoever looks at it, however often the
 * picture is drawn. */
export const STEP = 1 / 120;
/** How much time goes by in the game in one of them: a little more, so everything is brisker than it
 * says it is. */
export const DT = STEP * 1.15;

/** How they stand on the grid, the first of them in front; whoever the driver is stands last. */
const GRID: readonly Make[] = [
  'streak',
  'puffer',
  'wasp',
  'bruiser',
  'skitter',
  'bigpaw',
  'mech',
  'mule',
  'hauler',
  'tank',
];
/** How many there is room for in a race, the driver among them (in an arena: field.ts); and of those
 * there is none for, who sits out the first race, how much further along the grid it is with every race,
 * and how far apart they stand there: some of the light ones and some of the heavy ones. */
const FIELD = 8;
const OUT = { first: 7, next: 1, apart: 3 } as const;
const NATURES: Readonly<Record<Make, Nature>> = {
  bruiser: { fierce: 0.6, rough: 0.6, sharp: 0.7 },
  wasp: { fierce: 0.8, rough: 0.3, sharp: 0.8 },
  skitter: { fierce: 0.4, rough: 0.2, sharp: 0.9 },
  mule: { fierce: 0.7, rough: 0.7, sharp: 0.5 },
  streak: { fierce: 0.3, rough: 0.1, sharp: 1 },
  hauler: { fierce: 0.5, rough: 1, sharp: 0.4 },
  tank: { fierce: 0.9, rough: 1, sharp: 0.5 },
  mech: { fierce: 0.8, rough: 0.8, sharp: 0.6 },
  bigpaw: { fierce: 0.7, rough: 1, sharp: 0.5 },
  puffer: { fierce: 0.4, rough: 0.3, sharp: 0.8 },
};
/** What else it is to have got somebody, by what is said of it. */
const HOWS: Readonly<Record<string, Deed>> = {
  SQUASHED: 'squash',
  SWALLOWED: 'swallow',
};
/** What a crate holds, and the most of it one can carry. */
const CARRY = { rockets: { gives: 3, most: 9 }, mines: { gives: 2, most: 6 } } as const;
/** How many may shoot at the driver at once: a race is not a firing squad. */
const AT_ONCE = 2;
const CATS_AT_ONCE = 3;
/** How much of its harm a rival's round or rocket does, and how big a bite one of its rounds takes:
 * they shoot a great deal, and a race is to be driven, not to be got through on three wheels. */
const GENTLE = 0.34;
const NIBBLE = 0.7;
/** Seconds nothing hurts one that was just put back on the road. */
const SAFE = 1.8;
/** How long and how wide the thin air behind a vehicle is, half of it. */
const WAKE = { long: 190, wide: 24 } as const;
/** How big a round of a machine gun is to look at. */
const ROUND_IS = { long: 21, wide: 3.2 } as const;
/** How far behind the driver one that was blown up comes back at the most. */
const LEFT = 640;
/** One who has not got this far in so many seconds, foot down, is stuck: the driver, and the others,
 * who most often get out by themselves. */
const STUCK = { far: 45, driver: 2.8, other: 4.5 } as const;
/** How far about somebody who drives a thing may well be seen by them, to both sides, down and up,
 * and how far ahead of them they look, in seconds of their way. */
const ABOUT = { side: 470, down: 240, up: 310, ahead: 0.35 } as const;
/** Steps after which the heavy work counts when there are others on other phones: time enough for a
 * builder to be done with it. */
const WORKS = 12;
/** From how high a vehicle that was picked comes down on the grid. */
export const DROP = 52;
/** One that is picked comes down as if it had fallen so fast, by what one sees, hears and feels of it. */
export const SITS = 190;
/** How hard one must come at a wall to go through it, and how much of its way each block of the wall
 * takes from it. */
const HOUSES = { breach: 95, each: 5 } as const;
/** How hard one must come at a tree to snap it off, how much of one's speed is left at the least, and
 * for how long after its crown has hit a vehicle it does not again. */
const SNAP = { from: 125, keeps: 0.4, again: 0.16 } as const;
/** What a big piece of a house that comes down on one does, by how big it is; what those do that come
 * with it, and for how many seconds they are of the same house. */
const BURIES = { least: 0.1, more: 0.3, next: 0.25, for: 1.2 } as const;
/** How fast a tree that comes down goes over, in radians a second, and how fast up first. */
const TOPPLES = { spin: 3.1, up: 45 } as const;
/** How many seconds what came off something is still one piece in an arena; and how much of the push
 * of what one set off oneself there one feels. */
const WHOLE = 2.4;
const OWN = 0.25;
/** Seconds until something that is to be in the next step, and not in this one. */
const NEXT = 1e-5;
/** How many missiles everybody sets out with in an arena, and with how many one comes back; and how
 * far a blast reaches, in its own size, for those it sets off in the air. */
const ARMED = { first: 2, again: 1 } as const;
const SETS_OFF = 2.3;
/** How fast time goes for the blink of an eye after a blow that is to be felt. */
const STALLED = 0.16;
/** How wide a way to the eye behind it the driver's own vehicle has to itself, for each block of its
 * length: no loose cube or smoke gets into the picture there. */
const CLEAR = 1.3;
/** Every so many steps a rival decides anew, and a vehicle sees what there is about it. */
const HANDS = 3;
const ROUND = 6;
/** So much over the highest thing nothing is in the way any more of those who fly in an arena. */
const HIGHER = 4;
const IDLE = idle();
const NOBODY: Told = () => {};
/** How fast a gun is turned as a rule, in radians a second, and who points one down at people. */
const SWINGS = 7;
const LOOKS_DOWN = new Set<Vehicle['spec']['kind']>(['post', 'beast']);
/** How hard a vehicle must run into what is built to last for it to be worth a round. */
const RAMS = 45;
/** In an arena anybody gets through what they push against, stepping on it, for so many seconds: they
 * stood before a wall for good, too slow to break it. How slow that is, and how long they may lose
 * touch. */
const PUSHES = { lasts: 0.3, slow: 140, lets: 0.25 } as const;
/** How many rounds a blast beside it is worth against what is built to last. */
const BLOWN = 18;
/** How fast one must run into a post of the cats' to bring it down, the car's weight behind it, if
 * a rocket would do for it. */
const FELLS = 225;
/** How far a lump that one can see coming flies. */
const LOBBED = 440;
/** How far it is from the middle of a parachute with its dog to the ends of it. */
const CHUTE = 40;

/** Something in flight: a round from a gun, or a rocket, that goes up where it hits. */
interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  readonly from: Vehicle;
  /** How big a bite it takes; for a rocket, how big a blast it is. */
  readonly r: number;
  /** How much of a round's harm it does. */
  readonly hurt: number;
  readonly rocket: boolean;
  readonly target: Prey | null;
  /** How big a lump it is, if it is one. */
  readonly slug: number;
  /** How far beside its way it is shown, less and less: it comes out of a gun that is shown where it
   * will be. */
  offX: number;
  offY: number;
}

/** A dog that got out in time, on its way down. */
interface Jumper {
  readonly h: Handle;
  readonly hat: Hat | Sign | null;
  /** Whose it was, and on whose side. */
  readonly name: Kin;
  readonly team: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

/** The first thing on a shot's way. */
export type Met =
  | { t: number; kind: 'ground' }
  | { t: number; kind: 'thing'; s: Solid }
  | { t: number; kind: 'piece'; s: Piece }
  | { t: number; kind: 'part'; s: RigPart; v: Vehicle }
  | { t: number; kind: 'load'; v: Vehicle }
  | { t: number; kind: 'heap' }
  | { t: number; kind: 'crate'; crate: Crate }
  | { t: number; kind: 'mine'; mine: Mine };

/** Something the driver should be told in words. */
export interface News {
  readonly text: string;
  /** Good for the driver, bad, or neither; `big` ones fill the middle of the screen. */
  readonly tone?: 'good' | 'bad';
  readonly big?: boolean;
  /** Who is named in it: that stands there in the colour of their side. */
  readonly who?: Vehicle;
  /** It is to be seen anyway, or there is nothing to be done about it: that is not said where rounds are
   * easy to follow (`Game.calms`). */
  readonly extra?: boolean;
}

/** Something that can be heard, where it was and how loud, 0 to 1. */
export interface Noise {
  readonly what:
    | 'gun'
    | 'thump'
    | 'rocket'
    | 'blast'
    | 'crash'
    | 'glass'
    | 'crack'
    | 'fall'
    | 'hit'
    | 'crate'
    | 'lock'
    | 'missile'
    | 'hook'
    | 'shock'
    | 'charge'
    | 'laser'
    | 'swing'
    | 'snatch'
    | 'jackpot'
    | 'mend'
    | 'mine'
    | 'jump'
    | 'boost'
    | 'land'
    | 'hat'
    | 'leaves'
    | 'step'
    | 'lamp'
    | 'go'
    | 'lap'
    | 'finish'
    | 'time'
    | 'suspense'
    | 'triumph'
    | 'bark'
    | 'heed'
    | 'yip'
    | 'flame'
    | 'saw'
    | 'cut'
    | 'snap'
    | 'clang'
    | 'flare'
    | 'plane'
    | 'whistle'
    | 'slug'
    | 'meow'
    | 'squeak'
    | 'alarm'
    | 'roar'
    | 'rumble'
    | 'splash'
    | 'wade'
    | 'hiss'
    | 'flutter'
    | 'freed'
    | 'stick'
    | 'stack'
    | 'spill'
    | 'cell'
    | 'can'
    | 'dodge'
    | 'spring'
    | 'dive'
    | 'liftoff'
    | 'landing'
    | 'burst'
    | 'punch'
    | 'storm'
    | 'gong'
    | 'rolls'
    | 'pins'
    | 'creak'
    | 'domino'
    | 'ice'
    | 'gulp'
    | 'woof'
    | 'toot'
    | 'chuff'
    | 'coins'
    | 'foghorn'
    | 'ufo'
    | 'neigh'
    | 'boing'
    | 'drum'
    | 'horn'
    | 'winds'
    | 'throw'
    | 'catch'
    | 'home'
    | 'leash'
    | 'prize';
  readonly x: number;
  readonly y: number;
  readonly loud: number;
  /** How high a dog's voice is, or how high up a click; of the horns which one, 1 for the first; how many
   * blocks one comes home with; of a leash whether somebody ran into it, 1, or it only snaps tight. */
  readonly voice?: number;
}

/** Several who drive together, each on a phone of their own. The same ones get the same race out of
 * it on every phone, as long as every one of them is told what the others' hands do. */
export interface Party {
  /** What each of them drives, no two of them the same. */
  readonly crew: readonly Make[];
  /** Which of them is the one here. */
  readonly mine: number;
  /** What chance there is in it comes out of this. */
  readonly seed: number;
  /** How good the others are, 1 being normal. */
  readonly rivals: number;
}

/** What a round that is one of several is to be like. */
export interface Heat {
  /** Who drove in the one before, the best of them first: whoever is not here to drive this time has
   * their dog do it. Nobody: this is the first. */
  readonly field: readonly Make[];
  /** How many seconds it goes on for. */
  readonly lasts: number;
}

export class Game {
  readonly fx: Effects;
  /** Fireworks that somebody set off. */
  readonly shows: Shows;
  readonly pieces: Pieces;
  readonly crates: Crates;
  readonly mines: Mines;
  readonly tracks: Tracks;
  readonly ruins = new Ruins(this);
  readonly rolling = new Rolling(this);
  private readonly wading = new Wading(this);
  private readonly freezes = new Freezes(this);
  private readonly veil = new Veil(this);
  /** What comes at whoever plays here, as the dog at the wheel hears it. */
  readonly ears = new Ears(this);
  readonly arms: Arms;
  readonly lobs: Lobs;
  readonly view = new View(this);
  /** What there is to be seen between two steps. */
  readonly between = new Between(this);
  readonly ahead = new Ahead(this);
  /** Everyone, in the order they stood on the grid; `race.entries` has them in the same order. */
  readonly vehicles: Vehicle[] = [];
  race!: Race;
  /** What there is to do, in a world nobody races in. */
  mission: Mission | null = null;
  /** The round that is played, in an arena. */
  bout: Bout | null = null;
  /** Which of several rounds it is, if it is not one by itself. */
  heat: Heat | null = null;
  /** What there is to this round. The page is asked for it as a round is lined up, for whoever plays
   * here alone may not have unpacked everything yet; friends have it all, and so has a round of a cup. */
  box = EVERYTHING;
  unpacks = (): Unpacked => EVERYTHING;
  /** What there is between whoever plays here alone and the dogs, if the page keeps it; and who has it
   * in for them in this round. */
  grudges: Grudges | null = null;
  feud: Feud | null = null;
  /** What the best of a cup stand on, once that is over. */
  podium: Podium | null = null;
  /** How a round came out, once it is over; and for how many seconds it has been, as the clock on the
   * wall has it. */
  stacks: Stacks | null = null;
  private late = 0;
  /** Whether they are still being looked at, before anything begins. */
  waiting = true;
  time = 0;
  /** Blows that were felt since this was last read: for the phone to buzz. */
  felt = 0;
  /** What there is to say and to hear since these were last emptied. */
  readonly news: News[] = [];
  readonly noises: Noise[] = [];
  /** How good the others are, 1 being normal. */
  rivals = 1;
  /** Seconds the world still goes slowly for: the driver blew someone up, or was. */
  private slow = 0;
  /** And for how many it all but stands still, after a blow. */
  private stalled = 0;
  /** How fast the driver wants time to go, 1 being as it always does. Those who play together have no
   * say in it. */
  pace = 1;
  /** How much time goes by in the step that is taken now. */
  private dt = DT;
  /** When it last did for someone the driver blew up. */
  private slowed = -9;
  /** When flames were last seen out of a vehicle's pipes. */
  private readonly flared = new Map<Vehicle, number>();
  /** Which of the vehicles is the one that is driven here, and which is the first of all that people
   * drive: they stand one after another. */
  private mine = 0;
  private first = 0;
  party: Party | null = null;
  /** Who drives in place of a pair of hands. */
  private drivers: (Mind | null)[] = [];
  /** When each of the others last shot at somebody who drives, and which of the vehicles that was. */
  private shotAt: ({ readonly t: number; readonly at: number } | undefined)[] = [];
  private readonly shots: Shot[] = [];
  private readonly jumpers: Jumper[] = [];
  private readonly blasts: {
    at: number;
    x: number;
    y: number;
    z: number;
    r: number;
    by: Vehicle | null;
  }[] = [];
  readonly errands: Errands;
  readonly mender: Mender;
  /** What one sees of it when something small is smashed, and something big driven through. */
  readonly bursts: Bursts;
  readonly splits: Splits;
  private readonly healing: Healing;
  /** Those that are put together before one's eyes. */
  readonly swaps: Swaps = new Swaps(
    this,
    () => this.finery.hats,
    () => this.view.camera(),
    (v) => {
      this.fines.sits();
      this.landed(v, SITS);
    },
  );
  /** Who shoots off as the lights turn green. */
  readonly starts = new Starts(this);
  private readonly owners = new WeakMap<Solid, Vehicle>();
  /** What everyone wears, and what the one here has done in this round to win more of it. */
  readonly finery: Finery;
  /** What is looked at from right before it is there in smaller blocks as well, if the page says so. */
  fines: Fines;
  readonly pups: Pups;
  /** What is whose, for all to see. */
  readonly sides = new Sides(this);
  readonly deeds = new Deeds();
  private readonly bullet: Handle;
  private readonly rocket: Handle;
  private readonly slug: Handle;
  private readonly chute: Handle;
  /** How much shows of the display's arrow over the driver's own vehicle, 0 to 1. */
  pointed = 0;
  /** What each of the others does with its hands, and what stands about each vehicle. */
  private readonly held: (Controls | undefined)[] = [];
  private readonly round: Solid[][] = [];
  private dice = 12345;
  /** Whether the world is as it was made. */
  private fresh = true;
  /** How many races there have been. */
  private races = 0;
  /** What came up in the round before, what is to come up whatever the dice say, and what the page
   * throws in, 0 to 1: the dice are the same ones every time it is opened. */
  twisted: readonly Twist[] = [];
  twist: readonly string[] = [];
  /** Whether arenas change in the middle of a round: told not to by `?change=none` (`changing`). */
  changes = true;
  /** Whether there is a golden bone to bring home: `?bone=none` (`boned`). */
  bones = true;
  luck = 0;
  /** Whether every make has a trick of its own in an arena. */
  tricks = true;
  /** Whether whoever flips lets go of all they carry (throws.ts). */
  flings = true;
  /** Whether driving itself brings something: a road of one's own blocks up there (roads.ts), and blocks out of
   * the ground, of cans in a row and of what one jumps over (tears.ts, cans.ts, dodges.ts). */
  roads = true;
  /** Whether what goes on before the eyes of whoever drives comes one after another, and what is said is
   * about them (stage.ts, matters.ts): told not to by `?calm=none` (`calms`). */
  calm = true;
  /** Whether whoever drives and a mate are on one leash (leash.ts): `?leash=none` (`leashed`). */
  leash = true;
  /** Whether each of three rivals is there for something else (jobs.ts): `?jobs=none` (`jobbed`). */
  jobs = true;
  /** How many whoever plays alone in an arena wants there to be, if they say so (field.ts). */
  crowd: number | null = null;
  /** Whether what matters stands out in the picture and all else steps back (fx/loot.ts, `Effects.matters`):
   * looks alone, so it is each phone's own. `?clear=none`: as it was before. */
  clearer = true;

  constructor(
    readonly r: Renderer,
    readonly pool: Pool,
    make: Make = 'bruiser',
    /** Who is raced against. */
    private readonly others: readonly Make[] = GRID,
    public world = new Scene(r, pool),
    readonly stocks = new Stocks(r),
    /** What hour it is in an arena, round after round. */
    public days = new Days(),
    /** Whether they are lined up there and then: not if there is something else to be set before. */
    lines = true,
  ) {
    this.finery = new Finery(this);
    this.pups = new Pups(r, () => this.time, this);
    this.fx = new Effects((x, y) => this.world.height(x, y));
    this.fx.dusts = worldOf(world.name).dust ?? PALE;
    this.fines = new Fines(pool);
    this.shows = new Shows(this.fx, (x, y) => this.noise('burst', x, y, 0.3));
    this.pieces = new Pieces(r);
    const wet = (x: number, y: number): number => this.world.wet(x, y);
    this.crates = new Crates(
      r,
      this.world.course,
      wet,
      this.world.orders?.crates,
      worldOf(this.world.name).arena?.crates,
    );
    this.mines = new Mines(r);
    this.tracks = new Tracks(r.marks, (x, y) => this.world.land.top(x, y), r.blades.trodden);
    this.healing = new Healing(r, this.fx);
    this.errands = new Errands(pool);
    this.mender = new Mender(
      r,
      this.errands,
      (s) => {
        // where the parts of a vehicle are is only worked out when somebody asks
        const { x, y } = this.owners.get(s) ?? s;
        return this.about(x, y);
      },
      (s) => this.owners.get(s)?.settle(),
      (bit, from) => {
        const v = this.owners.get(from);
        const { scale, kind } = from.model;
        const p = this.pieces.fromBit(bit, from.m, scale, kind, from.under);
        [p.per, p.by] = [from.per, from.by];
        const whole = from as Partial<Piece>;
        // it goes on as what it was part of went, and over the way that was hit; half a tower goes
        // where its own weight takes it
        const light = kind.brittle ? Math.min(0.35, 700 / p.bulk) : 0.35;
        p.vx = (v?.vx ?? whole.vx ?? 0) + from.blowX * light;
        p.vy = (v?.vy ?? whole.vy ?? 0) + from.blowY * light;
        p.vz = v ? 40 : (whole.vz ?? 0);
        if (p.bulk > SLAB) this.noise('crack', p.px, p.py, Math.min(1, p.bulk / 60000));
        this.splits.falls(from, p);
        let k = (light * 1.57) / Math.max(14, p.reach);
        if (kind.snaps && p.bulk > SLAB) {
          // a tree does not sit down on its stump again: it goes right over
          k = TOPPLES.spin / (Math.hypot(from.blowX, from.blowY) || 1);
          p.vz = TOPPLES.up;
        }
        p.wx = -from.blowY * k;
        p.wy = from.blowX * k;
      },
      (x, y, z, m, from) => {
        if (this.chance() < 0.5) this.fx.chip(x, y, z, m);
        this.bout?.scrap.drops(from, x, y, z, m);
      },
      (s) => this.splits.stands(s),
    );
    this.bursts = new Bursts(this, r, pool);
    this.splits = new Splits(this, r, pool);
    this.bullet = r.upload(thing('round').mesh, PASS.picture);
    this.rocket = r.upload(thing('rocket').mesh, PASS.picture | PASS.sun);
    this.slug = r.upload(thing('round-slug').mesh, PASS.picture | PASS.sun);
    this.chute = r.upload(thing('parachute').mesh, PASS.picture | PASS.sun);
    this.arms = new Arms(r, this);
    this.lobs = new Lobs(r, this);
    this.dawns();
    // (one may have looked on while it was built: then it stands there)
    if (!world.up) world.restore();
    if (lines) this.lineUp(make);
  }

  /** It is another hour in this world as soon as it is restored, if it has more than one. */
  private dawns(party: Party | null = null): void {
    const { name } = this.world;
    const { hours } = worldOf(name);
    if (hours) this.world.mood = this.days.next(name, hours, party?.seed);
  }

  /** How many people set out together, whether they are all still there or not. */
  get crew(): number {
    return this.race.entries.length - this.first;
  }

  /** From how far up whoever drives is let down where a vehicle is picked. */
  drop: number = DROP;

  /** Since when there is a game in an arena one was in before that (`unfolds`): what comes with it is not
   * there all of a sudden. It is only to be looked at. */
  since = -Infinity;

  /** One stood in this arena while it was built (opening.ts), `time` seconds so far: what only a game has
   * comes up from now on, and all else there is still to come. */
  unfolds(time: number): void {
    this.time = this.since = time;
    this.drop = 0;
    this.crates.grows(time);
    this.world.pauses(false);
  }

  /** What those who drive along on other phones call themselves, by what they drive. */
  names: ReadonlyMap<string, string> = new Map();

  /** What one is called: whoever drives it by the name they gave, or its dog by its own. */
  called({ name }: Vehicle): string {
    return this.names.get(name) ?? GARAGE[name].dog;
  }

  /** The one that is driven here. The rules ask for it only to say and to show something here:
   * online every phone has another one, and the race is the same on all of them. What is to be for
   * whoever drives goes by `Vehicle.driven`. */
  get me(): Vehicle {
    return this.vehicles[this.mine]!;
  }

  /** A vehicle as the picture has it: the one that is driven here may be a little ahead of itself. */
  shown(v = this.me): Vehicle {
    return v === this.me ? this.ahead.shown : v;
  }

  /** How the one here is doing in the race. */
  get mark(): Entry {
    return this.race.entries[this.mine]!;
  }

  /** All that people drive, here and on other phones. */
  get people(): Vehicle[] {
    return this.vehicles.filter((v) => v.driven);
  }

  /** Whoever drives and is nearest to a place, one that is running rather than one that is not. */
  nearest(x: number, y: number): Vehicle {
    let best: Vehicle | null = null;
    let least = Infinity;
    for (const v of this.people) {
      const far = Math.hypot(v.x - x, v.y - y) + (v.alive ? 0 : 1e6);
      if (far < least) [best, least] = [v, far];
    }
    return best ?? this.vehicles[this.first]!;
  }

  /** Whom one of the others keeps near: in a race each has somebody of its own, for as long as that
   * one is still racing; on a mission it is whoever is nearest. */
  private leads(i: number): Vehicle {
    if (this.mission) {
      const { x, y } = this.vehicles[i]!;
      return this.nearest(x, y);
    }
    const { people } = this;
    const racing = people.filter((v) => !this.home(v));
    const all = racing.length ? racing : people;
    return all[i % all.length] ?? this.vehicles[this.first]!;
  }

  /** How fast time goes, 1 being as it does: at a big moment it all but stops, then picks up. With
   * others on other phones it cannot. */
  get tempo(): number {
    const { slow } = this;
    if (this.party) return 1;
    if (this.stalled > 0) return STALLED * this.pace;
    return (slow > 0.34 ? 0.25 : slow > 0 ? 0.5 : 1) * this.pace;
  }

  /** How good the others are: for those who play together as whoever leads them wants it, whatever
   * is set on this phone. */
  get skill(): number {
    return (this.party ?? this).rivals * this.box.rivals;
  }

  /** Whether something is not there yet. */
  lacks(what: New): boolean {
    return this.box.lacks.has(what);
  }

  /** Whether what whoever drives does by themselves brings something: from the very first round on, but for the
   * road, which somebody new has yet to unpack. `?drive=none` is for whoever plays by themselves: friends have to
   * have one and the same round. */
  get rewards(): boolean {
    return this.roads || this.party !== null;
  }

  /** Whether an arena has what changes it in the middle of this round. `?change=none` is for whoever
   * plays by themselves: friends have to have one and the same round. */
  get changing(): boolean {
    return (this.changes && !this.lacks('change')) || this.party !== null;
  }

  /** The same for the golden bone. */
  get boned(): boolean {
    return (this.bones && !this.lacks('bone')) || this.party !== null;
  }

  /** And for the leash. */
  get leashed(): boolean {
    return (this.leash && !this.lacks('leash')) || this.party !== null;
  }

  /** And for what each of the rivals is there for. */
  get jobbed(): boolean {
    return (this.jobs && !this.lacks('leash')) || this.party !== null;
  }

  /** Whether rounds are easy to follow. `?calm=none` is for whoever plays by themselves, as that is. */
  get calms(): boolean {
    return this.calm || this.party !== null;
  }

  /** Whether it all but stands still now. */
  get stands(): boolean {
    return this.slow > 0 && !this.party;
  }

  entry(v: Vehicle): Entry {
    return this.race.entries[this.vehicles.indexOf(v)]!;
  }

  /** For how many seconds it has been over for the driver, one way or the other; null: it is not. */
  get over(): number | null {
    const { bout, mission, race, mark } = this;
    if (bout) return bout.over ? bout.after : null;
    if (mission) return mission.over && mission.after;
    return mark.time === null ? null : race.clock - mark.time;
  }

  /** Whether one has crossed the line for the last time. */
  home(v: Vehicle): boolean {
    return !v.cat && this.entry(v).time !== null;
  }

  /** Whether two are against each other: in a race everyone is, on a mission dogs and cats are, in an
   * arena those of two sides. */
  foes(a: Vehicle, b: Vehicle): boolean {
    if (this.bout) return this.bout.foes(a, b);
    return a !== b && (!this.mission || a.cat !== b.cat);
  }

  /** How much of the harm it could do a blow by one of them does to another. */
  private bears(v: Vehicle, by: Vehicle | null): number {
    if (this.bout) return this.bout.bears(v, by);
    if (this.mission) return this.mission.bears(v, by);
    return !by || by.driven ? 1 : GENTLE;
  }

  /** So many seconds until one sees how a round came out, once it is over. */
  get cuts(): number {
    return this.bout?.over && !this.stacks ? CUTS - this.late : Infinity;
  }

  /** Where all there is to be heard is heard from, and which way those ears look: with the picture. */
  get ear(): { readonly x: number; readonly y: number; readonly a: number } {
    const { me, view, stacks } = this;
    return stacks?.ear ?? { x: me.x, y: me.y, a: view.behind ? view.chase.a : Math.PI / 2 };
  }

  /** How wild the crowd is where the driver is, 0 to 1: more so near a fight, and at the finish. */
  get cheer(): number {
    const { me, fx, race, stacks } = this;
    if (this.waiting) return this.podium?.won ? 1 : 0.2;
    if (stacks) return stacks.won ? 1 : 0.35 + 0.1 * stacks.t;
    const home = this.mark.time !== null && race.clock - this.mark.time < 6;
    if (home) return 1;
    return Math.min(1, (me.near ? 0.35 : 0) + fx.shake * 0.12 + (this.slow > 0 ? 0.4 : 0));
  }

  /** Everyone on the grid, those who drive last, each in the vehicle of their choice, the track as
   * new: the one here alone, or a party; for a round by itself, or for one of several. */
  lineUp(who: Make | Party, heat: Heat | null = null): void {
    const party = typeof who === 'string' ? null : who;
    const crew = typeof who === 'string' ? [who] : who.crew;
    this.podium = this.stacks = null;
    this.late = 0;
    this.heat = heat;
    for (const v of this.vehicles) for (const q of v.rig.parts) q.free(this.r);
    if (!this.fresh || party) {
      this.dawns(party);
      this.clear();
    }
    this.party = party;
    this.box = party || heat ? EVERYTHING : this.unpacks();
    this.errands.after = party ? WORKS : 0;
    if (party) {
      // nothing of what was here before may be left in it
      this.dice = party.seed & 0x7fffffff;
      this.races = party.seed % GRID.length;
    }
    const { orders } = this.world;
    const { arena, rules = 'teams' } = worldOf(this.world.name);
    this.bout = null;
    this.mission = orders ? new Mission(this, orders, crew.length) : null;
    const was = heat?.field ?? [];
    const alone = arena && !party && this.box.whole;
    const foe = (alone && this.grudges?.against(crew[0]!, was)) || null;
    const all = arena ? fieldOf(rules, crew.length, party ? null : this.crowd) : FIELD;
    const field = this.mission?.mates(crew) ?? this.field(all - crew.length, crew, was, foe);
    const side = (i: number): number => sideOf(i, all, crew.length);
    const others = arena && rules === 'teams' ? evened(field, crew, side, foe) : field;
    const makes = [...others, ...crew];
    this.first = others.length;
    this.mine = this.first + (party?.mine ?? 0);
    this.race = this.startsOf(1, makes);
    const lasts = heat?.lasts ?? LASTS[rules] * this.box.brief;
    this.bout = arena ? new Bout(this, arena, rules, makes.length, crew.length, lasts) : null;
    // (once the time is up there is nothing left to follow, and the show may be as big as it likes)
    const show = (): boolean => this.podium !== null || this.bout?.over === true;
    this.fx.matters = arena && this.clearer ? (x, y) => (show() ? ALL : matters(this, x, y)) : null;
    this.fx.cubes.gilt = this.fx.matters !== null;
    this.crates.glows = !this.clearer;
    this.feud =
      foe && this.bout ? new Feud(this, others.indexOf(foe), this.grudges!.hard(foe)) : null;
    if (this.bout && arena?.sees) {
      const { x, y } = this.bout.starts(this.mine);
      this.world.land.expects(x, y, arena.whole);
    }
    this.tracks.onLawn(this.bout !== null);
    this.fx.cubes.pull = this.world.air.fall / EARTH.fall;
    this.waiting = true;
    this.view.near = true;
    this.vehicles.length = 0;
    this.ahead.clear();
    this.shotAt = [];
    this.finery.deals(makes, this.first, this.races);
    if (!party) this.finery.signs = this.grudges?.signs(crew[0]!, foe) ?? new Map();
    this.deeds.begins(party?.seed ?? null);
    makes.forEach((m, i) => {
      const e = this.race.entries[i]!;
      const p = this.bout?.starts(i) ?? this.world.course.stand(e.s, e.d);
      const driven = i >= this.first;
      // whoever drives stands there in the colours of what they picked, until it begins
      const side = driven || !this.bout ? null : this.sides.livery(this.bout.side(i));
      const v = this.build(m, p.x, p.y, p.a, side);
      v.driven = driven;
      this.bout?.joins(v, i);
      this.vehicles.push(v);
    });
    // in an arena those who drive stand where they are seen best, until it begins
    const { bout, me, people } = this;
    const l = [me, ...people.filter((v) => v !== me)];
    for (const [k, v] of l.entries()) this.lets(v, bout?.poses(k) ?? v, this.drop);
    this.drivers = makes.map((m, i) =>
      i >= this.first
        ? null
        : (this.bout?.mind(i) ?? this.mission?.mate(i) ?? new Rival(i + 1, NATURES[m])),
    );
    this.mission?.post();
    this.held.length = this.round.length = this.stays.length = this.tick = 0;
    this.slow = this.stalled = 0;
    this.slowed = -9;
    this.news.length = 0;
    this.view.jump();
    this.stocks.strips((m) => this.finery.coat(m), this.swaps.stays);
    if (!bout) return;
    this.pups.readies(this.vehicles);
    this.fines.drives(this.r, this.driving());
    this.fines.may([...besides(this.mark.make, this.finery.mine.paint), ...HATTED]);
  }

  /** Whether the one here wears what it has for its trick. */
  private get geared(): boolean {
    const { bout, me } = this;
    return bout !== null && bout.tricks.first(me) && bout.tricks.ready(me);
  }

  /** How far the one here goes beyond its hull. */
  get juts(): Juts {
    const { me, finery } = this;
    const hat = finery.hats.tall(me, finery.head(me), this.pups.tall(me));
    return jutsOf(this.geared ? (me.name as Make) : null, me.high, hat);
  }

  /** Whoever drives here has picked another one: that comes down where the last one stands (swaps.ts), and
   * the picture goes over to it. All else is as if it had always been lined up. */
  picks(make: Make, heat: Heat | null = null): void {
    const { me, swaps, finery, view } = this;
    swaps.leaves(me, finery.head(me), this.geared);
    view.chase.glides(() => this.lineUp(make, heat));
    swaps.comes(this.me);
  }

  /** One is let down on to its springs at a place, out of the air from so high up. */
  private lets(v: Vehicle, { x, y, a }: Stand, high: number): void {
    Object.assign(v, { x, y, a, vx: 0, vy: 0, vz: 0, spin: 0 });
    v.z = this.world.height(x, y) + high;
  }

  /** Who is raced against, so many. There is not room for everyone: a few sit out, others with each
   * race, and the same ones for as long as the driver is still picking. If there are some to go on with,
   * it is those again, and whoever came since then sits where the last of them did. `foe` never sits
   * out. */
  private field(
    n: number,
    crew: readonly Make[],
    was: readonly Make[],
    foe: Make | null = null,
  ): Make[] {
    const { others } = this;
    const all = others.filter((m) => !crew.includes(m));
    if (was.length) {
      const again = was.filter((m) => all.includes(m)).slice(0, n);
      return all.filter((m) => again.includes(m));
    }
    // so far apart that each of them has a turn
    const by = others.length % OUT.apart ? OUT.apart : 1;
    for (let i = OUT.first + this.races * OUT.next; all.length > n; i += by) {
      const at = all.indexOf(others[i % others.length]!);
      if (at >= 0 && all[at] !== foe) all.splice(at, 1);
    }
    return all;
  }

  /** Off to race in another world, everyone on its grid. `from`: one stood there already while it was built,
   * what in, and for how many seconds. */
  visit(world: Scene, heat: Heat | null = null, from?: { make: Make; time: number }): void {
    const { make } = from ?? this.mark;
    for (const v of this.vehicles) for (const q of v.rig.parts) q.free(this.r);
    this.vehicles.length = 0;
    this.sweep();
    this.bursts.leaves();
    this.world.leave();
    this.world = world;
    this.fx.dusts = worldOf(world.name).dust ?? PALE;
    this.crates.follow(
      world.course,
      (x, y) => world.wet(x, y),
      world.orders?.crates,
      worldOf(world.name).arena?.crates,
    );
    this.dawns();
    if (!world.up) world.restore();
    this.fresh = true;
    if (from) this.unfolds(from.time);
    this.lineUp(make, heat);
  }

  private startsOf(laps: number, makes: readonly Make[]): Race {
    const { course, orders } = this.world;
    return new Race(course, laps, makes, orders?.start, makes.length - this.first);
  }

  /** Off to the lights. */
  begin(laps: number): void {
    this.race = this.startsOf(
      laps,
      this.race.entries.map((e) => e.make),
    );
    this.waiting = false;
    this.fresh = false;
    this.since = -Infinity;
    this.view.near = false;
    this.fines.leaves(this.r, lookOn(this.me, this.finery.head(this.me)));
    this.races++;
    const { bout, vehicles } = this;
    if (!this.party) this.days.passes(this.world.name);
    if (!bout) return;
    this.bursts.readies();
    const bare = this.lacks('arms');
    if (bare) this.crates.none();
    else if (this.calms) this.crates.reset(CALM_ARMS);
    else if (bout.tricks.none) this.crates.reset(ARENA_ARMS);
    for (const [i, v] of vehicles.entries()) {
      // there one is in the colours of one's side
      if (v.driven) {
        v.wears(this.painted(v));
        this.lets(v, bout.starts(i), 0);
      }
      if (!bout.tricks.row(v) && !bare) this.arms.give(v, 'missile', ARMED.first);
    }
    this.fines.drives(this.r, this.driving(), true);
    // whoever was picked a moment ago is down by now
    this.swaps.clear();
    this.starts.begins();
    this.view.jump();
    this.view.chase.opens();
  }

  /** Nothing is left of what went on: every block is back, every hole filled. */
  private clear(): void {
    this.sweep();
    this.world.restore();
    this.fresh = true;
  }

  /** Whatever flies or lies about is gone, and it is early in the day again. */
  private sweep(): void {
    this.pieces.clear();
    for (const l of [this.shots, this.jumpers, this.blasts, this.noises]) l.length = 0;
    const { fx, tracks, mender, errands, healing, mines, ruins, rolling, veil, arms, lobs } = this;
    this.ears.clear();
    for (const l of [fx, tracks, mender, errands, healing, mines, ruins, rolling, veil, arms, lobs])
      l.clear();
    this.shows.clear();
    this.bursts.clear();
    this.splits.clear();
    this.flared.clear();
    this.freezes.clear();
    this.time = 0;
    this.since = -Infinity;
    this.crates.reset();
  }

  /** The same dice every time the game is played through. */
  roll(): number {
    this.dice = (Math.imul(this.dice, 1103515245) + 12345) & 0x7fffffff;
    return (this.dice >>> 8) / 0x7fffff;
  }

  /** Whether a place is about where somebody looks who drives. The rules ask this and never what is
   * truly on the screen (`fx.seen`): a race goes the same way on every phone. In an arena one sees
   * all of it. */
  private about(x: number, y: number): boolean {
    if (this.bout) return true;
    const { side, down, up, ahead } = ABOUT;
    for (let i = this.first; i < this.race.entries.length; i++) {
      const v = this.vehicles[i];
      if (!v?.driven || Math.abs(x - v.x - v.vx * ahead) > side) continue;
      const over = y - v.y - v.vy * ahead;
      if (over > -down && over < up) return true;
    }
    return false;
  }

  /** Other dice, for what is only there to be looked at: how a race goes is not up to them. */
  chance(): number {
    return this.fx.cubes.roll();
  }

  /** One more of the cats is there, or one takes the seat of another that is gone for good. */
  enlist(v: Vehicle, mind: Mind, seat = this.vehicles.length): void {
    const was = this.vehicles[seat];
    if (was) for (const q of was.rig.parts) q.free(this.r);
    this.vehicles[seat] = v;
    this.drivers[seat] = mind;
    this.held[seat] = undefined;
    if (this.round[seat]) this.round[seat].length = 0;
  }

  /** What one looks like in a round: in the colours of its side, if there are sides. */
  painted(v: Vehicle): Stock {
    return this.stocks.of(v.name, this.finery.coat(v.name), this.sides.coat(v));
  }

  /** `side`: in the colours of that one, or in its own. */
  build(make: Kin, x: number, y: number, a: number, side: number | null = null): Vehicle {
    const stock = this.stocks.of(make, this.finery.coat(make), side);
    const v = new Vehicle(make, GARAGE[make].spec, stock, x, y, a);
    for (const q of v.rig.parts) this.owners.set(q, v);
    v.z = this.world.height(x, y);
    this.find(v);
    return v;
  }

  noise(what: Noise['what'], x: number, y: number, loud = 1, voice?: number): void {
    if (this.noises.length < 60) this.noises.push({ what, x, y, loud, ...(voice && { voice }) });
  }

  /** A dog says what it thinks of it, or a cat does. `what`: `heed`, one bark: jump; `yip`, twice and glad: it
   * has fetched the bone for whoever drives. */
  bark(v: Vehicle, loud = 1, what: 'bark' | 'heed' | 'yip' = 'bark'): void {
    const { name, x, y, cat } = v;
    this.pups.barks(v);
    this.noises.push({ what: cat ? 'meow' : what, x, y, loud, voice: GARAGE[name].voice });
  }

  /** One of them did something that things are won by: it counts for the one who drives here, for as
   * long as it is they who drive. */
  did(v: Vehicle | null | undefined, what: Deed, much = 1): void {
    if (v && v === this.me && !this.autopilot) this.deeds.did(what, much);
  }

  /** Somebody leans on their horn, if they have one: one hears it, and sees who it was. */
  honk(v: Vehicle, loud = 1): boolean {
    const { horn } = this.finery.of(v);
    if (!horn) return false;
    this.noise('horn', v.x, v.y, loud, HORNS.indexOf(horn) + 1);
    blares(this.fx, horn, this.above(v));
    return true;
  }

  /** The one here has won something to wear. */
  cheers(): void {
    const { me } = this;
    this.noise('prize', me.x, me.y);
    cheers(this.fx, this.above(me));
  }

  /** The place over a vehicle where what is to be seen of it as a whole comes from. */
  private above({ x, y, z, a, vx, vy, spec }: Vehicle): From {
    return { x, y, z: z + spec.mid + 8, a, vx, vy };
  }

  /** What is heard of whoever got somebody: their horn, or their dog. */
  crows(v: Vehicle, loud = 1): void {
    if (!this.honk(v, loud)) this.bark(v, loud);
  }

  /** Who drives the driver's own vehicle, if not the driver: for a look at the game by itself, and
   * once it is over. */
  get autopilot(): Mind | null {
    return this.drivers[this.mine] ?? null;
  }

  set autopilot(mind: Mind | null) {
    this.drivers[this.mine] = mind;
  }

  /** It is over: from now on somebody else has the wheel of whatever people drive. */
  rest(mind: (i: number) => Mind): void {
    for (const [i, v] of this.vehicles.entries()) if (v.driven) this.drivers[i] = mind(i);
  }

  /** One of a party is gone, by their number in it, or back again: as long as they are away their
   * dog drives by itself, one of the others until then. */
  seat(k: number, there: boolean): void {
    const i = this.first + k;
    const v = this.vehicles[i];
    if (!v || v.driven === there) return;
    v.driven = there;
    this.held[i] = undefined;
    if (this.bout?.over || this.mission?.over || this.home(v)) return;
    const alone = (): Mind =>
      this.bout?.mind(i) ??
      this.mission?.mate(k) ??
      new Rival(i + 1, NATURES[this.race.entries[i]!.make]);
    this.drivers[i] = there ? null : alone();
  }

  /** A number that says how everything is, down to the last block: in a party it is the same on
   * every phone, or something is wrong. */
  get print(): number {
    const { vehicles, pieces, shots, crates, mines } = this;
    printed[0] = 0x811c9dc5;
    for (const v of vehicles) {
      const { x, y, z, a, vx, vy, vz, spin, strain, boost, rockets, dead } = v;
      for (const n of [x, y, z, a, vx, vy, vz, spin, strain, boost, rockets, v.mines, dead])
        print(n);
      for (const s of v.rig.parts) print(s.gone ? -1 : s.left);
    }
    for (const p of pieces.all) for (const n of [p.px, p.py, p.pz, p.left]) print(n);
    for (const s of shots) for (const n of [s.x, s.y, s.z]) print(n);
    for (const c of crates.all) print(c.back);
    for (const m of mines.all) print(m.x);
    for (const n of this.bout?.print() ?? []) print(n);
    for (const n of this.arms.print()) print(n);
    print(this.dice);
    print(this.time);
    return printed[0];
  }

  private readonly floor = (x: number, y: number): number => this.world.height(x, y);
  private readonly afloat = (x: number, y: number): number => this.world.surface(x, y);
  private readonly onStruck = (p: Piece, x: number, y: number, z: number, speed: number): void => {
    this.ruins.struck(p, x, y, z, speed);
  };
  private tick = 0;

  /** One step on. `hands`: what the one who drives here does with theirs; with others on other
   * phones, what each of them does, in the order they stood on the grid. */
  step(hands: Controls | readonly Controls[]): void {
    // what a picture has done since the last step is nothing to the rules: where it had the parts of
    // a vehicle is no place to go by, and what is gone with a part they know before it does
    for (const v of this.vehicles) v.unsettle();
    this.steps('gas' in hands ? [hands] : hands);
    for (const v of this.vehicles) v.rig.prune();
  }

  private steps(all: readonly Controls[]): void {
    this.between.notes();
    this.errands.step();
    this.dt = DT * this.tempo;
    this.slow = Math.max(0, this.slow - STEP);
    this.stalled = Math.max(0, this.stalled - STEP);
    this.time += this.dt;
    const tick = this.tick++;
    if (this.stacks) return this.counted(this.stacks, tick);
    this.swaps.step(this.dt);
    if (!this.waiting) this.count();
    const running = !this.waiting && this.race.running;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]!;
      if (v.asleep) continue;
      if (!v.alive) {
        if (!v.away) v.dead += this.dt;
        // a cat has only the one life here
        if (v.cat || this.mission?.over || this.bout?.over) continue;
        if (v.dead > (v.driven ? 2.2 : 3)) this.revive(i);
        continue;
      }
      const rival = this.drivers[i];
      let c = (v.driven && all[i - this.first]) || IDLE;
      if (this.bout && v.driven) this.starts.hears(v, c.boost);
      if (this.bout) c = this.bout.smash.aims(v, c);
      let foot = 0;
      if (!running) {
        // before the lights are green all one can do is make a noise, and the others do
        if (!this.waiting) foot = rival ? Number(this.race.clock > -1.1) : c.gas;
        if (foot) this.rev(v);
        c = IDLE;
      } else if (rival) {
        // what it does with its hands it decides some forty times a second, each at a time of its own
        if ((tick + i) % HANDS === 0) this.held[i] = rival.drive(v, this.sight(i));
        c = this.held[i] ?? IDLE;
      }
      if (running && this.bout) {
        c = this.bout.tricks.drives(v, c);
        this.bout.roads.step(v, c, this.dt);
      }
      const thump = v.step(this.dt, c, this.footing(v));
      this.find(v);
      if (v === this.me) this.ahead.step();
      // whatever carries it sees to all the rest
      if (v.taken) continue;
      if (!running) v.gas = foot;
      if (thump > 0) this.landed(v, thump);
      this.spray(v, this.shown(v));
      if ((tick + i) % ROUND === 0) v.wake = this.behind(v);
      if (tick % 2) this.tracks.step(this.shown(v), this.bout?.tears.does(v));
      if ((tick + i) % 16 === 0 && v.speed > 60)
        this.startle(v.x + v.vx * 0.2, v.y + v.vy * 0.2, 62);
      this.aim(v, c, (tick + i) % 4 === 0);
      this.lean(v, i, (tick + i) % ROUND === 0);
      if (!running || v.cat) continue;
      if (this.bout) this.finds(v);
      else this.along(i);
      this.wedged(i, c);
      if (c.tow) this.tow(v);
    }
    this.mission?.step(this.dt, tick);
    this.bout?.step(this.dt, tick);
    this.podium?.step(this.dt);
    if (this.world.freezes) this.freezes.step(tick);
    this.bumps();
    if (tick % 2) {
      this.crates.step(this.time, this.floor);
      // whoever drives and is hurt finds what it takes before long
      if (tick % 64 === 1 && !this.bout)
        this.crates.mind(
          this.people.map((v) => ({ v, s: this.entry(v).s })),
          this.world.racing,
        );
      this.healing.step(this.time);
      for (const m of this.mines.step(this.time, this.vehicles, this.floor, this.trips))
        this.trip(m);
    }
    // a shot's way is looked along from end to end, so it may as well be a long one
    if (tick % 2) this.fly(this.dt * 2);
    this.mender.step(this.time);
    for (const p of this.pieces.all) {
      p.step(this.dt, this.floor, this.onStruck, this.world.air);
      if (p.fuse <= 0 && !p.gone) this.burst(p);
      // in an arena nothing lies about but cubes
      else if (this.bout && (p.asleep || p.age > WHOLE)) this.ruins.crumble(p);
    }
    for (const p of this.pieces.spare) this.ruins.crumble(p);
    this.pieces.tidy();
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i]!;
      if (b.at > this.time) continue;
      this.blasts.splice(i, 1);
      this.blast(b.x, b.y, b.z, b.r, b.by);
    }
    for (let i = this.jumpers.length - 1; i >= 0; i--) this.glide(i);
    // what is only there to be looked at goes in steps twice as long
    if (tick % 2) {
      this.ruins.step();
      this.splits.step();
      this.arms.step(this.dt * 2);
      this.lobs.step(this.dt * 2);
      this.fx.step(this.dt * 2);
      this.shows.step(this.dt * 2);
      this.point(this.dt * 2);
      this.veil.step(this.dt * 2);
    }
    this.ears.step(this.dt, tick);
    this.view.step(this.dt);
    if (tick % 8 === 0) this.fx.shown = this.r.shows(this.view.camera());
    // (in a moment one looks at whoever people drive from near by, whatever they have on their heads then)
    if (this.bout?.over && !this.late) this.fines.readies([...this.looks(this.people), ...HATTED]);
    if (this.bout?.over && (this.late += STEP) > CUTS) this.stacks = new Stacks(this);
  }

  /** The round is over: all of it stays as it is, the same on every phone, and there is only how it
   * came out to be looked at. */
  private counted(stacks: Stacks, tick: number): void {
    this.slow = this.stalled = 0;
    stacks.step();
    if (tick % 2) {
      this.fx.step(this.dt * 2);
      this.shows.step(this.dt * 2);
    }
    if (tick % 8 === 0) this.fx.shown = this.r.shows(this.view.camera());
  }

  /** Where along the lap one is, and whether that is on the road. */
  private find(v: Vehicle): void {
    v.near = this.world.course.near(v.x, v.y, v.spot) !== null;
    v.paved = v.near && (Math.abs(v.spot.d) < HALF + 14 || this.world.paved(v.x, v.y));
    // on the lawn of an arena one is as fast as on the road
    v.firm = v.paved || this.bout !== null;
    v.holds = v.road ? 1 : this.world.holds(v.x, v.y);
    this.wading.step(v);
  }

  /** What the wheels of one stand on: the ground, or whoever is under them; the water, if it is one
   * that floats; or a road of its own. */
  footing(v: Vehicle): Floor {
    const floor = v.spec.kind === 'hover' ? this.afloat : this.floor;
    if (v.road && this.bout) return this.bout.roads.under(v.road, floor);
    return this.podium?.under(v, floor) ?? this.rolling.under(v, floor);
  }

  /** The end of a cup: these are the best of all who are lined up, whoever has won it first; `side`:
   * which side that was, where there are any. */
  crowns(best: readonly Make[], side = -1): void {
    this.fresh = false;
    this.podium = new Podium(this, best, side + 1);
  }

  /** Whether one is close behind another that goes the same way. */
  private behind(v: Vehicle): boolean {
    if (v.ahead < 150) return false;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    return this.vehicles.some((o) => {
      if (o === v || !o.alive || o.asleep || o.speed < 150) return false;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const far = dx * c + dy * s;
      if (far < 40 || far > WAKE.long || Math.abs(dy * c - dx * s) > WAKE.wide) return false;
      return o.vx * c + o.vy * s > o.speed * 0.85;
    });
  }

  // ---- the race

  /** The lights, and everyone in their place now and then. */
  private count(): void {
    const { race } = this;
    const [lamps, ran] = [race.lamps, race.running];
    race.clock += this.dt;
    const { x, y } = this.me;
    if (race.running && !ran) {
      this.noise('go', x, y);
      if (this.mission) this.mission.begin();
      else this.news.push({ text: 'GO!', big: true, tone: 'good' });
      for (const v of this.people) this.honk(v, 0.7);
      if (this.bout) this.starts.go();
    } else if (race.lamps > lamps && !race.running) {
      this.noise('lamp', x, y);
      this.news.push({ text: String(4 - race.lamps), big: true });
    }
    if (Math.floor(this.time * 10) !== Math.floor((this.time - this.dt) * 10)) race.rank();
  }

  /** Where each last got anywhere, and for how many seconds there was no more to it. */
  private readonly stays: { x: number; y: number; for: number }[] = [];

  /** One who gets nowhere with the foot down is put back on the road. */
  private wedged(i: number, { gas, brake }: Controls): void {
    const v = this.vehicles[i]!;
    const stay = (this.stays[i] ??= { x: v.x, y: v.y, for: 0 });
    if (Math.hypot(v.x - stay.x, v.y - stay.y) > STUCK.far)
      [stay.x, stay.y, stay.for] = [v.x, v.y, 0];
    else if (gas > 0 || brake) stay.for += this.dt;
    if (stay.for < (v.driven ? STUCK.driver : STUCK.other)) return;
    this.tow(v);
    if (v === this.me && !this.mission?.over)
      this.news.push({ text: this.bout ? 'FREE AGAIN' : 'BACK ON THE ROAD', extra: true });
  }

  /** How one is getting on round the lap. */
  private along(i: number): void {
    const v = this.vehicles[i]!;
    if (!v.alive) return;
    const { race, world } = this;
    const e = race.entries[i]!;
    const way = v.speed > 40 ? Math.cos(turn(world.course.stand(e.s).a, v.a)) : 1;
    const crossed = race.follow(e, v.near ? v.spot : null, way, this.dt);
    if (e.lost > 2) this.tow(v);
    // on a mission all of them are for those who drive
    if (!this.mission || v.driven) this.finds(v);
    if (!crossed || this.mission) return;
    race.rank();
    const mine = v === this.me;
    if (crossed === 'finish') {
      if (mine || e.place < 4) this.flag(mine ? 90 : 40);
      if (v.driven) this.drivers[i] = new Rival(99, { fierce: 0, rough: 0, sharp: 1 });
      if (!mine) return;
      this.noise('finish', v.x, v.y);
      this.news.push({ text: `${nth(e.place)}!`, big: true, tone: e.place < 4 ? 'good' : 'bad' });
      if (e.place < 4) this.bark(v);
    } else if (mine) {
      const lap = race.lap(e);
      this.noise('lap', v.x, v.y);
      this.news.push({ text: lap === race.laps ? 'LAST LAP' : `LAP ${lap}`, big: true });
    }
  }

  /** A crate, if there is one where a vehicle is. */
  private finds(v: Vehicle): void {
    const c = v.alive && this.crates.met(v, v.driven);
    if (c) this.open(v, c);
  }

  /** Paper out of both towers at the line. */
  private flag(n: number): void {
    for (const d of [-1, 1]) {
      const p = this.world.course.stand(0, d * (HALF + 31));
      this.fx.confetti(p.x, p.y, 70, n);
    }
  }

  private sight(i: number): Sight {
    const { world, race, vehicles, mission } = this;
    const e = race.entries[i];
    const { x, y, driven } = vehicles[i]!;
    const driver = this.leads(i);
    const want = berth(i, vehicles.length - 1, race.clock);
    const band =
      e && !mission && !this.bout
        ? pace(e.run - this.entry(driver).run, want, this.about(x, y))
        : 1;
    const home = Boolean(e && e.time !== null);
    return {
      course: world.course,
      racing: world.racing,
      height: this.floor,
      others: vehicles,
      crates: this.crates,
      mines: this.mines,
      driver,
      time: race.clock,
      dt: this.dt * HANDS,
      pace: home ? 0.62 : driven ? 1 : band * this.skill,
      fair: (o) => !home && this.fair(i, o),
    };
  }

  /** Whether one may shoot at another now. */
  private fair(i: number, o: Vehicle): boolean {
    if (o.safe > 0 || !this.foes(this.vehicles[i]!, o)) return false;
    if (this.home(o)) return false;
    if (!o.driven) return true;
    const { time: t, shotAt } = this;
    const at = this.vehicles.indexOf(o);
    let n = 0;
    for (const [k, s] of shotAt.entries()) if (k !== i && s?.at === at && t - s.t < 0.9) n++;
    if (n >= (this.mission ? CATS_AT_ONCE : AT_ONCE)) return false;
    shotAt[i] = { t, at };
    return true;
  }

  private open(v: Vehicle, c: Crate): void {
    const what = this.crates.take(c);
    const { face, rim, sign } = CARGO_LOOKS[what];
    if (this.fx.seen(c.x, c.y)) this.fx.open(c.x, c.y, c.z, [face, face, rim, sign], v.vx, v.vy);
    this.noise(what === 'repair' ? 'mend' : 'crate', c.x, c.y, 0.8);
    this.give(v, what);
  }

  /** All that a vehicle lost flies back to it. */
  mends(v: Vehicle): void {
    v.ablaze = 0;
    this.healing.mend(v, this.time);
  }

  give(v: Vehicle, what: Cargo): void {
    const mine = v === this.me;
    const say = (text: string): void => {
      if (mine) this.news.push({ text, tone: 'good' });
    };
    if (what === 'repair') {
      this.mends(v);
      say('REPAIRED');
    } else if (what === 'boost') {
      v.boost = 1;
      v.surge = 1.1;
      say('BOOST');
    } else if (what === 'rockets' || what === 'mines') {
      const { gives, most } = CARRY[what];
      v[what] = Math.min(most, v[what] + gives);
      say(`+${gives} ${what.toUpperCase()}`);
    } else {
      this.arms.give(v, what);
      // in an arena it says so beside the button for it
      if (!this.bout) say(CALLED[what]);
    }
  }

  /**
   * The arrow over the driver's own vehicle: on the grid, when it has just come back, and whenever
   * others are so near that one could be taken for another.
   */
  private point(dt: number): void {
    const { me } = this;
    const on =
      !this.waiting &&
      me.alive &&
      this.mark.time === null &&
      (!this.race.running ||
        me.age < 3 ||
        (!this.mission &&
          !this.bout &&
          this.vehicles.some(
            (o) => o !== me && o.alive && Math.hypot(o.x - me.x, o.y - me.y) < 150,
          )));
    this.pointed += ((on ? 1 : 0) - this.pointed) * Math.min(1, dt * 9);
  }

  /** Waiting for the lights with a heavy foot: the wheels smoke. */
  private rev(v: Vehicle): void {
    if (v.spec.kind === 'hover') this.wash(v, 0.5);
    if (this.chance() > 0.12 || v.spec.kind !== 'car') return;
    const f = v.spec.feet[2 + Math.floor(this.chance() * 2)]!;
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    this.fx.skid(v.x + c * f.x - s * f.y, v.y + s * f.x + c * f.y, v.z, -c * 60, -s * 60);
  }

  // ---- shooting

  /** Whom a vehicle's gun turns to: the one that is most nearly ahead of it and not far off. */
  private target(v: Vehicle): Prey | null {
    if (this.bout) return this.bout.prey(v);
    if (this.mission) return this.mission.prey(v);
    let best: Vehicle | null = null;
    let least = 1;
    for (const o of this.vehicles) {
      if (o === v || !o.alive || o.safe > 0) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      const off = Math.abs(turn(v.a, Math.atan2(o.y - v.y, o.x - v.x)));
      if (far > 430 || off > (v.driven ? 0.75 : 0.35)) continue;
      const score = off * 0.9 + far / 900;
      if (score < least) [best, least] = [o, score];
    }
    return best;
  }

  /** The gun turns to what it is after; `look`: it is time to see what that is. */
  private aim(v: Vehicle, c: Controls, look: boolean): void {
    const { spec } = v;
    if (this.waiting) return;
    if (look || !v.prey?.alive) v.prey = this.target(v);
    const o = v.prey;
    const { gun } = spec;
    let want = 0;
    let far = 300;
    if (o) {
      far = Math.hypot(o.x - v.x, o.y - v.y);
      // where it will be by the time a round is there
      const t = (far / gun.speed) * (gun.leads ?? 1);
      const x = o.x + (o.vx - v.vx) * t;
      const y = o.y + (o.vy - v.vy) * t;
      want = turn(v.a, Math.atan2(y - v.y, x - v.x));
    }
    const arc = gun.arc ?? Math.PI;
    const most = (gun.swings ?? SWINGS) * this.dt;
    const by = turn(v.aim, Math.max(-arc, Math.min(arc, want)));
    v.aim = turn(0, v.aim + Math.max(-most, Math.min(most, by)));
    // what stands high up looks down on them
    if (LOOKS_DOWN.has(spec.kind) || spec.stride) {
      const down = o ? Math.atan2(v.z + spec.mid - o.z - o.spec.mid, Math.max(40, far)) : 0.05;
      v.dip += (Math.max(-0.2, Math.min(0.9, down)) - v.dip) * Math.min(1, this.dt * 6);
    }
    // there are no guns in an arena
    if (c.fire && v.cool <= 0 && v.armed && !this.bout) {
      v.cool = spec.gun.every;
      this.fire(v, o, far, false);
    }
    const own = this.bout?.tricks.takes(v, c);
    if (!c.big) v.spent = false;
    else if (own) v.spent ||= this.bout!.tricks.press(v, c);
    else if (v.special) this.arms.hold(v);
    else if (!v.spent && v.reload <= 0 && v.rockets > 0 && v.has(spec.big.part)) {
      v.reload = spec.big.every;
      v.rockets--;
      this.fire(v, o, far, true);
    }
    if (c.mine && v.lay <= 0 && v.mines > 0 && !this.bout) {
      v.lay = 0.7;
      v.mines--;
      const back = spec.hull.long + 13;
      const [x, y] = [v.x - Math.cos(v.a) * back, v.y - Math.sin(v.a) * back];
      this.mines.lay(x, y, this.world.height(x, y), v);
      this.noise('mine', x, y, 0.7);
    }
  }

  private fire(v: Vehicle, o: Prey | null, far: number, big: boolean): void {
    const g = big ? v.spec.big : v.spec.gun;
    const slug = g.slug ?? 0;
    const stray = big ? 0 : v.spec.gun.stray * (v.driven || slug ? 1 : 2);
    this.shoot(v, o, far, big, v.a + v.aim + (this.roll() - 0.5) * 2 * stray);
  }

  /** A round or a rocket leaves a vehicle that way. */
  shoot(v: Vehicle, o: Prey | null, far: number, big: boolean, a: number): void {
    const g = big ? v.spec.big : v.spec.gun;
    const slug = g.slug ?? 0;
    const [x, y, z] = v.muzzle(g);
    // for show it leaves the gun where that is seen
    const [px, py] = v === this.me ? this.ahead.at(x, y) : [x, y];
    const stray = big ? 0 : v.spec.gun.stray;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    // down to the middle of what it aims at, or to the road some way off
    const to = o ? o.z + o.spec.mid : v.z + 9;
    const drop = (to - z) / Math.max(60, o ? far : 330) + (this.roll() - 0.5) * stray;
    this.shots.push({
      x,
      y,
      z,
      vx: dx * g.speed + v.vx,
      vy: dy * g.speed + v.vy,
      vz: drop * g.speed,
      life: slug ? LOBBED / g.speed : big ? 1.3 : 0.5,
      from: v,
      r: big ? v.spec.big.r : v.spec.gun.bite * (v.driven || slug ? 1 : NIBBLE),
      hurt: big ? 0 : v.spec.gun.hurt * this.power(v),
      rocket: big,
      target: big && v.spec.kind !== 'tank' ? o : null,
      slug,
      offX: px - x,
      offY: py - y,
    });
    if (slug) spit(this.fx, px, py, z, dx, dy, slug);
    else this.fx.flash(px, py, z, dx, dy, v.vx, v.vy);
    const loud = v === this.me ? 1 : 0.42;
    if (big) this.noise('rocket', x, y, loud);
    else this.noise(slug ? 'slug' : v.spec.gun.hurt > 1.5 ? 'thump' : 'gun', x, y, loud);
    if (slug && !big) return;
    if (!big) {
      // a spent case, over the side
      const s = this.chance() * 30 + 40;
      this.fx.shell(px - dx * 14, py - dy * 14, z, v.vx + dy * s, v.vy - dx * s);
      return;
    }
    v.knock(v.x, v.y, -dx * 22 * v.spec.mass, -dy * 22 * v.spec.mass);
    if (v === this.me) this.fx.shake += 1.6;
    for (let i = 0; i < 6; i++) this.fx.skid(px - dx * 6, py - dy * 6, z - 6, v.vx - dx * 90, v.vy);
  }

  /** How much of a round's harm those of a vehicle do: rivals and cats shoot a great deal. */
  private power(v: Vehicle): number {
    if (v.driven) return 1;
    return this.mission ? this.mission.power(v) : GENTLE;
  }

  /** The first thing on the way from one place to another; vehicles are no matter to what goes
   * `through` them. */
  meet(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    from: Vehicle,
    through = false,
  ): Met | null {
    let best: Met | null = null;
    const nearer = (t: number): boolean => !best || t < best.t;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const long = Math.hypot(bx - ax, by - ay) / 2 + 1;
    this.world.near(mx, my, long, (s) => {
      const h = s.way(ax, ay, az, bx, by, bz);
      if (h && nearer(h.t)) best = { t: h.t, kind: 'thing', s };
    });
    for (const s of this.pieces.all) {
      if (s.gone) continue;
      const h = s.way(ax, ay, az, bx, by, bz);
      if (h && nearer(h.t)) best = { t: h.t, kind: 'piece', s };
    }
    const crate = this.crates.way(ax, ay, az, bx, by, bz);
    if (crate && nearer(crate.t)) best = { ...crate, kind: 'crate' };
    const mine = this.mines.way(ax, ay, az, bx, by, bz);
    if (mine && nearer(mine.t)) best = { ...mine, kind: 'mine' };
    for (const v of this.vehicles) {
      if (through || !v.alive || v.away || !this.foes(from, v)) continue;
      if (Math.hypot(v.x - mx, v.y - my) > long + 70 + v.spec.hull.wide) continue;
      const load = this.bout?.meets(v, ax, ay, az, bx, by, bz) ?? Infinity;
      if (load <= 1 && nearer(load)) best = { t: load, kind: 'load', v };
      for (const s of v.settle().parts) {
        if (s.gone || v.spec.safe.includes(s.part.name)) continue;
        const h = s.way(ax, ay, az, bx, by, bz);
        if (h && nearer(h.t)) best = { t: h.t, kind: 'part', s, v };
      }
    }
    const heap = this.bout?.piled(from, ax, ay, az, bx, by, bz) ?? Infinity;
    if (heap <= 1 && nearer(heap)) best = { t: heap, kind: 'heap' };
    if (!best && bz <= 12) {
      const floor = this.world.surface(bx, by);
      if (bz <= floor)
        best = { t: az > bz ? Math.max(0, (az - floor) / (az - bz)) : 1, kind: 'ground' };
    }
    return best;
  }

  /** Every shot in the air so many seconds on. */
  private fly(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      s.life -= dt;
      if (s.rocket) this.seek(s, dt);
      const { x, y, z } = s;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.offX *= 0.8;
      s.offY *= 0.8;
      const met = this.meet(x, y, z, s.x, s.y, s.z, s.from);
      if (!met && s.life > 0) continue;
      this.shots.splice(i, 1);
      const t = met?.t ?? 1;
      const v = Math.hypot(s.vx, s.vy, s.vz);
      const [dx, dy, dz] = [s.vx / v, s.vy / v, s.vz / v];
      const at: Vec3 = [
        x + (s.x - x) * t + dx * 0.7,
        y + (s.y - y) * t + dy * 0.7,
        z + (s.z - z) * t + dz * 0.7,
      ];
      if (s.rocket) this.blast(...at, s.r, s.from);
      else if (met) this.hit(met, at, dx, dy, s);
      if (s.slug && !s.rocket) splat(this.fx, ...at, s.slug);
    }
  }

  private seek(s: Shot, dt: number): void {
    if (this.fx.seen(s.x, s.y)) {
      const [x, y] = [s.x + s.offX, s.y + s.offY];
      if (s.slug) glitter(this.fx, x, y, s.z, s.slug);
      else this.fx.trail(x, y, s.z);
    }
    const o = s.target;
    if (!o?.alive) return;
    const v = Math.hypot(s.vx, s.vy);
    const far = Math.hypot(o.x - s.x, o.y - s.y);
    const a = Math.atan2(s.vy, s.vx);
    const t = far / v;
    const off = turn(a, Math.atan2(o.y + o.vy * t - s.y, o.x + o.vx * t - s.x));
    if (Math.abs(off) > 1.2) return;
    const b = a + Math.max(-2.6 * dt, Math.min(2.6 * dt, off));
    s.vx = Math.cos(b) * v;
    s.vy = Math.sin(b) * v;
    s.vz += ((o.z + o.spec.mid - s.z) / Math.max(t, 0.08) - s.vz) * Math.min(1, dt * 8);
  }

  /** A round found something. */
  private hit(met: Met, [x, y, z]: Vec3, dx: number, dy: number, s: Shot): void {
    const seen = this.fx.seen(x, y);
    if (met.kind === 'mine') {
      met.mine.fuse = 0;
      return;
    }
    if (met.kind === 'crate') {
      this.spoil(met.crate, s.from);
      return;
    }
    if (met.kind === 'ground') {
      if (!seen) return;
      if (this.world.wet(x, y)) {
        this.fx.plop(x, y, z);
        this.world.ripple(x, y, 15, 0.6, this.time);
        return;
      }
      const m = this.world.land.top(x, y);
      for (let i = 0; i < 2; i++) this.fx.dust(x, y, z, m, 4);
      this.fx.chip(x, y, z, m, dx * 40, dy * 40, 0.7);
      return;
    }
    // these are only there where nothing flies but rockets
    if (met.kind === 'heap' || met.kind === 'load') return;
    if (met.kind === 'part' && met.v.safe > 0) {
      this.fx.sparks(x, y, z, 2, -dx * 60, -dy * 60);
      return;
    }
    const { s: solid } = met;
    const fly = this.ruins.crumbs(solid, 7, -dx * 50, -dy * 50);
    let metal = false;
    const told: Told = (px, py, pz, m) => {
      metal ||= tough(m) > 1.2;
      if (seen) fly(px, py, pz, m);
    };
    const lost = solid.bite(x, y, z, s.r, this.scraps(solid, x + dx * 5, y + dy * 5, z, 80, told));
    if (seen && (metal || !lost)) this.fx.sparks(x, y, z, 4, -dx * 60, -dy * 60);
    if (!lost) return;
    solid.blowX = dx * 60;
    solid.blowY = dy * 60;
    if (met.kind === 'part') {
      const open = this.mission?.open(met.v, s.from) ?? 1;
      met.v.strain += met.v.spec.frail.round * s.hurt * open;
      if (met.v === this.me || s.from === this.me) this.noise('hit', x, y, 0.6);
      this.hurt(met.v, met.s);
      if (met.v.done) this.wreck(met.v, s.from);
      return;
    }
    const { model } = solid;
    if (met.kind === 'piece') met.s.push(x, y, z, dx * 1.4, dy * 1.4, 0.4);
    if (model.kind.tough) {
      if (met.kind === 'thing' && this.ruins.batter(solid, s.hurt, s.from)) return;
    } else if (model.kind.bursts && solid.left < model.count * 0.94) {
      this.goUp(solid, met.kind === 'piece' ? 0 : 0.05, s.from);
      return;
    }
    // a crate with half its boards gone does not hold together any more
    if (model.kind.hold === 'loose' && solid.left < model.count * 0.5 && solid.left < 9000) {
      this.ruins.crumble(solid);
      return;
    }
    this.mender.mend(solid, met.kind === 'piece' ? 'most' : 'floor');
  }

  /** What a thing loses, that `told` is told of, is cubes in an arena, that fly so hard from there. */
  private scraps(s: Solid, x: number, y: number, z: number, hard: number, told?: Told): Told {
    return this.bout?.scrap.from(s, x, y, z, hard, told) ?? told ?? NOBODY;
  }

  /** The same for what a vehicle drives out of it, and takes along. */
  private drives(s: Solid, vx: number, vy: number, told?: Told): Told {
    return this.bout?.scrap.along(s, vx, vy, told) ?? told ?? NOBODY;
  }

  /** A crate was shot: nobody gets what is in it, unless it goes up. */
  spoil(c: Crate, by: Vehicle): void {
    const what = this.crates.take(c);
    const { face, rim, sign } = CARGO_LOOKS[what];
    if (what === 'rockets' || what === 'mines') {
      this.blast(c.x, c.y, c.z, 15, by);
      return;
    }
    if (this.fx.seen(c.x, c.y)) this.fx.open(c.x, c.y, c.z, [face, face, rim, sign], 0, 0);
    this.noise('crate', c.x, c.y, 0.5);
  }

  /** So much of what a vehicle's frame can take is gone, less of a heavy one's; a rival does less. */
  harm(v: Vehicle, much: number, by: Vehicle | null): void {
    if (!v.alive || v.safe > 0) return;
    v.strain += (much * this.bears(v, by)) / Math.sqrt(v.spec.mass);
    if (v.done) this.wreck(v, by);
  }

  /** A part of a vehicle lost blocks: it may come off, and what is left needs a new picture. */
  hurt(v: Vehicle, s: RigPart): void {
    if (s.gone) return;
    const { core, vital, feet } = v.spec;
    const { name } = s.part;
    // nobody limps in an arena: wheels stay on there
    const main =
      name === core.part ||
      vital.includes(name) ||
      (this.bout !== null && feet.some((f) => f.part === name));
    if (!main && s.left < s.model.count * 0.6) this.tear(v, s);
    else this.mender.mend(s, 'most');
  }

  /** A part comes off and flies. What hangs on it goes with it, but for some that go otherwise. */
  tear(v: Vehicle, s: RigPart, hard = 1, but: readonly string[] = []): void {
    if (s.gone) return;
    v.settle();
    for (const o of v.rig.parts)
      if (o.on === s && !but.includes(o.part.name)) this.tear(v, o, hard, but);
    if (s.part.name === 'dog') {
      this.jump(v, s);
      return;
    }
    const p = this.pieces.fromSolid(s);
    const [ox, oy] = [p.px - v.x, p.py - v.y];
    const l = Math.hypot(ox, oy) || 1;
    p.vx = v.vx * 0.9 + (ox / l) * 90 * hard + (this.roll() - 0.5) * 60;
    p.vy = v.vy * 0.9 + (oy / l) * 90 * hard + (this.roll() - 0.5) * 60;
    p.vz = 90 + this.roll() * 110 * hard;
    p.wx = (this.roll() - 0.5) * 14;
    p.wy = (this.roll() - 0.5) * 14;
    p.wz = (this.roll() - 0.5) * 9;
    if (v === this.me) this.fx.shake += 3;
  }

  /** The dog is out: up it goes, and down on its parachute. */
  private jump(v: Vehicle, s: RigPart): void {
    this.jumpers.push({
      h: s.h,
      hat: this.finery.head(v),
      ...{ name: v.name, team: v.team },
      x: s.x,
      y: s.y,
      z: s.z,
      vx: v.vx * 0.35,
      vy: v.vy * 0.35 + 30,
      vz: 165,
      age: 0,
    });
    s.gone = true;
  }

  private glide(i: number): void {
    const j = this.jumpers[i]!;
    j.age += this.dt;
    const open = j.age > 0.4;
    j.vz = open ? Math.max(j.vz - FALL * this.dt * 0.7, -38) : j.vz - FALL * this.dt;
    const keep = Math.exp(-1.2 * this.dt);
    j.vx *= keep;
    j.vy *= keep;
    j.x += j.vx * this.dt;
    j.y += j.vy * this.dt;
    j.z += j.vz * this.dt;
    if (j.z > this.world.height(j.x, j.y) + 2) return;
    for (let k = 0; k < 6; k++) this.fx.dust(j.x, j.y, 3, M.puff, 6);
    this.jumpers.splice(i, 1);
  }

  /** A vehicle goes up: pieces everywhere, wheels bowling off, a dog under a parachute. `how`: what is
   * said of it. */
  wreck(v: Vehicle, by: Vehicle | null = null, how = 'BLOWN UP'): void {
    if (!v.alive || this.mission?.holds(v, by)) return;
    v.dead = 0;
    if (by && by !== v && !by.cat) {
      const who = this.now(by);
      this.entry(who).wrecks++;
      this.did(who, 'wreck');
      const more = HOWS[how];
      if (more) this.did(who, more);
    }
    this.mission?.felled(v, by);
    this.bout?.spills(v, by);
    if (v === this.me) {
      this.felt = Math.max(this.felt, 1);
      const who = by && by !== v ? by : null;
      const text = who ? `${how} BY ${this.called(who)}` : how;
      this.news.push({ text, tone: 'bad', ...(who && { who }) });
      this.slow = 0.85;
      if (who) this.crows(this.now(who), 0.8);
    }
    if (by?.driven && by !== v && !this.mission) {
      // it pays: a rocket for the one it took, and something in the tank
      if (!this.bout) by.rockets = Math.min(CARRY.rockets.most, by.rockets + 1);
      by.boost = Math.min(1, by.boost + 0.5);
    }
    if (by && by !== v && by === this.me && !this.mission) {
      this.news.push({ text: `${this.called(v)} ${how}`, tone: 'good', who: v });
      this.crows(by);
      // time holds its breath, when it is near enough to look at and not every time
      const near = Math.hypot(v.x - by.x, v.y - by.y) < 330;
      if (near && this.time - this.slowed > 7) {
        this.slow = 0.5;
        this.slowed = this.time;
      }
    } else if (by && by !== v && by !== this.me && v !== this.me) this.honk(by, 0.8);
    v.settle();
    const { x, y } = v;
    const { core, vital, mass, kind } = v.spec;
    // what is built as high as a house does not fly off in one: that goes to pieces too
    const lumps = kind === 'post' || kind === 'beast' ? [core.part, ...vital] : [core.part];
    for (const s of v.rig.parts)
      if (!lumps.includes(s.part.name)) this.tear(v, s, kind === 'post' ? 1 : 1.8, lumps);
    for (const name of lumps)
      this.smash(v, v.rig.part(name), mass > 12 && kind !== 'post' ? 16 : 11);
    // (its blast is a step later: with all it had on it that was more than fits into one picture)
    this.later(NEXT, x, y, v.z + 9, mass < 1 ? 15 : mass < 3 ? 23 : 28, by);
  }

  /** A part of a vehicle goes to so many pieces, all over the place. */
  private smash(v: Vehicle, body: RigPart, n: number): void {
    if (body.gone) return;
    const { x, y } = v;
    const [vx, vy] = [v.vx, v.vy];
    const { vol } = body;
    const at = body.m.slice();
    this.errands.do(
      {
        kind: 'shatter',
        cells: vol.cells.slice(),
        size: [vol.sx, vol.sy, vol.sz],
        n,
        seed: Math.floor(this.time * 100),
      },
      ({ bits }) => {
        body.gone = true;
        for (const b of bits) {
          const p = this.pieces.fromBit(b, at, 1, {}, body.under);
          [p.per, p.by] = [body.per, body.by];
          const [ox, oy] = [p.px - x, p.py - y];
          const l = Math.hypot(ox, oy) || 1;
          const out = 40 + this.roll() * 95;
          p.vx = vx * 0.6 + (ox / l) * out;
          p.vy = vy * 0.6 + (oy / l) * out;
          p.vz = 90 + this.roll() * 130;
          p.wx = (this.roll() - 0.5) * 16;
          p.wy = (this.roll() - 0.5) * 16;
          p.wz = (this.roll() - 0.5) * 10;
        }
      },
    );
  }

  /** The one that drives now what this one drove, if it was blown up since. A cat never is. */
  now(v: Vehicle): Vehicle {
    return v.cat ? v : this.vehicles.find((o) => o.name === v.name)!;
  }

  /** It is a moment to look at: time all but stops. */
  behold(much: number): void {
    this.slow = Math.max(this.slow, much);
    this.slowed = this.time;
  }

  /** A blow that whoever drives is to feel: time all but stands still for the blink of an eye. */
  stalls(much: number): void {
    this.stalled = Math.max(this.stalled, much);
  }

  /** Where one is put back: on the racing line, or beside it where someone is there already. */
  private spare(i: number): Stand {
    const { course, racing } = this.world;
    const e = this.race.entries[i]!;
    const s = (e.s = this.mission?.back(i) ?? e.s);
    const lanes = [racing(s), -34, 0, 34];
    const room = (d: number): number => {
      const p = course.stand(s, d);
      let least = 90;
      for (const o of this.vehicles)
        if (o !== this.vehicles[i] && o.alive)
          least = Math.min(least, Math.hypot(o.x - p.x, o.y - p.y));
      return this.world.height(p.x, p.y) < -4 ? least * 0.5 : least;
    };
    let best = lanes[0]!;
    for (const d of lanes) if (room(d) > room(best) + 12) best = d;
    return course.stand(s, best);
  }

  /** Back on the road, whole again, about where it was; one that the pack has left far behind while
   * it was gone is let in again at the back of it, where the driver does not look. */
  private revive(i: number): void {
    const v = this.vehicles[i]!;
    const e = this.race.entries[i]!;
    const { run } = v.driven ? e : this.entry(this.leads(i));
    if (!this.mission && !this.bout && e.time === null && e.run < run - LEFT) {
      e.run = run - LEFT;
      e.s = this.world.course.wrap(e.run);
    }
    for (const s of v.rig.parts) s.free(this.r);
    const p = this.bout?.back(i) ?? this.spare(i);
    const n = this.build(e.make, p.x, p.y, p.a, this.sides.coat(v));
    n.driven = v.driven;
    if (this.bout) {
      this.bout.joins(n, i);
      this.bout.returns(n, v);
      if (!this.bout.tricks.row(n) && !this.lacks('arms'))
        this.arms.give(n, 'missile', ARMED.again);
    }
    n.z += 14;
    n.vx = Math.cos(p.a) * 110;
    n.vy = Math.sin(p.a) * 110;
    n.boost = 0.5;
    n.surge = 0.7;
    n.safe = SAFE;
    // what it had left it has still, and one to begin with
    if (!this.bout) n.rockets = Math.max(1, Math.min(v.rockets, v.spec.big.holds));
    n.mines = v.mines;
    this.vehicles[i] = n;
    this.drivers[i]?.reset();
    // from behind it another way is looked at, too
    if (this.bout && i === this.mine) this.view.jump();
    for (let k = 0; k < 10; k++) this.fx.dust(p.x, p.y, 4, M.puff, 11);
  }

  /** One is put back on the road: far off it for a while, or its driver asked for it. */
  tow(v: Vehicle): void {
    if (!v.alive) return;
    const i = this.vehicles.indexOf(v);
    const p = this.bout?.beside(v) ?? this.spare(i);
    Object.assign(v, { x: p.x, y: p.y, a: p.a, vx: 0, vy: 0, vz: 0, spin: 0, safe: SAFE });
    v.z = this.world.height(p.x, p.y) + 10;
    if (this.stays[i]) this.stays[i].for = 0;
    this.race.entries[i]!.lost = 0;
    this.drivers[i]?.reset();
    if (v === this.me) this.view.jump();
  }

  // ---- blasts

  /** Whether one sets a mine off: no dog does those of its friends. */
  private readonly trips = (m: Mine, v: Vehicle): boolean =>
    ((!this.mission && !this.bout) || this.foes(m.by, v)) && this.mines.under(m, v);

  /** A mine goes up: whoever drove over it loses the wheel that is nearest, and jumps. */
  private trip(m: Mine): void {
    for (const v of this.vehicles) {
      if (!v.alive || v.safe > 0 || !this.trips(m, v)) continue;
      let near: RigPart | null = null;
      let least = Infinity;
      for (const f of v.spec.feet) {
        if (!f.part || !v.has(f.part)) continue;
        const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
        const far = Math.hypot(v.x + c * f.x - s * f.y - m.x, v.y + s * f.x + c * f.y - m.y);
        if (far < least) [near, least] = [v.rig.part(f.part), far];
      }
      if (near) this.tear(v, near, 1.3);
    }
    this.blast(m.x, m.y, m.z + 2, 14, m.by);
  }

  /** The place in the list of whoever did something, for what comes of that; -1 for nobody. */
  who(by: Vehicle | null): number {
    return by ? this.vehicles.indexOf(by) : -1;
  }

  /** Something that bursts was hit: it goes up in a moment. */
  goUp(s: Solid, after: number, by: Vehicle | null = null): void {
    if (s.gone) return;
    if (by) s.by = this.who(by);
    this.bout?.scrap.all(s, 0, 0);
    const on = this.vehicles[s.by];
    const seen = this.bursts.goes(s, (on?.vx ?? 0) * 0.5, (on?.vy ?? 0) * 0.5);
    if (!seen) this.ruins.bits(s, 0, 0, 1.7);
    this.world.remove(s);
    s.gone = true;
    if (s.model.kind.sparks) this.shows.lets(s.x, s.y, s.z + 20);
    this.later(after, s.x, s.y, s.z, s.model.kind.bursts ?? 16, by);
  }

  /** There is a blast there in so many seconds. */
  later(after: number, x: number, y: number, z: number, r: number, by: Vehicle | null): void {
    this.blasts.push({ at: this.time + after, x, y, z, r, by });
  }

  private burst(p: Piece): void {
    this.bout?.scrap.all(p, p.vx, p.vy);
    p.gone = true;
    if (p.model.kind.sparks) this.shows.lets(p.x, p.y, p.z);
    // in an arena it is still the work of whoever set it off
    const by = this.bout ? this.vehicles[p.by] : null;
    this.blast(p.x, p.y, p.z, p.model.kind.bursts ?? 16, by ?? null);
  }

  /** A blast: fire, and all that comes of it. */
  blast(
    x: number,
    y: number,
    z: number,
    r: number,
    by: Vehicle | null = null,
    not?: Vehicle,
  ): void {
    // in water it is that which flies
    const wet = z < r && this.world.wet(x, y) > 0;
    this.fx.blast(x, y, z, r, wet ? M.foam : this.world.land.top(x, y), matters(this, x, y, by));
    this.noise('blast', x, y, Math.min(1, r / 22));
    if (wet) this.spout(x, y, r);
    this.blow(x, y, z, r, by, not);
  }

  /** Something goes up near the driver, only to be looked at: for a test of what a phone can draw. */
  staged(): void {
    const { me, world } = this;
    const a = this.chance() * Math.PI * 2;
    const far = 45 + this.chance() * 130;
    const [x, y] = [me.x + Math.cos(a) * far, me.y + Math.sin(a) * far];
    this.fx.blast(x, y, world.surface(x, y), 17, world.land.top(x, y));
    this.noise('blast', x, y, 0.8);
  }

  /** Birds fly up from whatever comes near or goes up. */
  private startle(x: number, y: number, r: number): void {
    const off = this.world.startle(x, y, r, this.time);
    if (off && this.fx.seen(off.x, off.y)) this.noise('flutter', off.x, off.y);
  }

  /** Water is thrown up there. */
  private spout(x: number, y: number, r: number): void {
    if (this.fx.seen(x, y)) this.fx.spout(x, y, SURFACE, r);
    for (const [wide, late] of [
      [r * 6, 0],
      [r * 4.4, 0.22],
    ] as const)
      this.world.ripple(x, y, wide, 1, this.time + late);
    this.noise('splash', x, y, Math.min(1, r / 22));
  }

  /** Somebody who weighs a great deal comes down there: all that a blast does, without the fire.
   * `pressed`: the hole is a bowl, so much flatter than one a blast makes. */
  stomp(x: number, y: number, r: number, by: Vehicle, pressed?: number): void {
    const { world, fx } = this;
    const z = world.height(x, y);
    if (world.wet(x, y)) this.spout(x, y, r);
    else quake(fx, x, y, z, r, world.land.top(x, y));
    fx.jolt(x, y, 3 + r * 0.32);
    this.noise('land', x, y);
    this.noise('fall', x, y);
    this.blow(x, y, z + 4, r, by, by, pressed);
  }

  /** There is a hole from now on, so big, in ground that is so high; `pressed`: a bowl, so much
   * flatter than a ball. */
  digs(x: number, y: number, floor: number, r: number, pressed?: number): void {
    const { land, freezes } = this.world;
    const dig = { x, y, z: floor + r * 0.42 * (pressed ?? 1), r };
    const is = land.dig(pressed ? { ...dig, pressed } : dig);
    if (freezes) this.freezes.dug(is);
    this.r.marks.rub(x, y, r);
  }

  /** What a blow of any kind does: a hole in the ground, blocks out of all that stands about, what
   * is loose thrown off. */
  private blow(
    x: number,
    y: number,
    z: number,
    r: number,
    by: Vehicle | null,
    not?: Vehicle,
    pressed?: number,
  ): void {
    const floor = this.world.height(x, y);
    const { world, fx } = this;
    this.mines.shake(x, y, r * 2);
    if (z - floor < r * 0.8) {
      this.digs(x, y, floor, r, pressed);
    }
    world.scare(x, y, r * 5);
    this.startle(x, y, r * 15);
    this.gust(x, y, r);
    this.bout?.scrap.blast(x, y, z, r, by);
    this.bout?.great?.blown?.(x, y, z, r, by);
    this.arms.missiles.shaken(x, y, z, r * SETS_OFF);
    this.ruins.shatter(x, y, z, r);
    const hard = 110 + r * 5;
    let crumbs = 230 * fx.much(x, y);
    let big = 1;
    const seen = fx.seen(x, y);
    const fling = (px: number, py: number, pz: number, m: number): void => {
      if (!seen || crumbs <= 0 || this.chance() > 0.15 * cube(big)) return;
      crumbs--;
      const l = Math.hypot(px - x, py - y) || 1;
      const v = 60 + this.chance() * 120;
      fx.chip(px, py, pz, m, ((px - x) / l) * v, ((py - y) / l) * v, 1.3, big);
    };
    const who = this.who(by);
    world.near(x, y, r * 1.8, (s) => {
      const [dx, dy] = [s.x - x, s.y - y];
      const far = Math.hypot(dx, dy) || 1;
      [s.blowX, s.blowY] = [(dx / far) * 160, (dy / far) * 160];
      s.by = who;
      const { hold, bursts, launches } = s.model.kind;
      if (launches) {
        this.ruins.batter(s, 1, by);
        return;
      }
      big = s.model.scale;
      const told = this.scraps(s, x, y, z, hard, fling);
      const lost = s.bite(x, y, z, r * (hold === 'soft' ? 1.7 : 1.25), told);
      if (s.model.kind.tough) {
        // so near to it, and so big: a rocket is worth a good many rounds
        const near = Math.max(0, 1 - Math.max(0, far - s.reach * 0.6) / (r * 1.8));
        if (this.ruins.batter(s, BLOWN * (r / 17) * near, by)) return;
      } else if (bursts) {
        if (far < r * 2.4) this.goUp(s, 0.08 + this.roll() * 0.14, by);
        return;
      }
      if (hold === 'loose' && far < r * 1.9 + 12) {
        if (s.left < s.model.count * 0.45) {
          this.ruins.crumble(s);
          return;
        }
        const p = this.loosen(s);
        if (lost) this.mender.mend(p, 'most');
        this.throwOff(p, x, y, z, r);
      } else if (lost) this.mender.mend(s, 'floor');
    });
    for (const p of this.pieces.all) {
      if (p.gone || Math.hypot(p.px - x, p.py - y, p.pz - z) > r * 2.6) continue;
      big = p.model.scale;
      if (by) p.by = who;
      if (p.bite(x, y, z, r * 0.8, this.scraps(p, x, y, z, hard, fling)))
        this.mender.mend(p, 'most');
      this.throwOff(p, x, y, z, r);
      if (p.model.kind.bursts) p.fuse = Math.min(p.fuse, 0.1 + this.roll() * 0.2);
    }
    big = 1;
    // a rival's bites less out of whoever drives, as its rounds do
    const deep = by && !by.driven ? 0.62 * 0.8 : 0.62;
    for (const v of this.vehicles) {
      if (v === not || !v.alive || v.away || v.safe > 0) continue;
      const bears = this.bears(v, by);
      // in an arena one drives right into what goes up: that only throws one about
      const own = this.bout !== null && by === v;
      const [dx, dy] = [v.x - x, v.y - y];
      const far = Math.hypot(dx, dy) || 1;
      const reach = r * 1.5 + v.spec.hull.long;
      const c = Math.cos(v.a);
      const s = Math.sin(v.a);
      const front = (-dx * c - dy * s) / far;
      const side = (dx * s - dy * c) / far;
      // the wave rocks it on its springs from some way off
      const rock = (pow(Math.max(0, 1 - far / (r * 9)), 1.5) * (r / 17)) / Math.sqrt(v.spec.mass);
      if (rock > 0) v.toss(40 * rock, -front * 4.4 * rock, side * 5.4 * rock);
      // a tank's barrel reaches far out of it, and a mech is tall
      const tall = Math.max(80, v.spec.hull.high);
      if ((!bears && !own) || far > r + 90 || Math.abs(v.z + v.spec.mid - z) > tall) continue;
      if (!own) {
        this.bout?.blown(v, x, y, z, r, by);
        const bite = r * (v.driven ? deep : 0.62) * (this.bout?.covers(v) ?? 1);
        let lost = 0;
        for (const s of v.settle().parts) {
          if (s.gone || v.spec.safe.includes(s.part.name)) continue;
          [s.blowX, s.blowY] = [(dx / far) * 90, (dy / far) * 90];
          s.by = who;
          const n = s.bite(x, y, z, bite, this.scraps(s, x, y, z, hard, fling));
          lost += n;
          if (n) this.hurt(v, s);
        }
        v.strain += v.spec.frail.blast * bears * (r / 17) * Math.min(1, lost / 300);
      }
      const k = Math.max(0, 1 - far / reach) * (r / 17) * (own ? OWN : 1);
      v.knock(x, y, (dx / far) * 170 * k, (dy / far) * 170 * k);
      v.toss(
        (130 * k) / v.spec.mass,
        ((-front * far) / v.spec.hull.long) * ((2.6 * k) / v.spec.mass),
        ((side * far) / v.spec.hull.wide) * ((1.8 * k) / v.spec.mass),
      );
      if (v === this.me) this.felt = Math.max(this.felt, 0.4 + k * 0.6);
      if (v.done) this.wreck(v, by);
    }
  }

  /** The wave of air a blast sends out: trees sway and lose leaves, whatever hangs in the air is
   * blown along, and the picture itself is knocked. */
  private gust(x: number, y: number, r: number): void {
    const { world, fx, view } = this;
    world.gust(x, y, r, this.time);
    const far = Math.hypot(fx.eye.x - x, fx.eye.y - y) || 1;
    const k = Math.max(0, 1 - far / 620) * r * 0.42;
    view.knock(((fx.eye.x - x) / far) * k, ((fx.eye.y - y) / far) * k);
    for (const j of this.jumpers) {
      const [dx, dy] = [j.x - x, j.y - y];
      const d = Math.hypot(dx, dy) || 1;
      const push = Math.max(0, 1 - d / (r * 9)) * 150;
      j.vx += (dx / d) * push;
      j.vy += (dy / d) * push;
      j.vz += push * 0.4;
    }
    if (!fx.seen(x, y)) return;
    let trees = 0;
    world.near(x, y, r * 6, (s) => {
      const { sways } = s.model.kind;
      if (!sways) return;
      trees++;
      const [dx, dy] = [s.x - x, s.y - y];
      const d = Math.hypot(dx, dy) || 1;
      const near = 1 - d / (r * 6 + s.reach);
      const v = 40 + 90 * near;
      this.shed(s, Math.round((3 + 13 * near) / sways), (dx / d) * v, (dy / d) * v);
    });
    if (trees) this.noise('leaves', x, y, Math.min(1, 0.3 + trees / 12));
  }

  /** So many leaves come off what grows there. It keeps its own: nobody will count. */
  private shed(s: Solid, n: number, vx: number, vy: number): void {
    const { vol, m, model } = s;
    for (let i = n * 7; i > 0 && n > 0; i--) {
      const at = Math.floor(this.chance() * vol.cells.length);
      const stuff = vol.cells[at]!;
      if (!LEAFY.has(stuff)) continue;
      n--;
      const a = (at % vol.sx) + 0.5;
      const b = (Math.floor(at / vol.sx) % vol.sy) + 0.5;
      const c = Math.floor(at / vol.sx / vol.sy) + 0.5;
      this.fx.chip(
        m[0]! * a + m[4]! * b + m[12]!,
        m[1]! * a + m[5]! * b + m[13]!,
        m[10]! * c + m[14]!,
        stuff,
        vx,
        vy,
        0.6,
        model.scale,
      );
    }
  }

  /** What stood there is loose from now on. */
  loosen(s: Solid, kind = s.model.kind): Piece {
    if (s.model.kind.spouts) this.ruins.spout(s);
    const p = this.pieces.fromSolid(s, kind);
    this.world.remove(s);
    return p;
  }

  private throwOff(p: Piece, x: number, y: number, z: number, r: number): void {
    const [dx, dy, dz] = [p.px - x, p.py - y, p.pz - z];
    const far = Math.hypot(dx, dy, dz) || 1;
    const k = Math.max(0, 1 - far / (r * 3.2)) * (r / 17);
    const v = (260 * k) / (1 + p.mass * 1.4);
    p.asleep = false;
    p.vx += (dx / far) * v;
    p.vy += (dy / far) * v;
    p.vz += v * (0.55 + this.roll() * 0.4);
    p.wx += (this.roll() - 0.5) * 16 * k;
    p.wy += (this.roll() - 0.5) * 16 * k;
    p.wz += (this.roll() - 0.5) * 8 * k;
  }

  // ---- driving into things

  /** A vehicle against everything that stands or lies about it; `look`: see anew what that is. */
  private lean(v: Vehicle, i: number, look: boolean): void {
    if (v.spec.kind === 'post' || v.z > (v.tuned ? this.world.high + HIGHER : 45)) return;
    const { long, wide } = v.spec.hull;
    const round = (this.round[i] ??= []);
    if (look) {
      round.length = 0;
      this.world.near(v.x, v.y, Math.hypot(long, wide) + ROUND * 6, (s) => {
        if (s.model.kind.hold !== 'none') round.push(s);
      });
    }
    for (const s of round) {
      if (s.gone) continue;
      const { hold, hollow, snaps, tough } = s.model.kind;
      if (hollow) this.ruins.hold(v, s);
      const t = touch(v, s);
      if (!t) continue;
      if (hold === 'soft') this.brush(v, s, t.x, t.y, t.z);
      else if (this.bout?.smash.through(v, s, t)) continue;
      else if (hold === 'loose') this.shove(v, this.loosen(s), t.x, t.y, t.z, t.nx, t.ny, t.v);
      else if ((hollow || (this.bout && !tough)) && this.enter(v, s, t)) continue;
      else if (snaps && this.snap(v, s, t, snaps)) continue;
      else this.crash(v, s, t.x, t.y, t.z, t.nx, t.ny, t.v);
    }
    for (const p of this.pieces.all) {
      if (p.gone || p.age < 0.12) continue;
      const t = touch(v, p);
      if (!t) continue;
      if (p.model.kind.brittle && p.vz < -70 && p.bulk > SLAB) this.bury(v, p, t.x, t.y, t.z);
      else if (!this.bout?.smash.through(v, p, t)) this.shove(v, p, t.x, t.y, t.z, t.nx, t.ny, t.v);
    }
  }

  /** Under something that comes down: it goes to pieces on the vehicle, which has blocks fewer. */
  private bury(v: Vehicle, p: Piece, x: number, y: number, z: number): void {
    if (p.busy) return;
    const much = Math.min(1, p.bulk / 60000) * Math.min(1, -p.vz / 200);
    this.ruins.smash(p, x, y, z, -p.vz);
    if (v.safe > 0) return;
    const first = this.time > v.buried;
    if (first) v.buried = this.time + BURIES.for;
    const { least, more, next } = BURIES;
    const hard = (first ? 1 : next) * (this.mission ? FALLS : 1);
    v.strain += ((least + more * much) * hard) / Math.sqrt(v.spec.mass);
    const keep = 1 - 0.5 * much;
    v.vx *= keep;
    v.vy *= keep;
    v.toss(-60 * much, (this.roll() - 0.5) * 2 * much, (this.roll() - 0.5) * 2 * much);
    this.scrape(v, x, y, z, 3 + 5 * much, 0, 0);
    if (v === this.me) this.felt = Math.max(this.felt, 0.5 + much * 0.5);
    if (v.done) this.wreck(v);
  }

  /** Through a bush: leaves fly, and it is thinner after. */
  private brush(v: Vehicle, s: Solid, x: number, y: number, z: number): void {
    const keep = Math.exp(-0.9 * this.dt);
    v.vx *= keep;
    v.vy *= keep;
    if (s.cool > this.time || v.speed < 40) return;
    s.cool = this.time + 0.05;
    s.by = this.who(v);
    const fly = this.fx.seen(x, y)
      ? this.ruins.crumbs(s, 9, v.vx * 0.5, v.vy * 0.5, 0.7)
      : undefined;
    if (s.bite(x, y, z, 4.5, this.drives(s, v.vx, v.vy, fly))) this.mender.mend(s, 'floor');
  }

  /** Into something loose: off it flies, and the vehicle feels its weight. */
  private shove(
    v: Vehicle,
    p: Piece,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    speed: number,
  ): void {
    if (speed < 4) return;
    // a crown full of leaves is brushed through and left behind, not run into time and again
    const { light } = p.model.kind;
    if (light) {
      if (p.cool > this.time) return;
      p.cool = this.time + SNAP.again;
    }
    const { mass } = v.spec;
    const share = p.mass / (p.mass + mass);
    v.knock(x, y, nx * speed * mass * share * 1.15, ny * speed * mass * share * 1.15);
    const go = speed * (1 - share) * (light ? 0.3 : 1.2);
    p.asleep = false;
    p.vx += -nx * go + (this.roll() - 0.5) * speed * 0.25;
    p.vy += -ny * go + (this.roll() - 0.5) * speed * 0.25;
    p.vz += Math.min(light ? 60 : 150, speed * (0.25 + this.roll() * 0.4)) / (1 + p.mass);
    const k = speed / (p.reach * 9);
    p.wx += (this.roll() - 0.5) * 12 * k;
    p.wy += (this.roll() - 0.5) * 12 * k;
    p.wz += (this.roll() - 0.5) * 9 * k;
    if (speed < 90) return;
    // rubble gives way to whoever drives into it
    if (p.model.kind.brittle && p.bulk > 200) {
      this.dent(v, null, x, y, z, speed * 0.6, p.mass);
      this.ruins.crumble(p);
      return;
    }
    // a barrel goes up when it is run over; a parked car only flies
    if (p.model.kind.bursts && speed > 170 && p.mass < 0.5) p.fuse = Math.min(p.fuse, 0.16);
    this.dent(v, p, x, y, z, speed, p.mass);
  }

  /** In through the wall of a house, or out of it again: it costs some speed, and a car some of its
   * nose. One that is too slow is stopped by it, as by anything that stands. */
  private enter(v: Vehicle, s: Solid, { x, y, z, v: speed }: Touch): boolean {
    const { ram } = v.spec;
    const mass = this.bout?.weighs(v) ?? v.spec.mass;
    const { breach, each } = this.bout ? WALLS : HOUSES;
    if (Math.max(speed, v.flying ? -v.vz : 0) * ram < breach) return false;
    this.bout?.smash.breaks(v, s, { x, y, z });
    const load = this.ruins.bore(v, s);
    if (!load) return false;
    const fast = v.speed;
    const keep = Math.sqrt(Math.max(0.16, 1 - (load * each) / (mass * ram * fast * fast)));
    v.vx *= keep;
    v.vy *= keep;
    v.spin *= 0.6;
    this.world.scare(x, y, 90);
    const blow = Math.min(1, load / 4200);
    this.fx.jolt(x, y, 1 + blow * 5);
    if (load > 250) this.noise('crash', x, y, 0.3 + blow * 0.7);
    if (v === this.me) this.felt = Math.max(this.felt, 0.2 + blow * 0.5);
    if (this.bout) return true;
    v.strain += (load * 0.4e-5) / (mass * ram);
    if (load > 900 && ram < 2) this.scrape(v, x, y, z, 2.2, v.vx * 0.3, v.vy * 0.3);
    return true;
  }

  /** Into a tree hard enough: it snaps off over the ground, falls the way one goes, and that costs
   * some speed. A heavy one hardly feels it, a car has half of it left. */
  private snap(v: Vehicle, s: Solid, { x, y, z, v: speed }: Touch, each: number): boolean {
    const { ram, mass } = v.spec;
    if (speed * ram < SNAP.from) return false;
    const fast = v.speed || 1;
    // as far as its trunk, wherever its lowest leaves begin
    const to = ((s.x - v.x) * v.vx + (s.y - v.y) * v.vy) / fast;
    const load = this.ruins.bore(v, s, Math.max(8, to - v.spec.hull.long + 10), false);
    if (!load) return false;
    // over to the side it was hit on, out of the way, and a little on
    const [c, d] = [Math.cos(v.a), Math.sin(v.a)];
    const off = (s.y - v.y) * c - (s.x - v.x) * d;
    const side = (off > 0 ? 0.8 : -0.8) * fast;
    s.blowX = v.vx * 0.55 - d * side;
    s.blowY = v.vy * 0.55 + c * side;
    const keep = Math.sqrt(
      Math.max(sq(SNAP.keeps), 1 - (load * each) / (mass * ram * fast * fast)),
    );
    v.vx *= keep;
    v.vy *= keep;
    v.spin *= 0.6;
    const lost = (1 - keep) * fast;
    this.world.scare(x, y, 60);
    this.world.gust(x, y, Math.min(9, 3 + speed / 45), this.time);
    if (this.fx.seen(x, y)) {
      this.shed(s, 26, v.vx * 0.3, v.vy * 0.3);
      this.fx.sparks(x, y, z, 4, v.vx * 0.5, v.vy * 0.5);
    }
    this.fx.jolt(x, y, 1 + Math.min(4, lost * 0.025));
    this.noise('crash', x, y, Math.min(1, 0.3 + lost / 200));
    this.noise('leaves', x, y, 0.8);
    if (v === this.me) this.felt = Math.max(this.felt, Math.min(0.7, 0.2 + lost / 260));
    if (lost > 60) this.scrape(v, x, y, z, 1.6 + lost / 90, -v.vx * 0.2, -v.vy * 0.2);
    return true;
  }

  /** Whether somebody has pushed against what is in their way for long enough. */
  private pushes(v: Vehicle): boolean {
    const { time } = this;
    if (!this.bout || v.gas <= 0 || v.speed > PUSHES.slow) return false;
    if (time > v.pushed + PUSHES.lets) v.pushes = time;
    v.pushed = time;
    return time > v.pushes + PUSHES.lasts;
  }

  /** Into something that stands: whoever is harder goes on. */
  private crash(
    v: Vehicle,
    s: Solid,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    speed: number,
  ): void {
    const { ram, mass } = v.spec;
    const hard = Math.max(0, speed) * ram;
    // a heavy one leans on it and grinds on, too, however slowly it goes
    const grinds = (this.pushes(v) || ram > 1.5) && speed > 1 ? 8 + ram : 0;
    const r = Math.max(grinds, Math.min(13, (hard - 70) / 26));
    // a heavy one goes through what a car stops at; what does not give way in an arena is for all of
    // them to bounce off
    const holds = this.bout ? 1 : Math.max(0.12, Math.min(1, 1.25 - ram * 0.36));
    const bites = r > 1 && s.cool <= this.time;
    if (bites) {
      s.cool = this.time + 0.04;
      s.by = this.who(v);
      [s.blowX, s.blowY] = [-nx * speed * 0.5, -ny * speed * 0.5];
      const fly = this.fx.seen(x, y) ? this.ruins.crumbs(s, 8, v.vx * 0.4, v.vy * 0.4) : undefined;
      const told = this.drives(s, v.vx * 0.5 + nx * 60, v.vy * 0.5 + ny * 60, fly);
      if (s.bite(x - nx * r * 0.45, y - ny * r * 0.45, z + 3, r, told))
        this.mender.mend(s, 'floor');
      // what it takes to bring down the golden bone is counted by `Smash`
      if (s.model.kind.tough && !this.bout && this.ruins.batter(s, hard / RAMS, v)) return;
      this.world.scare(x, y, 50);
      if (s.model.kind.sways && speed > 60) {
        // the wave begins a little before it, so that it goes over the way it was hit
        this.world.gust(x + nx * 9, y + ny * 9, Math.min(7, 2 + speed / 50), this.time);
        if (this.fx.seen(x, y)) this.shed(s, Math.round(speed / 22), -nx * 30, -ny * 30);
        this.noise('leaves', x, y, 0.5);
      }
    }
    if (grinds && !bites) return;
    if (speed > 0) {
      const back = speed * mass * holds * 1.22;
      v.knock(x, y, nx * back, ny * back);
      if (speed > 80) this.dent(v, null, x, y, z, speed, holds);
    }
    v.x += nx * 1.3 * holds;
    v.y += ny * 1.3 * holds;
  }

  /** What running into something does to the vehicle itself, and to the driver's hands. */
  private dent(
    v: Vehicle,
    p: Piece | null,
    x: number,
    y: number,
    z: number,
    speed: number,
    weight: number,
  ): void {
    const blow = (speed * weight) / v.spec.mass;
    if (this.fx.seen(x, y))
      this.fx.sparks(x, y, z, Math.min(10, blow / 20), v.vx * 0.5, v.vy * 0.5);
    this.fx.jolt(x, y, Math.min(5, blow * 0.02));
    if (blow > 25) this.noise('crash', x, y, Math.min(1, blow / 260));
    if (v === this.me && blow > 30) this.felt = Math.max(this.felt, Math.min(0.7, blow / 260));
    if (p && speed > 130 && p.bulk > 200) {
      p.by = this.who(v);
      const fly = this.fx.seen(x, y) ? this.ruins.crumbs(p, 9, v.vx * 0.6, v.vy * 0.6) : undefined;
      if (p.bite(x, y, z, 2 + speed / 60, this.drives(p, v.vx, v.vy, fly)))
        this.mender.mend(p, 'most');
    }
    if (blow < 95 || this.bout) return;
    this.scrape(v, x, y, z, Math.min(5, 1.4 + blow / 90), -v.vx * 0.2, -v.vy * 0.2);
  }

  /** Blocks out of whichever part of a vehicle is at a place. */
  scrape(
    v: Vehicle,
    x: number,
    y: number,
    z: number,
    r: number,
    vx: number,
    vy: number,
    by: Vehicle | null = null,
  ): void {
    if (v.safe > 0) return;
    r *= this.bout?.covers(v) ?? 1;
    v.strain += v.spec.frail.blast * r * 0.011;
    for (const s of v.settle().parts) {
      if (s.gone || v.spec.safe.includes(s.part.name)) continue;
      s.blowX = vx;
      s.blowY = vy;
      s.by = this.who(by);
      const fly = this.fx.seen(x, y) ? this.ruins.crumbs(s, 6, vx, vy) : undefined;
      if (s.bite(x, y, z, r, this.scraps(s, x, y, z - 8, 90, fly))) this.hurt(v, s);
    }
    if (v.done) this.wreck(v, by);
  }

  private bumps(): void {
    const l = this.vehicles;
    for (let i = 0; i < l.length; i++)
      for (let k = i + 1; k < l.length; k++) {
        const [a, b] = [l[i]!, l[k]!];
        if (a.asleep || b.asleep || a.taken || b.taken) continue;
        if (this.rolling.goes(a, b) || this.rolling.goes(b, a)) continue;
        if (!a.alive || !b.alive || a.hook?.to === b || b.hook?.to === a) continue;
        if (this.bout?.tricks.meets(a, b)) continue;
        if (this.bout?.smash.strikes(a, b)) continue;
        const t = bump(a, b);
        if (!t) continue;
        const { x, y, nx, ny } = t;
        if (this.rolling.begins(a, b, t)) continue;
        if (this.rolling.begins(b, a, { ...t, nx: -nx, ny: -ny })) continue;
        const [p, q] = [a.spec.mass, b.spec.mass];
        const friends = !this.foes(a, b);
        // what was built there stays where it is, and friends make room for whoever drives
        const [stands, stood] = [a, b].map(
          (v) => v.spec.kind === 'post' || (friends && v.driven && a.driven !== b.driven),
        );
        // apart again, the lighter one further
        const out = Math.min(3, t.deep * 0.4);
        const gives = stands ? 0 : stood ? 1 : q / (p + q);
        a.x += nx * out * gives;
        a.y += ny * out * gives;
        b.x -= nx * out * (1 - gives);
        b.y -= ny * out * (1 - gives);
        if (t.v <= 0) continue;
        if (this.rams(b, a, t.v) || this.rams(a, b, t.v)) continue;
        // how fast each came at the other, before that changes it
        const came = [-(a.vx * nx + a.vy * ny), b.vx * nx + b.vy * ny] as const;
        const j = (1.35 * t.v * p * q) / (p + q);
        if (!stands) a.knock(x, y, nx * j, ny * j);
        if (!stood) b.knock(x, y, -nx * j, -ny * j);
        if (t.v < 60) continue;
        if (this.fx.seen(x, y)) this.fx.sparks(x, y, t.z, 6, a.vx, a.vy);
        this.fx.jolt(x, y, Math.min(5, t.v * 0.025));
        this.noise('crash', x, y, Math.min(1, t.v / 240));
        if (a === this.me || b === this.me)
          this.felt = Math.max(this.felt, Math.min(0.8, t.v / 260));
        if (friends) continue;
        this.bout?.rammed(a, b, x, y, t.z, t.v, came);
        if (t.v < 110) continue;
        const r = (much: number): number => Math.min(5, 1.2 + (t.v * much) / 80);
        this.scrape(a, x, y, t.z, r(q / (p + q)), nx * 40, ny * 40, b);
        this.scrape(b, x, y, t.z, r(p / (p + q)), -nx * 40, -ny * 40, a);
      }
  }

  /** Into a post of the cats' with so much speed: a heavy or a fast one goes right through it. */
  private rams(v: Vehicle, post: Vehicle, speed: number): boolean {
    if (post.spec.kind !== 'post' || speed < 60 || !this.foes(v, post)) return false;
    post.strain += (post.spec.frail.blast * speed * v.spec.ram) / FELLS;
    if (!post.done) return false;
    this.wreck(post, v);
    const keep = Math.max(0.35, 1 - 0.8 / sq(v.spec.ram));
    v.vx *= keep;
    v.vy *= keep;
    return true;
  }

  // ---- what wheels and springs throw up

  private landed(v: Vehicle, thump: number): void {
    if (v.slammed) {
      const high = v.slammed;
      v.slammed = 0;
      this.bout?.smash.lands(v, high);
      return;
    }
    const { fx, world } = this;
    if (fx.seen(v.x, v.y)) fx.thump(v.x, v.y, v.z, thump, world.land.top(v.x, v.y));
    fx.jolt(v.x, v.y, Math.min(6, thump * 0.02 * v.spec.mass));
    if (v === this.me) this.felt = Math.max(this.felt, Math.min(0.8, thump / 300));
    if (thump > 45) this.noise('land', v.x, v.y, Math.min(1, pow(thump / 240, 1.5)));
    if (this.waiting && v === this.me && thump > 120) this.bark(v);
    if (v.spec.kind !== 'mech' || thump < 130) return;
    // so many tons on two feet: whatever is under them is sorry
    this.world.scare(v.x, v.y, 110);
    this.world.gust(v.x, v.y, 11, this.time);
    for (const o of this.vehicles) {
      if (!this.foes(v, o) || !o.alive || Math.abs(o.z - v.z) > 30) continue;
      const [dx, dy] = [o.x - v.x, o.y - v.y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > 62) continue;
      o.toss(90 / o.spec.mass, 0, 0);
      o.knock(o.x, o.y, (dx / far) * 120, (dy / far) * 120);
      this.scrape(o, o.x - dx * 0.4, o.y - dy * 0.4, o.z + o.spec.mid, 5, dx, dy, v);
    }
  }

  /** `v`: the vehicle as the picture has it; `is`: as it is. */
  private spray(is: Vehicle, v: Vehicle): void {
    if (!this.fx.seen(v.x, v.y)) return;
    const { fx, world } = this;
    const c = Math.cos(v.a);
    const s = Math.sin(v.a);
    const at = (x: number, y: number): [number, number] => [
      v.x + c * x - s * y,
      v.y + s * x + c * y,
    ];
    const { kind } = v.spec;
    const n = is.tick;
    // whoever was hit so hard that they spin leaves a trail
    if (v.reels > 0 && v.speed > 60)
      fx.reels(v.x, v.y, v.z + v.spec.mid, v.vx, v.vy, v.spec.hull.wide);
    if (this.wading.shows(is, v)) {
      // no dust in there
    } else if (v.holds < 1 && kind !== 'hover' && kind !== 'mech') {
      this.skates(v, at);
    } else if (kind === 'car') {
      const slip = Math.abs(v.aside);
      const locked = v.braking && v.ahead > 60;
      const road = v.paved;
      const top = (x: number, y: number): number => world.land.top(x, y);
      for (const f of v.spec.feet) {
        if (v.aloof) break;
        const [x, y] = at(f.x, f.y);
        if (f.part && !v.has(f.part)) {
          if (n % 3 === 0 && v.speed > 40) fx.sparks(x, y, v.z + 1, 1, v.vx * 0.5, v.vy * 0.5);
          continue;
        }
        if (f.x > 0) continue;
        if (v.whips && n % 3 === 0) fx.skid(x, y, v.z, v.vx - c * 60, v.vy - s * 60);
        if (road && (slip > 34 || locked) && this.chance() < Math.min(0.5, slip / 170 + 0.12))
          fx.skid(x, y, v.z, v.vx, v.vy);
        // at speed the road dusts behind them
        else if (road && this.chance() < (v.speed - 130) * 0.0007) fx.stirs(x, y, v.z, v.vx, v.vy);
        // a slide that will pay when it is let go throws fire
        if (v.pays) fx.grind(x, y, v.z, v.vx, v.vy);
        else if (!road && v.speed > 50 && this.chance() < 0.24) {
          const m = top(x, y);
          // off a lawn it is bits of that, and a little dust
          const lawn = LAWN.has(m);
          if (!lawn || this.chance() < 0.2) fx.dust(x, y, v.z, m, lawn ? 7 : 6);
          if (this.chance() < (lawn ? 0.7 : 0.4))
            fx.chip(x, y, v.z + 1, m, -v.vx * 0.15, -v.vy * 0.15, 0.6);
        }
      }
    } else if (kind === 'tank' || kind === 'beast') {
      if (n % 5 === 0 && v.speed > 40 && !v.road)
        for (const f of v.spec.feet) {
          if (f.x > 0) continue;
          const [x, y] = at(f.x * 1.33, f.y);
          if (v.pays) fx.grind(x, y, v.z, v.vx, v.vy);
          fx.dust(x, y, v.z, world.land.top(x, y), kind === 'beast' ? 11 : 5.5);
        }
    } else if (kind === 'hover') {
      this.wash(v, v.aloof ? 0 : 0.35 + Math.min(1.2, v.speed / 200));
      for (const f of v.spec.feet) {
        const [x, y] = at(f.x, f.y);
        if (v.pays && f.x < 0) fx.grind(x, y, v.z, v.vx, v.vy);
        if (!v.has(f.part!) && n % 3 === 0 && v.speed > 40)
          fx.sparks(x, y, v.z + 1, 1, v.vx * 0.5, v.vy * 0.5);
      }
      // the wind behind the fan
      if (v.gas > 0 && n % 3 === 0) {
        const [x, y] = at(-38, (this.chance() - 0.5) * 26);
        fx.rush(x, y, v.z + 14 + this.chance() * 28, v.vx - c * 330, v.vy - s * 330);
      }
    } else if (kind === 'mech') {
      const { stride = STRIDE, feet } = v.spec;
      const step = Math.floor((is.ran / stride) * 2);
      const before = Math.floor(((is.ran - is.ahead * this.dt) / stride) * 2);
      if (step !== before && !v.aloof) {
        const big = stride / STRIDE;
        const [x, y] = at(8 * big, (step % 2 ? 1 : -1) * (feet[1]!.y + 2));
        fx.thump(x, y, v.z, 40 * big * big);
        if (v.paved) this.tracks.print(x, y, v.a);
        if (is === this.me) fx.shake += 0.5;
        this.noise('step', x, y, 0.5 * big * drones(this, is));
        // some of them one feels coming
        if (big > 1) fx.jolt(x, y, 2.6);
      }
    }
    if (v.boosting) this.jets(is, v, at);
    this.bout?.smash.trails(is, v);
    if (is === this.me) this.streams(v);
    const torn = v.boosting ? v.ahead > 240 : is === this.me && v.wake;
    if (torn && kind !== 'mech' && n % 2 === 0) {
      const side = (this.chance() < 0.5 ? -1 : 1) * v.spec.hull.wide;
      const [x, y] = at(this.chance() * 40 - 34, side);
      fx.rush(x, y, v.z + 5 + this.chance() * 12, v.vx, v.vy);
    }
    // hurt badly it smokes, and burns before it goes
    const body = v.rig.part(v.spec.core.part);
    const well = Math.min(1 - v.strain, (body.left / body.model.count - 0.6) / 0.4);
    if (well < 0.62 && n % (well < 0.3 ? 4 : 9) === 0) {
      const [x, y] = at(kind === 'car' ? 16 : 6, 0);
      const up = kind === 'post' || kind === 'beast' ? v.spec.mid : 15;
      // off the top of all it carries
      fx.ails(x, y, v.z + Math.max(up, v.load?.box[3] ?? 0), v.vx, v.vy, well < 0.3);
    }
  }

  /** It boosts: fire out of its pipes, and whatever its driver has won to leave behind them. */
  private jets(is: Vehicle, v: Vehicle, at: (x: number, y: number) => [number, number]): void {
    const { fx } = this;
    const { a, vx, vy, z, spec } = v;
    const { pipes, kind } = spec;
    // a mech's look down out of its feet
    const back = Number(kind !== 'mech');
    const [dx, dy] = [-Math.cos(a), -Math.sin(a)];
    const { trail } = this.finery.of(is);
    const from = tailOf(v, is.tick, this.sides.smoke(is));
    const flame = this.sides.flame(is);
    if (trail) leaves(fx, trail, from);
    // there is less fire to be seen where something else flies out
    if (!trail || is.tick % 3 === 0)
      for (const [px, py, pz] of pipes) {
        const [x, y] = at(px, py);
        fx.jet(x, y, z + pz, dx * back, dy * back, vx, vy, flame);
      }
    // it goes off with a bang, unless it has only just let go
    if (this.time - (this.flared.get(is) ?? -9) > 0.5 && pipes.length) {
      const [px, , pz] = pipes[0]!;
      const [x, y] = at(px, 0);
      if (trail) ring(fx, trail, from);
      else fx.kick(x, y, z + pz * 0.6, dx, dy, vx, vy, flame);
      this.noise('boost', x, y, is === this.me ? 1 : 0.7 * drones(this, is));
    }
    this.flared.set(is, this.time);
  }

  /** On ice wheels throw up what they scrape off it: a little as they roll, a fan of it as they
   * slide. */
  private skates(v: Vehicle, at: (x: number, y: number) => [number, number]): void {
    if (v.flying) return;
    const slip = Math.min(1, Math.max(0, Math.abs(v.aside) - 26) / 150);
    const much = Math.max(slip, v.braking && v.ahead > 60 ? 0.4 : 0, v.whips ? 0.6 : 0);
    const rolls = Math.max(0, v.speed - 90) * 0.00012;
    for (const f of v.spec.feet) {
      if (this.chance() > (much ? 0.04 + much * 0.13 : f.x > 0 ? 0 : rolls)) continue;
      const [x, y] = at(f.x, f.y);
      scrapes(this.fx, x, y, v.z, v.vx, v.vy, much);
    }
  }

  /** The faster the driver goes, the more there is to be seen of the air, where there is any: it
   * streams close by to both sides, in short lines. */
  private streams(v: Vehicle): void {
    const { speed } = v;
    const much = Math.min(1, (speed - 215) / 110) + Number(v.boosting) * 0.8;
    if (much <= 0 || this.world.air.slams || this.chance() > much * 0.16) return;
    const [dx, dy] = [v.vx / speed, v.vy / speed];
    const side = (this.chance() < 0.5 ? -1 : 1) * (26 + this.chance() * 44);
    const on = this.chance() * 190 - 60;
    this.fx.wind(
      v.x + dx * on - dy * side,
      v.y + dy * on + dx * side,
      v.z + 6 + this.chance() * 34,
      dx,
      dy,
      speed,
    );
  }

  /** The air that holds one up comes out from under it all round, and takes along what lies there:
   * so many puffs of it, on the average. */
  private wash(v: Vehicle, much: number): void {
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const { long, wide } = v.spec.hull;
    for (let n = much; n > this.chance(); n--) {
      const a = this.chance() * Math.PI * 2;
      const [u, w] = [Math.cos(a), Math.sin(a)];
      const [x, y] = [v.x + c * u * long - s * w * wide, v.y + s * u * long + c * w * wide];
      const [ox, oy] = [c * u - s * w, s * u + c * w];
      const go = 70 + this.chance() * 60;
      this.fx.wash(
        x,
        y,
        v.z,
        v.paved ? M.puff : this.world.land.top(x, y),
        v.vx * 0.3 + ox * go,
        v.vy * 0.3 + oy * go,
        !v.paved,
      );
    }
  }

  // ---- the picture

  camera(aspect: number, zoom = 1): Camera {
    return this.view.camera(aspect, zoom);
  }

  /** Have the ground built that the picture will need soon. Gives back what it shows now. */
  prepare(cam: Camera): Area {
    const { me } = this;
    const lead = me.alive ? 0.3 : 0;
    const area = this.r.shows(cam);
    const [x, y] = [cam.at[0] + me.vx * lead, cam.at[1] + me.vy * lead];
    this.world.land.want(this.view.soon(area), x, y, cam);
    return area;
  }

  /** What light bends over in this picture: everybody in a round of an arena, and whoever stands right before the eye
   * in finer blocks as well, which are those that people drive, and when a cup is over everybody. */
  private finer(): Renderer['finer'] {
    const { r, fines, finery, podium, stacks, swaps } = this;
    if (!this.bout) return null;
    if (stacks || !(this.view.near || podium)) return fines.fights(r);
    const all = podium ? this.vehicles : this.people;
    return fines.stands(r, [...all.map((v) => lookOn(v, finery.head(v))), ...swaps.looks]);
  }

  /** What there will be to be seen of them from near by when no round is on, and of a make if whoever is here
   * picks that. */
  looks(all: readonly Vehicle[]): Look {
    const { finery } = this;
    return all.flatMap((v) =>
      lookOf(v.name as Make, finery.head(v), called(v.name, finery.coat(v.name), null)),
    );
  }

  wears(make: Make): Look {
    const { hat, paint } = this.finery.mine;
    return lookOf(make, hat, called(make, paint && isPainted(make, paint) ? paint : null, null));
  }

  /** All that is to be seen of whoever is in a round, the one here first. */
  private driving(): Look {
    const { finery, me, vehicles } = this;
    return [me, ...vehicles.filter((v) => v !== me)].flatMap((v) =>
      lookOf(
        v.name as Make,
        finery.head(v),
        called(v.name, finery.coat(v.name), this.sides.coat(v)),
      ),
    );
  }

  draw(cam: Camera): void {
    const { r } = this;
    if (this.bout && !r.mirror.there) this.world.mirrors();
    const area = this.prepare(cam);
    r.prepare(cam);
    r.finer = this.finer();
    const { me } = this;
    const mine = this.shown();
    Object.assign(r.hole, {
      x: mine.x,
      y: mine.y,
      z: mine.z + mine.spec.mid,
      r: this.veil.r,
      clear: this.view.behind ? mine.spec.hull.long * CLEAR : 0,
    });
    this.world.draw(this.time, area, this.cheer);
    this.world.lamps(this.waiting ? 0 : this.race.lamps, !this.waiting && this.race.running);
    const near = grown(area, 60);
    this.finery.begins();
    if (this.stacks) {
      this.stacks.draw(r);
      this.bout?.draw(r, area, cam);
      this.fx.draw(r);
      r.rush = 0;
      r.frame(cam);
      return;
    }
    // nobody is after any of that any more
    if (!this.podium) this.crates.draw(r, near);
    this.mines.draw(r, near);
    for (const v of this.vehicles) {
      // one of them throws a long shadow
      if (v.away || v.taken?.hides || !within(grown(area, 130), v.x, v.y)) continue;
      if (this.flickers(v)) continue;
      const is = this.shown(v);
      const { load } = v;
      const rig = is.settle();
      load?.rides(is);
      if (v === me && !this.pups.on) this.ears.turns(is);
      if (load) {
        const { heap } = load;
        heap.shine = glows(v.safe);
        r.flash(Math.max(heap.flash, heap.shine));
      }
      rig.draw(r, v === me ? this.ears.lays(v.running) : v.running, this.pups.on);
      const crown = this.pups.draw(v, is, this.finery.head(v) !== null);
      r.flash(0);
      if (v === me) this.ears.wears(is);
      if (v.alive) load?.draw(r, is, this.sides.of(v));
      this.finery.draw(v, is, crown);
      if (load) is.unsettle();
      shades(r, is, this.floor(is.x, is.y), this.bout !== null && this.clearer);
      if (is.boosting) this.flares(is);
    }
    this.swaps.draw(r);
    const eye = this.view.behind && !this.podium ? eyeOf(cam) : null;
    this.arms.draw(r, area, eye);
    this.bout?.tricks.draw(r);
    // its parts are where the picture had them: the rules put them back where they are
    if (mine !== me) me.unsettle();
    this.lobs.draw(r, area);
    this.bout?.draw(r, area, cam);
    this.podium?.draw(r);
    this.pieces.draw(r, eye);
    this.splits.draw();
    this.bursts.draw(eye);
    for (const s of this.shots) this.streak(s);
    for (const j of this.jumpers) {
      const swing = Math.sin(j.age * 2.6) * 0.16;
      // right before the eye one is no bigger than wreckage is there
      const near = eye ? Math.hypot(j.x - eye[0], j.y - eye[1], j.z + 40 - eye[2]) : Infinity;
      const m = chain(
        translation(j.x, j.y, j.z + 40),
        rotation(1, swing),
        rotation(0, swing * 0.7),
        scaling(Math.min(1, (near * LOOMS) / CHUTE)),
      );
      const at = chain(m, rotation(2, j.age), translation(-6, -6, -40));
      const crown = this.pups.on ? this.pups.floats(j.name, at, j.team) : null;
      if (!crown) r.draw(j.h, at);
      if (j.hat) this.finery.floating(j.hat, at, j.age * 9, crown);
      if (j.age > 0.4) r.draw(this.chute, chain(m, translation(-17, -17, -26)));
    }
    this.fx.draw(r);
    r.rush = this.view.streams;
    r.frame(cam);
  }

  /** One that nothing can hurt yet comes and goes in the picture, with all that is on it. In an arena they light up
   * instead (`glows`): one is struck there every half minute, and has to see where one drives. */
  flickers(v: Vehicle): boolean {
    return !this.bout && v.safe > 0 && !v.cat && (this.time * 9) % 1 < 0.35;
  }

  /** The fire at its pipes glows. */
  private flares(v: Vehicle): void {
    const [c, s] = [Math.cos(v.a), Math.sin(v.a)];
    const [, , m] = this.sides.flame(v);
    for (const [i, [px, py, pz]] of v.spec.pipes.entries()) {
      const back = px - 7;
      const much = 0.42 + 0.1 * Math.sin(this.time * 47 + i * 2);
      const [x, y] = [v.x + c * back - s * py, v.y + s * back + c * py];
      this.r.halos.add(x, y, v.z + pz, 21, 0, 0, m, much);
    }
  }

  private readonly bar = new Float32Array(16);

  private streak(s: Shot): void {
    const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
    const [dx, dy, dz] = [s.vx / v, s.vy / v, s.vz / v];
    const flat = Math.hypot(dx, dy) || 1;
    const [sx, sy] = [-dy / flat, dx / flat];
    const [ux, uy, uz] = [-dz * sy, dz * sx, dx * sy - dy * sx];
    const m = this.bar;
    const lump = s.slug / 4;
    const [l, w] = lump
      ? [lump, lump]
      : s.rocket
        ? [1, 1]
        : [ROUND_IS.long / TRACER.long, ROUND_IS.wide / TRACER.wide];
    m.set([dx * l, dy * l, dz * l, 0, sx * w, sy * w, 0, 0, ux * w, uy * w, uz * w, 0]);
    // shots go every other step: in between they are on their way
    const long = lump ? lump * 3 : s.rocket ? 7 : ROUND_IS.long;
    const back = long - (this.tick % 2 ? v * this.dt : 0);
    const half = lump ? lump * 2 : s.rocket ? 2.5 : ROUND_IS.wide / 2;
    m[12] = s.x + s.offX - dx * back - (sx + ux) * half;
    m[13] = s.y + s.offY - dy * back - (sy + uy) * half;
    m[14] = s.z - dz * back - uz * half;
    m[15] = 1;
    this.r.draw(lump ? this.slug : s.rocket ? this.rocket : this.bullet, m);
    if (lump) return;
    // the air glows about what burns: a round at its point, a rocket at its tail
    const on = s.rocket ? back + 3 : back - long * 0.75;
    this.r.halos.add(
      s.x + s.offX - dx * on,
      s.y + s.offY - dy * on,
      s.z - dz * on,
      s.rocket ? 22 : 12,
      0,
      0,
      M.fireGold,
      s.rocket ? 0.6 : 0.42,
    );
  }
}

/** What a print is made up of, and one more number that goes into it, to the last digit. */
const printed = new Uint32Array(1);
const digits = new Float64Array(1);
const halves = new Uint32Array(digits.buffer);
function print(n: number): void {
  digits[0] = n;
  printed[0] = Math.imul(printed[0]! ^ halves[0]!, 0x01000193);
  printed[0] = Math.imul(printed[0] ^ halves[1]!, 0x01000193);
}

/** 1ST, 2ND, 3RD, 4TH: places as they are said. */
export const nth = (n: number): string => `${n}${['ST', 'ND', 'RD'][n - 1] ?? 'TH'}`;
