import type { Mesh } from './mesher';

/** What newer browsers can do with the room of a list, and the types here do not know of yet. */
interface Room {
  readonly transfer?: (bytes: number) => ArrayBuffer;
}

/**
 * Nobody reads these lists any more: what they took is there for others at once. Left alone they would
 * go too, but only as the browser clears up all of the page's memory, and the more of them there are
 * the sooner it does: in a fight it came to that every five seconds, and a picture or two were late
 * each time.
 */
export function spent(...lists: readonly (ArrayBuffer | ArrayBufferView)[]): void {
  for (const l of lists) {
    const room = 'buffer' in l ? l.buffer : l;
    if (room.byteLength) (room as Room).transfer?.(0);
  }
}

/** The same for meshes that lie on the graphics chip now and are not to go there again. */
export function sent(...meshes: readonly (Mesh | null | undefined)[]): void {
  for (const m of meshes) {
    if (!m) continue;
    spent(m.quads, m.faces);
    sent(m.glass);
  }
}
