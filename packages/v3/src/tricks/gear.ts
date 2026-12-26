import { M } from '../engine/materials';
import {
  apply,
  chain,
  identity,
  rotation,
  translation,
  type Mat4,
  type Vec3,
} from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { List, Swarm } from '../engine/swarm';
import type { Make } from '../game/garage';
import type { Vehicle } from '../game/vehicle';
import { CLAW, HOOF, HORNS, PLATE, PLOUGH, SPIKE, STING, WAND } from '../models/gear';
import { thing } from '../work/shelf';
import { pilots } from '../fx/tricks';
import { TRICKS, type Kind } from './table';

/** How far the hooves come out, how far apart they are and how high over the ground; and how far they stick
 * out while they wait. */
const HOOVES = { out: 92, apart: 11, up: 17, waits: 3 } as const;
/** The coil of the great spring: how thick it is, how often it goes round, and how long it is at its
 * longest. */
const COIL = { r: 8.5, rounds: 4, each: 11, long: 46 } as const;
/** Where each of its cubes is about its middle, and how far round that is. */
const WOUND = Array.from({ length: COIL.rounds * COIL.each }, (_, i) => {
  const a = (i / COIL.each) * Math.PI * 2;
  return { a, x: Math.cos(a) * COIL.r, y: Math.sin(a) * COIL.r };
});
/** What those are to be drawn as, laid down here one after another (`Swarm.takes`). */
const ROWS = new List();
/** The blade of a plough: how far ahead of the nose it is, how much higher up while it waits, and how much
 * smaller it is folded. */
const BLADE = { x: 16, up: 8, small: 0.52 } as const;
/** How far behind the nose the horns and the sting begin; how much further in the sting is where one picks a
 * vehicle: it points at whoever looks at it there, and would go out of the picture; and for how many blocks more
 * ahead there has to be room there for the horns, that go out to the sides as well. */
const NOSE = { horns: 6, sting: 9, in: 20, out: 16 } as const;
/** And so far ahead of its nose goes the gun a tank has anyway. */
const BARREL = 26;
/** Where the ring for the bubbles stands: so far before its tail, which is before the nose of its dog, and so far
 * under the top of it. Where one picks a vehicle its dog holds it out to its other side and further down: before
 * its nose it hid half of its face there, and went out of the picture. */
const RING = { x: 53, under: 15, near: { x: 50, y: -21, under: 27, leans: 0.2 } } as const;

/** What is worn for each kind of trick, if that is anything one sees. */
const WORN = {
  rush: 'horns',
  kick: 'hoof',
  spring: 'plate',
  bubble: 'wand',
  darts: 'sting',
  plough: 'plough',
  throw: 'claw',
  roll: 'spike',
} as const satisfies Partial<Record<Kind, string>>;
/** All there is of it. The shell is what a gun fires, the target the ring about whoever something will
 * come down on. */
const ALL = [...Object.values(WORN), 'shell', 'target'] as const;
type Piece = (typeof ALL)[number];
/** Nobody sees the shadow of these. */
const THIN: ReadonlySet<Piece> = new Set(['wand', 'target']);

/** How far one goes beyond its hull with all it has on, as one looks at it from near by: ahead of its nose and
 * behind its tail; and up to how high over the ground what it wears for its trick goes, and its hat. */
export interface Juts {
  readonly ahead: number;
  readonly behind: number;
  readonly up: number;
  readonly hat: number;
}
/** That of a make that is so high; null: it wears nothing for its trick. */
export function jutsOf(make: Make | null, high: number, hat: number): Juts {
  const NONE: Juts = { ahead: 0, behind: 0, up: 0, hat };
  const kind = make && TRICKS[make].kind;
  if (kind === 'rush') return { ...NONE, ahead: HORNS.long - NOSE.horns + NOSE.out };
  if (kind === 'darts') return { ...NONE, ahead: STING.long - NOSE.sting - NOSE.in };
  if (kind === 'plough') return { ...NONE, ahead: (BLADE.x + PLOUGH.deep / 2) * BLADE.small };
  if (kind === 'gun') return { ...NONE, ahead: BARREL };
  if (kind === 'kick') return { ...NONE, behind: HOOVES.waits + HOOF.long - 6 };
  if (kind === 'spring') return { ...NONE, behind: 6 + PLATE.wide / 2 };
  return kind === 'bubble' ? { ...NONE, up: high - RING.near.under + WAND.high } : NONE;
}

