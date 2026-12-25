/** Which build of the game this is, by all that it is made of (vite.config.ts): what one build made
 * is of no use to another. Nothing where that changes all the time, or nobody said. */
declare const MADE: string | undefined;
export const made = typeof MADE === 'string' ? MADE : '';

const NAME = 'demodogs.v3.stock';

/** The worlds all of which this build has made before and put away on this phone (cellar.ts). */
export function stocked(): string[] {
  try {
    const [build, ...worlds] = (localStorage.getItem(NAME) ?? '').split(' ');
    return made && build === made ? worlds : [];
  } catch {
    return [];
  }
}

/** One more of them; whether the phone took a note of that. */
export function stocks(world: string): boolean {
  try {
    localStorage.setItem(NAME, [made, ...stocked(), world].join(' '));
    return true;
  } catch {
    return false;
  }
}

/** What a builder is called that is to look there first, as there is something. */
export const LOOKS = 'looks';

const PLACE = 'demodogs.v3.made';
export const STORE = 'made';

/** The way to where all of that lies (cellar.ts), the phone's own database. */
export function way(): IDBOpenDBRequest {
  const open = indexedDB.open(PLACE, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  return open;
}
