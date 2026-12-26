import { forgets, keep, read, type Kept } from './keep';

/** What of all that is kept is theirs who have played: what they know, have won and have begun. How the
 * phone is set stays as it is, and so do their name and their friends. */
const THEIRS = [
  ...['make', 'arena', 'raced', 'rounds', 'opened', 'knows', 'bones'],
  ...['bests', 'been', 'cups', 'cup', 'won', 'stash', 'feuds'],
] as readonly (keyof Kept)[];

type Any = Record<string, unknown>;
const isList = (v: unknown): v is unknown[] => Array.isArray(v);
const holds = (v: unknown): v is Any => typeof v === 'object' && v !== null;

/** One becomes what another is, by these of its keys. Whatever there is in it stays the same thing with
 * something else in it, so whoever holds on to that has it at once. */
function becomes(it: Any, is: Any, keys: readonly string[] = Object.keys(is)): void {
  for (const k of keys) {
    const [was, now] = [it[k], is[k]];
    if (isList(was) && isList(now)) was.splice(0, was.length, ...now);
    else if (holds(was) && holds(now)) {
      for (const old of Object.keys(was)) if (!(old in now)) Reflect.deleteProperty(was, old);
      becomes(was, now);
    } else it[k] = now;
  }
}

/**
 * Whoever knows the game can have it as somebody who never saw it. What they have waits meanwhile, to the
 * last hat, and nothing of that visit is kept: it is over once they say so, or as soon as the page is closed.
 */
export class Guest {
  private own: Kept | null = null;

  constructor(private readonly set: Kept) {}

  /** Whether somebody new is here. */
  get here(): boolean {
    return this.own !== null;
  }

  comes(): void {
    if (this.own) return;
    this.own = structuredClone(this.set);
    forgets(true);
    this.is(read(null));
  }

  /** They are themselves again. */
  leaves(): void {
    if (!this.own) return;
    this.is(this.own);
    this.own = null;
    forgets(false);
    keep(this.set);
  }

  private is(what: Kept): void {
    becomes(this.set as unknown as Any, structuredClone(what) as unknown as Any, THEIRS);
  }
}
