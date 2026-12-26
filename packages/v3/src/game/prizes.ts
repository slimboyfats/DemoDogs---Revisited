import { worldOf, type WorldName } from '../world/worlds';

/**
 * What there is to win for one's dog and what it drives: four sorts of things, seven of each, and for
 * each thing a deed of its own that it is had by. They are worn in every arena, for the others to see
 * and hear, and make nobody faster or stronger: no rule asks for them.
 */
export const SORTS = ['hat', 'paint', 'trail', 'horn'] as const;
export type Sort = (typeof SORTS)[number];
export const HATS = [
  'tophat',
  'helmet',
  'propeller',
  'cowboy',
  'catfish',
  'crown',
  'party',
] as const;
export const PAINTS = ['checkers', 'galaxy', 'candy', 'flames', 'ice', 'gold', 'tiger'] as const;
export const TRAILS = [
  'confetti',
  'stars',
  'rainbow',
  'dust',
  'snow',
  'fireworks',
  'smoke',
] as const;
export const HORNS = ['air', 'laser', 'clown', 'whistle', 'bells', 'fanfare', 'duck'] as const;
export type Hat = (typeof HATS)[number];
export type Paint = (typeof PAINTS)[number];
export type Trail = (typeof TRAILS)[number];
export type Horn = (typeof HORNS)[number];
/** Any of them: no two are called the same. */
export type Prize = Hat | Paint | Trail | Horn;

/** Where they are won, in the order each sort of them has above: in one of the arenas, whichever way
 * that is played, in a cup, or anywhere. */
export const WHERE = ['arena', 'moon', 'fair', 'gulch', 'lake', 'cup', 'any'] as const;
export type Where = (typeof WHERE)[number];

/** What whoever drives does that is counted: rounds they played and won, others they blew up, cubes
 * they got and those of them that were somebody else's; what there is to do with the great thing in
 * each arena; and how a cup came out. */
export const DEEDS = [
  'round',
  'win',
  'wreck',
  'got',
  'stolen',
  'liftoff',
  'burgle',
  'slam',
  'rolls',
  'catch',
  'strike',
  'rob',
  'row',
  'squash',
  'bait',
  'sail',
  'swallow',
  'shot',
  'cup',
  'podium',
  'champion',
] as const;
export type Deed = (typeof DEEDS)[number];

export interface Won {
  readonly sort: Sort;
  readonly name: string;
  readonly where: Where;
  /** What one has to do for it, and how much of that: in all, or in one round, or in one go. */
  readonly says: string;
  readonly deed: Deed;
  readonly much: number;
  readonly by: 'all' | 'round' | 'go';
}

type Row = readonly [name: string, says: string, deed: Deed, much?: number, by?: Won['by']];

/** Hats are for what is only done there, and paint for winning; a trail takes a while, and a horn is
 * there as soon as one tries what is great about a place. */
const LIST: Readonly<Record<Sort, readonly Row[]>> = {
  hat: [
    ['TOP HAT', 'Get 6,000 blocks in one round', 'got', 6000, 'round'],
    ['SPACE HELMET', 'Slam down on 3 rivals', 'slam', 3],
    ['PROPELLER CAP', 'A STRIKE with the giant wheel', 'strike'],
    ['COWBOY HAT', 'Squash a rival under a tower', 'squash'],
    ['CATFISH', 'Have the catfish swallow a rival', 'swallow'],
    ['CROWN', 'Win a cup', 'champion'],
    ['PARTY HAT', 'Play 5 rounds', 'round', 5],
  ],
  paint: [
    ['CHECKERS', 'Win a round', 'win'],
    ['GALAXY', 'Win a round', 'win'],
    ['CANDY', 'Win a round', 'win'],
    ['FLAMES', 'Win a round', 'win'],
    ['ICE', 'Win a round', 'win'],
    ['GOLD', 'Win 3 cups', 'champion', 3],
    ['TIGER', 'Get 50,000 blocks', 'got', 50000],
  ],
  trail: [
    ['CONFETTI', 'Get fired out of the cannon 3 times', 'shot', 3],
    ['STARS', 'Leap into the cat burglar 3 times', 'burgle', 3],
    ['RAINBOW', 'Catch 10 of the carousel’s horses', 'catch', 10],
    ['GOLD DUST', 'Have 15 towers fall in a row', 'row', 15, 'go'],
    ['SNOW', 'Sail the icebreaker 3 times', 'sail', 3],
    ['FIREWORKS', 'Stand on the podium', 'podium'],
    ['SMOKE', 'Blow up 10 rivals', 'wreck', 10],
  ],
  horn: [
    ['AIR HORN', 'Steal 500 blocks', 'stolen', 500],
    ['RAY GUN', 'Ram the rocket', 'liftoff'],
    ['CLOWN HORN', 'Roll the giant wheel', 'rolls'],
    ['STEAM WHISTLE', 'Rob the gold train', 'rob'],
    ['SLEIGH BELLS', 'Take the golden bone on the lake', 'bait'],
    ['FANFARE', 'Finish a cup', 'cup'],
    ['RUBBER DUCK', 'Play a round', 'round'],
  ],
};

