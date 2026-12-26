import { hung, identity, moved, type Mat4, type Vec3 } from '../engine/math';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { DOG_AT } from '../models/dog';
import {
  biteOf,
  crownOf,
  EARS,
  JAW,
  LIDS,
  NECK,
  pieceOf,
  PIECES,
  pointed,
  PUP,
  pupOf,
  SEAT,
  TAIL,
  WHOLE,
  type Piece,
} from '../models/pups';
import { turn } from '../world/course';
import type { Game } from './game';
import { GARAGE, MAKES, type Kin, type Make } from './garage';
import { farOf, lookOf, type Far } from './looks';
import { partOf, type RigPart } from './rig';
import type { Vehicle } from './vehicle';

/** Where one sits in what it drives, and where its tail comes out of that. */
interface Berth {
  /** So far up from the seat it has by the rules, as long as no pile has it up there anyway; it sits in the middle,
   * and not to one side. */
  readonly up?: number;
  /** A place about its vehicle, in the middle of that as well. */
  readonly tail: readonly [behind: number, up: number];
  /** How big it is beside the others. */
  readonly size?: number;
}
const BERTHS: Readonly<Record<Make, Berth>> = {
  bruiser: { tail: [28, 15] },
  wasp: { tail: [28, 15] },
  // up over its cage
  skitter: { up: 10, tail: [16, 28] },
  mule: { tail: [32, 13], size: 1.08 },
  streak: { tail: [34, 11] },
  hauler: { tail: [33, 11] },
  tank: { tail: [34, 17] },
  mech: { tail: [14, 74] },
  bigpaw: { tail: [30, 35], size: 0.94 },
  // up over its fan
  puffer: { up: 8, tail: [32, 12] },
};
/** So deep one sits in its seat, or in a pile. */
const DEEP = 2;
/** From further off than this nobody sees more of one than what it is as a whole. */
const FAR = 700;
/** How far round a head turns, and with the golden bone in its mouth, for that is to be seen from behind; how far
 * up and down, and how soon it is there. */
const NECKS = { round: 2.1, holds: 0.6, up: 0.5, stiff: 130, damp: 18 } as const;
/** What they look at: somebody they have to do with, for so many seconds; what comes at them (`Ears.heed`), by far
 * sooner, and with a head that is the bigger the nearer that is; and whoever is no further off than `near`. */
const LOOKS = { glares: 1.2, heeds: 420, grows: 0.33, near: 320 } as const;
/** While nothing goes on they look at whoever looks at them, but for a part of every so many seconds, with their
 * head to one side. */
const IDLES = { every: 5.2, about: 0.22, tilts: 0.3 } as const;
/** How ears fly: all they do as one goes so `fast`. Those that hang are so far out by themselves, by so much more
 * in the wind and up over the head as one falls, and flap by so much; those that stand lean out, and back in the
 * wind, and further out with a hat between them. */
const EARED = {
  ...{ fast: 380, hang: 0.42, wind: 0.95, falls: 1.1, flaps: 0.2, most: 2.3 },
  ...{ stand: 0.12, back: 0.75, hat: 0.5, stiff: 130, damp: 9 },
} as const;
/** How far a mouth is open: to pant, with something in it, and to bark; how long that takes, and how much bigger a
 * head is by it. */
const MOUTH = { pants: 0.32, holds: 0.5, barks: 0.75, takes: 0.34, grows: 0.24 } as const;
/** Eyes are shut for so long, once in about so many seconds. */
const BLINKS = { takes: 0.12, every: 3.4 } as const;
/** How it gives in its seat, as it is thrown up and comes down. */
const GIVES = { stiff: 210, damp: 13, push: 0.16, most: 5, flat: 0.03 } as const;
/** A tail is so much bigger yet. It wags so far to either side and so fast by itself, and by so much more for all
 * the joy there is. It leans back in the wind, as little as that is, for whoever comes from behind sees it from
 * above; over to the outside of a bend; and is tucked in while something comes. */
