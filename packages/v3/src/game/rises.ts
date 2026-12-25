import { cube } from '../engine/exact';
import { dice } from '../models/kit';

/**
 * Seconds from when it begins. All go up `from` then on, for so long together; each for themselves
 * whoever has won goes on for `over` once the last of the others has stopped, and as much longer as
 * `far` says for each part of the way that is still to go. In teams one after another puts on what
 * they brought home, so long after one another, and each of that takes `puts`. More of any of it is
 * more to look forward to, and longer to wait for the next round.
 */
const TIMES = { from: 0.4, rises: 2.2, over: 0.3, far: 0.45, each: 0.32, puts: 0.4 } as const;
/** No two that have not the same are seen to be as high: the next one is so much higher at the least,
 * and the first of all this much, a part of the highest there is. */
const GAPS = { each: 0.055, first: 0.15 } as const;
/** How much faster than evenly they go up at first: the last ones of them take their time. */
const HURRY = 0.32;
/** How often it is the side that has won which puts on the last lot of all, and not the other one
 * whose last lot is not enough. */
const LAST = 0.62;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** What somebody has, and for which side. */
export interface Has {
  readonly team: number;
  readonly n: number;
}

/** One stack that goes up. */
export interface Rise {
  /** Who stands on it, by their numbers. */
  readonly who: readonly number[];
  /** How many are in it, and how high that is in the end, 1 being the highest there is. */
  readonly n: number;
  readonly high: number;
  /** When it has got there. */
  readonly at: number;
  /** How high it is by then. */
  up(t: number): number;
}

/** How it goes for all of them. */
export interface Rises {
  readonly all: readonly Rise[];
  /** Which of them has won, or -1 if the first two have as many. */
  readonly won: number;
  /** When one sees who has. */
  readonly told: number;
  /** For each of them when they stop, or in teams when they put on what they have. */
  readonly when: readonly number[];
  /** Which number goes with how high. */
  readonly scale: Scale;
}

/** Which number is how high: what is as high is as many, all the way up. */
export class Scale {
  constructor(private readonly knots: readonly (readonly [n: number, high: number])[]) {}

  high(n: number): number {
    return along(this.knots, n, 0, 1);
  }

  count(high: number): number {
    return along(this.knots, high, 1, 0);
  }
}

/** What goes with a number by a list of pairs, straight on from one to the next. */
function along(
  knots: readonly (readonly [number, number])[],
  v: number,
  from: 0 | 1,
  to: 0 | 1,
): number {
  let was = knots[0]!;
  for (const k of knots) {
    if (v <= k[from]) {
      const much = k[from] - was[from];
      return was[to] + (much > 0 ? ((v - was[from]) / much) * (k[to] - was[to]) : 0);
    }
    was = k;
  }
  return was[to];
}

/** How high each number is: as high as it is many, but no two so near that nobody could tell. */
export function scaled(all: readonly number[]): Scale {
  const ns = [...new Set(all)].filter((n) => n > 0).sort((a, b) => a - b);
  const most = ns.at(-1) ?? 1;
  let high = 0;
  const knots = ns.map((n, i): [number, number] => {
    high = Math.max(n / most, high + (i && n === most ? GAPS.first : GAPS.each));
    return [n, high];
  });
  return new Scale([[0, 0], ...knots.map(([n, h]): [number, number] => [n, h / high])]);
}

/** A little too far and back: how far something is that is thrown there, 0 to 1 in a time of 1. */
const thrown = (u: number): number => {
  const k = clamp(u) - 1;
  return 1 + 2.4 * k * k * k + 1.4 * k * k;
};
/** The same for a lot that is put on: soon there. */
const put = (u: number): number => 1 - cube(1 - clamp(u));

/** Everyone for themselves: up they all go together, and stop one by one, whoever has least first;
 * the last one that still goes up has won. */
function alone(all: readonly Has[]): Rises {
  const { from, rises, over, far } = TIMES;
  const ns = all.map((h) => h.n);
  const scale = scaled(ns);
  const highs = ns.map((n) => scale.high(n));
  const most = Math.max(...ns);
  const first = ns.filter((n) => n === most).length === 1 ? ns.indexOf(most) : -1;
  // they go together until all but the first of them are there
  const second = first < 0 ? Math.max(...highs) : Math.max(...highs.filter((_, i) => i !== first));
  const end = from + (second > 0 ? rises : 0);
  const long = over + far * (1 - second);
  const level = (t: number): number => {
    const u = clamp((t - from) / rises);
    return second * u * (1 + HURRY - HURRY * u);
  };
  /** When all of them are so high. */
  const when = (high: number): number => {
    const k = 1 + HURRY;
    const y = second ? high / second : 0;
    return from + (rises * (k - Math.sqrt(k * k - 4 * HURRY * y))) / (2 * HURRY);
  };
  const told = first < 0 ? end : end + long * 0.5;
  return {
    all: all.map((_, i) => ({
      who: [i],
      n: ns[i]!,
      high: highs[i]!,
      at: i === first ? end + long : when(highs[i]!),
      up:
        i === first
          ? (t): number => (t < end ? level(t) : second + (1 - second) * thrown((t - end) / long))
          : (t): number => Math.min(highs[i]!, level(t)),
    })),
    won: first,
    told,
    when: highs.map((h, i) => (i === first ? told : when(h))),
    scale,
  };
}

