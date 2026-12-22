import type { ShapeFn } from '@demodogs/shared';

/**
 * Car bodies as smooth shapes. A body is described the way a car is drawn in side and plan view:
 * an outline seen from above, a deck line (the height of the bodywork from tail to nose), wheel
 * arches cut into its sides, and a cabin of glass and pillars on top. `carBody` turns that into a
 * shape function fine enough to sample several times to the art pixel, so bodies come out with
 * rounded shoulders, raked screens, panel gaps and lights instead of stacked boxes. Pure.
 */
export interface Cabin {
  /** Rear and front of the cabin at the belt line. */
  x0: number;
  x1: number;
  /** Height of the roof. */
  roof: number;
  /** How far the glass sits in from the body side at the belt, and how much more by the roof. */
  inset: number;
  lean: number;
  /** How far the screens lean in by the roof: the windscreen and the rear screen. */
  rakeF: number;
  rakeR: number;
  /** Solid bodywork instead of glass behind this x (a van's box). */
  solidBehind?: number;
  /** Where the pillar between the doors stands, if there is one. */
  pillar?: number;
}

export interface CarSpec {
  /** Half length and half width of the body, and the radius of its corners seen from above. */
  a: number;
  b: number;
  r: number;
  /** How much narrower each side is at the nose and at the tail than amidships. */
  taper?: readonly [number, number];
  /** Height of the bodywork along the car: [x, z] points from tail to nose. */
  deck: readonly (readonly [number, number])[];
  /** Radius of the shoulder where the top rolls over into the side. */
  round: number;
  /** How much lower the deck is at the sides than down the middle (default 0.5). */
  crown?: number;
  /** How far the sides lean in between the waist and the deck (default 0.5). */
  tuck?: number;
  /** Wheel arches: where along the car, and how big. */
  arches: readonly { x: number; r: number }[];
  cabin?: Cabin;
  /**
   * What is over the wheels. `wide` (unless said): wings that swell out and up over each wheel,
   * with the wheel tucked in under them; `open`: the arch cut clean through the bodywork, so the
   * wheel shows from above (a buggy, a hot rod).
   */
  wings?: 'wide' | 'open';
  /** What the wings' outer edge is made of (default the paint; a dark plastic for a rough car). */
  flare?: string;
  /** Slats in the bonnet, from x to x (default: none), where hot air is let out. */
  louvres?: readonly [number, number];
  /** Head and tail lights: from |y| = y0 to y1, between heights z0 and z1. */
  head: readonly [number, number, number, number];
  tail: readonly [number, number, number, number];
  /** A grille between the head lights, up to this |y|. */
  grille?: number;
  /** Panel gaps across the car at these x (bonnet edge, doors, boot). */
  gaps?: readonly number[];
  /** Door handles: where each one starts along the car (default: one behind the door pillar). */
  handles?: readonly number[];
  /** Exhaust pipes out of the tail, at these y (default: one, off to the right). */
  exhausts?: readonly number[];
  /** Where the engine sits under the skin, from x to x (default: under the bonnet). */
  engine?: readonly [number, number];
  /** No wing mirrors or no aerial (both are fitted unless said). */
  bare?: { mirrors?: boolean; aerial?: boolean };
  /**
   * Called first: a material puts it there, null cuts a hole, undefined leaves the body as it is.
   * `top` is the height of the bodywork at (x, y), for things that sit on it, and `skin` how far
   * in from its side the point is (below 0 it is outside the body), for things set into it.
   */
  extra?: (x: number, y: number, z: number, top: number, skin: number) => string | null | undefined;
  /** Repaint a point of plain bodywork (stripes, two-tone). `skin` is how deep under the surface. */
  paint?: (x: number, y: number, z: number, skin: number) => string | undefined;
  /**
   * A racing livery in the trim colour (which the client sets against the paint, so it always
   * shows), bold enough to tell a car by from far off. Plain bodywork `paint` leaves alone gets it.
   */
  livery?: Livery;
}

