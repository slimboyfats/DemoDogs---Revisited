import { cube, sq } from '../engine/exact';
import { M } from '../engine/materials';
import type { Vec3 } from '../engine/math';
import { Volume } from '../engine/volume';
import { SIDES } from './liveries';

/**
 * The dogs that drive, as an arena shows them: from behind and from far off. So they are big, each has a head
 * and ears one tells it by, and they are in parts that move by themselves: the head turns to what there is to
 * see, ears fly in the wind, the mouth barks, and out of the back of what they drive comes a tail that wags.
 * They are there to be looked at, and no rule knows of them (game/pups.ts): what sits in the seat by the rules
 * is as small as ever (models/dog.ts).
 */
interface Breed {
  /** What it is made of: its coat, its face, its ears, and the end of its tail. */
  readonly fur: number;
  readonly mask: number;
  readonly ears: number;
  readonly tip?: number;
  /** The scarf it has on as long as it is of no side. */
  readonly scarf: number;
  /** Its muzzle: how long that is, half as wide, and how high. */
  readonly snout: Vec3;
  /** Its ears hang, so long, or stand up, so high. */
  readonly hangs?: number;
  readonly stands?: number;
  /** Its lips hang down at the sides. */
  readonly jowls?: boolean;
  /** A line there is about its eyes, where its face is too light for the white of them to show. */
  readonly rims?: number;
  /** It is clipped like a poodle: a ball of wool on its head, on each ear and at the end of its tail. */
  readonly balls?: boolean;
  /** Its tail: how long, and how thick where it is thickest. */
  readonly tail: readonly [long: number, thick: number];
  /** What of its head is of another colour, `a` being how far a place is from its middle: 0 if it is not. */
  readonly marks?: (x: number, y: number, z: number, a: number) => number;
}

export type Pup = keyof typeof BREEDS;

const BREEDS = {
  // a boxer: a white stripe up over the head, hanging lips
  REX: {
    ...{ fur: M.pupTan, mask: M.petalWhite, ears: M.furDark, scarf: M.red },
    snout: [4.5, 4.2, 5.4],
    hangs: 9,
    jowls: true,
    tail: [11, 1.7],
    marks: (_x, _y, _z, a) => (a < 1.6 ? M.petalWhite : 0),
  },
  // a golden one with long ears
  BISCUIT: {
    ...{ fur: M.sand, mask: M.furLight, ears: M.plankLight, scarf: M.black, tip: M.furLight },
    snout: [6, 3.4, 4.8],
    hangs: 12,
    tail: [13, 2.9],
  },
  // a terrier: one black eye, one brown one
  PICKLE: {
    ...{ fur: M.petalWhite, mask: M.petalWhite, ears: M.coal, scarf: M.teal },
    snout: [5.5, 3.2, 4.6],
    hangs: 8,
    tail: [9, 1.8],
    marks: (x, y, z, a) => (a < 1.5 || z < 5 || x < 5 ? 0 : y > MID ? M.coal : M.pupTan),
  },
  // a mountain of a dog
  MOOSE: {
    ...{ fur: M.furDark, mask: M.pupTan, ears: M.coal, scarf: M.yellow, tip: M.petalWhite },
    snout: [5.5, 4.2, 5.6],
    hangs: 11,
    jowls: true,
    tail: [14, 3.2],
  },
  // a husky: grey over the top, down the back and about the eyes, with white brows and cheeks
  PEPPER: {
    ...{ fur: M.stoneDark, mask: M.petalWhite, ears: M.coal, scarf: M.pink, tip: M.petalWhite },
    snout: [6, 3.2, 4.6],
    stands: 8,
    tail: [12, 3.2],
    marks: (x, _, z, a) =>
      x > 7 && (z < 6.4 || (z > 11.6 && z < 13.6 && a > 1.6 && a < 4.6)) ? M.petalWhite : 0,
  },
  // black and tan, its ears stand up like points
  DUKE: {
    ...{ fur: M.coal, mask: M.pupTan, ears: M.coal, scarf: M.red },
    snout: [7.5, 3, 4.4],
    stands: 11,
    tail: [11, 1.9],
    marks: (_x, _y, z, a) => (z < 5 && a > 2.4 ? M.pupTan : 0),
  },
  // a schnauzer: his beard, and half a pot over his head
  MAJOR: {
    ...{ fur: M.stoneDark, mask: M.petalWhite, ears: M.coal, scarf: M.canvas },
    snout: [5, 4.4, 5.6],
    hangs: 8,
    jowls: true,
    tail: [9, 2.2],
  },
  // spotted all over
  RUSTY: {
    ...{ fur: M.petalWhite, mask: M.petalWhite, ears: M.coal, scarf: M.yellow, tip: M.coal },
    snout: [6, 3.4, 4.8],
    hangs: 10,
    rims: M.coal,
    tail: [13, 1.7],
    marks: (x, y, z) =>
      SPOTS.some(([a, b, c, r]) => sq(x - a) + sq(y - b) + sq(z - c) < sq(r)) ? M.coal : 0,
  },
  // hardly more than ears
  TINY: {
    ...{ fur: M.pupTan, mask: M.furLight, ears: M.pupTan, scarf: M.purple },
    snout: [4, 2.6, 3.8],
    stands: 13,
    tail: [12, 1.6],
  },
  BUBBLES: {
    ...{ fur: M.petalWhite, mask: M.petalWhite, ears: M.furLight, scarf: M.pink },
    snout: [6.5, 2.7, 4.2],
    hangs: 11,
    balls: true,
    rims: M.furDark,
    tail: [12, 1.3],
  },
} as const satisfies Readonly<Record<string, Breed>>;