/** All the orders some things can be in. */
function* orders(all: readonly number[]): Generator<readonly number[]> {
  if (all.length < 2) yield all;
  for (const one of all.length < 2 ? [] : all)
    for (const rest of orders(all.filter((o) => o !== one))) yield [one, ...rest];
}

/** What of all that one side has came from whom: whatever nobody brought is as if all had. */
function lots(all: readonly Has[], team: number, score: number): Map<number, number> {
  const them = [...all.keys()].filter((i) => all[i]!.team === team);
  const sum = them.reduce((n, i) => n + all[i]!.n, 0);
  return new Map(them.map((i) => [i, sum ? (all[i]!.n / sum) * score : score / them.length]));
}

/** One after another puts on what they have, now on this side and now on that. */
interface Lot {
  readonly side: number;
  readonly who: number;
}

/**
 * The order in which that is most to look at: the lead goes to and fro as often as it can, and before
 * the last lot of all one cannot say who will have won. It is what each of them truly brought.
 */
function order(all: readonly Has[], scores: readonly number[]): Lot[] {
  const by = scores.map((n, side) => lots(all, side, n));
  const [one, two] = by.map((m) => [...m.keys()].filter((i) => m.get(i)! > 0)) as [
    number[],
    number[],
  ];
  const first = scores[0]! >= scores[1]! ? 0 : 1;
  const last = dice(scores[0]!, scores[1]!, 5) < LAST ? first : 1 - first;
  // from the last one backwards, by turns for as long as both have somebody left
  const sides: number[] = [];
  const left = [one.length, two.length] as [number, number];
  for (let side = last; left[0] + left[1] > 0; side = 1 - side) {
    if (!left[side as 0 | 1]) continue;
    left[side as 0 | 1]--;
    sides.unshift(side);
  }
  let best: Lot[] = [];
  let most = -Infinity;
  const seconds = [...orders(two)];
  for (const a of orders(one))
    for (const b of seconds) {
      const at = [0, 0];
      const has = [0, 0] as [number, number];
      let ahead = -1;
      let turns = 0;
      let gap = 0;
      const now = sides.map((side) => {
        const who = (side ? b : a)[at[side]!++]!;
        gap = Math.abs(has[0] - has[1]);
        has[side as 0 | 1] += by[side]!.get(who)!;
        const leads = has[0] >= has[1] ? 0 : 1;
        if (ahead >= 0 && leads !== ahead) turns++;
        ahead = leads;
        return { side, who };
      });
      const good = turns - gap / (scores[0]! + scores[1]! + 1);
      if (good > most) [best, most] = [now, good];
    }
  return best;
}

/** In teams: two stacks, and what each of them brought home goes on to that of their side. */
function sides(all: readonly Has[], scores: readonly number[]): Rises {
  const { from, each, puts } = TIMES;
  const scale = scaled(scores);
  const by = scores.map((n, side) => lots(all, side, n));
  const row = order(all, scores);
  const when = all.map((): number => from);
  const has = [0, 0];
  const steps: { at: number; from: number; to: number }[][] = [[], []];
  row.forEach(({ side, who }, k) => {
    const at = from + k * each;
    when[who] = at;
    const was = has[side]!;
    has[side]! += by[side]!.get(who)!;
    steps[side]!.push({ at, from: scale.high(was), to: scale.high(has[side]!) });
  });
  const [a, b] = scores as [number, number];
  const told = from + Math.max(0, row.length - 1) * each + puts;
  return {
    all: scores.map((n, side) => {
      const own = steps[side]!;
      const high = scale.high(n);
      return {
        who: [...all.keys()].filter((i) => all[i]!.team === side),
        n,
        high,
        at: (own.at(-1)?.at ?? from) + puts,
        up: (t): number => {
          let up = 0;
          for (const s of own) if (t > s.at) up += (s.to - s.from) * put((t - s.at) / puts);
          return Math.min(high, up);
        },
      };
    }),
    won: a === b ? -1 : a > b ? 0 : 1,
    told,
    when,
    scale,
  };
}

/** How what everybody has at the end is counted; `scores`: what each side has, where there are any. */
export const rises = (all: readonly Has[], scores: readonly number[] | null): Rises =>
  scores ? sides(all, scores) : alone(all);
/** How much of what one of them brought is on by then, 0 to 1, if that began so long ago. */
export const putOn = (t: number): number => put(t / TIMES.puts);
