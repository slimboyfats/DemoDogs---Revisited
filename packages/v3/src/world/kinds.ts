/** How a thing takes a blow from something that drives into it. */
export interface Kind {
  /** Nothing touches it; it gives way (a bush); it flies off whole (a crate); it stands (a tree). */
  readonly hold: 'none' | 'soft' | 'loose' | 'fixed';
  /** How heavy it is, a car being 1. Only for what flies off. */
  readonly mass?: number;
  /** It goes up in flames when it is shot, in a blast of this size. */
  readonly bursts?: number;
  /** How many blocks each of its blocks can carry: where more rests on it, or not right over it any
   * more, it snaps, and what is above comes down. What does not say holds as long as it hangs
   * together. */
  readonly bears?: number;
  /** Instead of `bears`: how much of what holds it up may go before it comes down, 0 to 1. */
  readonly frail?: number;
  /** There are rooms in it: whoever is fast or heavy enough goes in through the wall. */
  readonly hollow?: boolean;
  /** It is all glass: once something bursts its panes its frame comes down too. */
  readonly glass?: boolean;
  /** It goes to pieces when it comes down, and so do they, until nothing is left that bars a road. */
  readonly brittle?: boolean;
  /** How far it leans over in the wind and before a blast, a tree being 1. */
  readonly sways?: number;
  /** It snaps off when it is run into hard enough, and this is what each block of its trunk that is
   * in the way takes: whoever did it goes on, slower. */
  readonly snaps?: number;
  /** What its blocks weigh, those of most things being 1: a tree's crown is mostly air. */
  readonly light?: number;
  /** Water comes out of it: all the time, or once it is knocked off its foot. */
  readonly spouts?: 'always' | 'broken';
  /** It is full of milk, and that goes everywhere when it bursts. */
  readonly milk?: boolean;
  /** What somebody is sent to blow up takes this much, a round of a car's gun being 1, and then all
   * of it goes up at once, whatever is left of it. */
  readonly tough?: number;
  /** Nothing breaks it, but whatever would sets it off: it is the one great thing of an arena, or
   * one of a whole row of them, or what a bait hangs from (game/wonder.ts). */
  readonly launches?: 'one' | 'row' | 'bait' | 'shot' | 'helm' | 'herd';
  /** Somebody is locked up in it: nothing burns when it goes, its bars fly off and out they come. */
  readonly opens?: boolean;
  /** It goes round and round about its middle for as long as it is whole, so many radians a second:
   * to be looked at, it is hit as it was built. */
  readonly turns?: number;
  /** It is full of fireworks: they go up as it does, high over it. */
  readonly sparks?: boolean;
  /** There is something to be read on it, from further off than one sees single blocks. */
  readonly reads?: boolean;
  /** What part of the usual cubes there is to be had of it: snow and ice are big, and mostly air. */
  readonly pays?: number;
}

