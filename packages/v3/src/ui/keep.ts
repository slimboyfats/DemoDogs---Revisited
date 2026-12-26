import { known } from '../game/coach';
import { cupOf, type Cup } from '../game/cup';
import { feuds, feudsOf, type Feuds } from '../game/feud';
import { stash, stashOf, type Stash } from '../game/locker';
import { isTally, type Tally } from '../game/tally';
import { ALL } from '../game/unpacks';
import type { Rules } from '../world/pitch';
import { landNext } from './land';

/** A cup that was begun, and what the one here drives in it. */
export type Begun = Cup & { readonly make: string };

/** What the driver set, kept on the phone for next time where the page is let to. */
export interface Kept {
  make: string;
  /** Which arena they were in last: that is where the game opens. */
  arena: string;
  /** What the driver is called by others, nothing: as their dog. */
  name: string;
  /** The room on the web they were last in, nothing: none yet. */
  room: string;
  /** Per cent: how loud, how good the others are, how far off the picture is taken from, how fast
   * it all goes. */
  loud: number;
  rivals: number;
  zoom: number;
  brisk: number;
  /** How sharp the picture is, 0: as sharp as the phone can keep up with. */
  sharp: number;
  /** What that came to last time, 0: not known yet. */
  fine: number;
  /** How many pictures a second: 0 sixty, 1 as many as come for nothing, 2 a hundred and twenty; and
   * whether there was time for one each time a fast screen shows one, last time. */
  pace: number;
  quick: number;
  /** How calmly the picture turns with the vehicle in an arena, per cent, and whether the thumb has
   * a wheel there: 0 it points the way to go, 1 it steers. */
  calm: number;
  wheel: number;
  /** Whether the game is to have all of the screen (`WANTS` in phone.ts). */
  full: number;
  /** How many races were begun, and how many rounds in an arena. */
  raced: number;
  rounds: number;
  /** How many rounds in an arena they played to the end, for as long as that is told apart: the game
   * unpacks itself with those (game/unpacks.ts); `ALL` once they have had enough of them. */
  opened: number;
  /** How often they were told in words to jump over what comes (`Ears.warned`). */
  warned: number;
  /** What they know of how a round works (`Coach`), by its ids. */
  knows: string[];
  /** Which bones there are from each mission: 1 for the first, 2 for the second, 4 for the third. */
  bones: Record<string, number>;
  /** The most blocks they ever brought home, or had on, in a round of each arena; and how many of
   * those there were, which says what hour it is there. */
  bests: Record<string, number>;
  been: Record<string, number>;
  /** The cups they are in the middle of, by how they are played, and which of them is the one that
   * is on, if any; and the best they ever came in in one, 1 for first. */
  cups: Partial<Record<Rules, Begun>>;
  cup: Rules | '';
  won: Partial<Record<Rules, number>>;
  /** The things that were won for the dog and what it drives, and what of that it wears. */
  stash: Stash;
  /** Who of the dogs has it in for them, and how it stands between them. */
  feuds: Feuds;
  /** How it stood between them and their friends, and in which room, null: there is nothing yet. */
  friends: { readonly room: string; readonly tally: Tally } | null;
}

const NAME = 'demodogs.v3';
const ME = `${NAME}.me`;
const FIRST: Kept = {
  make: 'bruiser',
  arena: 'arena',
  name: '',
  room: '',
  loud: 70,
  rivals: 100,
  zoom: 100,
  brisk: 100,
  sharp: 0,
  fine: 0,
  pace: 1,
  quick: 0,
  calm: 100,
  wheel: 0,
  full: 0,
  raced: 0,
  rounds: 0,
  opened: 0,
  warned: 0,
  knows: [],
  bones: {},
  bests: {},
  been: {},
  cups: {},
  cup: '',
  won: {},
  stash: stash(),
  feuds: feuds(),
  friends: null,
};

const NUMBERS = [
  'loud',
  'rivals',
  'zoom',
  'brisk',
  'sharp',
  'fine',
  'pace',
  'quick',
  'calm',
  'wheel',
  'full',
  'raced',
  'rounds',
  'opened',
  'warned',
] as const;

