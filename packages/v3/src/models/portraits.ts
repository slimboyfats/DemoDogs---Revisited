import { portrait, type Angle } from '../engine/portrait';
import { apply, chain, identity, rotation, translation, type Mat4 } from '../engine/math';
import { Volume } from '../engine/volume';
import { GARAGE, type Make } from '../game/garage';
import { prizeOf, type Hat, type Horn, type Paint, type Prize, type Trail } from '../game/prizes';
import { CHARMS } from './charms';
import { gift } from './gift';
import { WORN } from './hats';
import type { Vehicle } from './kit';
import { coated } from './paints';

/**
 * What each thing there is to win looks like where one picks what to wear: a hat as it is, a coat of
 * paint on what one drives, and for a trail and a horn what stands for them.
 */

/** Who it is painted for: what that is, or what something new comes in, and on what vehicle; nothing: that in
 * its own colours. */
export interface Sitter {
  readonly of: Prize | 'gift' | null;
  readonly make: Make;
}

const HAT: Angle = { turn: 0.62, up: 0.42 };
const CHARM: Angle = { turn: 0.5, up: 0.4 };
const DRIVEN: Angle = { turn: 0.66, up: 0.46 };
const GIFT: Angle = { turn: 0.62, up: 0.36 };
/** Not seen from their side. */
const TURNED: ReadonlySet<Prize> = new Set(['duck']);
/** Left at home where nobody shoots. */
const GUNS: ReadonlySet<string> = new Set(['gun', 'pod']);

/** All of a vehicle in one piece, as it stands there. */
export function whole({ parts, size }: Vehicle): Volume {
  const [long, wide, high] = size;
  // some of them have more about them than their size says
  const more = 24;
  const v = new Volume(long + more * 2, wide + more * 2, high + more);
  const mid = translation(long / 2 + more, wide / 2 + more, 0);
  const joints = new Map<string, Mat4>();
  for (const p of parts) {
    const on = p.on ? joints.get(p.on) : identity();
    // what hangs on something that is not there is not there either
    if (GUNS.has(p.name) || !on) continue;
    const joint = chain(on, translation(...p.at), rotation(2, p.flip ? Math.PI : 0));
    joints.set(p.name, joint);
    const m = chain(mid, joint, translation(-p.pivot[0], -p.pivot[1], -p.pivot[2]));
    p.vol.paint((x, y, z, was) => {
      const [a, b, c] = apply(m, [x, y, z]);
      v.set(Math.floor(a), Math.floor(b), Math.floor(c), was);
      return was;
    });
  }
  return v;
}

/** The one that sat last: all its coats of paint are looked at one after another. */
let last: { make: Make; vehicle: Vehicle } | null = null;
function sits({ of, make }: Sitter): Volume {
  if (last?.make !== make) last = { make, vehicle: GARAGE[make].model() };
  const { vehicle } = last;
  return whole(of ? coated(vehicle, make, of as Paint) : vehicle);
}

/** Its picture, `w` by `h` points, `line` broad the line round it. */
export function portrayed(who: Sitter, w: number, h: number, line: number): Uint8ClampedArray {
  const { of, make } = who;
  if (of === 'gift') return portrait(gift(), w, h, GIFT, line);
  const sort = of ? prizeOf(of).sort : 'paint';
  if (sort === 'paint') return portrait(sits(who), w, h, DRIVEN, line);
  if (sort === 'hat') return portrait(WORN[`hat-${of as Hat}`]!(), w, h, HAT, line);
  const charm = CHARMS[of as Trail | Horn](make);
  return portrait(charm, w, h, TURNED.has(of!) ? HAT : CHARM, line);
}
