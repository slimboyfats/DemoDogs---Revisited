import {
  RAISE_MAX,
  RAISE_MIN,
  TRACK_FORMAT,
  TRACK_VERSION,
  type SceneryRule,
  type TrackFile,
  type VenueManifest,
} from '@demodogs/shared';
import type { Content } from './content';
import { DRESSING } from './custom';
import { angDiff } from './math';
import { Rng } from './prng';
import { sampleTrack, type Track } from './track';

/**
 * A track nobody built: a seed makes one, the same one every time, as the track creator would
 * save it (a `TrackFile`), so it is raced, kept, shared and changed like any other. The road is a
 * closed loop drawn fresh, as a circuit is (straights and round bends, a hairpin or two); the rest is one of the game's own race venues taken as a look and laid
 * out again along the new road: its ground and hills, its scenery rules, its tiles and ramps on
 * the new straights, its sights beside the road, a pond. What goes on round a race (trains, files
 * of animals, fans, what flies over) is the look's own `life`, drawn afresh each race on this road.
 *
 * It names no content: everything comes from the venues, props and materials of the content it
 * is given, read by kind. A new venue is one more look; a new piece in a venue turns up here.
 */

/** A seed as a word a player can read out and type in: five of these letters and digits. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SEED_LETTERS = 5;
/** Seeds are whole numbers from 0 up to (not including) this. */
export const SEED_COUNT = LETTERS.length ** SEED_LETTERS;

export function seedCode(seed: number): string {
  let n = ((Math.floor(seed) % SEED_COUNT) + SEED_COUNT) % SEED_COUNT;
  let s = '';
  for (let i = 0; i < SEED_LETTERS; i++) {
    s = LETTERS[n % LETTERS.length]! + s;
    n = Math.floor(n / LETTERS.length);
  }
  return s;
}

/** The seed a code stands for; null if it is not one (too short, or a letter that is never used). */
export function codeSeed(text: string): number | null {
  const s = text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/O/g, 'Q')
    .replace(/0/g, 'Q')
    .replace(/[I1]/g, 'L');
  if (s.length !== SEED_LETTERS) return null;
  let n = 0;
  for (const ch of s) {
    const k = LETTERS.indexOf(ch);
    if (k < 0) return null;
    n = n * LETTERS.length + k;
  }
  return n;
}

/** The id a seed's track is kept and raced under. */
export function randomTrackId(seed: number): string {
  return `random-${seedCode(seed).toLowerCase()}`;
}

/** The seed of a track made here, by its id; null for any other track. */
export function randomSeedOf(t: Pick<TrackFile, 'id'>): number | null {
  const m = /^random-([a-z0-9]{5})$/.exec(t.id);
  return m ? codeSeed(m[1]!) : null;
}

const FIRST = [
  'Wobbly',
  'Dusty',
  'Soggy',
  'Rowdy',
  'Scruffy',
  'Lucky',
  'Grumpy',
  'Muddy',
  'Sunny',
  'Rusty',
  'Bouncy',
  'Howling',
  'Sleepy',
  'Barking',
  'Waggy',
  'Crooked',
  'Dizzy',
  'Windy',
  'Sneaky',
  'Jolly',
];
const LAST = [
  'Mile',
  'Bend',
  'Hollow',
  'Dash',
  'Circuit',
  'Run',
  'Loop',
  'Ring',
  'Trail',
  'Scramble',
  'Gallop',
  'Corner',
  'Ramble',
  'Chase',
  'Lane',
  'Rally',
];

type Pt = [number, number];

/** How hard a closed line of evenly spaced points turns at each point: 1 over the radius. */
function turning(x: ArrayLike<number>, y: ArrayLike<number>, step: number, span: number) {
  const n = x.length;
  const k = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const h = (i - span + n) % n;
    const j = (i + span) % n;
    const a0 = Math.atan2(y[i]! - y[h]!, x[i]! - x[h]!);
    const a1 = Math.atan2(y[j]! - y[i]!, x[j]! - x[i]!);
    k[i] = Math.abs(angDiff(a1, a0)) / (span * step);
  }
  return k;
}

/**
 * How near each point of a closed line comes to a part of the line that is not its own
 * neighbourhood (further than `skip` points round from it).
 */
function apart(x: ArrayLike<number>, y: ArrayLike<number>, skip: number, stride = 1) {
  const n = x.length;
  const out = new Float64Array(n).fill(1e9);
  for (let i = 0; i < n; i += stride)
    for (let j = i + skip; j < n; j += stride) {
      if (n - (j - i) < skip) break;
      const d = (x[i]! - x[j]!) ** 2 + (y[i]! - y[j]!) ** 2;
      if (d < out[i]!) out[i] = d;
      if (d < out[j]!) out[j] = d;
    }
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(out[i]!);
  if (stride > 1)
    for (let i = 0; i < n; i++) if (i % stride) out[i] = out[i - (i % stride)]! - stride * 4;
  return out;
}

