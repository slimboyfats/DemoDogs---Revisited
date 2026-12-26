import type { Handle, Renderer } from '../engine/renderer';
import { thing } from '../work/shelf';

const made = new WeakMap<Renderer, Map<string, Handle>>();

/** What the chip has of a small thing that is drawn over and over, made once for the whole visit.
 * Whatever a round makes for itself stays there when it is over, as nobody gives it back. */
export function lookOf(r: Renderer, name: string, passes: number): Handle {
  let all = made.get(r);
  if (!all) made.set(r, (all = new Map<string, Handle>()));
  const key = `${name}/${passes}`;
  let h = all.get(key);
  if (!h) all.set(key, (h = r.upload(thing(name).mesh, passes, name)));
  return h;
}
