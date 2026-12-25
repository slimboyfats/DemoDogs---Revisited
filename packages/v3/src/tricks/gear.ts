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
import type { Vehicle } from '../game/vehicle';
import { HOOF, HORNS, PLATE, WAND } from '../models/gear';
import { thing } from '../work/shelf';
import type { Kind } from './table';

/** How far the hooves come out, how far apart they are and how high over the ground; and how far they stick
 * out while they wait. */
const HOOVES = { out: 92, apart: 11, up: 17, waits: 3 } as const;
/** The coil of the great spring: how thick it is, how often it goes round, and how long it is at its
 * longest. */
const COIL = { r: 8.5, rounds: 4, each: 11, long: 46 } as const;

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
  readonly shell: Handle;
  /** The ring about whoever something will come down on. */
  readonly target: Handle;
  private readonly horns: Handle;
  private readonly hoof: Handle;
  private readonly plate: Handle;
  private readonly wand: Handle;
  private readonly at: Mat4 = identity();

  constructor(r: Renderer) {
    const look = (name: string, passes: number = PASS.picture | PASS.sun): Handle =>
      r.upload(thing(`arms-${name}`).mesh, passes);
    this.shell = look('shell');
    this.target = look('target', PASS.picture);
    this.horns = look('horns');
    this.hoof = look('hoof');
    this.plate = look('plate');
    this.wand = look('wand', PASS.picture);
  }

  /** One is ready, or at it: what it wears for that. `v`: as it is shown. */
  wears(r: Renderer, kind: Kind, v: Vehicle, time: number): void {
    const { long } = v.spec.hull;
    const on = v.frames(0, 1, this.at);
    if (kind === 'rush') {
      const x = long - 6;
      r.draw(this.horns, chain(on, translation(x, -HORNS.wide / 2, 1)));
    } else if (kind === 'kick') this.hooves(r, v, 0);
    else if (kind === 'spring') this.coil(r, v, 0.12, true);
    else if (kind === 'bubble') {
      const sways = rotation(1, 0.12 * Math.sin(time * 3));
      const to = translation(-long + 8, 0, v.high - 8);
      r.draw(this.wand, chain(on, to, sways, translation(-WAND.deep / 2, -WAND.wide / 2, 0)));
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
        this.hoof,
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
    r.draw(this.plate, lay(top - far - PLATE.high));
    if (waits) r.draw(this.plate, lay(top));
    const n = COIL.rounds * COIL.each;
    for (let i = 0; i < n; i++) {
      const a = (i / COIL.each) * Math.PI * 2;
      const at = apply(on, [x + Math.cos(a) * COIL.r, Math.sin(a) * COIL.r, top - (i / n) * far]);
      r.cubes.add(...at, 4.2, v.a + a, 0, i % 4 ? M.steel : M.chrome, 0, 0);
    }
  }
}