/** How near the map's edge the middle of the road may come. */
const EDGE = 236;
/** Parts of the road that are not neighbours stay this far apart, middle to middle. */
const APART = 300;
/** Px of line between points that count as "not neighbours". */
const FAR = 1200;
/** The tightest a bend is drawn (px of radius): the round end of a hairpin, and any other bend. */
const TIP = 54;
const BEND = 150;

interface Road {
  w: number;
  h: number;
  points: Pt[];
}

/** A corner of the outline a road is drawn round: where, and what it is a corner of. */
interface Corner {
  p: Pt;
  /** `tip`: the far end of a hairpin; `mouth`: where one leaves the road; `bend`: any other. */
  kind: 'tip' | 'mouth' | 'bend';
  /** The radius it would like (px). */
  r: number;
}

const tangent = (a: number): number => Math.sin(a) / Math.cos(a);
const dist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** How far a point is from a stretch of line. */
function offLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)),
  );
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/**
 * A road round an outline of corners, as a racing circuit is drawn: straights, and at each corner
 * one arc of one radius, as wide as the straights either side leave room for. Each sample is 4 px
 * on from the last and knows the radius of the bend it is in (0 on a straight). Null where a
 * corner would have to be tighter than a car takes with any grace.
 */
function rounded(cs: Corner[]): { x: number[]; y: number[]; r: number[] } | null {
  const n = cs.length;
  const half: number[] = [];
  const tan: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = cs[i]!.p;
    const a = cs[(i - 1 + n) % n]!.p;
    const b = cs[(i + 1) % n]!.p;
    const turn = Math.abs(
      angDiff(Math.atan2(b[1] - v[1], b[0] - v[0]), Math.atan2(v[1] - a[1], v[0] - a[0])),
    );
    if (turn > 2.6) return null;
    half.push(turn / 2);
    tan.push(cs[i]!.r * tangent(turn / 2));
  }
  // (two corners share the straight between them: where they want more of it than there is,
  // both give way; the two ends of a hairpin may meet, every other pair leaves a little straight)
  for (let pass = 0; pass < 4; pass++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const both = cs[i]!.kind === 'tip' && cs[j]!.kind === 'tip';
      const room = dist(cs[i]!.p, cs[j]!.p) - (both ? 0 : 30);
      const want = tan[i]! + tan[j]!;
      if (want > room) {
        tan[i] = (tan[i]! * room) / want;
        tan[j] = (tan[j]! * room) / want;
      }
    }
  const x: number[] = [];
  const y: number[] = [];
  const r: number[] = [];
  let last: Pt | null = null;
  let carry = 0;
  const to = (q: Pt, rad: number): void => {
    if (!last) {
      last = q;
      x.push(q[0]);
      y.push(q[1]);
      r.push(rad);
      return;
    }
    const seg = dist(last, q);
    let pos = 0;
    while (carry + seg - pos >= 4) {
      pos += 4 - carry;
      carry = 0;
      x.push(last[0] + ((q[0] - last[0]) * pos) / seg);
      y.push(last[1] + ((q[1] - last[1]) * pos) / seg);
      r.push(rad);
    }
    carry += seg - pos;
    last = q;
  };
  let first: Pt | null = null;
  for (let i = 0; i < n; i++) {
    const v = cs[i]!.p;
    const a = cs[(i - 1 + n) % n]!.p;
    const b = cs[(i + 1) % n]!.p;
    const t = tan[i]!;
    const la = dist(a, v);
    const lb = dist(v, b);
    const p0: Pt = [v[0] + ((a[0] - v[0]) * t) / la, v[1] + ((a[1] - v[1]) * t) / la];
    const p1: Pt = [v[0] + ((b[0] - v[0]) * t) / lb, v[1] + ((b[1] - v[1]) * t) / lb];
    first ??= p0;
    if (half[i]! < 0.03) {
      to(v, 0);
      continue;
    }
    const rad = t / tangent(half[i]!);
    if (rad < (cs[i]!.kind === 'tip' ? TIP : BEND)) return null;
    // (the arc's middle: in from the corner along the line that halves it)
    const mx = (p0[0] + p1[0]) / 2 - v[0];
    const my = (p0[1] + p1[1]) / 2 - v[1];
    const ml = Math.hypot(mx, my);
    const far = rad / Math.cos(half[i]!);
    const o: Pt = [v[0] + (mx / ml) * far, v[1] + (my / ml) * far];
    const from = Math.atan2(p0[1] - o[1], p0[0] - o[0]);
    const sweep = angDiff(Math.atan2(p1[1] - o[1], p1[0] - o[0]), from);
    to(p0, 0);
    const steps = Math.max(2, Math.ceil((Math.abs(sweep) * rad) / 6));
    for (let s = 1; s <= steps; s++) {
      const g = from + (sweep * s) / steps;
      to([o[0] + Math.cos(g) * rad, o[1] + Math.sin(g) * rad], rad);
    }
  }
  to(first!, 0);
  return { x, y, r };
}

