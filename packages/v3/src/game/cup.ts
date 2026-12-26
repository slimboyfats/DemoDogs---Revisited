import type { Rules } from '../world/pitch';
import { after, ARENA_NAMES, PLACES, worldOf, type ArenaName } from '../world/worlds';
import { MAKES, type Make } from './garage';
import type { Game, Heat } from './game';

/** What it is worth to come in first, second and so on, where everyone is for themselves; and how
 * many times as much as any other the last round is, so that nothing is settled before it. */
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1] as const;
const LAST = 2;
/** Seconds a round of it goes on for: not as many as one that is played by itself. */
const LASTS: Readonly<Record<Rules, number>> = { teams: 120, solo: 105 };
/** How many rounds there are: one in each arena. */
export const ROUNDS = PLACES.length;

/** How a round came out. */
export interface Result {
  /** Who drove, whoever did the most first: a digit each, where their vehicle is in `MAKES`. */
  readonly who: string;
  /** How many blocks each of them brought home, or had on. */
  readonly had: readonly number[];
  /** Where there are sides: the one each of them was on, a digit each, and what both of them had. */
  readonly on: string;
  readonly sides: readonly number[];
}

/**
 * A cup is a round in every arena there is, played by the same ones and in the same way. It is
 * nothing but where it began and how its rounds came out: so little can be kept on the phone and
 * told to those who play along, and how it stands is worked out from that.
 */
export interface Cup {
  readonly from: ArenaName;
  readonly done: readonly Result[];
}

/** One of those who drive, in the table. */
export interface Row {
  readonly make: Make;
  /** What they have by now, points or, where there are sides, blocks; and what they had before the
   * last round. */
  readonly all: number;
  readonly had: number;
  /** Where that puts them, from 1 on, and where they were before it, 0: they were not there. */
  readonly place: number;
  readonly was: number;
  /** Where they came in in each round, 0 again if they were not in it. */
  readonly places: readonly number[];
  /** Which side they are on. */
  readonly team: number;
}

export const rulesOf = ({ from }: Cup): Rules => worldOf(from).rules ?? 'teams';

/** The arenas it goes through, one after another. */
export function arenasOf({ from }: Cup): ArenaName[] {
  const all = [from];
  while (all.length < ROUNDS) all.push(after(all.at(-1)!) as ArenaName);
  return all;
}

/** Where the next round is, if there is another. */
export const nextOf = (cup: Cup): ArenaName | null => arenasOf(cup)[cup.done.length] ?? null;

/** How many times as much as the first a round is worth. */
export const worthOf = (round: number): number => (round === ROUNDS - 1 ? LAST : 1);

/** Where one came in in a round, from 1 on. */
const placeIn = ({ who }: Result, make: Make): number =>
  who.indexOf(String(MAKES.indexOf(make))) + 1;

/** Everyone who was in the last of so many rounds, as it stands after it, the best first. */
export function table(cup: Cup, n = cup.done.length): Row[] {
  const done = cup.done.slice(0, n);
  const last = done.at(-1);
  if (!last) return [];
  const sides = rulesOf(cup) === 'teams';
  const before = table(cup, n - 1);
  const rows = [...last.who].map((digit, k) => {
    const make = MAKES[Number(digit)]!;
    const places = done.map((r) => placeIn(r, make));
    const got = places.map((p, i) =>
      p ? (sides ? done[i]!.had[p - 1]! : (POINTS[p - 1] ?? 0) * worthOf(i)) : 0,
    );
    const all = got.reduce((a, b) => a + b, 0);
    const was = before.findIndex((r) => r.make === make) + 1;
    return { make, all, had: all - got.at(-1)!, was, places, team: Number(last.on[k] ?? 0) };
  });
  // whoever did better the last time goes first if two have the same
  rows.sort((a, b) => b.all - a.all || a.places.at(-1)! - b.places.at(-1)!);
  return rows.map((r, i) => ({ ...r, place: i + 1 }));
}

/** Which side had more in a round, -1: neither. */
export const wonBy = ({ sides: [a = 0, b = 0] }: Result): number => (a === b ? -1 : a > b ? 0 : 1);

/** What the rounds each side has won are worth. */
export function wins(cup: Cup, n = cup.done.length): readonly [number, number] {
  const all: [number, number] = [0, 0];
  for (const [i, r] of cup.done.slice(0, n).entries()) {
    const by = wonBy(r);
    if (by >= 0) all[by]! += worthOf(i);
  }
  return all;
}