const WAGS = {
  ...{ big: 1.15, wide: 0.45, joy: 0.45, pace: 7, haste: 13 },
  ...{ leans: -0.1, wind: 0.3, tucked: 1.7, bends: 0.3, stiff: 90, damp: 11 },
} as const;
/** What makes one glad: so many blocks at one go all there is of it, the golden bone in its mouth; and it lasts for
 * so many seconds. */
const JOYS = { blocks: 60, bone: 0.8, idle: 0.25, lasts: 1.6 } as const;
/** So long after its last picture one is seen for the first time again: nothing goes on from there, and all of it is
 * as it is after so many beats. */
const AGAIN = 0.25;
const CALMS = 45;
const BEAT = 1 / 60;

/** Something that gives, and swings on for a while: where it is, and how fast that goes on. */
class Swing {
  at = 0;
  goes = 0;

  to(goal: number, stiff: number, damp: number, dt: number, most = Infinity): void {
    this.goes += ((goal - this.at) * stiff - this.goes * damp) * dt;
    this.at = clamp(this.at + this.goes * dt, most);
  }
}

/** How one of them is just now. */
class Mood {
  /** When it was drawn last. */
  last = -9;
  readonly yaw = new Swing();
  up = 0;
  roll = 0;
  /** How far out each of its ears is, the left one first. */
  readonly ears = [new Swing(), new Swing()] as const;
  /** How strong the wind is that it is in, 0 to 1. */
  wind = 0;
  /** How far it is out of its seat, and how fast the vehicle went up. */
  readonly sits = new Swing();
  climbs = 0;
  /** How much bigger its head is than it is by itself. */
  grown = 1;
  /** Its tail: how far that is over to one side and back, and how far on with its wagging. */
  readonly side = new Swing();
  readonly back = new Swing();
  wags = 0;
  /** How glad it is, 0 to 1, and how many blocks it had as that was asked for last. */
  joy = 0;
  had = 0;
  /** Whom it looks at because of what they did to one another, and until when. */
  at: Vehicle | null = null;
  until = -9;
  barked = -9;
  /** Where its mouth was, as it was drawn last, and how high over the foot of its vehicle its head goes. */
  readonly mouth = identity();
  top = 0;

  /** `own`: a number of its own, so that no two do the same at once. */
  constructor(readonly own: number) {}
}

/** What the chip has of one of them: each piece; and all of it in one, near by and from afar. */
type Litter = Readonly<Record<Piece, Handle>>;
interface Whole {
  readonly near: Handle;
  readonly far: Far;
}

const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

/** How big one is, a block of it beside a block of what it drives. */
const sizeOf = (name: Kin): number => PUP * (BERTHS[name as Make]?.size ?? 1);
/** Where the seat is that it has by the rules, about its vehicle as that stands there still and level. */
const seatOf = ({ inside }: RigPart): Vec3 => [
  DOG_AT[0] - inside[12]!,
  DOG_AT[1] - inside[13]!,
  DOG_AT[2] - inside[14]!,
];

/**
 * The dogs one sees in an arena. One looks at them all the time, as they are right in the middle of the picture:
 * so they are big and alive. Ears fly, a tongue hangs out, tails wag, the more the more there is to be glad about,
 * and all of them look at what counts, which is above all the golden bone: whoever goes after the nose of their own
 * dog gets there. It is looks alone: by the rules the one that is there sits where it always did (the part `dog`),
 * and no rule asks for any of these.
 */
export class Pups {
  /** `?dogs=none`: small ones that sit there, as it was. */
  big = true;
  private readonly crown: Mat4 = identity();
  private readonly moods = new WeakMap<Vehicle, Mood>();
  private readonly litters = new Map<string, Litter>();
  /** All of one in one piece, for each side there is. */
  private readonly wholes = new Map<string, readonly Whole[]>();
  private readonly glides = new Mood(1);
  private readonly bolts = identity();
  private readonly seat = identity();
  private readonly body = identity();
  private readonly head = identity();
  private readonly it = identity();
  private readonly to = [0, 0, 0];

  /** `game`: null as long as there is none, on the first screen. */
  constructor(
    private readonly r: Renderer,
    private readonly time: () => number,
    private readonly game: Game | null = null,
  ) {}