const NAMED: Readonly<Record<Sort, readonly Prize[]>> = {
  hat: HATS,
  paint: PAINTS,
  trail: TRAILS,
  horn: HORNS,
};
/** Those of a sort, in the order of where they are won. */
export const ofSort = (sort: Sort): readonly Prize[] => NAMED[sort];
/** All of them, those of a sort one after another. */
export const PRIZES: readonly Prize[] = SORTS.flatMap((s) => NAMED[s]);

const ALL = Object.fromEntries(
  SORTS.flatMap((sort) =>
    LIST[sort].map(([name, says, deed, much = 1, by = 'all'], i) => [
      NAMED[sort][i]!,
      { sort, name, where: WHERE[i]!, says, deed, much, by },
    ]),
  ),
) as Record<Prize, Won>;
/** What it is and how it is won. */
export const prizeOf = (p: Prize): Won => ALL[p];
export const isPrize = (what: unknown): what is Prize =>
  typeof what === 'string' && Object.hasOwn(ALL, what);

/** Which of the places a world is: how it is played there makes no difference. */
export function whereOf(name: WorldName): Where {
  const { rules } = worldOf(name);
  const place = name === 'solo' ? 'arena' : name.replace(/-solo$/, '');
  return rules && (WHERE as readonly string[]).includes(place) ? (place as Where) : 'any';
}
/** What a place is called. */
export const calledOf = (w: Where): string =>
  w === 'any' ? 'ANYWHERE' : w === 'cup' ? 'THE CUP' : worldOf(w).title;

/** What one wears: at most one thing of each sort. */
export interface Wear {
  readonly hat: Hat | null;
  readonly paint: Paint | null;
  readonly trail: Trail | null;
  readonly horn: Horn | null;
}
export const NOTHING: Wear = { hat: null, paint: null, trail: null, horn: null };

/** The same in four letters, to tell it to others: for each sort which one it is, 0 for none. */
export const wornAs = (w: Wear): string =>
  SORTS.map((s) => {
    const is = w[s];
    return is ? NAMED[s].indexOf(is) + 1 : 0;
  }).join('');
/** And back again: what makes no sense is nothing. */
export function wearOf(letters: unknown): Wear {
  if (typeof letters !== 'string' || !/^[0-7]{4}$/.test(letters)) return NOTHING;
  const at = (i: number): Prize | null => NAMED[SORTS[i]!][Number(letters[i]) - 1] ?? null;
  return Object.fromEntries(SORTS.map((s, i) => [s, at(i)])) as unknown as Wear;
}

/** Of these it is not how many there were that counts but the most in one go. */
const GOES: ReadonlySet<Deed> = new Set(['row']);

/** What the one who drives here has done in the round that is on. Nobody's rule asks for it. */
export class Deeds {
  private readonly n = new Map<Deed, number>();
  private seed: number | null = null;
  /** Which round it is, one more with each. */
  no = 0;

  /** A round begins; those who play together may see the same one from its beginning again, which is
   * told by its `seed`. */
  begins(seed: number | null): void {
    this.n.clear();
    if (seed === null || seed !== this.seed) this.no++;
    this.seed = seed;
  }

  did(what: Deed, much = 1): void {
    const was = this.of(what);
    this.n.set(what, GOES.has(what) ? Math.max(was, much) : was + much);
  }

  of(what: Deed): number {
    return this.n.get(what) ?? 0;
  }
}
