import { scaling, type Mat4 } from '../engine/math';
import type { Mesh } from '../engine/mesher';
import { PASS, type Finer, type Renderer } from '../engine/renderer';
import { sent } from '../engine/spent';
import { SIGNS, type Sign } from '../models/signs';
import { THINGS } from '../models/things';
import { gearOf } from '../tricks/gear';
import type { Pool } from '../work/pool';
import { MAKES, type Make } from './garage';
import { hatOf } from './hats';
import { HATS, ofSort, type Hat, type Paint } from './prizes';
import { partOf } from './rig';
import { called } from './stocks';
import type { Vehicle } from './vehicle';

/** How many cells there are to a block along each side of what stands before one's eyes. With the light bent
 * over them three look as two do, and take three times as long to make. */
export const GRAIN = 2;
/** How pressing it is (`Pool.do`): what somebody will only look at some day comes after all that is missing in
 * the picture, and what they look at next before nearly all of that. */
const RANK = { some: 0.5, next: -3.5e6 } as const;
/** So many ms at the most does one wait for it who has waited for something already. */
const LATE = 400;
/** For so many faces of them there is room on the chip, those that were looked at last: all ten makes with
 * their gear, and as much again in other paint. */
const ROOM = 2e6;

/** One that stands there, and all it has on: what each of that is called (`Handle.of`, but for the part). */
export type Look = readonly string[];

/** What one of them that stands there is made of; `coat`: what it is painted in. */
export const lookOf = (make: Make, hat: Hat | Sign | null, coat: string = make): Look => [
  coat,
  ...gearOf(make),
  ...hatOf(hat),
];

/** The same for one that is there already; `bare`: its gear is not seen. */
export const lookOn = ({ name, stock }: Vehicle, hat: Hat | Sign | null, bare = false): Look =>
  bare ? [stock.of, ...hatOf(hat)] : lookOf(name as Make, hat, stock.of);

/** What all the others are made of that somebody may look at who has `make` before them, in the paint they
 * wear, those first that one gets to first. */
export const besides = (make: Make, paint: Paint | null = null): Look => {
  const { length } = MAKES;
  const at = MAKES.indexOf(make);
  return Array.from({ length: length - 1 }, (_, i) => {
    const far = (i >> 1) + 1;
    const m = MAKES[(at + (i % 2 ? length - far : far)) % length]!;
    return lookOf(m, null, called(m, paint, null));
  }).flat();
};

/** All that anybody ever has on their head, and what somebody may try on for a coat of paint on `make`. */
export const HATTED: Look = [...HATS, ...SIGNS].flatMap(hatOf);
export const coatsFor = (make: Make): Look =>
  ofSort('paint').map((p) => called(make, p as Paint, null));

/** All the parts of a vehicle, or a thing, in finer blocks, from when somebody asks for them. */
interface Lot {
  readonly name: string;
  rank: number;
  /** Once it is made: its parts until they are on the chip, none for one that looks like one before it. */
  parts: readonly (Mesh | null)[] | null;
  /** And from then on, by what each of them is a picture of. */
  lies: ReadonlyMap<string, Finer> | null;
  /** Who is told that it is made. */
  readonly waits: (() => void)[];
  /** In the how manieth picture it was seen last. */
  last: number;
}

const NONE: ReadonlyMap<string, Finer> = new Map();
const SMALL: Mat4 = scaling(1 / GRAIN);

/**
 * What one looks at from right before it, before a round and after it, is there in blocks half as big as
 * well: a block of a vehicle is as broad there as eleven points of a phone, and all that is round is
 * steps. The same shapes say what it looks like, asked about places in between (`finely` in engine/volume.ts),
 * and the light bends over it (engine/polish.ts). It is only there to be looked at: what a vehicle has to
 * lose are its own blocks, and those are what one sees of it in a round.
 *
 * Nobody sees that one of them turns into another one. Whoever stands there is seen in these from the first
 * picture on, with all they have on, or from when they sit down (`sits`), or else as they are for as long as they stand there. So it is asked for
 * before anything else, and by the time somebody looks at another vehicle that is there as well.
 */
export class Fines {
  /** `?fine=none`: nothing is there in any other blocks than its own. */
  on = false;
  private readonly lots = new Map<string, Lot>();
  /** What nobody looks at yet and somebody may some day: made one after another. */
  private some: string[] = [];
  /** Those that stand there, by what they and all they have on are called: what each is seen in, if it is in
   * finer blocks. */
  private readonly held = new Map<string, Lot | null>();
  private seen = new Map<string, Finer>();
  /** The how manieth picture this is. */
  private nth = 0;

  constructor(private readonly pool: Pool) {}

  /** Somebody will look at these next. */
  readies(names: Look): void {
    if (this.on) for (const name of names) this.lot(name, RANK.next);
  }

  /** And at these maybe, the first of them first: they are made while there is nothing else to do. */
  may(names: Look): void {
    if (this.on && this.pool.many) this.some = [...new Set(names)];
  }

