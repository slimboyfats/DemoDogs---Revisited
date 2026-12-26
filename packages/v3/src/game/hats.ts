import {
  chain,
  identity,
  rotation,
  scaling,
  translation,
  type Mat4,
  type Vec3,
} from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { HEADS, RIMS, SPINS } from '../models/hats';
import { TOPS, type Sign } from '../models/signs';
import { thing } from '../work/shelf';
import type { Kin } from './garage';
import type { Hat } from './prizes';
import type { Vehicle } from './vehicle';

/** The top of a dog's head, in the blocks of what is seen of it. */
const HEAD: Vec3 = [5.5, 6, 12.2];
/** Some of them sit where nobody sees them who comes from behind: under a cage, before a fan. Their
 * hats are on top of that, as long as the dog is not lifted higher than that by what it carries. */
const PERCH: Partial<Record<Kin, Vec3>> = { skitter: [-11, 0, 30], puffer: [-25, 0, 45.5] };
/** Seconds a hat takes from there on to the head of its dog. */
const HOPS = 0.3;
/** A hat is no part of a head. It falls more slowly than whoever wears it, a part of what all falls
 * with, so it is in the air behind them when they go down; never further up than `most`. */
const LOOSE = { falls: 0.62, most: 24, from: 130 } as const;
/** How far over to one side they wear them. */
const JAUNTY: Partial<Record<Hat | Sign, number>> = {
  tophat: 0.12,
  cowboy: 0.08,
  crown: 0.13,
  party: -0.14,
};
/** Where in any of them the top of the head is that it sits on. */
const SITS: Readonly<Record<Hat | Sign, Vec3>> = { ...HEADS, ...TOPS };
/** How much bigger they are than they were sculpted: one sees them from far off. */
const BIG = 1.3;
/** How fast a propeller turns by itself, and how much faster for each block a second. */
const WHIRLS = { idle: 5, by: 0.085 } as const;

/** What a hat is doing on somebody, or that there is none. */
interface Worn {
  hat: Hat | Sign | null;
  /** How high it is, and how fast it goes up; and how high the head is that it belongs on. */
  z: number;
  vz: number;
  head: number;
  /** How much of the way from its perch to the dog it is on, 0 to 1. */
  over: number;
  /** How far round its propeller is. */
  turn: number;
  /** It has just been put on, and is not there yet. */
  comes: boolean;
}

/** What the builders have to make for a hat to be seen. */
export const hatOf = (hat: Hat | null): readonly string[] =>
  hat ? [`hat-${hat}`, ...(hat === 'propeller' ? ['hat-blades'] : [])] : [];

/** The hats of all of them, on their heads or in the air over those: who wears which is for others to say
 * (finery.ts). */
export class Hats {
  private readonly on = new WeakMap<Vehicle, Worn>();
  private readonly looks = new Map<string, Handle>();

  /** `falls`: how hard the world they are in pulls; `lands` is told of one that has just been put on and
   * has got there. */
  constructor(
    private readonly r: Renderer,
    private readonly falls: () => number,
    private readonly lands: (v: Vehicle, is: Vehicle) => void = () => undefined,
  ) {}

  private look(name: string): Handle {
    let h = this.looks.get(name);
    if (!h) {
      h = this.r.upload(thing(name).mesh, PASS.picture | PASS.sun);
      this.looks.set(name, h);
    }
    return h;
  }

  /** They are drawn no more. */
  frees(): void {
    for (const h of this.looks.values()) this.r.release(h);
    this.looks.clear();
  }

