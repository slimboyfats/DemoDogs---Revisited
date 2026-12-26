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
/** Some of them sit where nobody sees them who comes from behind: under a cage, before a fan. What they
 * wear is on top of that, as long as the dog is not lifted higher than that by what it carries. (Of the one
 * before the fan only what tells something to others: a hat there is nobody's, as that is behind the dog and
 * not over it.) */
const PERCH: Partial<Record<Kin, Vec3>> = { skitter: [-11, 0, 30], puffer: [-25, 0, 45.5] };
const perchOf = (make: Kin, hat: Hat | Sign | null): Vec3 | undefined =>
  make === 'puffer' && hat && !(hat in TOPS) ? undefined : PERCH[make];
/** Seconds a hat takes from there on to the head of its dog. */
const HOPS = 0.3;
/** One that has just been put on comes down on the head from so high up; and then it sits there, whatever
 * its dog does. (It used to come after that more slowly, and hung in the air over its head.) */
const COMES = { from: 130, falls: 0.62 } as const;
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
/** The same for whatever is not big enough yet for the head of a big dog (pups.ts), as nearly all of them are. */
const FITS: Partial<Record<Hat | Sign, number>> = { cone: 2.1 };
/** How fast a propeller turns by itself, and how much faster for each block a second. */
const WHIRLS = { idle: 5, by: 0.085 } as const;

/** What a hat is doing on somebody, or that there is none. */
interface Worn {
  hat: Hat | Sign | null;
  /** How high it is, and how fast it goes up, as long as it `comes`; and how high the head is that it
   * belongs on. */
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

/** How big one is, on a big dog or not, and how far it goes up over the head it is on. */
const bigOf = (hat: Hat | Sign, big: boolean): number => (big && FITS[hat]) || BIG;
const over = (hat: Hat | Sign, big: boolean): number =>
  (thing(`hat-${hat}`).mesh.size[2] - SITS[hat][2]) * bigOf(hat, big);

/** What the builders have to make for a hat to be seen. */
export const hatOf = (hat: Hat | Sign | null): readonly string[] =>
  hat ? [`hat-${hat}`, ...(hat === 'propeller' ? ['hat-blades'] : [])] : [];

/** The hats of all of them, on their heads: who wears which is for others to say (finery.ts). */
export class Hats {
  private readonly on = new WeakMap<Vehicle, Worn>();
  private readonly looks = new Map<string, Handle>();
  private readonly talls = new Map<string, number>();
  private readonly bolt = identity();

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
      h = this.r.upload(thing(name).mesh, PASS.picture | PASS.sun, name);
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
   * hat is as big as ever, on top of it. `crown`: where that is, if the dog is one of the big ones (pups.ts). */
  draw(
    v: Vehicle,
    is: Vehicle,
    hat: Hat | Sign | null,
    dt: number,
    grows = 0,
    crown: Mat4 | null = null,
  ): void {
    const perch = crown ? undefined : perchOf(v.name, hat);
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
        z: is.z + is.spec.hull.high + COMES.from,
        vz: 0,
        comes: hat !== null,
      });
    const dog = is.rig.part('dog');
    if (!hat || dog.gone) return;
    const { load } = v;
    const at = crown ? identity() : chain(dog.m, translation(...HEAD));
    if (crown) at.set(crown);
    let up = crown ? 0 : grows * HEAD[2];
    // the dog of a mech stays where it is, whatever is piled up on it: only its hat does not, and that is on
    // top of the pile however the two of them lie
    if (load && is.spec.kind === 'mech' && !crown) {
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
      const there = chain(is.bolts(this.bolt), translation(px, py, z));
      const on = at[14]! > there[14]! - 3 ? 1 : 0;
      worn.over = Math.max(0, Math.min(1, worn.over + (on ? dt : -dt) / HOPS));
      const w = worn.over * worn.over * (3 - 2 * worn.over);
      if (w < 0.5) at.set(there.subarray(0, 12));
      for (let i = 12; i < 15; i++) at[i] = there[i]! + (at[i]! - there[i]!) * w;
      up *= w;
    } else worn.over = 1;
    worn.head = at[14]!;
    if (worn.comes) {
      worn.vz -= this.falls() * COMES.falls * dt;
      worn.z += worn.vz * dt;
      worn.comes = worn.z > worn.head;
      if (!worn.comes) this.lands(v, is);
    }
    if (worn.comes) at[14] = worn.z;
    for (let i = 0; i < 3; i++) at[12 + i]! += at[8 + i]! * up;
    worn.turn = (worn.turn + dt * (WHIRLS.idle + is.speed * WHIRLS.by)) % (Math.PI * 2);
    this.puts(hat, at, worn.turn, bigOf(hat, crown !== null), worn.over);
  }

  /** How high over the ground one of them goes up to, hat and all; without one it is nothing. `big`: it is a big dog
   * that has it on. */
  top(v: Vehicle, hat: Hat | Sign | null, big = false): number {
    const worn = this.on.get(v);
    return hat && worn?.hat === hat ? worn.head - v.z + over(hat, big) : 0;
  }

  /** The same of one that just stands there, as it does the first time one asks, whether it was seen with
   * that hat yet or not; `crown`: how high the top of its dog's head is, if that is one of the big ones. */
  tall(v: Vehicle, hat: Hat | Sign | null, crown = 0): number {
    if (crown) return crown + (hat ? over(hat, true) : 0);
    if (!hat) return 0;
    const key = `${v.name} ${hat}`;
    let tall = this.talls.get(key);
    if (tall === undefined) {
      const head = chain(v.settle().part('dog').m, translation(...HEAD))[14]! - v.z;
      const sits = Math.max(head, perchOf(v.name, hat)?.[2] ?? 0);
      this.talls.set(key, (tall = sits + over(hat, false)));
    }
    return tall;
  }

  /** The hat of somebody who is out of their seat, `m` being where the picture has the dog, or `crown` the top of its
   * head. */
  floating(hat: Hat | Sign, m: Mat4, turn: number, crown: Mat4 | null): void {
    const at = crown ?? chain(m, translation(...HEAD));
    this.puts(hat, at, turn, bigOf(hat, crown !== null));
  }

  /** `on`: how far it is on a head, 0 to 1, and not on top of something. */
  private puts(hat: Hat | Sign, at: Mat4, turn: number, big: number, on = 1): void {
    const { r } = this;
    const [x, y, high] = SITS[hat];
    const rim = RIMS[hat] ?? high;
    const z = rim + (high - rim) * on;
    const m = chain(at, rotation(0, JAUNTY[hat] ?? 0), scaling(big));
    r.draw(this.look(`hat-${hat}`), chain(m, translation(-x, -y, -z)));
    if (hat !== 'propeller') return;
    const [a, b, c] = SPINS.mid;
    const over = chain(m, translation(0, 0, SPINS.up), rotation(2, turn), translation(-a, -b, -c));
    r.draw(this.look('hat-blades'), over);
  }
}
