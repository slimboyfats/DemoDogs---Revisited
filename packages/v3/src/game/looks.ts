import { PASS, type Handle, type Renderer } from '../engine/renderer';
import { thing } from '../work/shelf';

const made = new WeakMap<Renderer, Map<string, Handle>>();

/** What the chip has of a small thing that is drawn over and over, made once for the whole visit; `of`: what it
 * is called where there is another picture of it (`Handle.of`).
 * Whatever a round makes for itself stays there when it is over, as nobody gives it back. */
export function lookOf(r: Renderer, name: string, passes: number, of = name): Handle {
  let all = made.get(r);
  if (!all) made.set(r, (all = new Map<string, Handle>()));
  const key = `${name}/${passes}`;
  let h = all.get(key);
  if (!h) all.set(key, (h = r.upload(thing(name).mesh, passes, of)));
  return h;
}

/** What one looks like from afar: with bigger and bigger blocks, each `n` times as big as its own. */
export type Far = readonly { readonly n: number; readonly h: Handle }[];

const afar = new WeakMap<Renderer, Map<string, Far>>();

/** The same for one that is seen from there. */
export function farOf(r: Renderer, name: string): Far {
  let all = afar.get(r);
  if (!all) afar.set(r, (all = new Map<string, Far>()));
  let l = all.get(name);
  if (!l) {
    const { looks } = thing(name, true).distant!;
    all.set(name, (l = looks.map(({ n, mesh }) => ({ n, h: r.upload(mesh, PASS.far) }))));
  }
  return l;
}
