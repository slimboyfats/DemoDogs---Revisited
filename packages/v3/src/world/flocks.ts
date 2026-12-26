import { within, type Area } from '../engine/area';
import { hung, identity, type Mat4 } from '../engine/math';
import type { Handle, Renderer } from '../engine/renderer';
import { POSES, type Bird } from '../models/birds';
import { dice } from '../models/kit';

/**
 * Birds, for show only: they peck about on the ground or swim, fly up all at once when somebody
 * comes near or something goes up, circle over the place for a while and come down again. Where each
 * of them is comes from the clock and a few numbers of its own; all a flock remembers is how far up
 * it is.
 */

/** Where a flock is at home. */
export interface Roost {
  readonly kind: Bird;
  readonly x: number;
  readonly y: number;
  /** How far about that they are, and how many of them there are. */
  readonly r: number;
  readonly n: number;
  /** They swim there, one after another; or they circle over it all day long. */
  readonly does?: 'swims' | 'soars';
}

interface Flock extends Roost {
  readonly own: number;
  /** How far up they are, 0 to 1; until when they stay there; and which way they flew off. */
  up: number;
  until: number;
  dx: number;
  dy: number;
  /** A drawing of it is this old. */
  last: number;
}

/** How big the blocks of each of them are. */
const SIZE: Partial<Record<Bird, number>> = { vulture: 1.6, duck: 1.4, hen: 1.3, chick: 0.9 };
const USUAL = 1.15;
/** Seconds it takes them to get up, to come down, and that they stay up for. */
const UP = 1;
const DOWN = 2.6;
const AWAY = 7;
/** How far from its home a flock may be on its way, for the picture. */
const FAR = 330;
/** Who swims behind whom: how far back each of them is. */
const QUEUE = [0, 17, 30, 39, 48, 57, 66] as const;

const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const BASE = identity();

export class Flocks {
  private flocks: Flock[] = [];
  private looks = new Map<Bird, readonly Handle[]>();
  private readonly m: Mat4 = identity();
  /** Where the one last asked about is, and how far up. */
  private readonly at = { x: 0, y: 0, z: 0, k: 0 };

  constructor(
    private readonly r: Renderer,
    /** How high the ground is at a place, or the water over it. */
    private readonly surface: (x: number, y: number) => number,
  ) {}

  /** What those of some places are called. */
  names(roosts: readonly Roost[]): readonly string[] {
    return roosts.flatMap((f) => this.kinds(f).flatMap((b) => POSES.map((p) => `bird-${b}-${p}`)));
  }

  /** Everyone at home. */
  settle(roosts: readonly Roost[], look: (name: string) => Handle): void {
    this.flocks = roosts.map((f, i) => ({
      ...f,
      own: dice(i, 7, 83),
      up: f.does === 'soars' ? 1 : 0,
      until: 0,
      dx: 0,
      dy: 0,
      last: 0,
    }));
    for (const f of roosts)
      for (const b of this.kinds(f))
        if (!this.looks.has(b))
          this.looks.set(
            b,
            POSES.map((p) => look(`bird-${b}-${p}`)),
          );
  }

  /** Who is in a flock: a duck has its family with it. */
  private kinds({ kind }: Roost): readonly Bird[] {
    return kind === 'duck' ? ['duck', 'hen', 'chick'] : [kind];
  }

  clear(): void {
    this.flocks = [];
  }

  /** Something comes near, or goes up, at a place at the time `t`: those within `r` of it are off.
   * It says where, if any of them were not on the wing yet. */
  startle(x: number, y: number, r: number, t: number): { x: number; y: number } | null {
    let off = null;
    for (const f of this.flocks) {
      if (f.does === 'soars') continue;
      const [dx, dy] = [f.x - x, f.y - y];
      const far = Math.hypot(dx, dy) || 1;
      if (far > r + f.r) continue;
      if (t > f.until && f.up < 0.1) {
        [f.dx, f.dy] = [dx / far, dy / far];
        off = f;
      }
      f.until = t + AWAY + f.own * 4;
    }
    return off;
  }

  /** `ring`: told of a place on the water that somebody just swam over. */
  draw(t: number, area: Area, ring: (x: number, y: number) => void): void {
    for (const f of this.flocks) {
      const by = Math.min(0.1, Math.max(0, t - f.last));
      f.last = t;
      const rising = t < f.until;
      if (f.does !== 'soars')
        f.up = Math.min(1, Math.max(0, f.up + (rising ? by / UP : -by / DOWN)));
      const { x0, y0, x1, y1 } = area;
      const near = { x0: x0 - FAR, y0: y0 - FAR, x1: x1 + FAR, y1: y1 + FAR };
      if (!within(near, f.x, f.y)) continue;
      const later = f.up + (rising ? 0.06 / UP : f.up > 0 ? -0.06 / DOWN : 0);
      for (let i = 0; i < f.n; i++) this.one(f, i, t, later, ring);
    }
  }

