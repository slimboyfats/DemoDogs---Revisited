import Builder from './builder?worker&inline';
import { LOOKS, stocked } from './stocked';

/**
 * The builders: other cores of the phone that work out what breaks and what comes into view. They
 * are sent for before the page has read the rest of the game, as they have to read all of it too.
 */
export const crew: readonly Worker[] = callIn();

function callIn(): Worker[] {
  // a script wants each picture whole, so there everything is built on the spot
  if (new URLSearchParams(location.search).has('still')) return [];
  const cores = navigator.hardwareConcurrency || 4;
  // of eight cores some are slow ones, and whatever such a one is at everybody waits for
  const many = cores >= 8 ? 4 : Math.max(1, Math.min(3, cores - 1));
  const name = stocked().length ? LOOKS : '';
  try {
    return Array.from({ length: many }, () => new Builder({ name }));
  } catch {
    return [];
  }
}
