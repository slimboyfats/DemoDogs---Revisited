import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { List, Swarm } from '../engine/swarm';
import type { Game } from '../game/game';
import type { Road, Roads } from '../game/roads';
import { tinted } from '../game/sides';
import type { Vehicle } from '../game/vehicle';

/**
 * What there is to be seen of a road out of somebody's own blocks: rows of cubes that lie still in the
 * world. They leave the pile in two streams, to both sides of the nose, and are there just before the
 * wheels are; and as one has gone over them they come off the end of it and fly back on.
 */

/** So many of them beside one another for whoever has fewer than `from`, and for all others; how big each
 * is and how far apart, and how much further up the two at the edges are. The more one has the longer it
 * is, up to so many rows. */
const ROWS = { few: 5, wide: 7, from: 140, size: 14.4, every: 15, kerbs: 4, most: 35 } as const;
/** What part of it is ahead of one's middle; and what part of that lies there by now, as the rest is still
 * on its way there; and of what is behind, as the rest is on its way back. */
const LIES = { ahead: 0.63, there: 0.68, still: 0.63 } as const;
/** How many seconds it takes until all of it is there as it begins, how long it is before that, and for
 * each cube to get to its place then; and for all of them to be back on the pile once it is over. */
const TAKES = { opens: 0.3, least: 90, first: 0.13, home: 0.34 } as const;
/** On their way they swing out so far to the side and up, are so big as they leave, and turn so much. */
const FLIES = { out: 34, up: 14, size: 6, turns: 2.4 } as const;
/** A row lights up as it gets there, over so many blocks of way: so white, and so bright, of 255. */
const LIGHTS = { over: 22, white: 0.5, shines: 50 } as const;
/** Every so many rows an arrow is painted on it that points ahead, so many rows thick. */
const ARROWS = { every: 8, thick: 2 } as const;
/** One hears every so many rows of it. */
const CLICKS = 4;
/** So many rows are remembered, more than there are to be seen; and what of each: where it is, which way
 * it points and how much it goes up. */
const KEPT = 64;
const EACH = 5;

/** What each of them is to be drawn as, laid down here one after another (`Swarm.takes`). */
const LAID = new List();
/** The rows there are to be seen now: how far ahead of one each is, and then what is remembered of it. */
const NOW = new Float64Array(KEPT * (EACH + 1));

const smooth = (k: number): number => k * k * (3 - 2 * k);
const part = (k: number): number => Math.max(0, Math.min(1, k));

/** One of them, as it is seen. */
class Seen {
  road: Road | null;
  /** The rows that one has come by, the last of them over the first, and the number of the last. */
  readonly rows = new Float64Array(KEPT * EACH);
  last = 0;
  /** How far on one was as that was last noted down, and where. */
  ran = 0;
  /** When it was over; and what there was of it then, eight numbers for each cube. */
  till = 0;
  readonly left = new List();
  /** How many of them there are beside one another. */
  readonly wide: number;

  constructor(
    road: Road,
    public x: number,
    public y: number,
    /** When it began, and with how many blocks. */
    readonly from: number,
    has: number,
  ) {
    this.road = road;
    this.wide = has < ROWS.from ? ROWS.few : ROWS.wide;
  }

  notes(k: number, x: number, y: number, z: number, a: number, way: number): void {
    const { rows } = this;
    const o = ((k + KEPT) % KEPT) * EACH;
    rows[o] = x;
    rows[o + 1] = y;
    rows[o + 2] = z;
    rows[o + 3] = a;
    rows[o + 4] = way;
    this.last = k;
  }
}

export class Paving {
  private readonly all = new Map<Vehicle, Seen>();

  constructor(
    private readonly game: Game,
    private readonly roads: Roads,
  ) {}

  begins(v: Vehicle, road: Road): void {
    const { game } = this;
    const { x, y } = game.shown(v);
    const s = new Seen(road, x, y, game.time, v.load!.on);
    this.all.set(v, s);
    // as if one had come along on it
    const a = Math.atan2(road.s, road.c);
    for (let k = 1 - KEPT; k <= 0; k++) {
      const on = k * ROWS.every;
      s.notes(k, x + road.c * on, y + road.s * on, road.z + road.way * on, a, road.way);
    }
    game.noise('stack', x, y, v === game.me ? 0.9 : 0.4, 0.2);
  }