  /** Whether any of that is not made yet: what nobody will look at before the next round comes after it. */
  get wants(): boolean {
    if (this.some.length) return true;
    for (const l of this.lots.values()) if (!l.parts && !l.lies) return true;
    return false;
  }

  /** The same for whoever waits for it: until all of it is made, or it is too late for that. */
  async soon(names: Look, most = LATE): Promise<void> {
    this.readies(names);
    const lots = names.map((name) => this.lots.get(name));
    const made = lots.map((l) =>
      !l || l.parts || l.lies ? null : new Promise<void>((is) => l.waits.push(is)),
    );
    if (made.every((p) => p === null)) return;
    await Promise.race([Promise.all(made), new Promise((late) => setTimeout(late, most))]);
  }

  /** Whether all of that is made. */
  has(names: Look): boolean {
    return names.every((name) => {
      const l = this.lots.get(name);
      return Boolean(l && (l.parts ?? l.lies));
    });
  }

  /** In this picture these stand before one's eyes: what of all they are made of is drawn in finer blocks. That is
   * so of what has just come if it is there by now. */
  stands(r: Renderer, looks: readonly Look[]): ReadonlyMap<string, Finer> {
    if (!this.on) return NONE;
    const { held } = this;
    this.nth++;
    let other = false;
    for (const name of held.keys())
      if (!looks.some((l) => l.includes(name))) other = held.delete(name);
    for (const look of looks) {
      const news = look.filter((name) => !held.has(name));
      if (!news.length) continue;
      other = true;
      this.readies(news);
      for (const name of news) held.set(name, this.has([name]) ? this.lots.get(name)! : null);
    }
    for (const l of held.values()) {
      if (!l) continue;
      l.last = this.nth;
      this.lays(r, l);
    }
    if (other) {
      this.seen = new Map([...held.values()].flatMap((l) => (l ? [...l.lies!] : [])));
      this.thins(r);
    } else this.looksAhead(r);
    return this.seen;
  }

  /** Somebody has come down from above and is pressed together on its springs, with cubes all about it: that is the one
   * moment in which nobody sees a part of it turn into another one, so what was made while it came is seen now. */
  sits(): void {
    for (const [name, l] of this.held) if (!l && this.has([name])) this.held.delete(name);
  }

  /** One more a picture of those that nobody looks at yet goes to the chip, and one more is asked for if the
   * builders have nothing else to do. */
  private looksAhead(r: Renderer): void {
    const { lots, some, pool } = this;
    const made = [...lots.values()].find((l) => l.parts);
    if (made) {
      this.lays(r, made);
      this.thins(r);
    } else if (some.length && !pool.load) this.lot(some.shift()!, RANK.some);
  }

  /** A round begins, and needs the room: only what whoever plays here drives stays there, `mine`. */
  leaves(r: Renderer, mine: Look): void {
    this.held.clear();
    this.seen = new Map();
    this.some = [];
    for (const l of [...this.lots.values()])
      if (!l.lies || !mine.includes(l.name)) this.forgets(r, l);
  }

  /** One of them, that is asked for if it was not yet. */
  private lot(name: string, rank: number): void {
    const { lots } = this;
    const had = lots.get(name);
    if (had) {
      had.rank = Math.min(had.rank, rank);
      return;
    }
    const l: Lot = { name, rank, parts: null, lies: null, waits: [], last: 0 };
    lots.set(name, l);
    this.pool.do(
      { kind: 'fine', name, n: GRAIN },
      ({ fine }) => {
        // (nobody may want it any more by now)
        if (lots.get(name) !== l) return sent(...fine);
        l.parts = fine;
        for (const is of l.waits.splice(0)) is();
      },
      () => (lots.get(name) === l ? l.rank : Infinity),
    );
  }

  /** Put one on the chip. */
  private lays(r: Renderer, l: Lot): void {
    if (!l.parts) return;
    const lies = l.parts.flatMap((mesh, i) => {
      const of = l.name in THINGS ? l.name : partOf(l.name, i);
      return mesh ? [[of, { h: r.upload(mesh, PASS.fine), small: SMALL }] as const] : [];
    });
    l.lies = new Map(lies);
    sent(...l.parts);
    l.parts = null;
  }

  private forgets(r: Renderer, l: Lot): void {
    this.lots.delete(l.name);
    for (const { h } of l.lies?.values() ?? []) r.release(h);
    if (l.parts) sent(...l.parts);
    for (const is of l.waits.splice(0)) is();
  }

  /** What was looked at longest ago goes until there are no more than so many faces left; nothing that is looked
   * at now. */
  private thins(r: Renderer): void {
    const lie = [...this.lots.values()].filter((l) => l.lies);
    const faces = (l: Lot): number => [...l.lies!.values()].reduce((n, { h }) => n + h.faces, 0);
    let all = lie.reduce((n, l) => n + faces(l), 0);
    if (all <= ROOM) return;
    for (const l of lie.sort((a, b) => a.last - b.last)) {
      if (all <= ROOM) return;
      if (this.held.get(l.name) === l) continue;
      all -= faces(l);
      this.forgets(r, l);
    }
  }
}
