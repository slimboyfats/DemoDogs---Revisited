import { NOON, type Light } from '../engine/light';
import { M } from '../engine/materials';
import { ARENA, ARENA_DAY, arenaCourse, arenaFloor, arenaGround, layArena } from './arena';
import { FAIR, FAIR_DAY, fairCourse, fairFloor, fairGround, fairRuns, layFair } from './fair';
import {
  GULCH,
  GULCH_DAY,
  gulchCourse,
  gulchFloor,
  gulchGround,
  gulchRuns,
  layGulch,
} from './gulch';
import {
  LAKE,
  LAKE_DAY,
  lakeCourse,
  lakeFloor,
  lakeGround,
  lakeLies,
  lakeRuns,
  layLake,
} from './lake';
import type { Ice, Tufts } from '../engine/kept';
import type { Mat4 } from '../engine/math';
import type { Backdrop } from '../fx/loot';
import { HOURS, type Hours } from './moods';
import type { Arena, Rules } from './pitch';
import { EARTH, MOON, type Air } from './air';
import { layMoon, MOON_BASE, MOON_DAY, moonCourse, moonFloor, moonGround, moonLies } from './moon';
import { CATNAPPED, catnapGround, layCatnap } from './catnap';
import { convoyGround, layConvoy, MILK_RUN } from './convoy';
import type { Floor } from '../engine/plain';
import type { Course } from './course';
import { CANYON_DAY, canyonCourse, canyonGround, layCanyon } from './canyon';
import { FOREST_WATERS, forestCourse, forestGround, layForest } from './forest';
import { LEVEL, type Ground, type Lies } from './ground';
import { layMilk, milkGround, SPILT_MILK } from './milk';
import type { Orders } from './orders';
import { CUT } from './streets';
import { layTown, TOWN_DAY, townCourse, townGround } from './town';
import { Under, type Waters } from './water';
import type { Laid, Lie } from './yard';

/**
 * The worlds there are: to race in, and to go through on a mission. Each is a road and all that lies and stands about it, worked
 * out from nothing but its own numbers, so that the page and the builders have the same one.
 */
export interface World {
  /** What it is called, and one line on what it is like. */
  readonly title: string;
  readonly says: string;
  /** Which way the road goes. */
  readonly course: () => Course;
  /** What the ground is made of at every place. */
  readonly ground: (course: Course) => Ground;
  /** The same from afar, where one sees so far: what is on top at a place. */
  readonly floor?: Floor;
  /** How high it is there, for a world one may know that of at once. */
  readonly lies?: Lies;
  /** What stands where; and by what the names of those begin that are there now and then only, all
   * but what there is in every world. */
  readonly lay: (course: Course, land: Lie) => Laid;
  readonly things: readonly string[];
  /** A short cut, from where it leaves the road to where it is back on it: for the map. */
  readonly cut?: readonly (readonly [number, number])[];
  /** What there is beside the road that is as good to drive on. */
  readonly hard?: readonly number[];
  /** Where there is water in it. */
  readonly waters?: Waters;
  /** The light of its day, and how high the tallest thing stands that throws a shadow in it; and what
   * hours it has, if it is not always the same one there. */
  readonly day: Light;
  readonly high: number;
  readonly hours?: Hours;
  /** What tyres run on there: the road, what they leave on it, the earth beside it, and that when it
   * is trodden. */
  readonly tyres: readonly [number, number, number, number];
  /** What there is to do in it, where nobody races. */
  readonly orders?: Orders;
  /** What it is like off the ground there, where that is not as everywhere. */
  readonly air?: Air;
  /** How much its ground is a mirror, where that is ice, and what it is made of where nothing holds
   * on it. */
  readonly ice?: Ice;
  readonly slick?: readonly number[];
  /** What grows here and there on its bare ground, only to be looked at. */
  readonly tufts?: Tufts;
  /** What the dust is of that hangs in its air: where it is light, and where it is dark. */
  readonly dust?: readonly [light: number, dark: number];
  /** What its ground is like for loose blocks, which are of colours that stand off it (fx/loot.ts). */
  readonly loot?: Backdrop;
  /** After how many seconds a hole in it is frozen over again. */
  readonly freezes?: number;
  /** What moves about in what is only there to be looked at from afar, by the clock: which things, and
   * where each of them is. */
  readonly runs?: (time: number, put: (name: string, m: Mat4) => void) => void;
  /** How good those are in it who are against people and whom nobody drives (game/evens.ts), 1 being as anywhere: how
   * fast they go, and how much they find in what they smash. This is what to turn where people win more, or fewer, of
   * their rounds than in the other arenas. */
  readonly rivals?: { readonly pace?: number; readonly finds?: number };
  /** Its walls and its homes, where it is an arena, and what a round in it is about. */
  readonly arena?: Arena;
  readonly rules?: Rules;
}