  /** One has gone a step on: the rows they came by since are where they are for good. */
  goes(v: Vehicle, road: Road): void {
    const s = this.all.get(v);
    if (!s) return;
    const { game } = this;
    const { x, y } = game.shown(v);
    const far = Math.hypot(x - s.x, y - s.y);
    if (far < 1e-3) return;
    const a = Math.atan2(y - s.y, x - s.x);
    const { way } = road;
    const z = road.z + ((x - road.x) * road.c + (y - road.y) * road.s) * way;
    s.ran += far;
    for (let k = s.last + 1; k * ROWS.every <= s.ran; k++) {
      const back = s.ran - k * ROWS.every;
      const t = back / far;
      s.notes(k, x + (s.x - x) * t, y + (s.y - y) * t, z - way * back, a, way);
      if (k % CLICKS) continue;
      // the less boost there is left for it, the higher it sounds
      game.noise('stick', x, y, v === game.me ? 0.5 : 0.2, 1 - v.boost);
    }
    [s.x, s.y] = [x, y];
  }

  /** It is over, and all of it goes back to where it came from; `breaks`: with a snap. */
  ends(v: Vehicle, breaks: boolean): void {
    const s = this.all.get(v);
    if (!s?.road) return;
    this.lays(v, s, s.road);
    s.left.empties(LAID.n).follows(LAID);
    s.left.n = LAID.n;
    s.road = null;
    s.till = this.game.time;
    if (breaks) this.game.noise('snap', v.x, v.y, v === this.game.me ? 0.8 : 0.4);
  }

  draw(r: Renderer): void {
    for (const [v, s] of this.all) {
      if (s.road && v.alive && v.road === s.road) this.lays(v, s, s.road);
      else {
        // whoever is blown up on it lets go of it, too
        this.ends(v, true);
        const gone = (this.game.time - s.till) / TAKES.home;
        if (gone < 1) this.returns(v, s, Math.max(0, gone));
        else {
          LAID.empties(0);
          v.load!.lent = 0;
          this.all.delete(v);
        }
      }
      r.cubes.takes(LAID);
    }
  }

  /** The rows there are of it now, from the last that comes off to the first that sets out, `most` of them
   * at the most. Gives back how many. */
  private shows(v: Vehicle, s: Seen, road: Road, back: number, sets: number, most: number): number {
    const { game, roads } = this;
    const is = game.shown(v);
    const { rows } = s;
    // how far on one is by now: further than was last noted down, or not quite there yet
    const on = s.ran + (is.x - s.x) * road.c + (is.y - s.y) * road.s;
    const fast = Math.max(140, is.speed);
    let { x, y } = is;
    let z = road.z + ((x - road.x) * road.c + (y - road.y) * road.s) * road.way;
    let a = Math.atan2(road.s, road.c);
    let { way } = road;
    let turns = is.spin / fast;
    let was = 0;
    let n = 0;
    const first = Math.max(s.last - KEPT + 1, Math.ceil((on - back) / ROWS.every));
    for (let k = first; n < most; k++, n++) {
      const far = k * ROWS.every - on;
      if (far > sets) break;
      const o = n * (EACH + 1);
      NOW[o] = far;
      if (k <= s.last) {
        const from = ((k + KEPT) % KEPT) * EACH;
        for (let i = 0; i < EACH; i++) NOW[o + 1 + i] = rows[from + i]!;
        continue;
      }
      // what is still ahead goes on as the wheel is turned now, and up or down as it is going to
      const by = far - was;
      was = far;
      a += turns * by;
      turns *= 0.93;
      x += Math.cos(a) * by;
      y += Math.sin(a) * by;
      z += way * by;
      const high = z - game.world.height(x, y);
      if (high < 0) break;
      way = roads.leads(v, way, high, x, y, Math.cos(a), Math.sin(a), road.on, by / fast);
      NOW[o + 1] = x;
      NOW[o + 2] = y;
      NOW[o + 3] = z;
      NOW[o + 4] = a;
      NOW[o + 5] = way;
    }
    return n;
  }