/**
 * Racing liveries, as seen from above: `twin` two stripes nose to tail from |y| = [0] to [1];
 * `band` one wide stripe down the middle, half as wide as said; `hoop` a band round the car from
 * x = [0] to [1].
 */
export type Livery =
  { twin: readonly [number, number] } | { band: number } | { hoop: readonly [number, number] };

/** Is a point of the skin under a livery's stripe? */
export function onLivery(l: Livery, x: number, y: number): boolean {
  const ay = Math.abs(y);
  if ('twin' in l) return ay > l.twin[0] && ay < l.twin[1];
  if ('band' in l) return ay < l.band;
  return x > l.hoop[0] && x < l.hoop[1];
}

/** The material a point of plain bodywork gets: what `paint` says, else the livery's or paint. */
function painted(s: CarSpec, x: number, y: number, z: number, skin: number): string {
  const own = s.paint?.(x, y, z, skin);
  if (own) return own;
  return s.livery && skin < 0.5 && onLivery(s.livery, x, y) ? 'trim' : 'paint';
}

/** Signed distance to a rounded rectangle of half extents a, b and corner radius r (inside < 0). */
export function sdRR(x: number, y: number, a: number, b: number, r: number): number {
  const qx = Math.abs(x) - (a - r);
  const qy = Math.abs(y) - (b - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/** How far a surface drops `d` in from an edge rounded with radius r: a quarter circle. */
export function fillet(d: number, r: number): number {
  if (d >= r) return 0;
  if (d <= 0) return r;
  return r - Math.sqrt(r * r - (r - d) * (r - d));
}

/** The height of a deck line at x (straight lines between the points). */
export function deckAt(deck: CarSpec['deck'], x: number): number {
  const first = deck[0]!;
  if (x <= first[0]) return first[1];
  for (let i = 1; i < deck.length; i++) {
    const p = deck[i - 1]!;
    const q = deck[i]!;
    if (x <= q[0]) return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0] || 1);
  }
  return deck[deck.length - 1]![1];
}

/** Wheel centres sit this high in body coordinates, and the body's floor this high. */
const AXLE = 1.9;
const SILL = 1.1;

/** What is under the skin where the engine is: a block with a bright rocker cover and dark gaps. */
function engineAt(x: number, ay: number, z: number): string {
  if (ay < 1.1 && z > SILL + 1.3) return ((x * 2.5) | 0) & 1 ? 'chrome' : 'engine';
  if (Math.abs(ay - 1.9) < 0.3) return ((x * 1.5) | 0) & 1 ? 'hub' : 'under';
  return ((x | 0) + ((z * 1.5) | 0)) & 1 ? 'engine' : 'grille';
}

/** How high the bodywork is at x, `inset` in from its side (as the body below works it out). */
function sideTop(s: CarSpec, x: number, inset: number): number {
  const [tf, tr] = s.taper ?? [0, 0];
  const fx = Math.max(0, (x - s.a * 0.25) / (s.a * 0.75));
  const rx = Math.max(0, (-x - s.a * 0.25) / (s.a * 0.75));
  const w = s.b - tf * fx * fx - tr * rx * rx;
  const q = (w - inset) / w;
  return deckAt(s.deck, x) - (s.crown ?? 0.5) * q * q - fillet(inset, s.round);
}

/** How far a wing stands off its wheel, how thick it is, and how far it swells out of the side. */
const WELL = 2.95;
const WING = 0.55;
const SWELL = 0.62;