/** Where the middle of each is, and how far it goes. */
const SPOTS: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [1, 6, 9.5, 2],
  [1, 12, 6, 2.1],
  [3.5, 11.5, 13, 1.9],
  [7.5, 5, 14, 1.9],
  [4, 2.5, 4, 2],
  [9, 2, 9, 1.6],
  [6, 16, 7, 2],
  [12, 13, 13, 1.6],
];

const BREED = (name: string): Breed => BREEDS[(name in BREEDS ? name : 'REX') as Pup];

/** How big their blocks are. */
export const PUP = 1.5;

// ---- where they are put together, each place in the blocks of the part it is said of

/** The middle of the shoulders, on the seat. */
export const SEAT: Vec3 = [7, 8, 0];
/** The neck, in the body and in the head. */
export const NECK = { body: [7, 8, 7], head: [6.5, 9, 1.5] } as const satisfies Record<
  string,
  Vec3
>;
/** Where the right one of its ears is grown on, from the middle of a head outwards, the place in the ear that is
 * there, and how far round that is turned: whoever is behind it sees the broad side of one that hangs. */
export const EARS = {
  hangs: { at: [5.6, 5.7, 13.1], in: [4, 0.6, 13], round: 0.85 },
  stands: { at: [5.4, 4.5, 12.4], in: [1.4, 5, 0], round: 0 },
} as const satisfies Record<string, { at: Vec3; in: Vec3; round: number }>;
/** Where the jaw hangs in a head, and the place in the jaw that is there. */
export const JAW = { at: [11.5, 9, 2.6], in: [0, 4, 2] } as const satisfies Record<string, Vec3>;
/** Where a tail is grown on, in the tail: it goes up from there. */
export const TAIL: Vec3 = [5, 5, 1];
/** Where the shut eyes lie that are laid over a head for a moment. */
export const LIDS: Vec3 = [11, 0, 7];

const MID = 9;
/** The skull: its middle, and how far it goes each way. */
const SKULL = { at: [7.5, MID, 7.8], by: [7, 7.3, 6.8] } as const satisfies Record<string, Vec3>;
/** The eyes, the same: one of them, from the middle of a head outwards. */
const EYE = { at: [13.1, 3.5, 9.4], by: [2, 2.3, 2.9] } as const satisfies Record<string, Vec3>;
const PUPIL = { at: [14.6, 3.1, 9.2], by: [1.3, 1.4, 1.9] } as const satisfies Record<string, Vec3>;
/** As far as this the line goes that is about an eye, down to there, and so thick is the brow over it. */
const RIM = { by: [1.9, 2.95, 3.5], from: 8.4, brow: 1.2 } as const satisfies {
  by: Vec3;
  from: number;
  brow: number;
};

