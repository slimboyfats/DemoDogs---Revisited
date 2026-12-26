import { M, type MaterialName } from '../engine/materials';
import type { Mesh } from '../engine/mesher';
import type { Shaped } from '../engine/shaped';
import { Volume } from '../engine/volume';
import type { Make } from '../game/garage';
import type { Paint } from '../game/prizes';
import type { Assembled } from '../work/jobs';

/**
 * Where two sides play, whoever is of one is painted in that one's colour all over, whatever they
 * drive: one tells a make by its shape, and whose side it is on by its colour. So nothing of a make's
 * own paint is left on it, nor of a coat that was won: that keeps its pattern. The blocks stay where
 * they are, only what they are made of is another: so it takes no more than a list of what goes for
 * what, and a picture of it costs what the other did.
 */

/** What there is of a side's colour on what it drives: most of it, what is darker and what is lighter,
 * and its stripes, which are white for the one and black for the other: so those who see no colours
 * can tell them apart as well. */
interface Side {
  readonly main: number;
  readonly dark: number;
  readonly light: number;
  readonly trim: number;
}
export type Tint = keyof Side;

export const SIDES: readonly [Side, Side] = [
  { main: M.sideBlue, dark: M.sideBlueDark, light: M.sideBlueLight, trim: M.white },
  { main: M.sideOrange, dark: M.sideOrangeDark, light: M.sideOrangeLight, trim: M.black },
];

type Dye = Partial<Record<MaterialName, Tint>>;
/** Whoever sits in it, and what it shoots with, are of no side. */
const NEVER: ReadonlySet<string> = new Set(['dog', 'gun', 'pod']);

/** What each make is painted in, and what goes in place of that. */
const LIVERIES: Readonly<Record<Make, Dye>> = {
  bruiser: { red: 'main', redDark: 'dark', stripe: 'trim' },
  wasp: { yellow: 'main', yellowDark: 'dark', stripe: 'trim' },
  skitter: { teal: 'main', tealDark: 'main', steelDark: 'dark', yellow: 'trim', white: 'trim' },
  mule: { orange: 'main', orangeDark: 'dark' },
  streak: { purple: 'main', navy: 'dark', stripeLight: 'trim' },
  hauler: { blue: 'main', navy: 'dark', stripeLight: 'trim' },
  tank: {
    olive: 'main',
    oliveDark: 'dark',
    oliveBrown: 'dark',
    oliveLight: 'light',
    canvas: 'light',
  },
  mech: { plate: 'main', plateDark: 'dark', red: 'trim' },
  bigpaw: { lime: 'main', limeDark: 'dark', purple: 'dark', petalYellow: 'trim' },
  puffer: { pink: 'main', pinkDark: 'dark', petalYellow: 'trim', navy: 'dark' },
};

/** The same for each coat of paint one can win: its pattern is still to be seen, in two tones of the
 * side's colour, as with much of the trim in it a car is half white; and the gold of the golden one. */
const COATS: Readonly<Record<Paint, Dye>> = {
  checkers: { black: 'dark', redDark: 'dark', white: 'main' },
  galaxy: { codDark: 'dark', catDark: 'dark', cat: 'main', catShot: 'light' },
  candy: { rinkRed: 'main', redDark: 'dark', white: 'light', snowDeep: 'light' },
  flames: { black: 'main', seam: 'dark', red: 'dark', orange: 'light', yellow: 'light' },
  ice: { ice: 'main', iceLight: 'light', iceDeep: 'main', iceDark: 'dark', snow: 'light' },
  gold: { gold: 'main', foilDark: 'dark' },
  tiger: { cupOrange: 'main', orangeDark: 'dark', black: 'trim' },
};

/** And for what they let go at one another: all of that is red as long as it is nobody's. */
const SHOTS: Dye = {
  ...{ red: 'main', signalRed: 'main', kerbRed: 'main' },
  ...{ redDark: 'dark', coral: 'light', sky: 'light' },
};

/** What goes for what in the colours of a side. */
function table(all: Dye, side: number): Uint8Array {
  const to = Uint8Array.from({ length: 256 }, (_, m) => m);
  const of = SIDES[side]!;
  for (const [name, tint] of Object.entries(all)) to[M[name as MaterialName]] = of[tint];
  return to;
}

/** A picture with each of its faces of something else. */
function dyed(mesh: Mesh, to: Uint8Array): Mesh {
  const faces = mesh.faces.slice();
  for (let i = 0; i < faces.length; i += 4) faces[i] = to[faces[i]!]!;
  return { ...mesh, faces, ...(mesh.glass && { glass: dyed(mesh.glass, to) }) };
}

/** Something that is let go at somebody by one who is of a side. */
export const shot = (mesh: Mesh, side: number): Mesh => dyed(mesh, table(SHOTS, side));

/** One of a make, in a coat of paint or without, as it is on a side. */
export function sided(
  { vehicle, shaped }: Assembled,
  make: Make,
  paint: Paint | null,
  side: number,
): Assembled {
  const to = table({ ...LIVERIES[make], ...(paint && COATS[paint]) }, side);
  const vols = new Map<Volume, Volume>();
  const made = new Map<Volume, Shaped>();
  const vol = (v: Volume): Volume => {
    let is = vols.get(v);
    if (is) return is;
    is = new Volume(
      v.sx,
      v.sy,
      v.sz,
      v.cells.map((m) => to[m]!),
    );
    vols.set(v, is);
    const s = shaped.get(v)!;
    made.set(is, { ...s, vol: is, mesh: dyed(s.mesh, to), rough: s.rough && dyed(s.rough, to) });
    return is;
  };
  const parts = vehicle.parts.map((p) => {
    if (NEVER.has(p.name)) {
      made.set(p.vol, shaped.get(p.vol)!);
      return p;
    }
    return { ...p, vol: vol(p.vol), ...(p.frames && { frames: p.frames.map(vol) }) };
  });
  return { vehicle: { ...vehicle, parts }, shaped: made };
}