  /** Whether they are there. */
  get on(): boolean {
    return this.big && this.game?.bout !== null;
  }

  /** Have the chip get what all of these look like before a round, and not in the middle of it. */
  readies(all: readonly Pick<Vehicle, 'name'>[]): void {
    if (!this.on) return;
    for (const { name } of all) {
      this.litter(name);
      this.whole(name);
    }
  }

  /** Two had to do with one another: they look at each other for a moment, and whoever did it barks. */
  glares(by: Vehicle | null | undefined, o: Vehicle): void {
    if (!by || by === o) return;
    this.stares(by, o);
    this.stares(o, by);
    this.barks(by);
  }

  private stares(v: Vehicle, at: Vehicle): void {
    const m = this.moods.get(v);
    if (!m) return;
    m.at = at;
    m.until = this.time() + LOOKS.glares;
  }

  /** One is heard: it is to be seen, too. */
  barks(v: Vehicle): void {
    const m = this.moods.get(v);
    if (m) m.barked = this.time();
  }

  /** Where the middle of the mouth of one is, if it is in the picture. */
  mouth(v: Vehicle): Mat4 | null {
    const m = this.on ? this.moods.get(v) : undefined;
    return m && Math.abs(this.time() - m.last) < AGAIN ? m.mouth : null;
  }

  /** How high over the foot of its vehicle one goes, and how high it does as it just sits there. */
  top(v: Vehicle): number {
    return this.on ? (this.moods.get(v)?.top ?? 0) : 0;
  }
  tall(v: Vehicle): number {
    const part = v.rig.part('dog');
    if (!this.on || !(v.name in BERTHS)) return 0;
    const { up = -DEEP } = BERTHS[v.name as Make];
    const high = NECK.body[2] - NECK.head[2] + crownOf(GARAGE[v.name].dog)[2];
    return seatOf(part)[2] + up + high * sizeOf(v.name);
  }

  // ---- what they look like

  private litter(name: Kin): Litter {
    const { dog } = GARAGE[name];
    let l = this.litters.get(dog);
    if (!l) this.litters.set(dog, (l = this.brings(dog)));
    return l;
  }

  private brings(dog: string): Litter {
    const { picture, sun } = PASS;
    const small: readonly Piece[] = ['jaw', 'lids'];
    const all = PIECES.map((p, i) => {
      const passes = picture | (small.includes(p) ? 0 : sun);
      return [p, lookOf(this.r, pieceOf(dog, p), passes, partOf(pupOf(dog), i))] as const;
    });
    return Object.fromEntries(all) as Litter;
  }

  private whole(name: Kin): readonly Whole[] {
    const { r } = this;
    const { dog } = GARAGE[name];
    let l = this.wholes.get(dog);
    if (!l) {
      l = ([0, 1, 2] as const).map((i) => {
        const it = pieceOf(dog, `whole${i}`);
        return { near: lookOf(r, it, PASS.picture), far: farOf(r, it) };
      });
      this.wholes.set(dog, l);
    }
    return l;
  }

  // ---- what they do

  private mood(v: Vehicle): Mood {
    let m = this.moods.get(v);
    if (!m) this.moods.set(v, (m = new Mood(MAKES.indexOf(v.name as Make) + 1)));
    return m;
  }

  /** Whether nobody drives, or not yet. */
  private get idle(): boolean {
    const { game } = this;
    return !game || game.waiting || game.stacks !== null || game.podium !== null;
  }

  private aims(x: number, y: number, z: number): true {
    const { to } = this;
    to[0] = x;
    to[1] = y;
    to[2] = z;
    return true;
  }

