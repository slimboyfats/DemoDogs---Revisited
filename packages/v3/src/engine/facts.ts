import type { Program } from './gl';

/**
 * What every program has to know of a picture: where the eye is, what o'clock it is, where the sun
 * stands and through what air one looks. A chip has as much to do with a call that tells it one number as
 * with one that tells it a whole list, and there are a dozen programs to a picture. So all of that lies in
 * two lists, and each goes over in one go: `u_facts` what is to be as fine as it is, and `u_tints` the
 * colours, for which half the digits do (engine/digits.ts). Every shader begins with `KNOWN`, knows each of
 * them by a name of its own and declares none.
 */

/** Where in the first list each of them lies, and how many numbers it is: it never goes over the end of a
 * row of four. */
const FACTS = {
  /** From a place in the world to one in the picture. */
  u_vp: [0, 16],
  /** The eye. */
  u_eye: [16, 3],
  /** Whether the points of this picture tell of their edges (engine/edges.ts), or each is drawn several
   * times over. */
  u_tells: [19, 1],
  /** Of the map of what moves (`SHADE` in shaders.ts): its corner, and one over its size. */
  u_shadowAt: [20, 4],
  /** About which place, and how far from it, there is anything in the map of what stands still. */
  u_known: [24, 3],
  /** What o'clock it is, in seconds. */
  u_time: [27, 1],
  /** How far the clouds have come, one over how far on they begin anew, and whether there are any. */
  u_drift: [28, 4],
  /** Where the ground goes over into the picture of it from afar: about which place, from how far off it
   * on, and to where. */
  u_fade: [32, 4],
  /** Of that picture: the corner of the world, and one over its size. */
  u_whole: [36, 4],
  /** The clock once more; how much the wind shows, and how much it glitters. */
  u_living: [40, 3],
  /** How high level ground is. */
  u_level: [43, 1],
  /** Towards the sun. */
  u_sun: [44, 3],
  /** Whether it is the ground one sees where one looks down and nothing is drawn. */
  u_footed: [47, 1],
  /** How far a shadow falls to both sides for each block of height. */
  u_slope: [48, 2],
  /** One over the size of the maps of what stands still, in blocks. */
  u_stillAt: [50, 2],
  /** From how far off there is any haze, one over how far it takes, and over the most of its colour. */
  u_haze: [52, 3],
  /** Whether a crowd wears the colour of the home at its end of the world. */
  u_sides: [55, 1],
  /** Where the picture of what lies all round was taken, and how far off what is on it is; 0 for none. */
  u_walls: [56, 3],
  /** How wide a way to the place that is to be seen loose cubes leave free. */
  u_clear: [59, 1],
  /** That place, and how wide the hole is that is cut into what stands before it. */
  u_hole: [60, 4],
  /** Of a crowd: the time, how wild they are, where the wave is, how high it goes. */
  u_crowd: [64, 4],
  /** How much shows through ice, looked at from right above, and along it; nothing where there is none. */
  u_ice: [68, 2],
  /** Of what wheels leave on the ground: which is laid next, and how many stay. */
  u_age: [70, 2],
  /** How broad a point of the picture is one block off the eye. */
  u_broad: [72, 1],
  /** One over how much of the map of what moves goes over into the sun where it ends. */
  u_rim: [73, 1],
} as const;
/** Those of them that are yes or no. */
const ASKED: ReadonlySet<string> = new Set(['u_tells', 'u_footed', 'u_sides']);
const ROWS = 19;

/** And in which row of the other each colour lies: the light of the day takes six (`LIGHTS` in
 * shaders.ts); what colour shade is beside the light it is taken out of; what colour the air has. */
const TINTS = { u_light: 0, u_dusk: 6, u_air: 7 } as const;
const COLOURS = 8;

type Fact = keyof typeof FACTS;
type Tint = keyof typeof TINTS;

/** What stands for such a name in a shader. */
function meant(name: string, at: number, n: number): string {
  const row = (i: number): string => `u_facts[${String(i)}]`;
  const from = at >> 2;
  if (n > 4) return `mat4(${[0, 1, 2, 3].map((i) => row(from + i)).join(', ')})`;
  const own = n === 4 ? row(from) : `${row(from)}.${'xyzw'.slice(at & 3, (at & 3) + n)}`;
  return ASKED.has(name) ? `(${own} > 0.5)` : own;
}

/** What every shader begins with, to know all of them. */
export const KNOWN = `
uniform highp vec4 u_facts[${ROWS}];
uniform mediump vec4 u_tints[${COLOURS}];
${Object.entries(FACTS)
  .map(([name, [at, n]]) => `#define ${name} ${meant(name, at, n)}`)
  .join('\n')}
#define u_dusk u_tints[${TINTS.u_dusk}].rgb
#define u_air u_tints[${TINTS.u_air}].rgb
`;

/** How many states there ever were of all such lists: no two of them have the same. */
let states = 0;

/** A list of numbers that goes over in one go, to whoever does not know it as it is by now. */
export class Told {
  private readonly all: Float32Array;
  private state = 0;
  private fresh = true;

  constructor(
    /** What it is called in the shaders, how many numbers it is, and how many of them go to a row. */
    private readonly name: string,
    n: number,
    private readonly wide: 3 | 4,
  ) {
    this.all = new Float32Array(n);
  }

  /** Its `at`th number is this from now on. */
  set(at: number, v: number): void {
    const { all } = this;
    const own = Math.fround(v);
    if (all[at] === own) return;
    all[at] = own;
    this.fresh = true;
  }

  /** All of it is this from now on. */
  fill(l: ArrayLike<number>): void {
    for (let i = 0; i < l.length; i++) this.set(i, l[i]!);
  }

  /** Tell a program that is at work, if it does not know. */
  tell(gl: WebGL2RenderingContext, p: Program): void {
    if (this.fresh) {
      this.fresh = false;
      this.state = ++states;
    }
    const { name, state, all } = this;
    if (p.knows.get(name) === state) return;
    p.knows.set(name, state);
    if (this.wide === 4) gl.uniform4fv(p.u(name), all);
    else gl.uniform3fv(p.u(name), all);
  }
}

/** What is told of one picture, or of a map: what is not said of it is 0. */
export class Facts extends Told {
  constructor() {
    super('u_facts', ROWS * 4, 4);
  }

  put(what: Fact, a: number, b = 0, c = 0, d = 0): void {
    const [at, n] = FACTS[what];
    this.set(at, a);
    if (n > 1) this.set(at + 1, b);
    if (n > 2) this.set(at + 2, c);
    if (n > 3) this.set(at + 3, d);
  }

  lay(what: Fact, l: ArrayLike<number>): void {
    const [at, n] = FACTS[what];
    for (let i = 0; i < n; i++) this.set(at + i, l[i]!);
  }
}

/** By what light all of it is seen: that hardly ever changes. */
export class Tints extends Told {
  constructor() {
    super('u_tints', COLOURS * 4, 4);
  }

  /** A colour, or as many of them as there are, one after another, three numbers each. */
  lay(what: Tint, l: ArrayLike<number>): void {
    const row = TINTS[what];
    for (let i = 0; i < l.length; i++) this.set((row + Math.floor(i / 3)) * 4 + (i % 3), l[i]!);
  }
}
