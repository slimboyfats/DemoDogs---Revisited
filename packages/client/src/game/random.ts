import { SEED_COUNT, codeSeed, seedCode } from '@demodogs/sim';

/**
 * Random tracks, the client's side: which seed to roll, the link that hands a seed to somebody
 * else, and the last few a device has raced. The track itself is `randomTrack` in the sim.
 */
const KEY = 'dd-random-v1';
const KEEP = 6;

export interface Rolled {
  code: string;
  name: string;
}

/** A fresh seed off the device's own dice. */
export function rollSeed(random: () => number): number {
  return Math.floor(random() * SEED_COUNT);
}

/** The seed `?random=CODE` asks for; null for a bare `?random` or a code that is not one. */
export function seedParam(value: string | null): number | null {
  return value ? codeSeed(value) : null;
}

/** The link that opens the game on a seed's track. */
export function seedLink(loc: Pick<Location, 'origin' | 'pathname'>, seed: number): string {
  return `${loc.origin}${loc.pathname}?random=${seedCode(seed)}`;
}

type Store = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;

/** The random tracks last raced here, newest first. */
export function recentRolls(store: Store): Rolled[] {
  try {
    const all: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    if (!Array.isArray(all)) return [];
    return all
      .filter(
        (r): r is Rolled =>
          typeof r === 'object' &&
          r !== null &&
          typeof (r as Rolled).name === 'string' &&
          typeof (r as Rolled).code === 'string' &&
          codeSeed((r as Rolled).code) !== null,
      )
      .slice(0, KEEP);
  } catch {
    return [];
  }
}

/** Note a random track as raced: it goes to the top of the list. */
export function noteRoll(store: Store, seed: number, name: string): Rolled[] {
  const code = seedCode(seed);
  const all = [{ code, name }, ...recentRolls(store).filter((r) => r.code !== code)].slice(0, KEEP);
  try {
    store?.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode */
  }
  return all;
}
