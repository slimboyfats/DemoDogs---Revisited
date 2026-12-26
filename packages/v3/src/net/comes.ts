import { BUILD } from './build';
import type { Wire } from './wire';

/** So often one says that one is on the way, in milliseconds. */
const SAYS = 500;

/**
 * Whoever comes by a friend's link has the way to them looked for at once, while the arena is still being
 * built, and says so on it: those in the room see who is on the way to them. Once there is a game one
 * takes the way over, and is in the room at that moment, as all that the others said was heard meanwhile.
 */
export function comes(way: Promise<Wire>, name: string, build = BUILD): () => Promise<Wire> {
  let clock: ReturnType<typeof setInterval> | undefined;
  let there = false;
  void way.then((wire) => {
    if (there) return;
    const says = (): void => wire.tell({ ...(build && { build }), comes: name });
    says();
    clock = setInterval(says, SAYS);
  });
  return () => {
    there = true;
    clearInterval(clock);
    return way;
  };
}
