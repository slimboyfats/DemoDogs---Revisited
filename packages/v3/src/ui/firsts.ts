import { ALL, EVERYTHING, UNPACKED, unpacked, type Unpacked } from '../game/unpacks';
import { keep, type Kept } from './keep';

/** Whoever is new here, for the page: how far they have unpacked the game. */
export class Firsts {
  /** `?presents=none`: all of it is there from the start, as it was before. */
  private readonly never: boolean;
  /** `?new=2`: as if they had played two rounds by now, `?new` none. Nothing of that is kept. */
  private asked: number | null;

  constructor(
    private readonly set: Kept,
    query: URLSearchParams,
  ) {
    this.never = query.get('presents') === 'none';
    this.asked = query.has('new') ? Number(query.get('new')) || 0 : null;
    // (a script finds all of it there, or it says `?new`)
    if (navigator.webdriver && !query.has('new') && !set.opened) set.opened = ALL;
  }

  /** How many rounds of theirs count. */
  get rounds(): number {
    return this.never ? ALL : (this.asked ?? this.set.opened);
  }

  /** Whether they have not played one round yet. */
  get fresh(): boolean {
    return this.rounds === 0;
  }

  /** Whether there is something left to unpack. */
  get on(): boolean {
    return this.rounds < UNPACKED;
  }

  /** What there is to the next round of theirs. */
  get box(): Unpacked {
    return this.on ? unpacked(this.rounds) : EVERYTHING;
  }

  /** They want all of it at once. */
  skips(): void {
    this.asked = null;
    this.set.opened = ALL;
    keep(this.set);
  }

  /** One more is over. */
  passes(): void {
    if (!this.on) return;
    if (this.asked !== null) {
      this.asked++;
      return;
    }
    this.set.opened++;
    if (!this.on) this.set.opened = ALL;
    keep(this.set);
  }
}