  /** All cubes of one, where they are by now. */
  private lays(v: Vehicle, s: Seen, road: Road): void {
    const { game } = this;
    const is = game.shown(v);
    const since = Math.max(0, game.time - s.from);
    const load = v.load!;
    // the fewer there are the shorter it is, and as it begins it opens to both ends
    const { wide: many } = s;
    const most = Math.min(ROWS.most, Math.floor(load.on / many));
    const all = most * ROWS.every;
    const least = Math.min(all, TAKES.least);
    const reach = least + (all - least) * smooth(part(since / TAKES.opens));
    load.lent = Math.round((reach / ROWS.every) * many);
    const sets = reach * LIES.ahead;
    const back = reach - sets;
    const there = sets * LIES.there;
    const off = back * LIES.still;
    const n = this.shows(v, s, road, back, sets, most);
    const half = (many - 1) / 2;
    const { floats: f, bytes: paints } = LAID.empties(n * many);
    const dye = game.sides.of(v);
    const main = tinted(dye, M.red);
    // each for themselves nobody has a trim
    const trim = tinted(dye, M.red, 1) === main ? M.white : tinted(dye, M.red, 1);
    const [c, sn] = [Math.cos(is.a), Math.sin(is.a)];
    const { long, wide } = is.spec.hull;
    const top = is.z + is.spec.mid + load.box[3] * 0.45;
    const first = Math.round(
      (NOW[0]! + s.ran + (is.x - s.x) * road.c + (is.y - s.y) * road.s) / ROWS.every,
    );
    const opened = part(since / TAKES.first);
    for (let i = 0; i < n; i++) {
      const o = i * (EACH + 1);
      const far = NOW[o]!;
      const [x, y, z, a, way] = [NOW[o + 1]!, NOW[o + 2]!, NOW[o + 3]!, NOW[o + 4]!, NOW[o + 5]!];
      const [rc, rs] = [Math.cos(a), Math.sin(a)];
      const tip = -Math.atan(way);
      const k = first + i;
      // how far it is on its way from the pile (0) to its place (1)
      let on = opened;
      if (far > there) on = Math.min(on, (sets - far) / (sets - there));
      else if (far < -off) on = Math.min(on, 1 - (-off - far) / (back - off));
      if (on <= 0) continue;
      const e = smooth(on);
      const arc = 4 * on * (1 - on);
      const from = far > 0 ? long * 0.5 : -long * 0.6;
      const lights = on < 1 ? 0 : part(1 - (there - far) / LIGHTS.over);
      for (let j = 0; j < many; j++) {
        const w = j - half;
        const edge = w === half || w === -half;
        const side = w ? Math.sign(w) : k & 1 ? 1 : -1;
        let px = x - rs * w * ROWS.every;
        let py = y + rc * w * ROWS.every;
        // (no two that lie over one another in a bend are as high)
        let pz = z - ROWS.size / 2 + (edge ? ROWS.kerbs : 0) + ((k + j) & 1) * 0.3;
        let size: number = ROWS.size;
        let turn = a;
        if (on < 1) {
          const out = side * (wide * 0.7 * (1 - e) + arc * FLIES.out);
          px = (is.x + c * from) * (1 - e) + px * e - sn * out;
          py = (is.y + sn * from) * (1 - e) + py * e + c * out;
          pz = top * (1 - e) + pz * e + arc * FLIES.up;
          size = FLIES.size + (size - FLIES.size) * e;
          turn += (1 - e) * FLIES.turns * side;
        }
        const light = edge || (k + Math.abs(w) + ARROWS.every * 99) % ARROWS.every < ARROWS.thick;
        // (one's own vehicle is of that colour, too: it is to stand off its road)
        let paint = Swarm.paint(light ? trim : main, light ? 3 : (k * 5 + j * 3) & 3 ? 0 : 1);
        if (lights > 0)
          paint = Swarm.lit(
            Swarm.whiter(paint, lights * LIGHTS.white),
            (lights * LIGHTS.shines) | 0,
          );
        const to = LAID.n++ * 8;
        f[to] = px;
        f[to + 1] = py;
        f[to + 2] = pz;
        f[to + 3] = size;
        f[to + 4] = turn;
        f[to + 5] = tip * e;
        f[to + 6] = 0;
        paints[to + 7] = paint;
      }
    }
  }

  /** What there was of one as it ended is on its way back, `gone` of it by now: to the pile, or to where
   * that was thrown. */
  private returns(v: Vehicle, { left }: Seen, gone: number): void {
    const { load } = v;
    const is = this.game.shown(v);
    const { floats: from, bytes } = left;
    const { floats: f, bytes: paints } = LAID.empties(left.n);
    const { out, box } = load!;
    const [tx, ty, tz] = out
      ? [out.x, out.y, out.z]
      : [is.x, is.y, is.z + is.spec.mid + box[3] * 0.45];
    for (let i = 0; i < left.n; i++) {
      const o = i * 8;
      // one after another
      const on = part(gone * 1.5 - ((i * 7) % 16) / 32);
      if (on >= 1) continue;
      const to = LAID.n++ * 8;
      const e = v.alive ? on * on : 0;
      f[to] = from[o]! + (tx - from[o]!) * e;
      f[to + 1] = from[o + 1]! + (ty - from[o + 1]!) * e;
      f[to + 2] = from[o + 2]! + (tz - from[o + 2]!) * e + 4 * on * (1 - on) * (v.alive ? 14 : -40);
      f[to + 3] = from[o + 3]! + (FLIES.size * (v.alive ? 1 : 0) - from[o + 3]!) * on;
      f[to + 4] = from[o + 4]! + on * 3;
      f[to + 5] = from[o + 5]! + on;
      f[to + 6] = 0;
      paints[to + 7] = bytes[o + 7]!;
    }
    load!.lent = out ? 0 : LAID.n;
  }
}