  /** What one looks at, put into `to`; false if there is nothing but the way it goes. */
  private sees(v: Vehicle, m: Mood): boolean {
    const { game, r } = this;
    const time = this.time();
    if (m.at && time < m.until && m.at.alive) return this.aims(m.at.x, m.at.y, m.at.z + 20);
    if (this.idle || !game) {
      const [x, y, z] = r.from;
      return (time / IDLES.every + m.own * 0.37) % 1 > IDLES.about && this.aims(x!, y!, z!);
    }
    const bout = game.bout!;
    const { bone } = bout;
    if (bone?.holder === v) {
      const home = bout.arena.homes[v.team];
      return home !== undefined && this.aims(home.x, home.y, 60);
    }
    if (bone?.out) {
      const o = bone.holder;
      return o ? this.aims(o.x, o.y, o.z + 40) : this.aims(bone.x, bone.y, bone.z + 20);
    }
    let least: number = LOOKS.near;
    let near: Vehicle | null = null;
    for (const o of game.vehicles) {
      if (o === v || !o.alive || !bout.foes(v, o)) continue;
      const far = Math.hypot(o.x - v.x, o.y - v.y);
      if (far > least) continue;
      least = far;
      near = o;
    }
    return near !== null && this.aims(near.x, near.y, near.z + 20);
  }

  /** So many seconds on. */
  private lives(v: Vehicle, is: Vehicle, m: Mood, dt: number): void {
    const { game, seat, to, idle } = this;
    const time = this.time();
    const heed = game && v === game.me ? game.ears.heed : null;
    const a = Math.atan2(seat[1]!, seat[0]!);
    let yaw = clamp(is.spin * 0.34, 0.8);
    let up = 0;
    if (heed ? this.aims(heed.x, heed.y, seat[14]! + 26 * heed.near) : this.sees(v, m)) {
      const dx = to[0]! - seat[12]!;
      const dy = to[1]! - seat[13]!;
      let off = turn(a, Math.atan2(dy, dx));
      // right behind it: it goes on looking over the shoulder it did, and not from one to the other
      if (Math.abs(off) > 2.7 && off * m.yaw.at < 0) off = -off;
      yaw = clamp(off, game?.bout?.bone?.holder === v ? NECKS.holds : NECKS.round);
      up = clamp(Math.atan2(to[2]! - seat[14]! - 22, Math.hypot(dx, dy) + 1), NECKS.up);
    }
    // it does not know what to make of whoever looks at it
    const roll = idle
      ? clamp(Math.sin(time * 1.1 + m.own * 2.3) * 3, 1) * IDLES.tilts
      : clamp(-is.spin * 0.1, 0.3);
    m.yaw.to(yaw, heed ? LOOKS.heeds : NECKS.stiff, NECKS.damp, dt);
    const k = 1 - Math.exp(-dt * 9);
    m.up += (up - m.up) * k;
    m.roll += (roll - m.roll) * k;
    m.grown += (1 + (heed ? heed.near * LOOKS.grows : 0) - m.grown) * k;
    // it is pressed down as the vehicle goes up, and flies up as that comes down
    const climbs = clamp(is.vz, 400);
    const push = clamp(climbs - m.climbs, 260);
    m.climbs = climbs;
    m.sits.goes -= push * GIVES.push;
    m.sits.to(0, GIVES.stiff, GIVES.damp, dt, GIVES.most);
    const fast = Math.min(1, Math.hypot(is.vx, is.vy) / EARED.fast);
    m.wind += (fast - m.wind) * (1 - Math.exp(-dt * 7));
    const falls = Math.max(0, clamp(-is.vz / 260, 1));
    for (const [i, e] of m.ears.entries()) {
      const flaps = Math.sin(time * 23 + m.own * 2 + i * 2) + Math.sin(time * 37 + i);
      const out = m.wind * (EARED.wind + EARED.flaps * flaps) + falls * EARED.falls;
      e.goes -= push * dt * 1.5;
      e.to(out, EARED.stiff, EARED.damp, dt, EARED.most);
    }
    this.wags(v, is, m, dt, heed !== null && heed.near > 0);
  }

