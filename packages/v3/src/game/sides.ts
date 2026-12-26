import { linear, M, MATERIALS, materialOf } from '../engine/materials';
import type { Handle } from '../engine/renderer';
import type { Flame } from '../fx/effects';
import { SMOKES, type Smoke } from '../fx/trails';
import { SIDES } from '../models/liveries';
import { worldOf, type WorldName } from '../world/worlds';
import type { Game } from './game';
import type { Kin, Make } from './garage';
import type { Vehicle } from './vehicle';

/** What a cube of any material is made of to look at as long as somebody has it, by its number; and
 * after all of those the same for one that is of the trim. */
export type Dye = Uint8Array;

/** How light something is that is dark or light in the colour of whoever has it as well, 0 to 1. */
const SHADES = { dark: 0.06, light: 0.5 } as const;
/** One in so many is of the trim, white among blue ones and black among orange ones: a heap all of one
 * colour is a lump, and one tells the two of them apart by that as well. */
const TRIMS = 9;

function dye(dark: number, main: number, light: number, trim = main): Dye {
  return Uint8Array.from({ length: 512 }, (_, m) => {
    if (m > 255) return trim;
    if (!m || m > MATERIALS) return main;
    const [r, g, b] = linear(materialOf(m).color);
    const y = r * 0.21 + g * 0.72 + b * 0.07;
    return y < SHADES.dark ? dark : y > SHADES.light ? light : main;
  });
}

/** What one that is of `m` is made of to look at, whose own number is `own` (0 to 255). */
export const tinted = (dye: Dye | null | undefined, m: number, own: number): number =>
  dye ? dye[own % TRIMS ? m : 256 + m]! : m;

const TEAMS = SIDES.map(({ dark, main, light, trim }) => dye(dark, main, light, trim));

/** Something that is let go at somebody: by one who has no side, and by one of either. */
export type Looks = readonly [none: Handle, ...of: Handle[]];

/** What flies out behind whoever boosts: fire, and where there are sides that burns in their colours. */
const FIRE: Flame = [M.fireHot, M.fireGold, M.flame];
const FLAMES: readonly Flame[] = [
  [M.sideBlueLight, M.sideBlue, M.sideBlue],
  [M.fireHot, M.sideOrangeLight, M.sideOrange],
];

/** The same where everyone is for themselves: what one has is in the colour of what one drives. */
const MAKES: Readonly<Record<Make, Dye>> = {
  bruiser: dye(M.redDark, M.red, M.petalRed),
  wasp: dye(M.yellowDark, M.yellow, M.petalYellow),
  skitter: dye(M.tealDark, M.teal, M.mint),
  mule: dye(M.orangeDark, M.orange, M.sideOrangeLight),
  streak: dye(M.cat, M.purple, M.catLight),
  hauler: dye(M.navy, M.blue, M.sky),
  tank: dye(M.oliveDark, M.olive, M.oliveLight),
  mech: dye(M.plateDark, M.plate, M.hullDark),
  bigpaw: dye(M.limeDark, M.lime, M.leafPale),
  puffer: dye(M.pinkDark, M.pink, M.blossom),
};

/** In whose colours vehicles are painted in a world: of either side, or in none but their own. */
export function liveries(world: WorldName): readonly (number | null)[] {
  const { arena, rules = 'teams' } = worldOf(world);
  return arena && rules === 'teams' ? [0, 1] : [null];
}

/**
 * Whoever wears my colour is with me: that is all one has to know in a fight of eight. So where two
 * sides play, all that is somebody's is in the colour of their side and nothing else is: what they
 * drive (models/liveries.ts), what they carry and throw, what flies to them, and what they brought
 * home. What is nobody's has its own colours. It is only there to be looked at, and no rule asks.
 */
export class Sides {
  constructor(private readonly game: Game) {}

  private get on(): boolean {
    return this.game.stocks.sides;
  }

  /** In whose colours whoever is on a side is painted: in none but their own where there are none. */
  livery(team: number): number | null {
    return this.on && this.game.bout?.teams ? team : null;
  }

  /** What is a vehicle's has this colour. */
  of(v: Vehicle): Dye | null {
    const { bout } = this.game;
    if (!this.on || !bout) return null;
    return bout.teams ? TEAMS[v.team]! : (MAKES as Partial<Record<Kin, Dye>>)[v.name]!;
  }

  /** What it boosts with is of this. */
  flame(v: Vehicle): Flame {
    const side = this.livery(v.team);
    return side === null ? FIRE : FLAMES[side]!;
  }

  /** And smoke behind it of this, if its driver has won that. */
  smoke(v: Vehicle): Smoke {
    const side = this.livery(v.team);
    if (side === null) return SMOKES[v.name as Make];
    return [SIDES[side]!.main, SIDES[side]!.dark];
  }

  /** And of these one that they let go. */
  look(all: Looks, v: Vehicle): Handle {
    return all[(this.livery(v.team) ?? -1) + 1]!;
  }

  /** And this what is a side's. */
  home(team: number): Dye | null {
    return this.livery(team) === null ? null : TEAMS[team]!;
  }
}
