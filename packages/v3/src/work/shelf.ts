import type { Shaped } from '../engine/shaped';
import { Volume } from '../engine/volume';
import { catsWith } from '../game/cats';
import { MAKES, type Kin, type Make } from '../game/garage';
import type { Paint } from '../game/prizes';
import { THINGS } from '../models/things';
import type { Layout } from '../world/layout';
import { worldOf } from '../world/worlds';
import type { Spot } from '../world/yard';
import { work, type Assembled, type Job } from './jobs';
import type { Pool } from './pool';

/**
 * Everything the game is built of, made once and shared by all who ask: by the builders while the
 * page loads (`fill`), or there and then when something is asked for that is not here yet.
 */
const things = new Map<string, Shaped>();
const vehicles = new Map<string, Assembled>();

/** What is only ever looked at from near by, or so small that it is all the same from there: what one holds,
 * wears and lets go, and the parts of a dog, which is all in one piece from afar. */
const NEAR = /^(arms|cargo|cell|hat|mine|parachute|rocket|round|pup-\w+-(?!whole))/;
/** Whether something looks another way from afar, where that is asked for. */
const differs = (name: string, afar: boolean): boolean => afar && !NEAR.test(name);

/** `afar`: it is to be seen from there as well. */
export function thing(name: string, afar = false): Shaped {
  const far = differs(name, afar);
  let s = things.get(name);
  if (!s || (far && !s.distant)) things.set(name, (s = work({ kind: 'thing', name, afar: far })));
  return s;
}

/** Whether it is there already, as it looks from afar as well if that is asked for. */
export function isMade(name: string, afar = false): boolean {
  const s = things.get(name);
  return (s && (s.distant !== null || !differs(name, afar))) || vehicles.has(name);
}

export function assembled(make: Kin): Assembled {
  let a = vehicles.get(make);
  if (!a) vehicles.set(make, (a = work({ kind: 'vehicle', make })));
  return a;
}

/** What a make in a coat of paint is called among the rest. */
export const inPaint = (make: Make, paint: Paint): string => `${make}+${paint}`;

/** Whether it is there already. */
export const isPainted = (make: Make, paint: Paint): boolean => vehicles.has(inPaint(make, paint));

export function painted(make: Make, paint: Paint): Assembled {
  const name = inPaint(make, paint);
  let a = vehicles.get(name);
  if (!a) vehicles.set(name, (a = work({ kind: 'painted', make, paint })));
  return a;
}

/** What there is in every world, by what its name begins with, and what on every track besides. */
const COMMON = ['crate', 'barrel', 'cargo', 'mine', 'round', 'rocket', 'parachute', 'arms', 'cell'];
const RACED = ['stand', 'tower', 'lamp', 'kerb', 'wall', 'tyres', 'arrows', 'fan', 'flag'];
const WATCHED = ['stand', 'board', 'fan', 'flag', 'hat', 'pup'];

/** All that is needed to race in a world: what stands there, and what only comes in the course of
 * it. What takes longest is first, so that no builder is left with that at the end. */
export function needs({ name, names }: Layout): readonly string[] {
  const { things, orders, arena } = worldOf(name);
  const l = [...(orders ? [] : arena ? WATCHED : RACED), ...COMMON, ...things];
  const all = Object.keys(THINGS).filter((n) => names.has(n) || l.some((p) => n.startsWith(p)));
  // the grandstands have more blocks than anything else
  const big = (n: string): boolean => /^(stand|corner-stand|tier-.*|camp-(hq|dairy))$/.test(n);
  const cats = orders ? catsWith(orders.big) : [];
  return [...all.filter(big), ...MAKES, ...cats, ...all.filter((n) => !big(n))];
}

/** All that is needed for an arena in which one stands while it is still being built, by when: what a
 * round is about, that nobody can play without, and after it what is only there to be looked at. Of
 * what stands there the nearest comes first. */
export interface Stages {
  readonly round: readonly string[];
  readonly rest: readonly string[];
}

/** Who watches a round, and what flies over them: none of it does anything. */
const WATCHES = /^(fan|flag)/;