/** What was kept, put right where it makes no sense. */
export function read(text: string | null): Kept {
  const kept: Kept = {
    ...{ ...FIRST, knows: [], bones: {}, bests: {}, been: {}, cups: {}, won: {} },
    stash: stash(),
    feuds: feuds(),
  };
  try {
    const was = JSON.parse(text ?? '{}') as Partial<Record<keyof Kept, unknown>>;
    for (const k of ['make', 'arena', 'name', 'room'] as const)
      if (typeof was[k] === 'string') kept[k] = was[k];
    for (const k of NUMBERS) {
      const v = was[k];
      if (typeof v === 'number' && Number.isFinite(v)) kept[k] = v;
    }
    // whoever has played before anything was in a present has all of it, and so has whoever was through with
    // them while there were seven rounds of that and no more
    const before = typeof was.opened !== 'number' ? 0 : was.opened === 7 ? 7 : ALL;
    if (kept.rounds > before) kept.opened = ALL;
    // who has played before there was anybody to tell them needs no telling
    kept.knows = Array.isArray(was.knows)
      ? was.knows.filter((id): id is string => typeof id === 'string')
      : known(kept.rounds);
    for (const [k, v] of Object.entries(was.bones ?? {}))
      if (typeof v === 'number') kept.bones[k] = v & 7;
    for (const [k, v] of Object.entries(was.bests ?? {}))
      if (typeof v === 'number' && v > 0) kept.bests[k] = v;
    for (const [k, v] of Object.entries(was.been ?? {}))
      if (Number.isInteger(v) && (v as number) > 0) kept.been[k] = v as number;
    for (const by of ['teams', 'solo'] as const) {
      const begun = (was.cups as Partial<Record<Rules, { make?: unknown }>> | undefined)?.[by];
      const cup = cupOf(begun);
      if (cup && typeof begun?.make === 'string') kept.cups[by] = { ...cup, make: begun.make };
      if (was.cup === by && kept.cups[by]) kept.cup = by;
      const best = (was.won as Partial<Record<Rules, unknown>> | undefined)?.[by];
      if (typeof best === 'number' && best > 0) kept.won[by] = best;
    }
    kept.stash = stashOf(was.stash);
    kept.feuds = feudsOf(was.feuds);
    const { room, tally } = (was.friends ?? {}) as { room?: unknown; tally?: unknown };
    if (typeof room === 'string' && isTally(tally)) kept.friends = { room, tally };
  } catch {
    // not ours, or spoilt: begin again
  }
  return kept;
}

export function kept(): Kept {
  try {
    return read(localStorage.getItem(NAME));
  } catch {
    return read(null);
  }
}

/** A name nobody else has. */
const made = (): string =>
  Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 8)).join('');

/** Whether this is the only window of the browser that asks: it stays so for as long as it is open. */
const alone = (): Promise<boolean> =>
  new Promise((is) => {
    const { locks } = navigator as Partial<Navigator>;
    if (!locks) return is(false);
    const has = (lock: Lock | null): Promise<void> | undefined => {
      is(lock !== null);
      return lock ? new Promise(() => undefined) : undefined;
    };
    locks.request(ME, { ifAvailable: true }, has).catch(() => is(false));
  });

async function finds(): Promise<string> {
  const first = await alone();
  try {
    const [mine, kept] = [sessionStorage.getItem(ME), localStorage.getItem(ME)];
    // a window that was made as a copy of the first is not the same one
    const was = first ? (mine ?? kept) : mine === kept ? null : mine;
    const me = was ?? made();
    sessionStorage.setItem(ME, me);
    if (first) localStorage.setItem(ME, me);
    return me;
  } catch {
    return made();
  }
}

let me: Promise<string> | null = null;
/** Who the one here is to others: the same after the page was loaded anew, and on another day. Two
 * windows of one browser are two people, so only the first goes by what is kept for good. */
export const whoami = (): Promise<string> => (me ??= finds());

/** Those there are now with a few more. */
export const withBones = (n = 0, more: readonly boolean[]): number =>
  more.reduce((all, has, i) => (has ? all | (1 << i) : all), n);

/** Whether what they do is to be kept, or only looked at for once (guest.ts). */
let keeps = true;
export function forgets(on: boolean): void {
  keeps = !on;
}

/** What the page opens with the next time, as it is written down. */
let land: string | undefined;
export function keep(what: Kept): void {
  if (!keeps) return;
  try {
    localStorage.setItem(NAME, JSON.stringify(what));
    const next = landNext(what);
    if (next && next !== land) localStorage.setItem(`${NAME}.land`, (land = next));
  } catch {
    // a page that may keep nothing plays all the same
  }
}