  private wags(v: Vehicle, is: Vehicle, m: Mood, dt: number, comes: boolean): void {
    const n = v.load?.n ?? 0;
    m.joy = Math.min(1, m.joy + Math.max(0, n - m.had) / JOYS.blocks) * Math.exp(-dt / JOYS.lasts);
    m.had = n;
    const holds = this.game?.bout?.bone?.holder === v;
    const tucks = comes || v.reels > 0;
    const joy = tucks ? 0 : Math.max(m.joy, holds ? JOYS.bone : this.idle ? JOYS.idle : 0);
    m.wags += (WAGS.pace + WAGS.haste * joy) * dt;
    const wide = tucks ? 0 : WAGS.wide + WAGS.joy * joy;
    const bends = clamp(-is.spin * WAGS.bends, 0.7);
    m.side.to(bends + Math.sin(m.wags) * wide, 400, 26, dt);
    const back = WAGS.leans + WAGS.wind * m.wind;
    m.back.to(tucks ? WAGS.tucked : back, WAGS.stiff, WAGS.damp, dt);
  }

  // ---- the picture

  /** The dog of `v`, which the picture has as `is`; `hat`: it has something on its head. Gives back where that goes,
   * the top of its head, until the next one is drawn; null if there is none to be seen here. */
  draw(v: Vehicle, is: Vehicle, hat = false): Mat4 | null {
    const part = is.rig.part('dog');
    if (!this.on || part.gone) return null;
    const { game, seat, it } = this;
    const time = this.time();
    const m = this.mood(v);
    const {
      tail: [behind, high],
      up = -DEEP,
    } = BERTHS[v.name as Make];
    // it is over the seat that is there by the rules, by how much a pile has that lifted
    const bolts = is.bolts(this.bolts);
    const at = seatOf(part);
    moved(bolts, ...at, seat);
    moved(part.m, ...DOG_AT, it);
    let lifts = 0;
    for (let r = 0; r < 3; r++) lifts += (it[12 + r]! - seat[12 + r]!) * bolts[8 + r]!;
    // (that of a mech sits in it, and what the mech is laden with may be higher)
    if (v.load && is.spec.kind === 'mech') lifts = Math.max(0, v.load.high(0, 0) - at[2]);
    moved(seat, 0, -at[1], Math.max(up, lifts - DEEP), seat);
    const again = time - m.last > AGAIN || time < m.last;
    if (again) for (let i = 0; i < CALMS; i++) this.lives(v, is, m, BEAT);
    else for (let dt = time - m.last; dt > 0; dt -= BEAT) this.lives(v, is, m, Math.min(dt, BEAT));
    m.last = time;
    // whoever drives has their own colours on the first screen
    const side = !game || (game.waiting && v.driven) ? -1 : (game.sides.livery(v.team) ?? -1);
    const holds = game?.bout?.bone?.holder === v;
    const barks = (game && v === game.me && game.ears.heed?.barks) || 0;
    const far = this.puts(v.name, m, side, holds, barks, hat);
    m.top = this.crown[14]! - is.z;
    if (far) return this.crown;
    const size = sizeOf(v.name) * WAGS.big;
    hung(bolts, -behind, 0, high, m.side.at, -m.back.at, 0, it);
    for (let i = 0; i < 12; i++) it[i]! *= size;
    this.r.draw(this.litter(v.name).tail, moved(it, -TAIL[0], -TAIL[1], -TAIL[2], it));
    return this.crown;
  }

  /** One that is out of its seat and hangs from a parachute, `at` being where the picture has it; as long as they are
   * of a side, in the colour of `team`. Gives back where its hat goes. */
  floats(name: Kin, at: Mat4, team: number): Mat4 {
    const m = this.glides;
    const time = this.time();
    moved(at, DOG_AT[0], DOG_AT[1], DOG_AT[2], this.seat);
    m.ears[0].at = 1.2 + Math.sin(time * 9) * 0.25;
    m.ears[1].at = 1.2 + Math.sin(time * 9 + 1) * 0.25;
    m.yaw.at = Math.sin(time * 1.7) * 0.6;
    this.puts(name, m, this.game?.sides.livery(team) ?? -1, false, 0, false);
    return this.crown;
  }