/**
 * One try at a road: a few corners round the map, some pulled in so the road swings in and out
 * again, and a hairpin or two off the straights. `soft` (1 to 0) is how bold it may be; at 0 it
 * is a plain rounded loop, which always fits. Null if this one does not.
 */
function drawRoad(rng: Rng, soft: number): Road | null {
  const w = 2 * Math.round(rng.range(1340, 1660));
  const h = 2 * Math.round(rng.range(920, 1120));
  const rx = w / 2 - EDGE - 14;
  const ry = h / 2 - EDGE - 14;
  // (a superellipse: the corners stand on a loop with long sides)
  const e = rng.range(2.6, 4);
  const m = 5 + rng.int(3);
  const turn = rng.range(0, 6.2832);
  const pull: number[] = [];
  for (let i = 0; i < m; i++) pull.push(1 - rng.range(0, 0.08) * soft);
  // one or two corners stand well inside the loop: the road sweeps in to them and out again
  const dents = soft <= 0 ? 0 : 1 + (rng.next() < 0.45 ? 1 : 0);
  for (let d = 0, tries = 0; d < dents && tries < 12; tries++) {
    const i = rng.int(m);
    if (pull[i]! < 0.8 || pull[(i + 1) % m]! < 0.8 || pull[(i - 1 + m) % m]! < 0.8) continue;
    pull[i] = 1 - rng.range(0.3, 0.46) * soft;
    d++;
  }
  let cs: Corner[] = [];
  for (let i = 0; i < m; i++) {
    const t = turn + ((i + rng.range(-0.26, 0.26)) / m) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    cs.push({
      p: [
        w / 2 + rx * pull[i]! * Math.sign(c) * Math.abs(c) ** (2 / e),
        h / 2 + ry * pull[i]! * Math.sign(s) * Math.abs(s) ** (2 / e),
      ],
      kind: 'bend',
      r: rng.range(230, 480),
    });
  }

  // hairpins: out along a straight, round a tight half circle and back, into the infield (or out
  // of it where there is room). The way in and the way out lean apart, so each is a bend of its own.
  const want = soft <= 0 ? 0 : 1 + (rng.next() < 0.5 ? 1 : 0);
  for (let tries = 0, made = 0; tries < 80 && made < want; tries++) {
    const n = cs.length;
    const i = rng.int(n);
    const A = cs[i]!;
    const B = cs[(i + 1) % n]!;
    if (A.kind !== 'bend' || B.kind !== 'bend') continue;
    const len = dist(A.p, B.p);
    const tip = rng.range(132, 172);
    const flare = rng.range(50, 130);
    const deep = rng.range(430, 640);
    const out = rng.next() < 0.25;
    const mouth = tip + flare * 2;
    // (room on the straight for the mouth and the bends that lead into it)
    const need = mouth / 2 + 300;
    if (len < need * 2) continue;
    const u = rng.range(need, len - need);
    const tx = (B.p[0] - A.p[0]) / len;
    const ty = (B.p[1] - A.p[1]) / len;
    const px = A.p[0] + tx * u;
    const py = A.p[1] + ty * u;
    let nx = -ty;
    let ny = tx;
    if (nx * (w / 2 - px) + ny * (h / 2 - py) < 0 !== out) {
      nx = -nx;
      ny = -ny;
    }
    const lean = rng.range(-40, 40);
    const at = (along: number, inn: number): Pt => [
      px + tx * along + nx * inn,
      py + ty * along + ny * inn,
    ];
    const four: Pt[] = [
      at(-mouth / 2, 0),
      at(lean - tip / 2, deep),
      at(lean + tip / 2, deep),
      at(mouth / 2, 0),
    ];
    // room for it: on the map, and clear of every other stretch of the outline
    let room = true;
    for (const q of [four[1]!, four[2]!, at(lean, deep), at(lean / 2, deep / 2)]) {
      if (q[0] < EDGE || q[1] < EDGE || q[0] > w - EDGE || q[1] > h - EDGE) room = false;
      for (let j = 0; j < n && room; j++)
        if (j !== i && offLine(q, cs[j]!.p, cs[(j + 1) % n]!.p) < APART + 30) room = false;
    }
    if (!room) continue;
    const mouthR = rng.range(170, 250);
    cs = [
      ...cs.slice(0, i + 1),
      { p: four[0]!, kind: 'mouth', r: mouthR },
      { p: four[1]!, kind: 'tip', r: 130 },
      { p: four[2]!, kind: 'tip', r: 130 },
      { p: four[3]!, kind: 'mouth', r: mouthR },
      ...cs.slice(i + 1),
    ];
    made++;
  }

  const line = rounded(cs);
  if (!line) return null;
  const n = line.x.length;
  // control points: near together round a tight bend, far apart on a straight, and never
  // changing fast from the one to the other (the curve through them wobbles where they do)
  const gap = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const r = line.r[i]!;
    gap[i] = r ? Math.max(58, Math.min(150, r * 0.62)) : 150;
  }
  const near = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let least = gap[i]!;
    for (let d = -30; d <= 30; d++) least = Math.min(least, gap[(i + d + n) % n]!);
    near[i] = least;
  }
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let d = -34; d <= 34; d++) sum += near[(i + d + n) % n]!;
    gap[i] = sum / 69;
  }
  let count = 0;
  for (let i = 0; i < n; i++) count += 4 / gap[i]!;
  const scale = count / Math.min(80, Math.round(count));
  const points: Pt[] = [];
  for (let i = 0, owed = 1; i < n; i++) {
    if (owed >= 1 - 1e-9) {
      points.push([Math.round(line.x[i]!), Math.round(line.y[i]!)]);
      owed -= 1;
    }
    owed += 4 / (gap[i]! * scale);
  }
  if (points.length < 8 || points.length > 80) return null;
  return { w, h, points };
}

