import {
  chain,
  identity,
  rotation,
  scaling,
  translation,
  type Mat4,
  type Vec3,
} from '../engine/math';
import { PASS, type Handle } from '../engine/renderer';
import { leaves, ring, tailOf } from '../fx/trails';
import { HEADS, RIMS, SPINS } from '../models/hats';
import { dice } from '../models/kit';
import { TOPS, type Sign } from '../models/signs';
import { isPainted, thing } from '../work/shelf';
import type { Game } from './game';
import type { Kin, Make } from './garage';
import { HATS, NOTHING, TRAILS, type Hat, type Paint, type Sort, type Wear } from './prizes';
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
/** How many of the others wear a hat, and how many of those leave something behind them. */
const DRESSED = { hat: 0.42, trail: 0.6 } as const;

/** What a trail is like is shown where its vehicle stands: for so many seconds it comes out behind it
 * as if that shot off, so many times a second and so fast. */
const SHOWS = { long: 1.1, every: 110, fast: 250 } as const;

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

/**
 * What everyone in an arena wears that they have won, and the picture of it. It is there to be looked
 * at and does nothing: no rule asks for it.
 */
export class Finery {
  /** What the one here wears, whatever it is they drive, and what those do who drive on other phones,
   * by what that is: the page says so. */
  mine: Wear = NOTHING;
  said: ReadonlyMap<string, Wear> = new Map();
  /** What some have on their heads in place of the hat they wear: it says how it stands between them
   * (`Grudges`; among friends `Tally`). */
  signs: ReadonlyMap<string, Hat | Sign> = new Map();
  /** What the others wear in this round. */
  private readonly dealt = new Map<Kin, Wear>();
  /** The coats of paint of this round: they are on before it begins, and stay on. */
  private readonly coats = new Map<Kin, Paint>();
  private readonly on = new WeakMap<Vehicle, Worn>();
  private readonly looks = new Map<string, Handle>();
  private last = 0;
  private dt = 0;
  /** How far one is with showing a trail, in seconds, and how often some of it came out. */
  private shown = Infinity;
  private puffs = 0;

  constructor(private readonly game: Game) {}

  /** Everyone is lined up anew: some of the others have dressed for it, the same ones on every
   * phone. A coat of paint that the builders have still to make is not waited for. */
  deals(makes: readonly Make[], first: number, races: number): void {
    this.dealt.clear();
    this.coats.clear();
    this.last = 0;
    // whoever leads in a cup has a crown over them: nobody else wears one
    const hats = HATS.filter((h) => h !== 'crown');
    const { mark, pool } = this.game;
    makes.forEach((m, i) => {
      if (i >= first) {
        const { paint } = (m === mark.make ? this.mine : this.said.get(m)) ?? NOTHING;
        if (paint && (!pool.many || isPainted(m, paint))) this.coats.set(m, paint);
        return;
      }
      if (dice(i, races, 3) >= DRESSED.hat) return;
      const trail = dice(i, races, 7) < DRESSED.trail;
      this.dealt.set(m, {
        ...NOTHING,
        hat: hats[(i * 5 + races) % hats.length]!,
        trail: trail ? TRAILS[(i * 3 + races) % TRAILS.length]! : null,
      });
    });
  }

  /** What one of them wears. */
  of({ name }: Pick<Vehicle, 'name'>): Wear {
    const { bout, mark } = this.game;
    if (!bout) return NOTHING;
    if (name === mark.make) return this.mine;
    return this.said.get(name) ?? this.dealt.get(name) ?? NOTHING;
  }

  /** What one of them has on its head: a sign, or a hat. */
  head(v: Pick<Vehicle, 'name'>): Hat | Sign | null {
    return (this.game.bout && this.signs.get(v.name)) ?? this.of(v).hat;
  }

  /** The paint one of a make is in, for this round. */
  coat(make: Kin): Paint | null {
    return this.coats.get(make) ?? null;
  }

  private look(name: string): Handle {
    let h = this.looks.get(name);
    if (!h) {
      h = this.game.r.upload(thing(name).mesh, PASS.picture | PASS.sun);
      this.looks.set(name, h);
    }
    return h;
  }