  private one(
    f: Flock,
    i: number,
    t: number,
    later: number,
    ring: (x: number, y: number) => void,
  ): void {
    const { at } = this;
    const own = dice(i, 3, 84 + f.own * 1000);
    // which way it goes is seen by where it is a moment later
    this.place(f, i, t + 0.06, later);
    const [nx, ny, nz] = [at.x, at.y, at.z];
    this.place(f, i, t, f.up);
    const { x, y, z, k } = at;
    const [dx, dy] = [nx - x, ny - y];
    const go = Math.hypot(dx, dy);
    const swims = f.does === 'swims';
    const still = go < 0.12;
    // on the ground each looks somewhere else, and about
    const a = still
      ? own * 6.28 + Math.sin(t * 0.7 + own * 40) * 0.9 * Math.floor(own * 3)
      : Math.atan2(dy, dx);
    const chick = f.kind === 'duck' && i > 1;
    const kind = f.kind === 'duck' ? (i ? (chick ? 'chick' : 'hen') : 'duck') : f.kind;
    let pose = 3;
    if (k > 0.02 && !chick) {
      // it flaps hard on its way up, and glides now and then once it is there
      const soars = f.does === 'soars';
      const beats =
        k < 0.97 || (soars ? (t * 0.13 + own) % 1 < 0.2 : (t * 0.6 + own * 3) % 1 < 0.62);
      const beat = Math.floor((t * (soars ? 2.2 : 6.4) + own * 9) * 4) & 3;
      pose = beats ? [0, 1, 2, 1][beat]! : 1;
    } else if (!swims && still && Math.sin(t * (1.6 + own) + own * 60) > 0.35)
      pose = Math.sin(t * 9 + own * 50) > -0.2 ? 4 : 3;
    else if (swims && Math.floor(t * 1.1 + own * 7) !== Math.floor((t - 0.03) * 1.1 + own * 7))
      ring(x, y);
    const h = this.looks.get(kind)![pose]!;
    const size = SIZE[kind] ?? USUAL;
    const lean = pose < 3 ? -0.42 * k * Math.sign(f.own - 0.5) : 0;
    const nose = pose < 3 ? -Math.atan2(nz - z, Math.max(go, 2)) * 0.6 : 0;
    const m = hung(BASE, x, y, z, lean, nose, a, this.m);
    for (let c = 0; c < 12; c++) m[c]! *= size;
    // by its middle, and by its feet when it stands
    const [u, v] = h.middle;
    const w = pose < 3 ? h.middle[2] : 0;
    for (let c = 0; c < 3; c++) m[12 + c]! -= m[c]! * u + m[4 + c]! * v + m[8 + c]! * w;
    this.r.draw(h, m);
  }

  /** Where one of them is at a moment, the flock being so far up. */
  private place(f: Flock, i: number, t: number, up: number): void {
    const { at } = this;
    const n = (k: number): number => dice(i, k, 84 + f.own * 1000);
    const swims = f.does === 'swims';
    const way = f.own > 0.5 ? 1 : -1;
    // small ones do not fly: they are off through the water
    const chick = f.kind === 'duck' && i > 1;
    let [x, y, z] = [0, 0, 0];
    if (up < 1 || chick) {
      if (swims) {
        // one behind the other round the lake
        const a = way * (t * 0.17 - QUEUE[i % QUEUE.length]! / f.r) + f.own * 40;
        const wide = f.r * (1 + 0.14 * Math.sin(a * 3 + f.own * 9));
        x = f.x + Math.cos(a) * wide;
        y = f.y + Math.sin(a) * wide * 0.72;
        z = this.surface(x, y) - 0.9 + Math.sin(t * 2.1 + i) * 0.22;
      } else {
        const a = n(1) * Math.PI * 2;
        const far = Math.sqrt(n(2)) * f.r;
        x = f.x + Math.cos(a) * far;
        y = f.y + Math.sin(a) * far * 0.8;
        z = this.surface(x, y);
      }
    }
    const k = ease((up - n(3) * 0.25) / 0.75);
    if (chick) {
      x += f.dx * 26 * k;
      y += f.dy * 26 * k;
    } else if (k > 0) {
      const soars = f.does === 'soars';
      const wide = soars ? f.r * (0.6 + 0.6 * n(4)) : 74 + 52 * n(4);
      const a = soars
        ? way * t * (0.3 + 0.08 * n(5)) + (i / f.n) * Math.PI * 2
        : way * t * (1.05 + 0.12 * n(5)) + f.own * 40 + n(6) * 1.7;
      const cx = f.x + f.dx * 60 + Math.cos(a) * wide;
      const cy = f.y + f.dy * 60 + Math.sin(a) * wide;
      const cz = (soars ? 150 : 96) + 44 * n(7) + Math.sin(t * 1.3 + i * 2) * 4;
      x += (cx - x) * k;
      y += (cy - y) * k;
      z += (cz - z) * k;
      // on its way up it is up first, and out later
      z += Math.sin(k * Math.PI) * 14;
    }
    Object.assign(at, { x, y, z, k: chick ? 0 : k });
  }
}