type At = (x: number, y: number, z: number) => boolean;

/** What tells whether a place is in something round with its corners left on a bit: its middle, and how far it
 * goes each way. */
const lump =
  ([x0, y0, z0]: Vec3, [a, b, c]: Vec3): At =>
  (x, y, z) =>
    cube(Math.abs(x - x0) / a) + cube(Math.abs(y - y0) / b) + cube(Math.abs(z - z0) / c) < 1;
/** The same of a ball. */
const ball =
  ([x0, y0, z0]: Vec3, r: number): At =>
  (x, y, z) =>
    sq(x - x0) + sq(y - y0) + sq(z - z0) < sq(r);

/** The top of a head, where a hat sits: over whatever there is on it. */
export const crownOf = (name: string): Vec3 => {
  const { balls } = BREED(name);
  return [7, MID, name === 'MAJOR' ? 16.2 : balls ? 17.5 : 14.2];
};
/** The middle of its mouth, in the head. */
export const biteOf = (name: string): Vec3 => [11.5 + BREED(name).snout[0], MID, 2.4];
/** Whether the ears of one stand up. */
export const pointed = (name: string): boolean => BREED(name).stands !== undefined;

const skull = lump(SKULL.at, SKULL.by);

/** The skull and a muzzle, big eyes under brows that mean it. */
function head(of: Breed, name: string): Volume {
  const v = new Volume(24, 18, 20);
  const { fur, mask, snout, marks, jowls, balls, rims = 0 } = of;
  const [long, wide, high] = snout;
  v.shape((x, y, z) => (skull(x, y, z) ? marks?.(x, y, z, Math.abs(y - MID)) || fur : 0));
  // the muzzle, a little lower and narrower towards the nose
  const tip = 13 + long;
  const mid = 2.6 + high / 2;
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - MID);
      const on = Math.max(0, (x - 12) / (long + 1));
      const slim = (1 - on * 0.16) * (x > tip - 1 ? 0.8 : 1);
      if (sq(sq(a / (wide * slim))) + sq(sq((z - mid + on * 0.5) / ((high / 2) * slim))) < 1)
        return mask;
      return was;
    },
    [10, 2, 1, Math.ceil(tip), 16, 10],
  );
  // lips that hang over the jaw
  if (jowls)
    for (const s of [-1, 1]) {
      const lip = lump([11.6 + long * 0.55, MID + s * (wide - 1.2), 2.6], [long * 0.6, 1.7, 2.4]);
      v.shape((x, y, z, was) => (lip(x, y, z) ? mask : was), [10, 2, 0, 22, 16, 6]);
    }
  const nose = lump([tip - 0.3, MID, 1.6 + high], [1.7, 2.1, 1.6]);
  v.shape((x, y, z, was) => (nose(x, y, z) ? M.black : was), [10, 5, 1, 24, 13, 12]);
  // eyes as big as can be: what is over them comes down towards the middle
  const eye = lump(EYE.at, EYE.by);
  const pupil = lump(PUPIL.at, PUPIL.by);
  const rim = lump(EYE.at, RIM.by);
  v.shape(
    (x, y, z, was) => {
      const a = Math.abs(y - MID);
      // (its lid comes down to there, over the white of it)
      const lid = z - 10.6 - (a - 3.5) * 0.34;
      if (!eye(x, a, z) && !pupil(x, a, z))
        return rims && was && z > RIM.from && lid < RIM.brow && rim(x, a, z) ? rims : was;
      if (lid > 0) return (lid < RIM.brow && rims) || marks?.(x - 3, y, z, a) || fur;
      if (!pupil(x, a, z)) return M.white;
      return z > 9.6 && a > 3.1 ? M.white : M.black;
    },
    [9, 1, 5, 18, 17, 14],
  );
  if (name === 'MAJOR') {
    // half a pot, its rim all round
    const pot = lump([7, MID, 10], [7.6, 8, 6.2]);
    const rim = lump([7, MID, 10.5], [8.6, 9, 40]);
    v.shape((x, y, z, was) => {
      if (z > 10 && z < 11.2 && rim(x, y, 10.5)) return M.oliveDark;
      return z > 11 && pot(x, y, z) ? M.olive : was;
    });
  }
  if (balls) {
    const wool = lump([6.4, MID, 14], [5.6, 6, 4.6]);
    v.shape((x, y, z, was) => (wool(x, y, z) ? of.ears : was));
  }
  return v;
}

