import {
  isPrize,
  NOTHING,
  PRIZES,
  prizeOf,
  SORTS,
  wearOf,
  wornAs,
  type Deeds,
  type Prize,
  type Sort,
  type Wear,
  type Where,
} from './prizes';

/** What was won so far, as it is kept on the phone. */
export interface Stash {
  /** All of it, the first first, and what of it nobody has looked at yet. */
  has: Prize[];
  fresh: Prize[];
  /** How far one is with what is still to be won. */
  far: Partial<Record<Prize, number>>;
  /** What one wears (`wornAs`), and for each sort whether one has chosen that oneself (1) or not. */
  wears: string;
  chose: string;
}

/** What is still to be won is told of after a round if no more than so many like that one would do it.
 * With more of it one reads of what is far off ("2 of 100"), and that has nobody go on. */
const SOON = 10;

const NEVER = SORTS.map(() => '0').join('');
export const stash = (): Stash => ({
  has: [],
  fresh: [],
  far: {},
  wears: wornAs(NOTHING),
  chose: NEVER,
});

/** What was kept of it, put right where it makes no sense. */
export function stashOf(what: unknown): Stash {
  const s = stash();
  if (typeof what !== 'object' || what === null) return s;
  const was = what as Partial<Record<keyof Stash, unknown>>;
  const list = (l: unknown): Prize[] => (Array.isArray(l) ? [...new Set(l.filter(isPrize))] : []);
  s.has = list(was.has);
  s.fresh = list(was.fresh).filter((p) => s.has.includes(p));
  // whoever has done all it takes has it: if they have not, that was counted for another deed, by which
  // it was won before
  for (const [p, n] of Object.entries(was.far ?? {}))
    if (isPrize(p) && typeof n === 'number' && n > 0 && n < prizeOf(p).much && !s.has.includes(p))
      s.far[p] = n;
  const wear = wearOf(was.wears);
  // nobody wears what they never won
  s.wears = wornAs(
    Object.fromEntries(
      SORTS.map((k) => [k, wear[k] && s.has.includes(wear[k]) ? wear[k] : null]),
    ) as unknown as Wear,
  );
  if (typeof was.chose === 'string' && /^[01]{4}$/.test(was.chose)) s.chose = was.chose;
  return s;
}

/**
 * All that whoever plays here has won and wears of it, and how far they are with the rest. It is told
 * again and again what they have done in the round that is on (`counts`), and tells what that got
 * them.
 */
export class Locker {
  /** Which round it was that was counted last, and how far one was with each thing before it: one that
   * is worked out anew by those who play together is not counted twice. */
  private no = -1;
  private before: Partial<Record<Prize, number>> = {};

  constructor(private readonly s: Stash) {}

  get wear(): Wear {
    return wearOf(this.s.wears);
  }

  has(p: Prize): boolean {
    return this.s.has.includes(p);
  }

  /** How many of them there are, or of one sort. */
  many(sort?: Sort): number {
    return this.s.has.filter((p) => !sort || prizeOf(p).sort === sort).length;
  }

  /** What was won and not looked at yet. */
  get fresh(): readonly Prize[] {
    return this.s.fresh;
  }

  /** How much of what it takes is done, never more than that. */
  far(p: Prize): number {
    const { much } = prizeOf(p);
    return this.has(p) ? much : Math.min(this.s.far[p] ?? 0, much);
  }

  /** What they will have won the soonest if they go on in this place as in the round that is over: of
   * all that takes more than one go, what they did most of then for how much is still missing. Null if
   * all of that is far off. */
  nearest(deeds: Deeds, where: Where): Prize | null {
    let best: Prize | null = null;
    let least: number = SOON;
    for (const p of PRIZES) {
      const { deed, much, by, where: at } = prizeOf(p);
      if (by !== 'all' || much < 2 || this.has(p) || (at !== where && at !== 'any')) continue;
      const rounds = (much - this.far(p)) / deeds.of(deed);
      if (rounds < least) [best, least] = [p, rounds];
    }
    return best;
  }

  /** The one here puts something on, or takes that off: they keep to that until they say so. */
  puts(sort: Sort, p: Prize | null): void {
    if (p && !this.has(p)) return;
    this.dress(sort, p);
    this.s.chose = SORTS.map((k, i) => (k === sort ? '1' : this.s.chose[i])).join('');
  }

  private dress(sort: Sort, p: Prize | null): void {
    this.s.wears = wornAs({ ...this.wear, [sort]: p });
  }

  /** It was looked at. */
  sees(p: Prize): void {
    this.s.fresh = this.s.fresh.filter((o) => o !== p);
  }

  /** What was done by now in the round that is on, or that is over, in this place: what of all there
   * is was won by that, just now. */
  counts(deeds: Deeds, where: Where): Prize[] {
    if (deeds.no !== this.no) {
      this.no = deeds.no;
      this.before = { ...this.s.far };
    }
    return this.gets((p) => {
      const { deed, by, where: at } = prizeOf(p);
      if (at !== where && at !== 'any') return 0;
      const n = deeds.of(deed);
      return by === 'all' && n ? (this.before[p] ?? 0) + n : n;
    });
  }

  /** The same of what is not done in a round but by a whole cup. */
  did(what: readonly string[]): Prize[] {
    return this.gets((p) => {
      const { deed, where } = prizeOf(p);
      return where === 'cup' && what.includes(deed) ? (this.s.far[p] ?? 0) + 1 : 0;
    });
  }

  private gets(comes: (p: Prize) => number): Prize[] {
    const { s } = this;
    const all: Prize[] = [];
    for (const p of PRIZES) {
      if (this.has(p)) continue;
      const n = comes(p);
      if (n > (s.far[p] ?? 0)) s.far[p] = n;
      if ((s.far[p] ?? 0) < prizeOf(p).much) continue;
      all.push(p);
      this.wins(p);
    }
    return all;
  }

  /** It is theirs from now on, and they have it on, unless they chose what to wear there. */
  private wins(p: Prize): void {
    const { s } = this;
    const { sort } = prizeOf(p);
    s.has.push(p);
    s.fresh.push(p);
    Reflect.deleteProperty(s.far, p);
    if (s.chose[SORTS.indexOf(sort)] !== '1') this.dress(sort, p);
  }
}
