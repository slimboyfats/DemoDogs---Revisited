import type { Make } from '../game/garage';
import { after } from '../world/worlds';
import type { Gathering } from './gathering';

/** What somebody wants to come once a round is over: the same again, or the next arena. */
export const WANTS = ['again', 'next'] as const;
export type Want = (typeof WANTS)[number];

/** Milliseconds from the first who picked something until it goes on without those who have not, and
 * how long one sees that all of them have before it does. More of the first and one who has put their
 * phone away holds up all the others for longer. */
const WAITS = 10_000;
const SEEN = 600;

/** What all who were in a round want next, as far as they have picked something. */
export interface Votes {
  readonly of: readonly { readonly make: Make; readonly wants: Want | null }[];
  /** How much of the time to pick is left, 0 to 1; null: it does not run. */
  readonly left: number | null;
}

/**
 * How those who play together go on after a round: each of them picks something, and on it goes as
 * soon as all have, or a while after the first of them. Every phone sees all of that by itself, and
 * that of whoever has the say does it.
 */
export class Picks {
  /** After which race they are asked, by its seed; null: they are not. */
  private race: number | null = null;
  /** Since when somebody has picked, and since when everybody has. */
  private first: number | null = null;
  private all: number | null = null;
  private was: Votes = { of: [], left: null };

  constructor(private readonly room: Gathering) {}

  /** A round is over here: from now on they are asked. */
  opens(): void {
    this.race = this.room.raced;
    this.first = this.all = null;
    this.was = { of: [], left: null };
  }

  closes(): void {
    this.race = null;
  }

  get on(): boolean {
    return this.race !== null;
  }

  /** Whether it goes on by now, though the arena may still have to be built. */
  private get gone(): boolean {
    return this.room.raced !== this.race;
  }

  /** What the one here wants. */
  wants(what: Want): void {
    if (this.on && !this.gone) this.room.wants(what);
  }

  get votes(): Votes | null {
    return this.on ? this.was : null;
  }

  /** Once a picture; `now` in milliseconds. */
  step(now: number): void {
    if (!this.on || this.gone) return;
    const { room } = this;
    const played = room.members.filter((m) => m.played);
    // nobody is waited for who does not look
    const there = played.filter((m) => !m.away || m.wants);
    const n = (what: Want): number => there.filter((m) => m.wants === what).length;
    const [again, next] = [n('again'), n('next')];
    if (again + next) this.first ??= now;
    else this.first = null;
    if (this.first === null || again + next < there.length) this.all = null;
    else this.all ??= now;
    const long = this.first === null ? 0 : now - this.first;
    this.was = {
      of: played.map(({ make, wants }) => ({ make, wants })),
      left: this.first === null ? null : Math.max(0, 1 - long / WAITS),
    };
    const done = long >= WAITS || (this.all !== null && now - this.all >= SEEN);
    // as many for the one as for the other: on to somewhere else
    if (done && room.mine) this.goes(again > next ? 'again' : 'next');
  }

  private goes(what: Want): void {
    const { room } = this;
    const { plan } = room;
    // where a cup goes next is known
    if (what === 'next' && !plan.cup) room.plans({ ...plan, world: after(plan.world) });
    room.begin();
  }
}