/** The lower jaw with the tongue on it, the tip of which hangs out. */
function jaw({ mask, snout: [long, wide] }: Breed): Volume {
  const v = new Volume(14, 8, 4);
  const [l, w] = [long + 0.8, wide - 0.9];
  v.shape((x, y, z) => {
    const a = Math.abs(y - 4);
    if (x < l && a < w && z > 0.6 && z < 2) return mask;
    if (x < l + 1.6 && a < 1.5 && z > 1.4 && z < 2.7) return M.tongue;
    return x > l && x < l + 1.6 && a < 1.5 && z < 2.7 ? M.tongue : 0;
  });
  return v;
}

/** An ear, pink inside. One that hangs is narrow where it is grown on, broad and round below. */
function ear({ ears, hangs = 0, stands = 0, balls }: Breed): Volume {
  if (stands) {
    const wide = 2.9 + stands * 0.14;
    return new Volume(3, 10, 14).shape((x, y, z) => {
      const a = Math.abs(y - 5);
      const half = wide * (1 - z / (stands + 0.6)) + 0.4;
      if (z > stands || a > half) return 0;
      const inner = a < half - 1.3 && z > 1 && z < stands - 2;
      return inner && x > 2 ? 0 : inner && x > 1 ? M.tongue : ears;
    });
  }
  if (balls) {
    const v = new Volume(8, 6, 14);
    const wool = lump([4, 2.4, 13.4 - hangs * 0.62], [3.9, 2.9, hangs * 0.4]);
    return v.shape((x, y, z) => {
      if (wool(x, y, z)) return ears;
      return z > 8 && Math.abs(x - 4) < 1.6 && y < 1.6 ? ears : 0;
    });
  }
  const end = 13.6 - hangs;
  return new Volume(8, 2, 14).shape((x, y, z) => {
    const a = Math.abs(x - 4);
    const up = z - end;
    if (up < 0 || z > 13.6) return 0;
    // as broad as can be a third of the way up, and round below that
    const broad = hangs * 0.34;
    const half =
      up < broad ? 3.7 * Math.sqrt(1 - sq(1 - up / broad)) : 3.7 - ((up - broad) / hangs) * 2.2;
    if (a > half) return 0;
    return y > 1 || a > half - 1.2 || up < 1.4 || z > 10 ? ears : M.tongue;
  });
}

/** What is over the eyes for the moment they are shut. */
function lids({ fur, marks }: Breed): Volume {
  const eye = lump([EYE.at[0], EYE.at[1], EYE.at[2]], [2.4, 2.6, 3.1]);
  const [x0, , z0] = LIDS;
  return new Volume(6, 18, 6).shape((x, y, z) => {
    const a = Math.abs(y - MID);
    return eye(x + x0, a, z + z0) ? marks?.(x + x0 - 3, y, z + z0, a) || fur : 0;
  });
}

/** The chest and shoulders with two paws on the wheel, and a scarf round the neck, the corner of which hangs
 * down the back. */
function body({ fur, mask }: Breed, main: number, dark: number): Volume {
  const v = new Volume(17, 16, 10);
  const chest = lump([7, 8, 0], [6.4, 6.9, 7]);
  const scarf = lump([7, 8, 6], [7.2, 7.6, 2.9]);
  v.shape((x, y, z) => {
    const a = Math.abs(y - 8);
    if (scarf(x, y, z)) return z < 5 ? dark : main;
    if (x < 2 && z < 6 && a < 0.6 + z * 0.95) return z < 1.4 ? dark : main;
    return chest(x, y, z) ? (x > 11 && a < 3 ? mask : fur) : 0;
  });
  v.pair(10, 2, 1, 15, 5, 4, fur);
  return v.pair(14, 2, 1, 16, 5, 4, mask);
}