export function stages(layout: Layout): Stages {
  const { name, laid } = layout;
  const { x = 0, y = 0 } = worldOf(name).arena?.poses ?? {};
  const near = (spots: readonly Spot[]): Map<string, number> => {
    const all = new Map<string, number>();
    for (const s of spots) {
      const far = Math.hypot(s.x - x, s.y - y);
      if (far < (all.get(s.name) ?? Infinity)) all.set(s.name, far);
    }
    return all;
  };
  const stands = near(laid.spots);
  const seen = near(laid.scenery ?? []);
  const all = needs(layout);
  const by = (l: ReadonlyMap<string, number>): string[] =>
    all.filter((n) => l.has(n)).sort((a, b) => l.get(a)! - l.get(b)!);
  const others = all.filter((n) => !stands.has(n) && !seen.has(n));
  return {
    round: [...by(stands), ...others.filter((n) => !WATCHES.test(n))],
    rest: [...by(seen).filter((n) => !stands.has(n)), ...others.filter((n) => WATCHES.test(n))],
  };
}

let order = 0;

/** What the builders are at. */
const coming = new Map<string, Promise<void>>();
const called = (name: string, afar: boolean): string =>
  differs(name, afar) ? `${name} from afar` : name;

/** When something that was asked for (`fill`) is there. */
export const soon = (name: string, afar = false): Promise<void> =>
  coming.get(called(name, afar)) ?? Promise.resolve();

/** The same for some that somebody waits for now: they go before all the others. */
export function hurried(names: readonly string[], afar = false): Promise<void> {
  pressing = names;
  return Promise.all(names.map((n) => soon(n, afar))).then(() => undefined);
}
let pressing: readonly string[] = [];

/** How many worlds were built so far, and for which of them each thing was wanted last. */
let worlds = 0;
const wanted = new Map<string, number>();

/** Another world is to be built. Of `names`, all that is in it, what is here stays, and so does what
 * the world has that one comes from; the rest goes, as a phone has better use for the room. */
export function clears(names: readonly string[]): void {
  worlds++;
  for (const name of names) wanted.set(name, worlds);
  for (const [name, last] of wanted)
    if (last < worlds - 1) {
      things.delete(name);
      wanted.delete(name);
    }
}

/** When a builder is at something, by the how manieth it is that was asked for: the first one first, and
 * all of it before anything else. */
export type Rank = (nth: number) => number;
const FIRST: Rank = (nth) => nth - 1e6;

/** Have the builders make these, one after another and before all else (`rank`); `told` of each.
 * `afar`: as they look from there as well. */
export function fill(
  pool: Pool,
  names: readonly string[],
  told: () => void,
  afar = false,
  rank: Rank = FIRST,
): Promise<void> {
  const one = (name: string): Promise<void> => {
    if (isMade(name, afar)) {
      told();
      return Promise.resolve();
    }
    const what = called(name, afar);
    let made = coming.get(what);
    if (!made)
      coming.set(what, (made = makes(pool, name, afar, rank).finally(() => coming.delete(what))));
    return made.then(told);
  };
  return Promise.all(names.map(one)).then(() => undefined);
}

/** The job it is to make something of that name. */
export function jobOf(
  name: string,
  afar: boolean,
): Job & { kind: 'thing' | 'vehicle' | 'painted' } {
  if (name in THINGS) return { kind: 'thing', name, afar: differs(name, afar) };
  const [make, paint] = name.split('+') as [Make, Paint?];
  return paint ? { kind: 'painted', make, paint } : { kind: 'vehicle', make };
}

function makes(pool: Pool, name: string, afar: boolean, rank: Rank): Promise<void> {
  // what was asked for first is wanted first
  const nth = order++;
  return new Promise((ready) => {
    pool.do(
      jobOf(name, afar),
      (done) => {
        if ('vol' in done) things.set(name, { ...done, vol: volume(done.vol) });
        else vehicles.set(name, whole(done));
        ready();
      },
      () => (pressing.includes(name) ? -Infinity : rank(nth)),
    );
  });
}

/** What was a volume before it was sent here is one again. */
const volume = ({ sx, sy, sz, cells }: Volume): Volume => new Volume(sx, sy, sz, cells);

function whole({ vehicle, shaped, ...others }: Assembled): Assembled {
  const ours = new Map([...shaped].map(([v, s]) => [v, { ...s, vol: volume(v) }]));
  const vol = (v: Volume): Volume => ours.get(v)!.vol;
  return {
    vehicle: {
      ...vehicle,
      parts: vehicle.parts.map((p) => ({
        ...p,
        vol: vol(p.vol),
        ...(p.frames && { frames: p.frames.map(vol) }),
      })),
    },
    shaped: new Map([...ours.values()].map((s) => [s.vol, s])),
    ...others,
  };
}
