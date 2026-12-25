import type { Sign } from '../models/signs';
import { POINTS } from './feud';
import type { Make } from './garage';
import type { Hat } from './prizes';

/** So many letters of who somebody is tell those of one room apart: what is told again and again is to
 * be short. */
const SHORT = 6;
/** The points of so many of them are kept, whoever is there first: one may go and come back. */
const KEEPS = 12;

const short = (key: string): string => key.slice(0, SHORT);

/**
 * What there is between friends who play together, over however many rounds that is: whoever of them
 * has the most blocks at the end of one has a point, whoever has three first has won, and it begins
 * anew. Whoever has the say tells it to all the others, and every phone counts by itself.
 */
export interface Tally {
  /** How many points each of them has who has any, by who they are. */
  readonly has: Readonly<Record<string, number>>;
  /** Who won the last match, and has a crown on until somebody else does; and who came last in it, and
   * has to wear a cone until they get a point. Nothing: nobody. */
  readonly crown: string;
  readonly cone: string;
}

export const tally = (): Tally => ({ has: {}, crown: '', cone: '' });

/** One of them at the end of a round, and how many blocks they had. */
export interface Came {
  readonly key: string;
  readonly had: number;
}

/** What a round came to between them. All of it is in the order they were told of in. */
export interface Scored {
  readonly was: readonly number[];
  readonly now: readonly number[];
  /** Whose the point is, and who has won with it and who is last then; -1: nobody. */
  readonly point: number;
  readonly won: number;
  readonly last: number;
  /** Who has a cone on from now on. */
  readonly cone: number;
  /** How it goes on from there. */
  readonly next: Tally;
}

/** How many points each of them has. */
export const points = ({ has }: Tally, all: readonly { readonly key: string }[]): number[] =>
  all.map(({ key }) => has[short(key)] ?? 0);

/** A round is over for all of them; one alone plays against nobody. */
export function scores(was: Tally, all: readonly Came[]): Scored | null {
  if (all.length < 2) return null;
  const who = all.map((c) => short(c.key));
  const before = points(was, all);
  const most = Math.max(...all.map((c) => c.had));
  const first = all.findIndex((c) => c.had === most);
  // as many as somebody else has: a point for nobody
  const point = all.some((c, i) => i !== first && c.had === most) ? -1 : first;
  const now = before.map((n, i) => n + Number(i === point));
  const won = point >= 0 && now[point]! >= POINTS ? point : -1;
  let last = -1;
  if (won >= 0)
    for (const [i, c] of all.entries()) {
      if (i === won) continue;
      const than = last < 0 ? null : all[last]!;
      if (!than || now[i]! < now[last]! || (now[i] === now[last] && c.had < than.had)) last = i;
    }
  const cone = won >= 0 ? who[last]! : point >= 0 && who[point] === was.cone ? '' : was.cone;
  const gone = Object.entries(was.has).filter(([k]) => !who.includes(k));
  const has = [...who.map((k, i) => [k, now[i]!] as const), ...gone].filter(([, n]) => n > 0);
  return {
    was: before,
    now,
    point,
    won,
    last,
    cone: who.indexOf(cone),
    next: {
      has: won >= 0 ? {} : Object.fromEntries(has.slice(0, KEEPS)),
      crown: won >= 0 ? who[won]! : was.crown,
      cone,
    },
  };
}

/** What that puts on whose head, by what they drive. */
export function signs(
  { crown, cone }: Tally,
  crew: readonly { readonly key: string; readonly make: Make }[],
): Map<string, Hat | Sign> {
  const all = new Map<string, Hat | Sign>();
  for (const { key, make } of crew) {
    const k = short(key);
    if (k === crown) all.set(make, 'crown');
    if (k === cone) all.set(make, 'cone');
  }
  return all;
}

/** Whether what somebody told is one of these. */
export function isTally(v: unknown): v is Tally {
  if (typeof v !== 'object' || v === null) return false;
  const { has, crown, cone } = v as Partial<Record<keyof Tally, unknown>>;
  const one = (k: unknown): boolean => typeof k === 'string' && k.length <= SHORT;
  if (typeof has !== 'object' || has === null || !one(crown) || !one(cone)) return false;
  const all = Object.entries(has);
  const good = (n: unknown): boolean => Number.isInteger(n) && Number(n) > 0 && Number(n) < POINTS;
  return all.length <= KEEPS && all.every(([k, n]) => one(k) && good(n));
}