/** What the builders have to make for one to be seen with its gear on. */
export function gearOf(make: Make): readonly string[] {
  const { kind } = TRICKS[make];
  return kind in WORN ? [`arms-${WORN[kind as keyof typeof WORN]}`] : [];
}

const all = new WeakMap<Renderer, Gear>();
/** What everybody wears for their trick, handed to the chip once. */
export function gearIn(r: Renderer): Gear {
  let g = all.get(r);
  if (!g) all.set(r, (g = new Gear(r)));
  return g;
}

/**
 * What a make wears while its trick is ready: horns, hooves, a spring. So whoever is about sees what to
 * look out for, and it is gone for as long as there is nothing to be afraid of.
 */
export class Gear {
  private readonly pieces = new Map<Piece, Handle>();
  private readonly at: Mat4 = identity();

  constructor(private readonly r: Renderer) {}

  /** All of it goes to the chip now, as nothing is to be sent there in the middle of a fight. */
  readies(): this {
    for (const p of ALL) this.piece(p);
    return this;
  }

  piece(what: Piece): Handle {
    let h = this.pieces.get(what);
    if (!h) {
      const passes = THIN.has(what) ? PASS.picture : PASS.picture | PASS.sun;
      const name = `arms-${what}`;
      this.pieces.set(what, (h = this.r.upload(thing(name).mesh, passes, name)));
    }
    return h;
  }

  /** One is ready, or at it: what it wears for that. `v`: as it is shown; `near`: where one is picked. All
   * of it is bolted on: it goes wherever that part of the vehicle goes it is on, or it looks as if it only
   * flew along. */
  wears(r: Renderer, kind: Kind, v: Vehicle, time: number, near = false): void {
    const { long } = v.spec.hull;
    const on = v.bolts(this.at);
    if (kind === 'rush') {
      const x = long - NOSE.horns;
      r.draw(this.piece('horns'), chain(on, translation(x, -HORNS.wide / 2, 1)));
    } else if (kind === 'kick') this.hooves(r, v, 0);
    else if (kind === 'spring') this.coil(r, v, 0.12, true);
    else if (kind === 'bubble') {
      const { x, y, under, leans } = near ? RING.near : { ...RING, y: 0, leans: 0 };
      const to = translation(-long + x, y, v.high - under);
      const sways = chain(rotation(0, leans), rotation(1, 0.12 * Math.sin(time * 3)));
      r.draw(
        this.piece('wand'),
        chain(on, to, sways, translation(-WAND.deep / 2, -WAND.wide / 2, 0)),
      );
    } else if (kind === 'darts') {
      const x = long - NOSE.sting - (near ? NOSE.in : 0);
      r.draw(this.piece('sting'), chain(on, translation(x, -STING.wide / 2, 4)));
    } else if (kind === 'trail') pilots(r, on, long, time);
    else if (kind === 'plough') this.blade(r, v, 0);
    else if (kind === 'throw') this.claws(r, v);
    else if (kind === 'roll') this.spikes(r, v);
  }

  /** The blade of a plough, `down` 0 to 1: folded up small on its nose, or down over the ground. */
  blade(r: Renderer, v: Vehicle, down: number): void {
    const { x, up, small } = BLADE;
    const k = small + (1 - small) * down;
    const { deep, wide } = PLOUGH;
    const at = [v.spec.hull.long + x * k, -(wide / 2) * k, 2 + up * (1 - down)] as const;
    const m = chain(v.bolts(this.at), translation(...at));
    for (let i = 0; i < 12; i++) m[i]! *= k;
    // its arms are behind it
    r.draw(this.piece('plough'), chain(m, translation(-deep / 2, 0, 0)));
  }