const WOOD = [
  ...['tree', 'pine', 'bush', 'rock', 'ruin', 'fence', 'reeds', 'lily'],
  ...['bird-dove', 'bird-duck', 'bird-hen', 'bird-chick'],
] as const;
const WOOD_TYRES = [M.asphalt, M.rubber, M.sand, M.dirt] as const;
const ROCKS = [
  'cliff',
  'mesa',
  'spire',
  'arch',
  'boulder',
  'cactus',
  'tnt',
  'bird-vulture',
] as const;
const CANYON_TYRES = [M.pitch, M.pitchWorn, M.desert, M.desertDark] as const;

const STREETS = [
  'house',
  'hall',
  'clock',
  'fountain',
  'hedge',
  'stall',
  'parked',
  'street-lamp',
  'hydrant',
  'bench',
  'tree',
  'bush',
  'bird-pigeon',
] as const;
const THROUGH = [CUT.at(-CUT.long, 0), CUT.at(CUT.long, 0)] as const;
const PAVED = [
  M.paving,
  M.pavingDark,
  M.stoneLight,
  M.cobble,
  M.cobbleDark,
  M.butter,
  M.sand,
  M.brick,
  M.blue,
  M.white,
] as const;
const TOWN_TYRES = [M.tar, M.tarWorn, M.grass, M.dirtDark] as const;

/** The floors of the cats' camps. */
const CONCRETE = [M.paving, M.pavingDark, M.stoneLight, M.cat, M.line] as const;

/** Those to race in. */
const TRACKS = {
  forest: {
    title: 'FOREST',
    says: 'Broad bends through a sunny wood.',
    course: forestCourse,
    ground: forestGround,
    lay: layForest,
    things: WOOD,
    waters: FOREST_WATERS,
    day: NOON,
    high: 110,
    tyres: WOOD_TYRES,
  },
  canyon: {
    title: 'CANYON',
    says: 'Walls of rock, and arches that come down.',
    course: canyonCourse,
    ground: canyonGround,
    lay: layCanyon,
    things: [...ROCKS, 'derrick', 'fuel', 'water-tower'],
    day: CANYON_DAY,
    high: 134,
    tyres: CANYON_TYRES,
  },
  town: {
    title: 'TOWN',
    says: 'Houses to drive through, and a hall of glass.',
    course: townCourse,
    ground: townGround,
    lay: layTown,
    things: [...STREETS, 'crane', 'bunting', 'tnt'],
    cut: THROUGH,
    hard: PAVED,
    day: TOWN_DAY,
    high: 146,
    tyres: TOWN_TYRES,
  },
} as const satisfies Record<string, World>;

/** Those the cats hold. */
const MISSIONS = {
  milk: {
    title: 'SPILT MILK',
    says: 'The cats have the canyon. Up the road, through their gate, and flatten the base.',
    course: canyonCourse,
    ground: milkGround,
    lay: layMilk,
    things: [...ROCKS, 'camp'],
    hard: CONCRETE,
    day: CANYON_DAY,
    high: 148,
    tyres: CANYON_TYRES,
    orders: SPILT_MILK,
  },
  convoy: {
    title: 'MILK RUN',
    says: 'Stop the lorries, blow up the dairy, and mind what comes from behind.',
    course: forestCourse,
    ground: convoyGround,
    lay: layConvoy,
    things: [...WOOD, 'stump', 'logs', 'camp'],
    waters: FOREST_WATERS,
    hard: CONCRETE,
    day: NOON,
    high: 148,
    tyres: WOOD_TYRES,
    orders: MILK_RUN,
  },
  catnap: {
    title: 'CATNAPPED',
    says: 'Your fans sit in cages, and there are tanks behind the front doors. Free the town.',
    course: townCourse,
    ground: catnapGround,
    lay: layCatnap,
    things: [...STREETS, 'camp', 'fan'],
    cut: THROUGH,
    hard: [...PAVED, ...CONCRETE],
    day: TOWN_DAY,
    high: 190,
    tyres: TOWN_TYRES,
    orders: CATNAPPED,
  },
} as const satisfies Record<string, World>;