/** A road as it will be raced, measured: what the planner asks about it. */
interface Plan {
  T: Track;
  n: number;
  /** 1 over the radius of the bend at each sample. */
  k: Float64Array;
  /** How near another part of the road comes to each sample. */
  sep: Float64Array;
  /** Stretches spoken for, in samples (from, to; `to` may run past the end). */
  taken: [number, number][];
}

function measure(points: Pt[]): Plan {
  const T = sampleTrack(points, 4);
  return {
    T,
    n: T.n,
    k: turning(T.x, T.y, 4, 6),
    sep: apart(T.x, T.y, FAR / 4, 3),
    taken: [],
  };
}

/** No road bends harder than `most` from `back` samples before i to `ahead` after. */
function quiet(P: Plan, i: number, back: number, ahead: number, most: number): boolean {
  for (let d = -back; d <= ahead; d += 2) if (P.k[(i + d + P.n * 4) % P.n]! > most) return false;
  return true;
}

/** Nothing is spoken for from `back` samples before i to `ahead` after. */
function free(P: Plan, i: number, back: number, ahead: number): boolean {
  const a = i - back;
  const b = i + ahead;
  for (const [f, t] of P.taken)
    for (const o of [-P.n, 0, P.n]) if (a <= t + o && b >= f + o) return false;
  return true;
}

/** A sample that `ok` passes: a few at random first, then the first one found going round. */
function find(rng: Rng, P: Plan, ok: (i: number) => boolean): number | null {
  for (let t = 0; t < 24; t++) {
    const i = rng.int(P.n);
    if (ok(i)) return i;
  }
  const from = rng.int(P.n);
  for (let d = 0; d < P.n; d += 4) if (ok((from + d) % P.n)) return (from + d) % P.n;
  return null;
}

/** Is this road fit to race: on the map, no kink, no two stretches of it on top of each other. */
function fit(R: Road, P: Plan): boolean {
  if (P.n < 1000) return false;
  for (let i = 0; i < P.n; i++) {
    const x = P.T.x[i]!;
    const y = P.T.y[i]!;
    if (x < EDGE - 40 || y < EDGE - 40 || x > R.w - EDGE + 40 || y > R.h - EDGE + 40) return false;
    if (P.k[i]! > 1 / 42) return false;
    if (P.sep[i]! < APART - 50) return false;
  }
  return true;
}

type Along = Extract<SceneryRule, { rule: 'along' }>;
type Trek = Extract<SceneryRule, { rule: 'trek' }>;

/** One place on a venue's road that things were put at, by hand: they move to the new road together. */
interface Anchor {
  /** Where on the old road, a fraction of the way round. */
  at: number;
  /** It is on the road itself or right across it (tiles, a ramp, a crossing, a gate over it). */
  road: boolean;
  /** A way crosses the road here, this far beyond its edges (px). */
  cross: number;
  /** How far across the road it reaches, in lanes. */
  lane: number;
  /** Px of road it takes up, behind and ahead of the spot. */
  back: number;
  ahead: number;
  /** Where it goes on the new road (a sample), once that is known. */
  to: number | null;
  /** A second place for the same set, on a road with room for more than the look's own had. */
  twin: number | null;
  /** Something in it can only be in one place (a crossing, a gate): it gets no second place. */
  single: boolean;
}

/** Every `at` a rule holds. */
function spots(r: SceneryRule): number[] {
  if (r.rule === 'along') return r.at ?? [];
  if (r.rule === 'overpass') return r.at;
  if (r.rule === 'gantry') return r.at > 0 ? [r.at] : [];
  if (r.rule === 'trek') return r.cross ? [r.cross.at] : r.beside ? [r.beside.from] : [];
  return [];
}