/** How things take being driven into, by the first part of their name. */
const KINDS: readonly (readonly [string, Kind])[] = [
  ['kerb', { hold: 'none' }],
  ['tree', { hold: 'fixed', sways: 1, snaps: 46, light: 0.15 }],
  ['pine', { hold: 'fixed', sways: 0.8, snaps: 46, light: 0.15 }],
  ['bush', { hold: 'soft', sways: 1.5 }],
  ['reeds', { hold: 'soft', sways: 2.4 }],
  ['lily', { hold: 'none' }],
  ['stump', { hold: 'loose', mass: 0.3 }],
  ['logs', { hold: 'fixed', hollow: true, frail: 0.35, brittle: true }],
  ['crate', { hold: 'loose', mass: 0.16 }],
  ['barrel-red', { hold: 'loose', mass: 0.12, bursts: 16 }],
  ['barrel', { hold: 'loose', mass: 0.12 }],
  ['tyres', { hold: 'loose', mass: 0.14 }],
  ['fence', { hold: 'loose', mass: 0.07 }],
  ['arrows', { hold: 'loose', mass: 0.08 }],
  ['wall', { hold: 'loose', mass: 0.8 }],
  ['board', { hold: 'loose', mass: 1.6, reads: true }],
  ['cactus', { hold: 'loose', mass: 0.3 }],
  ['tnt', { hold: 'loose', mass: 0.2, bursts: 34 }],
  ['fuel', { hold: 'fixed', bursts: 30 }],
  ['arch', { hold: 'fixed', bears: 110, brittle: true }],
  ['derrick', { hold: 'fixed', bears: 130, brittle: true }],
  ['water-tower', { hold: 'fixed', bears: 800, brittle: true }],
  ['spire', { hold: 'fixed', bears: 90, brittle: true }],
  ['cliff', { hold: 'fixed', brittle: true }],
  ['mesa', { hold: 'fixed', brittle: true }],
  ['house', { hold: 'fixed', hollow: true, frail: 0.22, brittle: true }],
  ['hall', { hold: 'fixed', hollow: true, glass: true, brittle: true }],
  ['clock', { hold: 'fixed', frail: 0.25, brittle: true }],
  ['crane', { hold: 'fixed', frail: 0.3, brittle: true }],
  ['hedge', { hold: 'soft', sways: 0.5 }],
  ['stall', { hold: 'loose', mass: 0.22 }],
  ['parked', { hold: 'loose', mass: 0.7, bursts: 18 }],
  ['street-lamp', { hold: 'loose', mass: 0.12 }],
  ['hydrant', { hold: 'loose', mass: 0.12, spouts: 'broken' }],
  ['fountain', { hold: 'fixed', spouts: 'always' }],
  ['bench', { hold: 'loose', mass: 0.08 }],
  ['dome', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true }],
  ['tunnel', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true }],
  ['solar', { hold: 'loose', mass: 0.3 }],
  ['rover', { hold: 'loose', mass: 0.7, bursts: 18 }],
  ['lander', { hold: 'fixed', frail: 0.3, brittle: true }],
  ['radar', { hold: 'fixed', frail: 0.3, brittle: true }],
  ['gantry', { hold: 'fixed', frail: 0.3, brittle: true }],
  ['ship', { hold: 'fixed', tough: 1, launches: 'one' }],
  ['moonrock', { hold: 'loose', mass: 0.6 }],
  ['wheel-stand', { hold: 'fixed', tough: 1, launches: 'one' }],
  ['cannon-base', { hold: 'fixed', tough: 1, launches: 'shot' }],
  ['bigtop', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true }],
  ['carousel', { hold: 'fixed', tough: 1, launches: 'herd', turns: 0.55 }],
  ['pony', { hold: 'loose', mass: 0.3 }],
  ['slide', { hold: 'fixed', frail: 0.3, brittle: true }],
  ['sandcastle', { hold: 'fixed', hollow: true, frail: 0.4, brittle: true }],
  ['palm', { hold: 'fixed', sways: 0.9, snaps: 40, light: 0.15 }],
  ['skittle', { hold: 'loose', mass: 0.35 }],
  ['dodgem', { hold: 'loose', mass: 0.3 }],
  ['booth', { hold: 'loose', mass: 0.5 }],
  ['hut', { hold: 'loose', mass: 0.5 }],
  ['present', { hold: 'loose', mass: 0.16 }],
  ['parasol', { hold: 'loose', mass: 0.06 }],
  ['icevan', { hold: 'loose', mass: 0.7, bursts: 18 }],
  ['fireworks', { hold: 'loose', mass: 0.2, bursts: 24, sparks: true }],
  ['hoodoo', { hold: 'fixed', tough: 1, launches: 'row', pays: 0.6 }],
  ['western', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true }],
  ['digging', { hold: 'fixed', hollow: true, frail: 0.4, brittle: true }],
  ['dino', { hold: 'fixed', hollow: true, frail: 0.3, brittle: true }],
  ['cart', { hold: 'loose', mass: 0.3 }],
  ['wagon', { hold: 'loose', mass: 0.5 }],
  ['shack', { hold: 'loose', mass: 0.5 }],
  ['gold-engine', { hold: 'fixed', bursts: 30, pays: 0.8 }],
  ['saucer', { hold: 'fixed', bursts: 34 }],
  ['gold-wagon', { hold: 'loose', mass: 0.9 }],
  ['train-mouth', { hold: 'fixed', reads: true }],
  ['bait-poles', { hold: 'none', launches: 'bait' }],
  ['bait-pole', { hold: 'loose', mass: 0.2, brittle: true, pays: 0.2 }],
  ['icehut', { hold: 'loose', mass: 0.6, pays: 0.8 }],
  ['snowman', { hold: 'loose', mass: 0.4, pays: 0.42 }],
  ['igloo', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true, pays: 0.5 }],
  ['spikes', { hold: 'loose', mass: 0.3, pays: 0.38 }],
  ['icebreaker', { hold: 'fixed', tough: 1, launches: 'helm' }],
  ['breaker-ice', { hold: 'none' }],
  ['xmas-tree', { hold: 'fixed', sways: 0.3, snaps: 60, light: 0.15, pays: 0.25 }],
  ['sleigh', { hold: 'loose', mass: 0.7 }],
  ['fir', { hold: 'fixed', sways: 0.7, snaps: 46, light: 0.15, pays: 0.55 }],
  ['cabin', { hold: 'fixed', hollow: true, frail: 0.24, brittle: true }],
  ['prize-bone', { hold: 'fixed', tough: 26, bursts: 30 }],
  ['camp-gate', { hold: 'fixed', frail: 0.3, brittle: true, tough: 60 }],
  ['camp-pillar', { hold: 'fixed', frail: 0.4, brittle: true }],
  ['camp-wall', { hold: 'fixed', hollow: true, frail: 0.3, brittle: true }],
  ['camp-hq', { hold: 'fixed', hollow: true, frail: 0.2, brittle: true, tough: 110 }],
  ['camp-shed', { hold: 'fixed', hollow: true, frail: 0.25, brittle: true, tough: 110 }],
  [
    'camp-dairy',
    {
      hold: 'fixed',
      hollow: true,
      frail: 0.2,
      brittle: true,
      bursts: 40,
      milk: true,
      tough: 130,
    },
  ],
  ['camp-silo', { hold: 'fixed', bursts: 30, milk: true, tough: 45 }],
  ['camp-fish', { hold: 'fixed', bursts: 46, tough: 70 }],
  ['camp-tent', { hold: 'loose', mass: 0.25 }],
  ['camp-post', { hold: 'fixed', snaps: 40, brittle: true }],
  ['camp-sign', { hold: 'loose', mass: 0.1 }],
  ['camp-cross', { hold: 'loose', mass: 0.9 }],
  ['camp-crate', { hold: 'loose', mass: 0.16 }],
  ['camp-cage', { hold: 'fixed', brittle: true, tough: 24, opens: true }],
  ['camp-banner', { hold: 'loose', mass: 0.1 }],
];

/** All there may be to say of a kind, in the order all of them have it: the picture asks some hundreds of things
 * for theirs, and as long as each had only what there is to say of it, a browser looked for that in every one
 * of them anew. That took longer than all else a picture does for a thing far off. */
const ALL: { readonly [K in keyof Required<Kind>]: Kind[K] | undefined } = {
  ...{ hold: 'fixed', mass: undefined, bursts: undefined, bears: undefined, frail: undefined },
  ...{ hollow: undefined, glass: undefined, brittle: undefined, sways: undefined },
  ...{ snaps: undefined, light: undefined, spouts: undefined, milk: undefined, tough: undefined },
  ...{ launches: undefined, opens: undefined, turns: undefined, sparks: undefined },
  ...{ reads: undefined, pays: undefined },
};
const FIXED = ALL as Kind;
const EVERY = KINDS.map(([name, kind]) => [name, { ...ALL, ...kind } as Kind] as const);
export const kindOf = (name: string): Kind => EVERY.find(([n]) => name.startsWith(n))?.[1] ?? FIXED;
