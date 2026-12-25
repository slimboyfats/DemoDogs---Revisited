import Builder from 'virtual:builder';
import { LOOKS, stocked, way } from './stocked';

/** Which of the builders are there, and which never will be: they may be so before the page has the
 * rest of the game, and with it anybody who listens (work/pool.ts). */
export const heard = new Map<Worker, boolean>();

/**
 * The builders: other cores of the phone that work out what breaks and what comes into view. They
 * are sent for before all else, as they have to read most of the game too: on the web this is a script
 * of its own, that is there long before the rest (vite.config.ts), so it is to need next to nothing.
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
    if (name) {
      // a phone takes a while to open its database: it is at that before there is a builder
      const open = way();
      open.onsuccess = () => open.result.close();
    }
    return Array.from({ length: many }, () => {
      const w = new Builder({ name });
      w.onmessage = () => heard.set(w, true);
      w.onerror = () => heard.set(w, false);
      return w;
    });
  } catch {
    return [];
  }
}
