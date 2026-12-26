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

  /** One is ready, or at it: what it wears for that. `v`: as it is shown. */
  wears(r: Renderer, kind: Kind, v: Vehicle, time: number): void {
    const { long } = v.spec.hull;
    const on = v.frames(0, 1, this.at);
    if (kind === 'rush') {
      const x = long - 6;
      r.draw(this.piece('horns'), chain(on, translation(x, -HORNS.wide / 2, 1)));
    } else if (kind === 'kick') this.hooves(r, v, 0);
    else if (kind === 'spring') this.coil(r, v, 0.12, true);
    else if (kind === 'bubble') {
      const sways = rotation(1, 0.12 * Math.sin(time * 3));
      const to = translation(-long + 8, 0, v.high - 8);
      r.draw(
        this.piece('wand'),
        chain(on, to, sways, translation(-WAND.deep / 2, -WAND.wide / 2, 0)),
      );
    } else if (kind === 'darts')
      r.draw(this.piece('sting'), chain(on, translation(long - 9, -STING.wide / 2, 4)));
    else if (kind === 'trail') pilots(r, on, long, time);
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
    const m = chain(v.frames(0, 1, this.at), translation(...at));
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

  /** Spikes out of the hubs of its wheels. */
  private spikes(r: Renderer, v: Vehicle): void {
    const on = v.frames(0, 1, this.at);
    const { feet, hull, wheel } = v.spec;
    for (const { x, y } of feet) {
      const side = Math.sign(y);
      const to = translation(x, side * (hull.wide + 1), wheel - v.rises);
      const round = rotation(0, (side * v.ran) / wheel);
      const out = rotation(2, (side * Math.PI) / 2);
      r.draw(
        this.piece('spike'),
        chain(on, to, out, round, translation(0, -SPIKE.wide / 2, -SPIKE.wide / 2)),
      );
    }
  }

  /** The two hooves of one, `out` 0 to 1. */
  hooves(r: Renderer, v: Vehicle, out: number): void {
    const { long } = v.spec.hull;
    const on = v.frames(0, 1, this.at);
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
    const on = v.frames(0, 1, this.at);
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