  /** All of it but the tail goes to where `seat` is; true if it is that far off that it is all in one piece. */
  private puts(
    name: Kin,
    m: Mood,
    side: number,
    holds: boolean,
    loud: number,
    hat: boolean,
  ): boolean {
    const { r, seat, body, head, it, crown } = this;
    const time = this.time();
    const { dog } = GARAGE[name];
    const l = this.litter(name);
    const size = sizeOf(name);
    // all of it goes by this: it is flatter as it is pressed down, and longer as it is thrown up
    const tall = 1 + m.sits.at * GIVES.flat;
    moved(seat, 0, 0, 0, body);
    for (let i = 0; i < 12; i++) body[i]! *= size * (i < 8 ? 1.5 - tall / 2 : tall);
    // the head on its neck
    const ago = (time - m.barked) / MOUTH.takes;
    const barks = Math.max(loud, ago >= 0 && ago < 1 ? Math.sin(ago * Math.PI) : 0);
    const [nx, ny, nz] = NECK.body;
    const nods = -m.up - barks * 0.3;
    hung(body, nx - SEAT[0], ny - SEAT[1], nz - SEAT[2], m.roll, nods, m.yaw.at, head);
    const grown = m.grown + barks * MOUTH.grows;
    if (grown !== 1) for (let i = 0; i < 12; i++) head[i]! *= grown;
    moved(head, -NECK.head[0], -NECK.head[1], -NECK.head[2], head);
    // what it wears, or has in its mouth, is no bigger for any of that
    moved(head, ...crownOf(dog), crown);
    moved(head, ...biteOf(dog), m.mouth);
    for (let i = 0; i < 12; i++) {
      crown[i]! /= size * grown;
      m.mouth[i]! /= size * grown;
    }
    const [ex, ey] = r.from;
    if (Math.hypot(seat[12]! - ex!, seat[13]! - ey!) > FAR) {
      // all of it is turned to where it looks
      hung(body, 0, 0, 0, 0, 0, m.yaw.at, it);
      moved(it, -WHOLE[0], -WHOLE[1], -WHOLE[2], it);
      const { near, far } = this.whole(name)[side + 1]!;
      if (r.about(near, it)) r.put(near, it);
      else {
        // with blocks as big as they may be there
        const least = r.size(seat[12]!, seat[13]!) / size;
        let k = 0;
        while (k < far.length - 1 && far[k]!.n < least) k++;
        const { n, h } = far[k]!;
        for (let i = 0; i < 12; i++) it[i]! *= n;
        r.far(h, it);
      }
      return true;
    }
    const wears = side < 0 ? l.body : side ? l.body1 : l.body0;
    r.draw(wears, moved(body, -SEAT[0], -SEAT[1], -SEAT[2], it));
    r.draw(l.head, head);
    this.ears(l.ear, m, pointed(dog), hat, barks);
    const pants = MOUTH.pants * (0.7 + 0.3 * Math.sin(time * 13 + m.own));
    const open = holds ? MOUTH.holds : Math.max(pants, barks * MOUTH.barks);
    hung(head, ...JAW.at, 0, open, 0, it);
    r.draw(l.jaw, moved(it, -JAW.in[0], -JAW.in[1], -JAW.in[2], it));
    if ((time + m.own * 1.7) % (BLINKS.every + m.own * 0.23) < BLINKS.takes)
      r.draw(l.lids, moved(head, ...LIDS, it));
    return false;
  }

  private ears(h: Handle, m: Mood, up: boolean, hat: boolean, barks: number): void {
    const { head, it, r } = this;
    const { at, in: grown, round } = up ? EARS.stands : EARS.hangs;
    for (const [i, { at: out }] of m.ears.entries()) {
      const left = i ? -1 : 1;
      const y = NECK.head[1] + at[1] * left;
      if (up) {
        const aside = EARED.stand + (hat ? EARED.hat * (1 + barks) : 0);
        hung(head, at[0], y, at[2], -left * aside, -out * EARED.back - barks * 0.3, 0, it);
      } else
        hung(head, at[0], y, at[2], EARED.hang + out, 0, left > 0 ? round : Math.PI - round, it);
      r.draw(h, moved(it, -grown[0], -grown[1], -grown[2], it));
    }
  }
}