function reachOf(r: SceneryRule): Omit<Anchor, 'at' | 'to' | 'twin' | 'single'> {
  if (r.rule === 'along') {
    let back = 30;
    let ahead = 30;
    let lane = 0;
    let road = false;
    for (const it of r.items) {
      back = Math.max(back, 20 - it.ahead);
      ahead = Math.max(ahead, 20 + it.ahead + (it.n - 1) * it.gap);
      lane = Math.max(lane, Math.abs(it.lane) + (((it.row - 1) / 2) * it.step) / 56);
      if (Math.abs(it.lane) < 1) road = true;
    }
    return { road, cross: 0, lane, back, ahead };
  }
  if (r.rule === 'trek' && r.cross)
    return {
      road: true,
      cross: Math.max(r.cross.reach, r.cross.far ?? 0),
      lane: 0,
      back: 50,
      ahead: 50,
    };
  if (r.rule === 'trek' && r.beside) return { road: false, cross: 0, lane: 0, back: 20, ahead: 20 };
  return { road: true, cross: 40, lane: 0, back: 40, ahead: 40 };
}

/** What the generator is asked for besides the seed. */
export interface RandomTrackOptions {
  /** The venue to take the look of (its id); left out, the seed picks one. */
  look?: string;
}

/** The venues a random track can take the look of: every race venue of the game's own. */
export function randomLooks(content: Content): VenueManifest[] {
  return [...content.venue.values()]
    .filter((v) => v.track && !v.id.startsWith('venue.custom-'))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The track a seed makes. The same content and the same seed give the same track, to the letter. */
export function randomTrack(content: Content, seed: number, o: RandomTrackOptions = {}): TrackFile {
  const rng = new Rng(seed * 2654435761 + 97);
  const looks = randomLooks(content);
  if (!looks.length) throw new Error('the content has no race venue to take a look from');
  const look = looks.find((v) => v.id === o.look) ?? rng.pick(looks);
  const name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;

  // ---- the road: bolder tries first, each on dice of its own, and a plain loop if all else fails
  let R: Road | null = null;
  let P: Plan | null = null;
  for (let t = 0; t < 14 && !P; t++) {
    const soft = t < 6 ? 1 : t < 10 ? 0.6 : t < 13 ? 0.3 : 0;
    R = drawRoad(new Rng(seed * 7919 + t * 104729 + 13), soft);
    if (!R) continue;
    const m = measure(R.points);
    if (fit(R, m)) P = m;
  }
  if (!R || !P) {
    // (never reached with the numbers above: an oval that fits any map)
    const pts: Pt[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push([Math.round(1400 + Math.cos(a) * 1100), Math.round(950 + Math.sin(a) * 660)]);
    }
    R = { w: 2800, h: 1900, points: pts };
    P = measure(pts);
  }
  // the start line: the control point with the straightest road behind it and ahead of it
  {
    const near = (p: Pt): number => {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < P!.n; i += 2) {
        const d = (P!.T.x[i]! - p[0]) ** 2 + (P!.T.y[i]! - p[1]) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };
    let first = 0;
    let least = Infinity;
    R.points.forEach((p, n) => {
      const i = near(p);
      let worst = 0;
      for (let d = -100; d <= 130; d += 2) worst = Math.max(worst, P!.k[(i + d + P!.n) % P!.n]!);
      if (worst < least) {
        least = worst;
        first = n;
      }
    });
    let pts = [...R.points.slice(first), ...R.points.slice(0, first)];
    if (rng.next() < 0.5) pts = [pts[0]!, ...pts.slice(1).reverse()];
    R = { ...R, points: pts };
    P = measure(pts);
  }
  const { T, n } = P;
  const px = (v: number): number => Math.round(v / T.step);
  const at = (i: number): [number, number] => {
    const j = ((i % n) + n) % n;
    return [Math.round(T.x[j]!), Math.round(T.y[j]!)];
  };
  // the grid stands behind the line and the field sorts itself out after it
  P.taken.push([-px(380), px(420)]);

  // ---- a raised stretch: a platform on a gentle part of the road with room either side
  const raised: TrackFile['raised'] = [];
  if (rng.next() < 0.75) {
    const long = Math.min(px(1000), Math.max(px(460), Math.round(n * rng.range(0.07, 0.11))));
    const pad = px(240);
    const i = find(rng, P, (i) => {
      if (!free(P, i, pad, long + pad) || !quiet(P, i, pad, long + pad, 1 / 200)) return false;
      for (let d = -pad; d <= long + pad; d += 4) if (P.sep[(i + d + n) % n]! < 440) return false;
      return true;
    });
    if (i !== null) {
      const high = (v: number): number =>
        Math.min(RAISE_MAX, Math.max(RAISE_MIN, Math.round(v / 4) * 4));
      const height = high(rng.range(16, 30));
      const [x0, y0] = at(i);
      const [x1, y1] = at(i + long);
      const two = rng.next() < 0.35 && long > px(640);
      const [lx, ly] = at(i + Math.round(long / 2));
      raised.push({
        x0,
        y0,
        x1,
        y1,
        height,
        ...(two
          ? { levels: [{ x: lx, y: ly, height: high(height + (height > 24 ? -8 : 10)) }] }
          : {}),
      });
      P.taken.push([i - pad, i + long + pad]);
    }
  }

  // ---- other surfaces: as many stretches as the look has, of the look's own materials
  const oldT = sampleTrack(look.track!.points, 4);
  const scale = oldT.len / T.len;
  const surfaces: TrackFile['surfaces'] = [];
  for (const s of (look.track!.surfaces ?? []).slice(0, 3)) {
    const span = (((s.to - s.from) % 1) + 1) % 1;
    const long = Math.min(px(640), Math.max(px(240), px(span * oldT.len)));
    const i = find(
      rng,
      P,
      (i) => free(P, i, px(120), long + px(120)) && quiet(P, i, 0, long, 1 / 150),
    );
    if (i === null) continue;
    const [x0, y0] = at(i);
    const [x1, y1] = at(i + long);
    surfaces.push({ material: s.material, x0, y0, x1, y1 });
    P.taken.push([i - px(60), i + long + px(60)]);
  }

  // ---- what the look put at places along its road goes to places along this one
  const rules = look.scenery
    .filter(
      (r) =>
        DRESSING.has(r.rule) ||
        r.rule === 'along' ||
        r.rule === 'gantry' ||
        r.rule === 'overpass' ||
        (r.rule === 'trek' && (r.cross || r.beside)),
    )
    .map((r) => JSON.parse(JSON.stringify(r)) as SceneryRule);
  const START = 0.04;
  const begins = (f: number): boolean => f <= START || f >= 0.985;
  const anchors: Anchor[] = [];
  const all = rules
    .flatMap((r) => spots(r).map((f) => ({ f, r })))
    .filter((s) => !begins(s.f))
    .sort((a, b) => a.f - b.f);
  for (const s of all) {
    const reach = reachOf(s.r);
    const last = anchors[anchors.length - 1];
    // (things within a few car lengths of each other were put there together: lamps by a crossing)
    if (last && s.f - last.at < 0.03 && all.some((q) => q.f < s.f && s.f - q.f < 0.012)) {
      const d = (s.f - last.at) * oldT.len;
      last.road ||= reach.road;
      last.single ||= s.r.rule !== 'along';
      last.cross = Math.max(last.cross, reach.cross);
      last.lane = Math.max(last.lane, reach.lane);
      last.back = Math.max(last.back, reach.back - d);
      last.ahead = Math.max(last.ahead, reach.ahead + d);
    } else anchors.push({ at: s.f, to: null, twin: null, single: s.r.rule !== 'along', ...reach });
  }
  const besides = rules.filter((r): r is Trek => r.rule === 'trek' && !!r.beside);
  for (const A of anchors) {
    const b = besides.find((r) => Math.abs(r.beside!.from - A.at) < 1e-9);
    if (b)
      A.ahead = Math.max(A.ahead, ((((b.beside!.to - b.beside!.from) % 1) + 1) % 1) * oldT.len);
  }
  // crossings first (they are the choosiest), then what else lies on the road, then the roadside
  const order = [
    ...rng.shuffle(anchors.filter((a) => a.cross > 0)),
    ...rng.shuffle(anchors.filter((a) => a.road && !a.cross)),
    ...rng.shuffle(anchors.filter((a) => !a.road)),
  ];
  /** A place on the new road for a set; `ease` 1 asks less of it (a shorter straight, less room). */
  const seat = (A: Anchor, ease: number): number | null => {
    const back = px(A.back);
    const ahead = px(A.ahead);
    const i = find(rng, P, (i) => {
      if (A.road) {
        // a straight, with no hard bend just after it, clear of whatever else is on the road
        const room = px(ease ? 130 : 260);
        if (!free(P, i, back + room, ahead + room)) return false;
        if (!quiet(P, i, back + px(60), ahead + px(ease ? 90 : 160), ease ? 1 / 280 : 1 / 420))
          return false;
        if (!quiet(P, i, 0, ahead + px(ease ? 320 : 460), 1 / 130)) return false;
        return !A.cross || P.sep[i]! > 2 * (A.cross + 56) + 60;
      }
      if (!free(P, i, back + px(30), ahead + px(30))) return false;
      for (let d = -back; d <= ahead; d += 6)
        if (P.sep[(i + d + n * 4) % n]! < (A.lane + 1) * 56 + 50) return false;
      return true;
    });
    if (i !== null)
      P.taken.push([i - back - (A.road ? 0 : px(20)), i + ahead + (A.road ? 0 : px(20))]);
    return i;
  };
  for (const A of order) {
    // a little is left out each time, so two tracks in one look are not dressed alike (never a
    // crossing: a train or a file of animals over the road is what a lap is remembered by)
    if (!A.cross && rng.next() < (A.road ? 0.06 : 0.1)) continue;
    A.to = seat(A, 0) ?? (A.road ? seat(A, 1) : null);
  }
  // and where the new road is the longer one there is room for more: some sets go down twice
  const longer = Math.min(1, Math.max(0, T.len / oldT.len - 0.75));
  for (const A of order)
    if (A.to !== null && !A.single && rng.next() < (A.road ? 0.45 : 0.75) * longer)
      A.twin = seat(A, 0);
  /** Where a place on the old road is on the new one (two places for a set laid twice); none if what was there is left out. */
  const movedAll = (f: number): number[] => {
    if (begins(f)) {
      // (by the start line it stays by the start line, as far from it in px as it was)
      const d = (f > 0.5 ? f - 1 : f) * scale;
      return [Math.round((((d % 1) + 1) % 1) * 1e4) / 1e4];
    }
    let A: Anchor | null = null;
    for (const a of anchors) if (a.at <= f + 1e-9) A = a;
    if (!A || A.to === null) return [];
    return [A.to, ...(A.twin === null ? [] : [A.twin])].map((to) => {
      const g = (to + px((f - A.at) * oldT.len)) / n;
      return Math.min(0.9999, Math.round((((g % 1) + 1) % 1) * 1e4) / 1e4);
    });
  };
  const moved = (f: number): number | null => movedAll(f)[0] ?? null;
  const dressing: TrackFile['dressing'] = [];
  for (const r of rules) {
    if (r.rule === 'along' && r.at) {
      const to = r.at.flatMap(movedAll);
      if (!to.length) continue;
      (r as Along).at = to;
    } else if (r.rule === 'overpass') {
      const to = r.at.map(moved).filter((f): f is number => f !== null);
      if (!to.length) continue;
      r.at = to;
    } else if (r.rule === 'gantry' && r.at > 0) {
      const to = moved(r.at);
      if (to === null) continue;
      r.at = to;
    } else if (r.rule === 'trek' && r.cross) {
      const to = moved(r.cross.at);
      if (to === null) continue;
      r.cross.at = to;
    } else if (r.rule === 'trek' && r.beside) {
      const to = moved(r.beside.from);
      if (to === null) continue;
      const span = ((((r.beside.to - r.beside.from) % 1) + 1) % 1) * scale;
      r.beside.from = to;
      r.beside.to = Math.min(0.9999, Math.round((to + span) * 1e4) / 1e4);
      if (r.beside.to <= r.beside.from) continue;
    }
    dressing.push({ on: true, rule: r });
  }
  // (a track holds 40 rules: the last of the roadside sets go first)
  for (let i = dressing.length - 1; i >= 0 && dressing.length > 40; i--) {
    const r = dressing[i]!.rule as SceneryRule;
    if (r.rule === 'along' && r.at && r.items.every((it) => Math.abs(it.lane) >= 1))
      dressing.splice(i, 1);
  }
  dressing.length = Math.min(dressing.length, 40);

  // ---- sights: the big things the look stood here and there by hand, beside the new road
  const items: TrackFile['items'] = [];
  const stood = new Map<string, number>();
  for (const r of look.scenery)
    if (r.rule === 'place')
      for (const it of r.items) stood.set(it.prop, (stood.get(it.prop) ?? 0) + 1);
  const sights = [...stood]
    .filter(([id, count]) => {
      const d = content.prop.get(id);
      return (
        d !== undefined &&
        count <= 4 &&
        d.body === 'static' &&
        d.solid &&
        d.radius >= 14 &&
        !d.pad &&
        !d.leap &&
        !d.gate &&
        !d.critter &&
        !d.gives &&
        !d.bounce
      );
    })
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const spotsTaken: [number, number, number][] = [];
  for (const [id, count] of sights)
    for (let c = 0; c < count; c++) {
      const d = content.prop.get(id)!;
      const off = 56 + 50 + d.radius;
      const i = find(rng, P, (i) => {
        if (!free(P, i, px(d.radius + 30), px(d.radius + 30))) return false;
        if (P.sep[i]! < off + d.radius + 110) return false;
        return quiet(P, i, px(60), px(60), 1 / 260);
      });
      if (i === null) continue;
      const side = rng.next() < 0.5 ? -1 : 1;
      const x = Math.round(T.x[i]! - Math.sin(T.a[i]!) * side * off);
      const y = Math.round(T.y[i]! + Math.cos(T.a[i]!) * side * off);
      if (
        x < 60 + d.radius ||
        y < 60 + d.radius ||
        x > R.w - 60 - d.radius ||
        y > R.h - 60 - d.radius
      )
        continue;
      items.push({ prop: id, x, y, rot: 0 });
      spotsTaken.push([x, y, d.radius + 20]);
      P.taken.push([i - px(d.radius + 20), i + px(d.radius + 20)]);
    }

  // ---- a pond or two: what the look has lying in pools, else (now and then) plain water
  const pools: { material: string; x: number; y: number; r: number }[] = [];
  /** Is this place inside the road's loop? */
  const infield = (x: number, y: number): boolean => {
    let inside = false;
    for (let a = 0, b = n - 6; a < n; b = a, a += 6)
      if (
        T.y[a]! > y !== T.y[b]! > y &&
        x < ((T.x[b]! - T.x[a]!) * (y - T.y[a]!)) / (T.y[b]! - T.y[a]!) + T.x[a]!
      )
        inside = !inside;
    return inside;
  };
  const wet = new Set<string>();
  for (const r of look.scenery) {
    if (r.rule === 'pools') for (const p of r.items) if (p.r >= 30) wet.add(p.material);
    if (r.rule === 'river') wet.add(r.material);
  }
  let liquids = [...wet].filter((m) => content.material.has(m)).sort();
  if (!liquids.length && rng.next() < 0.6)
    liquids = [...content.material.values()]
      .filter((m) => m.water && !m.water.deep)
      .map((m) => m.id)
      .sort()
      .slice(0, 1);
  if (liquids.length) {
    const ponds = 1 + rng.int(2);
    for (let c = 0; c < ponds; c++) {
      const material = rng.pick(liquids);
      const big = rng.range(76, 104);
      const off = 56 + 34 + big;
      const i = find(rng, P, (i) => free(P, i, px(big), px(big)) && P.sep[i]! > off + big + 100);
      if (i === null) continue;
      // (on the flat side of the road, where the look's ground climbs in banks on the other)
      let side = rng.next() < 0.5 ? -1 : 1;
      const mid = (sd: number): [number, number] => [
        T.x[i]! - Math.sin(T.a[i]!) * sd * off,
        T.y[i]! + Math.cos(T.a[i]!) * sd * off,
      ];
      const banks = look.relief?.banks ?? 0;
      if (banks > 0 && look.relief?.infield === false && !infield(...mid(side))) side = -side;
      if (banks > 0 && look.relief?.outfield === false && infield(...mid(side))) side = -side;
      const [cx, cy] = mid(side);
      // (clear of the road wherever it bends towards the pond, of the map's edge and of the sights)
      let clear = cx > big + 50 && cy > big + 50 && cx < R.w - big - 50 && cy < R.h - big - 50;
      for (let j = 0; j < n && clear; j += 3)
        clear = (T.x[j]! - cx) ** 2 + (T.y[j]! - cy) ** 2 > (56 + 24 + big) ** 2;
      for (const [x, y, r] of spotsTaken)
        if ((x - cx) ** 2 + (y - cy) ** 2 < (r + big) ** 2) clear = false;
      if (!clear) continue;
      const blobs = 4 + rng.int(3);
      pools.push({ material, x: Math.round(cx), y: Math.round(cy), r: Math.round(big * 0.82) });
      for (let b = 0; b < blobs; b++) {
        const a = (b / blobs) * 6.2832 + rng.range(-0.4, 0.4);
        const r = big * rng.range(0.3, 0.44);
        const d = big - r;
        pools.push({
          material,
          x: Math.round(cx + Math.cos(a) * d),
          y: Math.round(cy + Math.sin(a) * d),
          r: Math.round(r),
        });
      }
      spotsTaken.push([cx, cy, big]);
      P.taken.push([i - px(big), i + px(big)]);
    }
  }

  // (laid as a rule ahead of every other, so that nothing the rules put up is stood in a pond)
  if (pools.length) dressing.unshift({ on: true, rule: { rule: 'pools', items: pools } });
  dressing.length = Math.min(dressing.length, 40);

  // ---- the weather the look has over part of its map lies over the same part of this one
  const fx = R.w / look.size.w;
  const fy = R.h / look.size.h;
  const weather = (look.weather ?? []).map((a) => ({
    x: Math.round(a.x * fx),
    y: Math.round(a.y * fy),
    r: Math.round(a.r * Math.max(fx, fy)),
    sky: a.sky,
  }));

  return {
    format: TRACK_FORMAT,
    version: TRACK_VERSION,
    id: randomTrackId(seed),
    name,
    laps: T.len < 6200 ? 3 : 2,
    seed: Math.floor(rng.next() * 1e6),
    // (what goes on round a race there, drawn afresh each race from the look's own `life`)
    ...(look.life ? { life: true } : {}),
    size: { w: R.w, h: R.h },
    road: { width: look.track!.road, points: R.points },
    colors: { ...look.colors },
    look: look.id,
    dressing,
    items,
    pools: [],
    bridges: [],
    surfaces,
    raised,
    areas: [],
    ...(look.relief ? { relief: { ...look.relief } } : {}),
    ...(weather.length ? { weather } : {}),
    bots: Math.min(12, look.bots.count),
    pickups: [...look.pickups],
  };
}