/** A tail, from where it is grown on upwards. */
function tail({ fur, mask, ears, tip = mask, tail: [long, thick], balls }: Breed): Volume {
  const v = new Volume(10, 10, 18);
  const end = 1 + long;
  if (balls) {
    const wool = ball([5, 5, end - 1], 3.6);
    return v.shape((x, y, z) =>
      wool(x, y, z) ? ears : z < end && sq(x - 5) + sq(y - 5) < sq(thick) ? fur : 0,
    );
  }
  return v.shape((x, y, z) => {
    if (z > end) return 0;
    const on = z / end;
    // the thicker one is, the more of it is a brush: that swells up, and ends in a point
    const swell = Math.min(1, 0.45 + on * 1.3) * (on > 0.62 ? 1.55 - on * 0.9 : 1);
    if (sq(x - 5) + sq(y - 5) > sq(thick * swell)) return 0;
    return on > 0.7 ? tip : fur;
  });
}

/** The parts of one, in the order in which they are made (`pupOf`): the body once for each side there is, and
 * before those in the scarf that is its own. */
export const PIECES = ['head', 'jaw', 'ear', 'lids', 'tail', 'body', 'body0', 'body1'] as const;
export type Piece = (typeof PIECES)[number];

function piece(name: string, what: Piece): Volume {
  const of = BREED(name);
  switch (what) {
    case 'head':
      return head(of, name);
    case 'jaw':
      return jaw(of);
    case 'ear':
      return ear(of);
    case 'lids':
      return lids(of);
    case 'tail':
      return tail(of);
    case 'body':
      return body(of, of.scarf, of.scarf);
    case 'body0':
    case 'body1': {
      const { main, dark } = SIDES[what === 'body0' ? 0 : 1]!;
      return body(of, main, dark);
    }
  }
}

/** One of them all in one piece, as it sits: from far off nobody sees more of it than that. */
function whole(name: string, side: number): Volume {
  const of = BREED(name);
  const v = new Volume(30, 24, 32);
  const [x0, y0] = [3, 12 - SEAT[1]];
  v.stamp(piece(name, side < 0 ? 'body' : side ? 'body1' : 'body0'), x0, y0, 0);
  const up = Math.round(NECK.body[2] - NECK.head[2]);
  v.stamp(head(of, name), x0 + 1, y0 - 1, up);
  // its ears, each the other one seen in a mirror: only where there are any is asked about them
  const it = ear(of);
  const { at, in: grown } = EARS[of.stands ? 'stands' : 'hangs'];
  const [x, z] = [x0 + at[0], up + at[2]];
  const lies = Math.floor(x);
  return v.shape(
    (a, b, c, was) => {
      if (was) return was;
      const out = Math.abs(b - 12) - at[1];
      const high = Math.floor(c - z + grown[2]);
      return of.stands
        ? it.get(Math.floor(a - x + grown[0]), Math.floor(out + grown[1]), high)
        : it.get(Math.floor(out - (z - c) * 0.32 + grown[0]), Math.floor(x - a + 1), high);
    },
    [lies - 5, 0, up, lies + 3, v.sy, v.sz],
  );
}
/** Where the middle of the shoulders is in one that is all in one piece. */
export const WHOLE: Vec3 = [3 + SEAT[0], 12, 0];

/** What one of them is called where all of its parts are made at once (work/jobs.ts), and one of its parts
 * among the things (models/things.ts). */
export const pupOf = (name: string): string => `pup-${name}`;
export const pieceOf = (name: string, what: Piece | `whole${number}`): string =>
  `${pupOf(name)}-${what}`;

const NAMES = Object.keys(BREEDS);

/** All the parts of one, by what it is called. */
export const LITTERS: Readonly<Record<string, () => readonly Volume[]>> = Object.fromEntries(
  NAMES.map((n) => [pupOf(n), () => PIECES.map((p) => piece(n, p))]),
);

export const PUPS: Readonly<Record<string, () => Volume>> = Object.fromEntries(
  NAMES.flatMap((n) => [
    ...PIECES.map((p) => [pieceOf(n, p), () => piece(n, p)] as const),
    ...[-1, 0, 1].map((side) => [pieceOf(n, `whole${side + 1}`), () => whole(n, side)] as const),
  ]),
);