  /** The hat of one of them, that wears `hat` now; `is`: it as the picture has it, that is so many seconds
   * after the last one; `grows`: how much bigger its dog's head is there than it is without that (ears.ts). The
   * hat is as big as ever, on top of it. */
  draw(v: Vehicle, is: Vehicle, hat: Hat | Sign | null, dt: number, grows = 0): void {
    const perch = PERCH[v.name];
    let worn = this.on.get(v);
    if (!worn) {
      const over = perch ? 0 : 1;
      worn = { hat, z: -Infinity, vz: 0, head: v.z, over, turn: 0, comes: false };
      this.on.set(v, worn);
    }
    // one that has just been put on comes down on the head it is for
    if (worn.hat !== hat)
      Object.assign(worn, {
        hat,
        z: is.z + is.spec.hull.high + LOOSE.from,
        vz: 0,
        comes: hat !== null,
      });
    const dog = is.rig.part('dog');
    if (!hat || dog.gone) return;
    const { load } = v;
    const at = chain(dog.m, translation(...HEAD));
    let up = grows * HEAD[2];
    // the dog of a mech stays where it is, whatever is piled up on it: only its hat does not, and that is on
    // top of the pile however the two of them lie
    if (load && is.spec.kind === 'mech') {
      const on = is.frames(0, 1, identity());
      let over = load.high(0, 0);
      for (let i = 0; i < 3; i++) over -= (at[12 + i]! - on[12 + i]!) * on[8 + i]!;
      over = Math.max(0, over);
      for (let i = 0; i < 3; i++) at[12 + i]! += on[8 + i]! * over;
      up = Math.max(0, up - over);
    }
    if (perch) {
      const [px, py, pz] = perch;
      const z = Math.max(pz, load?.high(px, py) ?? 0);
      const there = chain(is.frames(0, 1, identity()), translation(px, py, z));
      const on = at[14]! > there[14]! - 3 ? 1 : 0;
      worn.over = Math.max(0, Math.min(1, worn.over + (on ? dt : -dt) / HOPS));
      const w = worn.over * worn.over * (3 - 2 * worn.over);
      if (w < 0.5) at.set(there.subarray(0, 12));
      for (let i = 12; i < 15; i++) at[i] = there[i]! + (at[i]! - there[i]!) * w;
      up *= w;
    }
    this.floats(worn, at, dt);
    for (let i = 0; i < 3; i++) at[12 + i]! += at[8 + i]! * up;
    if (worn.comes && worn.z === worn.head) {
      worn.comes = false;
      this.lands(v, is);
    }
    worn.turn = (worn.turn + dt * (WHIRLS.idle + is.speed * WHIRLS.by)) % (Math.PI * 2);
    this.puts(hat, at, worn.turn, worn.over);
  }

  /** How high over the ground one of them goes up to, hat and all; without one it is nothing. */
  top(v: Vehicle, hat: Hat | Sign | null): number {
    const worn = this.on.get(v);
    if (!hat || worn?.hat !== hat) return 0;
    const high = thing(`hat-${hat}`).mesh.size[2] - SITS[hat][2];
    return worn.head - v.z + high * BIG;
  }

  /** The hat of somebody who is out of their seat, `m` being where the picture has the dog. */
  floating(hat: Hat | Sign, m: Mat4, turn: number): void {
    this.puts(hat, chain(m, translation(...HEAD)), turn);
  }

  /** It is on the head, or in the air over it, when that goes down faster than hats do. */
  private floats(worn: Worn, at: Mat4, dt: number): void {
    const head = (worn.head = at[14]!);
    worn.vz -= this.falls() * LOOSE.falls * dt;
    worn.z = Math.min(worn.z + worn.vz * dt, Math.max(head + LOOSE.most, worn.z));
    if (worn.z <= head) {
      worn.z = head;
      worn.vz = Math.max(0, worn.vz);
    }
    at[14] = worn.z;
  }

  /** `on`: how far it is on a head, 0 to 1, and not on top of something. */
  private puts(hat: Hat | Sign, at: Mat4, turn: number, on = 1): void {
    const { r } = this;
    const [x, y, high] = SITS[hat];
    const rim = RIMS[hat] ?? high;
    const z = rim + (high - rim) * on;
    const m = chain(at, rotation(0, JAUNTY[hat] ?? 0), scaling(BIG));
    r.draw(this.look(`hat-${hat}`), chain(m, translation(-x, -y, -z)));
    if (hat !== 'propeller') return;
    const [a, b, c] = SPINS.mid;
    const over = chain(m, translation(0, 0, SPINS.up), rotation(2, turn), translation(-a, -b, -c));
    r.draw(this.look('hat-blades'), over);
  }
}