const PITCH = {
  title: 'STADIUM',
  says: 'A giant lawn, and houses to drive right through.',
  course: arenaCourse,
  ground: arenaGround,
  floor: arenaFloor,
  lies: () => LEVEL,
  things: ['cannon', 'prize'],
  hard: [
    ...[...PAVED, M.coral, M.sky, M.orange, M.line, M.stone, M.stoneDark, M.yellow, M.black],
    ...[M.grass, M.grassLight, M.grassDark, M.dirt, M.dirtDark],
    ...[
      M.petalYellow,
      M.homeWhite,
      M.homeBlue,
      M.homeOrange,
      M.petalWhite,
      M.homeBlueDeep,
      M.homeOrangeDeep,
    ],
  ],
  day: ARENA_DAY,
  hours: HOURS.arena,
  high: 146,
  tyres: TOWN_TYRES,
  dust: [M.chaff, M.leafPale],
  loot: 'lawn',
  arena: ARENA,
} as const;
const MOONS = {
  title: 'MOON BASE',
  says: 'Jump over half of it, and slam down on the others.',
  course: moonCourse,
  ground: moonGround,
  floor: moonFloor,
  lies: moonLies,
  air: MOON,
  things: ['ship', 'saucer', 'saucer-ring', 'saucer-beam', 'prize'],
  // it is as good to drive on anywhere
  hard: Object.values(M),
  day: MOON_DAY,
  hours: HOURS.moon,
  high: 220,
  tyres: [M.moon, M.moonDark, M.moon, M.moonDark],
  dust: [M.moonPale, M.moonLight],
  loot: 'moon',
  arena: MOON_BASE,
} as const;
const FAIRS = {
  title: 'FUNFAIR',
  says: 'Ram the giant wheel: it rolls over everybody.',
  course: fairCourse,
  ground: fairGround,
  floor: fairFloor,
  lies: () => LEVEL,
  runs: fairRuns,
  things: ['wheel', 'gondola', 'balloon', 'skittle', 'pony', 'bird-gull', 'prize'],
  // it is as good to drive on anywhere
  hard: Object.values(M),
  day: FAIR_DAY,
  hours: HOURS.fair,
  tufts: { on: [M.beach, M.beachLight], of: [M.leafPale, M.dryGrass], many: 0.09 },
  high: 250,
  tyres: [M.beach, M.beachDeep, M.beach, M.beachDark],
  dust: [M.beachLight, M.beach],
  loot: 'sand',
  arena: FAIR,
} as const;
const GULCHES = {
  title: 'CANYON',
  says: 'Rock towers in a row: ram one, and they all fall.',
  course: gulchCourse,
  ground: gulchGround,
  floor: gulchFloor,
  lies: () => LEVEL,
  runs: gulchRuns,
  things: ['hoodoo', 'bird-vulture', 'wheel-way', 'gold', 'prize'],
  // it is as good to drive on anywhere
  hard: Object.values(M),
  day: GULCH_DAY,
  hours: HOURS.gulch,
  tufts: { on: [M.chalk, M.chalkLight], of: [M.leafPale, M.dryGrass], many: 0.07 },
  high: 380,
  tyres: [M.chalk, M.chalkDark, M.chalk, M.chalkDark],
  dust: [M.beachLight, M.desertLight],
  loot: 'rock',
  arena: GULCH,
} as const;
const LAKES = {
  title: 'FROZEN LAKE',
  says: 'Grab the golden bone: a giant catfish is after you.',
  course: lakeCourse,
  ground: lakeGround,
  floor: lakeFloor,
  lies: lakeLies,
  runs: lakeRuns,
  ice: [0.2, 0.42],
  waters: new Under(),
  freezes: 17,
  slick: [
    ...[M.ice, M.iceDeep, M.iceLight, M.iceWhite, M.iceDark, M.rinkRed, M.rinkBlue, M.snowDeep],
  ],
  things: ['bait', 'cod', 'wheel-way', 'prize'],
  // it is as good to drive on anywhere
  hard: Object.values(M),
  day: LAKE_DAY,
  hours: HOURS.lake,
  high: 380,
  tyres: [M.ice, M.iceDeep, M.snow, M.snowDeep],
  dust: [M.snow, M.iceWhite],
  loot: 'ice',
  // no thumb holds on ice as they do: with rivals as fast as anywhere people won four rounds of ten here, and six or
  // seven everywhere else
  rivals: { pace: 0.9 },
  arena: LAKE,
} as const;
/** Those to gather blocks in: each place is played in two ways. */
const ARENAS = {
  arena: { ...PITCH, lay: layArena('teams'), rules: 'teams' },
  solo: { ...PITCH, lay: layArena('solo'), rules: 'solo' },
  moon: { ...MOONS, lay: layMoon('teams'), rules: 'teams' },
  'moon-solo': { ...MOONS, lay: layMoon('solo'), rules: 'solo' },
  // (it is people who set the wheel off: without this they won three rounds of four here)
  fair: { ...FAIRS, lay: layFair('teams'), rules: 'teams', rivals: { finds: 1.2 } },
  'fair-solo': { ...FAIRS, lay: layFair('solo'), rules: 'solo' },
  gulch: { ...GULCHES, lay: layGulch('teams'), rules: 'teams' },
  'gulch-solo': { ...GULCHES, lay: layGulch('solo'), rules: 'solo' },
  // (as much there as anywhere else, and they had won more than half of 64 rounds here)
  lake: { ...LAKES, lay: layLake('teams'), rules: 'teams', rivals: { pace: 0.9, finds: 0.93 } },
  'lake-solo': { ...LAKES, lay: layLake('solo'), rules: 'solo' },
} as const satisfies Record<string, World>;