  /** Hands at the ends of both arms of a mech, that open and close. */
  private claws(r: Renderer, v: Vehicle): void {
    const { part, twin, mouths } = v.spec.gun;
    const rig = v.settle();
    const [x, y, z] = mouths[0]!;
    for (const name of [part, twin])
      if (name && !rig.part(name).gone) {
        const to = translation(x - 4, y - CLAW.wide / 2, z - CLAW.wide / 2);
        r.draw(this.piece('claw'), chain(rig.part(name).m, to));
      }
  }

  /** Spikes out of the hubs of its wheels: they turn with those, and steer. */
  private spikes(r: Renderer, v: Vehicle): void {
    const { feet, hull, wheel } = v.spec;
    const rig = v.settle();
    for (const { x, y, part } of feet) {
      if (!part || rig.part(part).gone) continue;
      const side = Math.sign(y);
      const hub = translation(x, side * (hull.wide + 1), wheel);
      const out = rotation(2, (side * Math.PI) / 2);
      const to = translation(0, -SPIKE.wide / 2, -SPIKE.wide / 2);
      r.draw(this.piece('spike'), chain(rig.bolts(part, this.at), hub, out, to));
    }
  }

  /** The two hooves of one, `out` 0 to 1. */
  hooves(r: Renderer, v: Vehicle, out: number): void {
    const { long } = v.spec.hull;
    const on = v.bolts(this.at);
    const from = -long - HOOVES.waits;
    const far = out * HOOVES.out;
    for (const side of [-1, 1]) {
      // they spread as they go
      const y = side * (HOOVES.apart + far * 0.16);
      const up = HOOVES.up + far * 0.04;
      r.draw(
        this.piece('hoof'),
        chain(
          on,
          translation(from - far, y, up),
          rotation(2, Math.PI),
          translation(-6, -HOOF.wide / 2, -HOOF.wide / 2),
        ),
      );
      if (far < 6) continue;
      // the leg: links that lie one across the other
      const n = Math.ceil(far / 7);
      const [a, b] = [
        apply(on, [from + 4, side * HOOVES.apart, HOOVES.up]),
        apply(on, [from - far + 6, y, up]),
      ];
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        const at = a.map((p, j) => p + (b[j]! - p) * k) as unknown as Vec3;
        r.cubes.add(...at, 7, v.a, 0.8, i % 2 ? M.steel : M.chrome, 0, 0);
      }
    }
  }

  /** The great spring of one, so long: under it, or tucked in at its tail while it waits. */
  coil(r: Renderer, v: Vehicle, long: number, waits = false): void {
    const on = v.bolts(this.at);
    const x = waits ? -v.spec.hull.long - 6 : -4;
    const top = waits ? 26 : 6;
    const far = Math.max(5, long * COIL.long);
    const lay = (z: number): Mat4 => chain(on, translation(x - PLATE.wide / 2, -PLATE.wide / 2, z));
    r.draw(this.piece('plate'), lay(top - far - PLATE.high));
    if (waits) r.draw(this.piece('plate'), lay(top));
    const n = WOUND.length;
    const { floats: f, bytes: paints } = ROWS.empties(n);
    for (let i = 0; i < n; i++) {
      const w = WOUND[i]!;
      const [u, up] = [x + w.x, top - (i / n) * far];
      const o = ROWS.n++ * 8;
      for (let k = 0; k < 3; k++)
        f[o + k] = on[k]! * u + on[k + 4]! * w.y + on[k + 8]! * up + on[k + 12]!;
      f[o + 3] = 4.2;
      f[o + 4] = v.a + w.a;
      f[o + 5] = f[o + 6] = 0;
      paints[o + 7] = Swarm.paint(i % 4 ? M.steel : M.chrome, 0);
    }
    r.cubes.takes(ROWS);
  }
}
