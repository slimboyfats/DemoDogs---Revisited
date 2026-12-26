import type { Handle, Renderer } from '../engine/renderer';
import type { Volume } from '../engine/volume';
import {
  chain,
  hung,
  moved,
  mul,
  rotation,
  translation,
  type Mat4,
  type Vec3,
} from '../engine/math';
import type { Part, Vehicle } from '../models/kit';
import type { Pose } from '../models/place';
import type { Assembled } from '../work/jobs';
import { letGo, makeModel, Solid, type Model } from '../world/solid';
import { GUNS } from './seats';

/** What vehicles of one make share while they are whole. */
export interface Stock {
  /** What it is among all the makes there are: `called` in stocks.ts. */
  readonly of: string;
  readonly vehicle: Vehicle;
  readonly models: readonly Model[];
  /** The later pictures of parts that run round, a track's links. */
  readonly frames: readonly (readonly Handle[])[];
}

/** `under`: the same make without its coat of paint, for one that has one. */
export function makeStock(
  r: Renderer,
  { vehicle, shaped }: Assembled,
  of: string,
  under?: Vehicle,
): Stock {
  const seen = new Map<Volume, Model>();
  const model = (name: string, v: Volume, finer = '', plain?: Volume): Model => {
    let m = seen.get(v);
    if (!m) {
      m = makeModel(r, name, shaped.get(v)!, { hold: 'loose' }, 1, plain, finer);
      seen.set(v, m);
    }
    return m;
  };
  const { parts } = vehicle;
  let n = parts.length;
  return {
    ...{ of, vehicle },
    models: parts.map((p, i) => model(p.name, p.vol, partOf(of, i), under?.parts[i]!.vol)),
    frames: parts.map((p) => (p.frames ?? []).map((v) => model(p.name, v, partOf(of, n++)).h)),
  };
}

/** What one picture of a make is called where others are made of it (game/fines.ts), the `i`th of them
 * (`picturesOf` in models/kit.ts): the first of those that look the same speaks for all of them. */
export const partOf = (make: string, i: number): string => `${make}#${i}`;

/** Nobody drives any of these any more, nor will. */
export function dropStock(r: Renderer, { models, frames }: Stock): void {
  const all = new Set<Handle>(frames.flat());
  for (const { h, rough, distant } of new Set(models)) {
    all.add(h);
    if (rough) all.add(rough);
    letGo(r, distant);
  }
  for (const h of all) r.release(h);
}

/** One part of a vehicle on the road: it has blocks to lose, and can come off. */
export class RigPart extends Solid {
  readonly joint: Mat4 = translation(0, 0, 0);
  /** From a place about its vehicle, as that stands there still and level, to the same place in this part:
   * in its own blocks, and as seen from the joint it turns about. */
  readonly inside: Mat4;
  private readonly within: Mat4;
  /** Left at home: it is not there, and does not come back. */
  off = false;

  constructor(
    model: Model,
    readonly part: Part,
    readonly on: RigPart | null,
    public frames: readonly Handle[],
  ) {
    super(model, translation(0, 0, 0));
    const { at, pivot, flip } = part;
    this.within = chain(
      rotation(2, flip ? -Math.PI : 0),
      translation(-at[0], -at[1], -at[2]),
      on?.within ?? translation(0, 0, 0),
    );
    this.inside = chain(translation(...pivot), this.within);
  }
}

const NONE: Vec3 = [0, 0, 0];

/** A vehicle's parts, each hung where it belongs. */
export class Rig {
  readonly parts: readonly RigPart[];
  private readonly named: ReadonlyMap<string, RigPart>;

  constructor(stock: Stock) {
    const parts: RigPart[] = [];
    stock.vehicle.parts.forEach((p, i) => {
      const on = p.on ? parts.find((o) => o.part.name === p.on)! : null;
      parts.push(new RigPart(stock.models[i]!, p, on, stock.frames[i]!));
    });
    this.parts = parts;
    this.named = new Map(parts.map((p) => [p.part.name, p]));
  }

  part(name: string): RigPart {
    return this.named.get(name)!;
  }

  /** All of it is painted in another way. */
  wears({ models, frames }: Stock): void {
    for (const [i, p] of this.parts.entries()) {
      p.wears(models[i]!);
      p.frames = frames[i]!;
    }
  }

  /** Where nobody shoots, cars come without their guns. */
  bare(): void {
    for (const p of this.parts) if (GUNS.has(p.part.name)) p.off = p.gone = true;
    this.prune();
  }

  /** What hangs on a part that is gone is gone with it. */
  prune(): void {
    for (const s of this.parts) if (s.on?.gone) s.gone = true;
  }

  /** Put every part in its place: the vehicle at `at`, its parts turned by `pose`, moved up by `lift`. */
  place(at: Mat4, pose: Pose, lift: Readonly<Record<string, number>> = {}): void {
    this.prune();
    for (const s of this.parts) {
      if (s.gone) continue;
      const { part: p } = s;
      const t = pose[p.name] ?? NONE;
      const left = p.flip ?? false;
      hung(
        s.on ? s.on.joint : at,
        p.at[0],
        p.at[1],
        p.at[2] + (lift[p.name] ?? 0),
        t[0],
        left ? -t[1] : t[1],
        t[2] + (left ? Math.PI : 0),
        s.joint,
      );
      moved(s.joint, -p.pivot[0], -p.pivot[1], -p.pivot[2], s.m);
      s.moved();
    }
    this.at = at;
  }

  private at: Mat4 = translation(0, 0, 0);

  /** Whatever is bolted on to a part goes where that goes, and turns and tips as it does: this takes a place
   * about the vehicle, as it stands there still and level, to where that is now. */
  bolts(name: string, out: Mat4): Mat4 {
    const p = this.part(name);
    return mul(p.m, p.inside, out);
  }

  /** Where a part belongs, whether it is there or not. */
  hang({ part: p, on }: RigPart): Mat4 {
    return chain(
      on ? this.hang(on) : this.at,
      on ? translation(...on.part.pivot) : translation(0, 0, 0),
      translation(...p.at),
      rotation(2, p.flip ? Math.PI : 0),
      translation(-p.pivot[0], -p.pivot[1], -p.pivot[2]),
    );
  }

  /** `ran`: how far each part with later pictures has run, in pictures. `but`: without the dog in it, as
   * there is another one to be seen (pups.ts). */
  draw(r: Renderer, ran: Readonly<Record<string, number>> = {}, but = false): void {
    for (const s of this.parts) {
      if (s.gone || (but && s.part.name === 'dog')) continue;
      const n = s.frames.length + 1;
      const f = ((Math.floor(ran[s.part.name] ?? 0) % n) + n) % n;
      // one that was hit has only the picture of itself as it is now
      if (f > 0 && !s.own) r.draw(s.frames[f - 1]!, s.m);
      else s.draw(r);
    }
  }
}