const WORLDS = { ...TRACKS, ...MISSIONS, ...ARENAS };
export type TrackName = keyof typeof TRACKS;
export type MissionName = keyof typeof MISSIONS;
export type ArenaName = keyof typeof ARENAS;
export type WorldName = TrackName | MissionName | ArenaName;
export const TRACK_NAMES = Object.keys(TRACKS) as TrackName[];
export const MISSION_NAMES = Object.keys(MISSIONS) as MissionName[];
/** The arenas there are, a place each, by how they are played. */
export const PLACES: readonly Readonly<Record<Rules, ArenaName>>[] = [
  { teams: 'arena', solo: 'solo' },
  { teams: 'moon', solo: 'moon-solo' },
  { teams: 'fair', solo: 'fair-solo' },
  { teams: 'gulch', solo: 'gulch-solo' },
  { teams: 'lake', solo: 'lake-solo' },
];
/** What that is called. */
export const RULES = {
  teams: { title: 'TEAMS' },
  solo: { title: 'FREE FOR ALL' },
} as const satisfies Record<Rules, { readonly title: string }>;
export const ARENA_NAMES = Object.keys(ARENAS) as ArenaName[];
export const WORLD_NAMES: readonly WorldName[] = [...TRACK_NAMES, ...MISSION_NAMES, ...ARENA_NAMES];
export const worldOf = (name: WorldName): World => WORLDS[name];
export const airOf = (name: WorldName): Air => worldOf(name).air ?? EARTH;
/** By whose name its ground goes, and the land that lies beyond it: a place that is played in two ways has
 * the same in both. */
export const groundOf = (name: WorldName): WorldName =>
  PLACES.find(({ solo }) => solo === name)?.teams ?? name;
/** The one of its kind that comes after this: of the arenas the next place, played in the same way. */
export const after = (name: WorldName): WorldName => {
  const { orders, rules } = worldOf(name);
  const l: readonly WorldName[] = orders
    ? MISSION_NAMES
    : rules
      ? PLACES.map((p) => p[rules])
      : TRACK_NAMES;
  return l[(l.indexOf(name) + 1) % l.length]!;
};