/** Which side is ahead, -1: neither. If they have won as much, all their blocks together count. */
export function leads(cup: Cup, n = cup.done.length): number {
  if (rulesOf(cup) === 'solo') return -1;
  const [a, b] = wins(cup, n);
  if (a !== b) return a > b ? 0 : 1;
  const all = [0, 1].map((k) =>
    cup.done.slice(0, n).reduce((sum, r) => sum + (r.sides[k] ?? 0), 0),
  );
  return all[0] === all[1] ? -1 : all[0]! > all[1]! ? 0 : 1;
}

/** Who stands on the podium in the end, the best first: three of them, or all who are on the side
 * that has won. */
export function bestOf(cup: Cup): Make[] {
  const rows = table(cup);
  const side = leads(cup);
  const all = rulesOf(cup) === 'teams' && side >= 0 ? rows.filter((r) => r.team === side) : rows;
  return all.slice(0, all === rows ? 3 : 4).map((r) => r.make);
}

/** What the one who drives this came to in it as it stands: which place, or where there are sides 1
 * if theirs is ahead and 2 if it is not. */
export function comes(cup: Cup, make: Make): number {
  const row = table(cup).find((r) => r.make === make);
  if (rulesOf(cup) === 'solo' || !row) return row?.place ?? 0;
  return leads(cup) === row.team ? 1 : 2;
}

/** Those who go on with it, one after another so that everyone is on the side again they were on
 * before: as many of those who drive as a side has are on one, the rest on the other (`Bout.side`).
 * Whoever has come since then goes where there is room. */
export function seated<T extends Pick<Row, 'make'>>(crew: readonly T[], { done }: Cup): T[] {
  const last = done.at(-1);
  if (!last?.on) return [...crew];
  const at = ({ make }: T): number => {
    const i = placeIn(last, make) - 1;
    return i < 0 ? 0.5 : Number(last.on[i]);
  };
  return [...crew].sort((a, b) => at(a) - at(b));
}

/** What the next round of it is like. */
export const heatOf = (cup: Cup): Heat => ({
  field: table(cup).map((r) => r.make),
  lasts: LASTS[rulesOf(cup)],
});

/** How the round that is over in a game came out. */
export function resultOf({ bout, race, vehicles }: Game): Result {
  const has = (i: number): number => bout?.share(i) ?? 0;
  const order = vehicles.map((_, i) => i).sort((a, b) => has(b) - has(a));
  return {
    who: order.map((i) => MAKES.indexOf(race.entries[i]!.make)).join(''),
    had: order.map(has),
    on: bout?.teams ? order.map((i) => vehicles[i]!.team).join('') : '',
    sides: bout?.teams ? [bout.score(0), bout.score(1)] : [],
  };
}

const some = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const counts = (x: unknown, n: number): x is number[] =>
  Array.isArray(x) && x.length === n && x.every((v) => Number.isInteger(v) && v >= 0);

function isResult(x: unknown, sides: boolean): x is Result {
  if (!some(x)) return false;
  const { who, had, on, sides: both } = x;
  if (typeof who !== 'string' || typeof on !== 'string' || !/^\d+$/.test(who)) return false;
  const all = new Set(who);
  if (all.size !== who.length || [...all].some((d) => !MAKES[Number(d)])) return false;
  if (!counts(had, who.length) || !counts(both, sides ? 2 : 0)) return false;
  return on.length === (sides ? who.length : 0) && /^[01]*$/.test(on);
}

/** Whether what came from another phone is what a round of one is to be like. */
export function isHeat(x: unknown): x is Heat {
  if (!some(x) || !Array.isArray(x.field) || x.field.length > MAKES.length) return false;
  const { field, lasts } = x;
  return (
    field.every((m) => MAKES.includes(m as Make)) && Object.values(LASTS).includes(lasts as number)
  );
}

/** What was kept, or came from another phone: a cup, if it is one. */
export function cupOf(x: unknown): Cup | null {
  if (!some(x) || !Array.isArray(x.done) || x.done.length > ROUNDS) return null;
  const from = ARENA_NAMES.find((n) => n === x.from);
  if (!from) return null;
  const sides = worldOf(from).rules === 'teams';
  return x.done.every((r) => isResult(r, sides)) ? { from, done: x.done as Result[] } : null;
}
