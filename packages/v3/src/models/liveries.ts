import { M, type MaterialName } from '../engine/materials';
import { chain, identity, rotation, translation, type Mat4 } from '../engine/math';
import { DIRS, wayOf, type Mesh } from '../engine/mesher';
import type { Shaped } from '../engine/shaped';
import { Volume } from '../engine/volume';
import type { Make } from '../game/garage';
import type { Paint } from '../game/prizes';
import type { Assembled } from '../work/jobs';
import type { Vehicle } from './kit';
import { SCHEMES, type Spot } from './schemes';

/**
 * Where two sides play, whoever is of one is painted in that one's colour all over, whatever they
 * drive: one tells a make by its shape and by the pattern it has in the two tones of its side
 * (schemes.ts), and whose side it is on by its colour. So nothing of a make's own paint is left on it,
 * nor of a coat that was won: that keeps its pattern. The blocks stay where they are, only what they
 * are made of is another: so it takes no more than a list of what goes for what, and a look at each
 * face, and a picture of it costs what the other did.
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

/** The pattern of a make in the colours of a side: `was` says what a painted block is without one, by the
 * number of its material, and nothing of what is not painted. */
interface Pattern {
  readonly was: readonly (Tint | undefined)[];
  readonly scheme: (at: Spot) => Tint;
  readonly of: Record<Tint, number>;
}

function pattern(make: Make, side: number): Pattern {
  const was: (Tint | undefined)[] = [];
  for (const [name, tint] of Object.entries(LIVERIES[make])) was[M[name as MaterialName]] = tint;
  return { was, scheme: SCHEMES[make], of: SIDES[side]! };
}

const spot = { x: 0, y: 0, z: 0, was: 'main' } as { -readonly [K in keyof Spot]: Spot[K] };
/** What a painted block is in a pattern: its middle in its own part, and `at` where that is in the vehicle. */
function laid(lies: Pattern, was: Tint, at: Mat4, x: number, y: number, z: number): number {
  spot.x = at[0]! * x + at[4]! * y + at[8]! * z + at[12]!;
  spot.y = at[1]! * x + at[5]! * y + at[9]! * z + at[13]!;
  spot.z = at[2]! * x + at[6]! * y + at[10]! * z + at[14]!;
  spot.was = was;
  return lies.of[lies.scheme(spot)];
}

/** Lay a pattern over a part: over each painted block that one sees and over what one sees of it. */
function lays({ quads, faces }: Mesh, own: Volume, is: Volume, at: Mat4, lies: Pattern): void {
  const place: [number, number, number] = [0, 0, 0];
  for (let q = 0; q < quads.length; q += 4) {
    const [from, shape, first] = [quads[q]!, quads[q + 1]!, quads[q + 2]!];
    const { u, v } = DIRS[wayOf(shape)]!;
    const [w, h] = [shape & 1023, (shape >> 10) & 1023];
    for (let f = 0; f < w * h; f++) {
      place[0] = from & 1023;
      place[1] = (from >> 10) & 1023;
      place[2] = (from >> 20) & 1023;
      place[u] += f % w;
      place[v] += Math.floor(f / w);
      const [i, j, k] = place;
      const cell = i + own.sx * (j + own.sy * k);
      const was = lies.was[own.cells[cell]!];
      if (!was) continue;
      const m = laid(lies, was, at, i + 0.5, j + 0.5, k + 0.5);
      faces[(first + f) * 4] = is.cells[cell] = m;
    }
  }
}

/** Where the blocks of each part are in a vehicle that stands there as it was made. */
function placed({ parts }: Vehicle): Mat4[] {
  const joints = new Map<string, Mat4>();
  return parts.map((p) => {
    const joint = chain(
      p.on ? joints.get(p.on)! : identity(),
      translation(...p.at),
      rotation(2, p.flip ? Math.PI : 0),
    );
    joints.set(p.name, joint);
    return chain(joint, translation(-p.pivot[0], -p.pivot[1], -p.pivot[2]));
  });
}

/** What goes for what on one of a make, in a coat of paint or without, and the pattern on it: a coat of
 * paint has one of its own. */
const dyes = (
  make: Make,
  paint: Paint | null,
  side: number,
): readonly [to: Uint8Array, lies: Pattern | null] => [
  table({ ...LIVERIES[make], ...(paint && COATS[paint]) }, side),
  paint ? null : pattern(make, side),
];

/** The same as `sided` for one there is no picture of yet, whatever size its blocks have (`finely`). */
export function clad(vehicle: Vehicle, make: Make, paint: Paint | null, side: number): Vehicle {
  const [to, lies] = dyes(make, paint, side);
  const vols = new Map<Volume, Volume>();
  const at = placed(vehicle);
  const parts = vehicle.parts.map((p, i) => {
    if (NEVER.has(p.name)) return p;
    let vol = vols.get(p.vol);
    if (!vol) {
      vol = p.vol.clone().paint((x, y, z, m) => {
        const was = lies?.was[m];
        return was ? laid(lies!, was, at[i]!, x, y, z) : to[m]!;
      });
      vols.set(p.vol, vol);
    }
    return { ...p, vol };
  });
  return { ...vehicle, parts };
}

/** One of a make, in a coat of paint or without, as it is on a side. */
export function sided(
  { vehicle, shaped }: Assembled,
  make: Make,
  paint: Paint | null,
  side: number,
): Assembled {
  const [to, lies] = dyes(make, paint, side);
  const vols = new Map<Volume, Volume>();
  const made = new Map<Volume, Shaped>();
  const places = placed(vehicle);
  const vol = (v: Volume, at: Mat4): Volume => {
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
    const mesh = dyed(s.mesh, to);
    if (lies) lays(mesh, v, is, at, lies);
    made.set(is, { ...s, vol: is, mesh, rough: s.rough && dyed(s.rough, to) });
    return is;
  };
  const parts = vehicle.parts.map((p, i) => {
    if (NEVER.has(p.name)) {
      for (const v of [p.vol, ...(p.frames ?? [])]) made.set(v, shaped.get(v)!);
      return p;
    }
    const at = places[i]!;
    const frames = p.frames?.map((f) => vol(f, at));
    return { ...p, vol: vol(p.vol, at), ...(frames && { frames }) };
  });
  return { vehicle: { ...vehicle, parts }, shaped: made };
}