/** 0 at `a`, 1 at `b`, smooth between (either way round). */
function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function carBody(s: CarSpec): ShapeFn {
  const [tf, tr] = s.taper ?? [0, 0];
  const cab = s.cabin;
  const belt = cab ? deckAt(s.deck, (cab.x0 + cab.x1) / 2) : 0;
  const wide = s.wings !== 'open';
  const arches = s.arches;
  const handles = s.handles ?? (cab ? [(cab.pillar ?? (cab.x0 + cab.x1) / 2) + 0.35] : []);
  const exhausts = s.exhausts ?? [s.b * 0.5];
  const engine = s.engine ?? [cab ? cab.x1 + 0.6 : 0, s.a - 2.2];
  // the driver sits just ahead of the door pillar; a bench goes in behind if there is room
  const seatX = cab ? (cab.pillar ?? (cab.x0 + cab.x1) / 2 - 0.6) + 0.2 : 0;
  // the wing mirrors' stalks reach in this far from the side, where the body is solid under them
  // even with its sides tucked in, and stand on the bodywork there
  const root = (s.tuck ?? 0.5) + 0.65;
  const mirrorZ = cab ? Math.min(belt, sideTop(s, cab.x1 - 0.7, root - 0.1) - 0.1) : 0;
  const benchX = cab && seatX - (cab.x0 + cab.rakeR) > 3.4 ? cab.x0 + cab.rakeR + 1.1 : null;
  // the bonnet's own outline: from the windscreen to just short of the nose, inside the wings
  const lid = cab ? cab.x1 + 0.35 : s.a;
  const lidSide = s.b * 0.56;
  const lidEnd = s.a - 1.7;
  /** How far the nearest wheel is along the car, 1 over one and 0 clear of all. */
  const byWheel = (x: number): number => {
    let k = 0;
    for (const a of arches) k = Math.max(k, 1 - smooth(2.6, 4.4, Math.abs(x - a.x)));
    return k;
  };
  return (x, y, z) => {
    const ay = Math.abs(y);
    // the outline from above, narrower towards the nose and the tail
    const fx = Math.max(0, (x - s.a * 0.25) / (s.a * 0.75));
    const rx = Math.max(0, (-x - s.a * 0.25) / (s.a * 0.75));
    const w = s.b - tf * fx * fx - tr * rx * rx;
    const d0 = -sdRR(x, y, s.a, w, Math.min(s.r, w));
    const q = ay / w;
    // the bonnet has a crease down each side, a little proud, that runs out at the nose
    const onLid = x > lid && x < lidEnd;
    const ridge = onLid ? 0.16 * smooth(0.75, 0, Math.abs(ay - lidSide * 0.7)) : 0;
    const full = deckAt(s.deck, x) - (s.crown ?? 0.5) * q * q + ridge;
    // the sides lean in above the waist and tuck under below it, and draw in between the wheels
    const waist = SILL + (full - SILL) * 0.45;
    const lean = z > waist ? (z - waist) / (full - waist) : ((waist - z) / (waist - SILL)) * 0.6;
    const drawn = wide ? 0.34 * (1 - byWheel(x)) * smooth(s.a, s.a - 2.5, Math.abs(x)) : 0;
    // and a sharp line runs along the flank at the height of the door handles
    const line = 0.13 * Math.max(0, 1 - Math.abs(z - waist - (full - waist) * 0.3) / 0.5);
    const d = d0 - (s.tuck ?? 0.5) * lean * lean - drawn * smooth(2.6, 0.4, d0) + line;
    const top = d0 > 0 ? full - fillet(d0, s.round) : -1;
    const own = s.extra?.(x, y, z, top, d);
    if (own !== undefined) return own;

    // exhaust pipes: bright tubes with a dark bore, poking out under the tail
    if (x < -s.a + 0.8 && x > -s.a - 1.0 && z < SILL + 0.2)
      for (const ey of exhausts) {
        const r = Math.hypot(y - ey, z - 0.52);
        if (r < 0.42) return r < 0.27 && x < -s.a - 0.4 ? 'under' : 'chrome';
        // and a hanger up to the floor, so a pipe is held on and not left in the air under it
        if (x > -s.a + 0.2 && Math.abs(y - ey) < 0.2 && z > 0.8) return 'under';
      }

    // the wheels' wells, and the wings over them
    const side = w - ay;
    let well = false;
    if (wide && side < 3.3)
      for (const a of arches) {
        const qa = Math.hypot(x - a.x, z - AXLE);
        if (qa < WELL) well = true;
      }
    if (well) return side < 3.05 ? null : 'under';
    if (wide && side < 3 && z > SILL - 0.2)
      for (const a of arches) {
        const qa = Math.hypot(x - a.x, z - AXLE);
        if (qa > WELL + WING + 0.2) continue;
        // how far out it swells: most at its lip, less the further from the wheel
        const out = SWELL * smooth(WELL + WING + 0.2, WELL + 0.1, qa) + 0.05;
        if (side < -out) continue;
        // rounded over at the outer edge, and running down into the bodywork inside
        const edge = side + SWELL;
        const high = WELL + WING - fillet(edge, 0.55) - Math.max(0, side - 1.5) * 0.42;
        if (qa > high) continue;
        if (qa < WELL + 0.2 && side < 0.6) return 'under';
        if (s.flare && side < 0.35) return s.flare;
        return painted(s, x, y, z, 0);
      }

    if (cab) {
      // wing mirrors on stalks at the foot of the windscreen: painted shells, glass facing back
      const mx = cab.x1 - 0.25;
      const out = ay - w;
      if (!s.bare?.mirrors && x > mx - 0.95 && x < mx && out > -root && out < 0.95) {
        // (on the bodywork where it is, which on a wedge is well under the waist of the glass)
        const mz = z - mirrorZ;
        const head = out > -0.1;
        if (
          head
            ? mz > -0.2 && mz < 0.85 && Math.hypot(Math.max(0, out - 0.5), mz - 0.3) < 0.55
            : mz > -0.25 && mz < 0.42
        )
          return head && x < mx - 0.7 ? 'glasshi' : mz < 0 || !head ? 'under' : 'paint';
      }
      // an aerial on the roof, off to one side at the back: a fin with a whip on it
      if (!s.bare?.aerial && z > cab.roof - 0.4) {
        const ax = cab.x0 + cab.rakeR + 1.1;
        const ry = Math.abs(y - (s.b - cab.inset - cab.lean) * 0.55);
        if (Math.hypot(x - ax, ry) < 0.1 && z < cab.roof + 1.35) return 'chrome';
        if (
          ry < 0.16 &&
          x > ax - 0.25 &&
          x < ax + 0.75 - (z - cab.roof) * 1.5 &&
          z < cab.roof + 0.4
        )
          return 'under';
      }
    }

    if (cab && z > belt - 0.6) {
      const t = Math.min(1, Math.max(0, (z - belt) / (cab.roof - belt)));
      const x0 = cab.x0 + cab.rakeR * t;
      const x1 = cab.x1 - cab.rakeF * t;
      const half = s.b - cab.inset - cab.lean * t - (wide ? 0.2 : 0);
      const len = (x1 - x0) / 2;
      const mid = (x0 + x1) / 2;
      const dc = -sdRR(x - mid, y, len, half, Math.min(1.4, len, half));
      const roof = cab.roof - fillet(dc, 0.9);
      if (dc > 0 && z <= roof && z > top) {
        if (z > cab.roof - 0.5) {
          // the roof: a dark gutter along each side, and a pressed panel a hair lower inside it
          if (dc > 0.42 && dc < 0.6 && roof - z < 0.24) return roof - z < 0.1 ? null : 'gap';
          return painted(s, x, y, z, cab.roof - z);
        }
        if (dc > 0.6) {
          // inside: a floor, a dashboard and wheel, two seats and maybe a bench
          const mz = z - belt;
          if (mz < 0.15) return 'under';
          if (x > cab.x1 - 2.1 && mz < 0.75) return 'grille';
          if (
            Math.abs(x - (cab.x1 - 2.45)) < 0.14 &&
            Math.abs(Math.hypot(y + half * 0.5, mz - 1.0) - 0.5) < 0.14
          )
            return 'under';
          const inSeat = ay > 0.4 && ay < half - 0.9;
          if (inSeat && x > seatX - 0.45 && x < seatX + 1.8)
            if (x < seatX + 0.2 ? mz < 2.0 : mz < 0.55) return mz > 1.55 ? 'under' : 'seat';
          if (benchX !== null && ay < half - 0.9 && x > benchX - 0.45 && x < benchX + 1.7)
            if (x < benchX + 0.2 ? mz < 1.7 : mz < 0.5) return 'seat';
          return null;
        }
        if (cab.solidBehind !== undefined && x < cab.solidBehind)
          return painted(s, x, y, z, Math.min(dc, cab.roof - z));
        // pillars: the corners of the glasshouse and the post between the doors
        const corner = len - Math.abs(x - mid) < 0.62 && half - ay < 0.62;
        const post = cab.pillar !== undefined && Math.abs(x - cab.pillar) < 0.26 && half - ay < 0.7;
        const flank = half - ay < 0.62;
        // a bright strip along the foot of the side glass
        if (z < belt + 0.14) return flank ? 'chrome' : 'under';
        // the glass is set in: its frame stands round it
        const frame =
          z < belt + 0.3 ||
          z > cab.roof - 0.66 ||
          len - Math.abs(x - mid) < (flank ? 0.8 : 0) ||
          (!flank && half - ay < 0.8);
        if (corner) return 'paint';
        if (post) return 'under';
        if (frame) {
          if (z > cab.roof - 0.9 && x - mid < 0.75 - len && ay < 1.1) return 'tail';
          return 'under';
        }
        // wiper blades parked at the foot of the windscreen
        if (!flank && x > mid && dc < 0.2) {
          const lift = z - belt - 0.34;
          for (const from of [half * 0.55, -half * 0.25])
            if (y < from && y > from - half * 0.62 && Math.abs(lift - (from - y) * 0.16) < 0.09)
              return 'under';
        }
        return dc < 0.12 ? null : 'glass';
      }
    }

    // door handles stand a little proud of the skin (not over an arch, where there is no skin)
    if (
      d > -0.17 &&
      d < 0.3 &&
      z <= top &&
      !arches.some((a) => Math.hypot(x - a.x, z - AXLE) < WELL + WING + 0.5)
    ) {
      const hz = waist + (full - waist) * 0.42;
      if (z > hz && z < hz + 0.26)
        for (const h of handles) if (x > h && x < h + 1.05) return 'chrome';
    }

    // the lip under the nose: a dark blade a little ahead of it
    if (z > SILL - 0.25 && z < SILL + 0.1 && x > s.a - 1.6 && ay < w - 0.7)
      if (x < s.a + 0.32 - Math.max(0, ay - w + 2.2) * 0.5) return 'grille';
    // and the sills between the wheels
    if (wide && z > SILL - 0.35 && z < SILL + 0.45 && side < 1.6 && side > 0.02 && d0 > 0)
      if (!arches.some((a) => Math.abs(x - a.x) < WELL + 0.05) && Math.abs(x) < s.a - 2.6)
        if (arches.some((a) => a.x > x) && arches.some((a) => a.x < x)) return 'grille';

    if (d <= 0 || z > top) return null;
    if (z < SILL) {
      // the undertray, tucked in from the sides
      return z > 0.3 && d > 1.3 + (SILL - z) * 0.6 ? 'under' : null;
    }
    if (!wide && side < 3.5)
      // wheel arches, cut in from each side, with a dark lip
      for (const a of arches) {
        const qa = Math.hypot(x - a.x, z - AXLE);
        if (qa < a.r) return side < 3.1 ? null : 'under';
        if (qa < a.r + 0.3 && side < 0.6) return 'gap';
      }
    const front = x > 0;
    if (d < 0.75 && Math.abs(x) > s.a - 1.6) {
      const L = front ? s.head : s.tail;
      const my = (L[0] + L[1]) / 2;
      const mz = (L[2] + L[3]) / 2;
      if (ay >= L[0] && ay <= L[1] && z >= L[2] && z <= L[3]) {
        const rim = Math.min(ay - L[0], L[1] - ay, z - L[2], L[3] - z);
        if (rim < 0.14) return front ? 'under' : 'gap';
        if (front) {
          // two lenses in a dark housing under clear glass, a bright blade over them, the
          // indicator round the corner
          if (d < 0.1) return null;
          if (L[1] - ay < 0.55) return 'amber';
          if (L[3] - z < 0.34) return 'light';
          const lens = Math.min(Math.abs(ay - my + 0.55), Math.abs(ay - my - 0.15));
          return Math.hypot(lens, z - mz + 0.08) < 0.32 ? 'light' : d < 0.4 ? 'chrome' : 'grille';
        }
        // behind: a bright bar round the lamp, the brake light in it, white to reverse by
        if (L[1] - ay < 0.5) return 'amber';
        if (L[0] > 0.1 && ay - L[0] < 0.55) return 'paintw';
        return rim < 0.34 ? 'tail' : d < 0.1 ? null : ((ay * 4) | 0) % 2 ? 'tail' : 'paintr2';
      }
      const low = SILL + 1.25;
      if (front) {
        if (s.grille !== undefined && ay < s.grille && z > low + 0.1 && z < s.head[3]) {
          // the grille: a bright frame, slats set back in it, a badge in the middle
          const rim = Math.min(s.grille - ay, z - low - 0.1, s.head[3] - z);
          if (rim < 0.13) return 'chrome';
          if (Math.hypot(ay, z - (low + 0.1 + s.head[3]) / 2) < 0.3) return 'chrome';
          return d < 0.22 ? null : ((z * 5) | 0) % 2 ? 'bumper' : 'under';
        }
        if (z < low) {
          // the bumper: a wide mouth with a mesh in it, a round lamp at each end
          if (ay < w - 3 && z > SILL + 0.3 && z < low - 0.2)
            return d < 0.4 ? null : (((ay * 4) | 0) + ((z * 4) | 0)) % 2 ? 'grille' : 'under';
          const fog = Math.hypot(ay - (w - 2.2), z - SILL - 0.68);
          if (fog < 0.42) return fog > 0.29 ? 'under' : 'glasshi';
          if (z > low - 0.12) return 'gap';
        }
      } else {
        if (z < SILL + 0.85 && ay < w - 1.6)
          // the diffuser: fins with air between them
          return d < 0.5 && ((ay * 1.6 + 0.5) | 0) !== Math.round(ay * 1.6 + 0.02)
            ? null
            : d < 0.62
              ? 'grille'
              : 'under';
        // the number plate, in a recess
        if (ay < 1.25 && z > SILL + 1.0 && z < SILL + 1.85) {
          if (d < 0.16) return ay > 1.12 || z > SILL + 1.72 ? 'under' : null;
          return ay < 0.9 && Math.abs(z - SILL - 1.42) < 0.2 && ((ay * 4.4 + 0.4) | 0) % 2
            ? 'under'
            : 'plate';
        }
        if (z > low && z < low + 0.14) return 'gap';
      }
    }
    const skin = Math.min(d, top - z);
    if (skin < 0.4) {
      if (s.gaps)
        for (const g of s.gaps)
          if (Math.abs(x - g) < 0.09 && z > SILL + 0.5) return skin < 0.16 ? null : 'gap';
      // the bonnet's edge: a shut line down each side and across the nose
      if (x > lid && x < lidEnd + 0.1 && top - z < 0.4) {
        const seam = Math.abs(ay - lidSide) < 0.09 || (Math.abs(x - lidEnd) < 0.09 && ay < lidSide);
        if (seam) return top - z < 0.16 ? null : 'gap';
        const v = s.louvres;
        if (v && x > v[0] && x < v[1] && ay > 0.55 && ay < lidSide * 0.58)
          if ((((x - v[0]) / 0.62) % 1) + (top - z) * 0.4 < 0.5)
            return top - z < 0.24 ? null : 'under';
      }
      // a dark vent behind the front wheels
      const a = arches[0];
      if (wide && a && ay > w - 1 && z > waist - 0.35 && z < waist + 0.55) {
        const vx = a.x - WELL - WING - 0.35 - x;
        if (vx > 0 && vx < 0.95) return ((vx * 4.2) | 0) % 2 ? 'chrome' : 'under';
      }
    }
    // a badge on the lip of the bonnet
    if (skin < 0.25 && x > s.a - 1.5 && x < s.a - 0.9 && ay < 0.3) return 'chrome';
    if (skin > 0.6 && x > engine[0] && x < engine[1] && side > 2.0 && z > SILL + 0.2)
      return engineAt(x, ay, z);
    return painted(s, x, y, z, skin);
  };
}
