import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** Whoever had at least so many cubes off somebody owes them for so many seconds, or for so many if
 * that one was blown up and has to come back first; and a smash on whoever owes one has so much more
 * off them. */
export const DEBTS = { least: 40, lasts: 9, wrecked: 14, more: 1.5 } as const;

/** For how many seconds after such a smash cubes still come over. */
const COMES = 3;

interface Debt {
  /** Who owes it, by their place in the list, and how much. */
  readonly by: number;
  readonly n: number;
  readonly till: number;
}

/** Who has whose cubes, for as long as those can best be had back. Part of the rules, and the same for
 * everyone. */
export class Debts {
  private readonly all: (Debt | undefined)[] = [];
  /** Off whom each has just had back what was theirs, and until when what comes from there is that:
   * to be looked at. */
  private readonly backs: ({ readonly by: number; readonly till: number } | undefined)[] = [];

  constructor(private readonly game: Game) {}

  /** `by` has had so many off `v`, who is still there or was blown up. */
  owes(v: Vehicle, by: Vehicle, n: number): void {
    const { game, all } = this;
    const [who, whose] = [game.who(by), game.who(v)];
    if (who < 0 || whose < 0 || n <= 0) return;
    const was = this.of(whose);
    // one and the same goes on taking: that is one debt; of two who took it is who took more
    const much = was?.by === who ? was.n + n : n;
    if (was && was.by !== who && was.n > much) return;
    all[whose] = {
      by: who,
      n: much,
      till: game.time + (v.alive ? DEBTS.lasts : DEBTS.wrecked),
    };
  }

  private of(whose: number): Debt | undefined {
    const d = this.all[whose];
    return d && this.game.time < d.till ? d : undefined;
  }

  /** Whoever owes that one a good many, if they are there. */
  robber(v: Vehicle, least: number = DEBTS.least): Vehicle | null {
    const d = this.of(this.game.who(v));
    if (!d || d.n < least) return null;
    const by = this.game.vehicles[d.by]!;
    return by.alive ? by : null;
  }

  /** `v` has smashed whoever that is: how much more comes off for what they owe, and it is settled. */
  settles(v: Vehicle, from: Vehicle): number {
    if (this.robber(v) !== from) return 1;
    const { game } = this;
    const who = game.who(v);
    this.all[who] = undefined;
    this.returns(v, from);
    return DEBTS.more;
  }

  /** What `v` has off `from` from now on was its own, or its side's. */
  returns(v: Vehicle, from: Vehicle): void {
    const { game } = this;
    this.backs[game.who(v)] = { by: game.who(from), till: game.time + COMES };
  }

  /** Whether what comes to one of them off another is what it had before. */
  paid(who: number, from: number): boolean {
    const b = this.backs[who];
    return b?.by === from && this.game.time < b.till;
  }

  *print(): Generator<number> {
    for (const d of this.all) yield d ? d.by + d.n + d.till : 0;
  }
}
