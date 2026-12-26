import { linear, M, MATERIALS, materialOf } from '../engine/materials';
import type { Handle } from '../engine/renderer';
import type { Flame } from '../fx/effects';
import { SMOKES, type Smoke } from '../fx/trails';
import { SIDES } from '../models/liveries';
import type { Game } from './game';
import type { Kin, Make } from './garage';
import type { Paint } from './prizes';
import type { Vehicle } from './vehicle';

/** What a cube of any material is made of to look at as long as somebody has it, by its number; after
 * all of those the same for one that is of the trim, and then for one that is a light one. */
export type Dye = Uint8Array;

/** How light something is that is dark or light in the colour of whoever has it as well, 0 to 1. */
const SHADES = { dark: 0.06, light: 0.5 } as const;

/** Which cubes of a heap are of the trim, by where they are in it, in blocks from its middle. */
type Trim = (x: number, y: number, z: number) => boolean;
/** Of the others one in so many is a light one, or a heap of what came off one house would be one lump. */
const LIGHTS = 5;
/** The blue have a white stripe over them from nose to tail, as on their paint, and the orange a tiger's
 * black bands: so one tells them apart by that as well as by their colours, and which way they go. */
export const TRIMS: readonly [Trim, Trim] = [
  (_, y) => Math.abs(y) < 7,
  (x, _, z) => (x * 0.75 + z + 240) % 24 < 7,
];

function dye(dark: number, main: number, light: number, trim = main): Dye {
  const to = [dark, main, light, light];
  return Uint8Array.from({ length: 768 }, (_, i) => {
    const m = i & 255;
    if (i >> 8 === 1) return trim;
    const [r, g, b] = linear(materialOf(m && m <= MATERIALS ? m : M.red).color);
    const y = r * 0.21 + g * 0.72 + b * 0.07;
    return to[(y < SHADES.dark ? 0 : y > SHADES.light ? 2 : 1) + (i >> 9)]!;
  });
}

/** What becomes of each cube of a heap that has a trim, `at` being where they are: 0 nothing, 1 it is of
 * the trim, 2 it is a light one. */
export const patterned = (at: ArrayLike<number>, is: Trim): Uint8Array =>
  Uint8Array.from({ length: at.length / 3 }, (_, k) => {
    if (is(at[k * 3]!, at[k * 3 + 1]!, at[k * 3 + 2]!)) return 1;
    return (Math.imul(k + 1, 2654435761) >>> 8) % LIGHTS ? 0 : 2;
  });

/** What one that is of `m` is made of to look at, and one in a heap that is of its trim or a light one
 * (`patterned`). */
export const tinted = (dye: Dye | null | undefined, m: number, is = 0): number =>
  dye ? dye[(is << 8) + m]! : m;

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

/** Whose colours of its own are too like those of a side: for the others would not know what it is. */
const LIKE: ReadonlySet<Kin | Paint> = new Set(['mule', 'hauler', 'tiger'] as const);

/**
 * Whoever wears my colour is with me: that is all one has to know in a fight of eight. So where two
 * sides play, all that is somebody's is in the colour of their side and nothing else is: what they
 * drive (models/liveries.ts), what they carry and throw, what flies to them, and what they brought
 * home. What is nobody's has its own colours. And what whoever plays here drives has those they picked
 * it for: nobody has to be told who they are themselves. It is only there to be looked at, and no rule
 * asks.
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

  /** And what this one is painted in: null is its own paint. */
  coat(v: Vehicle): number | null {
    const { game } = this;
    const paint = game.finery.coat(v.name);
    const own =
      v === game.me && game.stocks.mine && !LIKE.has(v.name) && !(paint && LIKE.has(paint));
    return own ? null : this.livery(v.team);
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