  /** A picture is begun: so much later than the last one. */
  begins(): void {
    const { time } = this.game;
    this.dt = Math.max(0, Math.min(0.1, time - this.last));
    this.last = time;
    if (this.shown < SHOWS.long) this.trails();
  }

  /** The one here looks at what they have on: the trail and the horn are shown, the rest one sees. */
  shows(sort: Sort): void {
    const { me, fx } = this.game;
    this.shown = Infinity;
    if (sort === 'horn') this.game.honk(me);
    if (sort !== 'trail' || !this.mine.trail) return;
    this.shown = this.puffs = 0;
    ring(fx, this.mine.trail, tailOf(me, 0));
    this.game.noise('boost', me.x, me.y, 0.7);
  }

  private trails(): void {
    const { me, fx } = this.game;
    const { trail } = this.mine;
    this.shown += this.dt;
    const [c, s] = [Math.cos(me.a), Math.sin(me.a)];
    for (; trail && this.puffs < this.shown * SHOWS.every; this.puffs++) {
      const tail = tailOf(me, this.puffs);
      const back = (this.puffs / SHOWS.every) * SHOWS.fast;
      leaves(fx, trail, { ...tail, x: tail.x - c * back, y: tail.y - s * back });
    }
  }

  /** The hat of one of them; `is`: it as the picture has it. */
  draw(v: Vehicle, is: Vehicle): void {
    const hat = this.head(v);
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
    const { dt } = this;
    const { load } = v;
    const at = chain(dog.m, translation(...HEAD));
    // the dog of a mech stays where it is, whatever is piled up on it: only its hat does not
    if (load && is.spec.kind === 'mech') at[14] = Math.max(at[14]!, is.z + load.high(0, 0));
    if (perch) {
      const [px, py, pz] = perch;
      const z = Math.max(pz, load?.high(px, py) ?? 0);
      const there = chain(is.frames(0, 1, identity()), translation(px, py, z));
      const on = at[14]! > there[14]! - 3 ? 1 : 0;
      worn.over = Math.max(0, Math.min(1, worn.over + (on ? dt : -dt) / HOPS));
      const w = worn.over * worn.over * (3 - 2 * worn.over);
      if (w < 0.5) at.set(there.subarray(0, 12));
      for (let i = 12; i < 15; i++) at[i] = there[i]! + (at[i]! - there[i]!) * w;
    }
    this.floats(worn, at);
    if (worn.comes && worn.z === worn.head) {
      worn.comes = false;
      this.game.noise('hat', is.x, is.y, v === this.game.me ? 1 : 0.6);
    }
    worn.turn = (worn.turn + dt * (WHIRLS.idle + is.speed * WHIRLS.by)) % (Math.PI * 2);
    this.puts(hat, at, worn.turn, worn.over);
  }

  /** How high over the ground one of them goes up to, hat and all; without one it is nothing. */
  top(v: Vehicle): number {
    const worn = this.on.get(v);
    const hat = this.head(v);
    if (!hat || worn?.hat !== hat) return 0;
    const high = thing(`hat-${hat}`).mesh.size[2] - SITS[hat][2];
    return worn.head - v.z + high * BIG;
  }

  /** The hat of somebody who is out of their seat, `m` being where the picture has the dog. */
  floating(hat: Hat | Sign, m: Mat4, turn: number): void {
    this.puts(hat, chain(m, translation(...HEAD)), turn);
  }

  /** It is on the head, or in the air over it, when that goes down faster than hats do. */
  private floats(worn: Worn, at: Mat4): void {
    const { dt, game } = this;
    const head = (worn.head = at[14]!);
    worn.vz -= game.world.air.fall * LOOSE.falls * dt;
    worn.z = Math.min(worn.z + worn.vz * dt, Math.max(head + LOOSE.most, worn.z));
    if (worn.z <= head) {
      worn.z = head;
      worn.vz = Math.max(0, worn.vz);
    }
    at[14] = worn.z;
  }

  /** `on`: how far it is on a head, 0 to 1, and not on top of something. */
  private puts(hat: Hat | Sign, at: Mat4, turn: number, on = 1): void {
    const { r } = this.game;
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
