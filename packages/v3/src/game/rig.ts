import type { Handle, Renderer } from '../engine/renderer';
import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import { meshVolume } from '../engine/mesher';
import type { Part, Vehicle } from '../models/kit';
import type { Pose } from '../models/place';
import { makeModel, Solid, type Model } from '../world/solid';

/** What vehicles of one make share while they are whole. */
export interface Stock {
  readonly vehicle: Vehicle;
  readonly models: readonly Model[];
  /** The later pictures of parts that run round, a track's links. */
  readonly frames: readonly (readonly Handle[])[];
}

export function makeStock(r: Renderer, vehicle: Vehicle): Stock {
  const seen = new Map<unknown, Model>();
  return {
    vehicle,
    models: vehicle.parts.map((p) => {
      let m = seen.get(p.vol);
      if (!m) seen.set(p.vol, (m = makeModel(r, p.name, p.vol, { hold: 'loose' })));
      return m;
    }),
    frames: vehicle.parts.map((p) => (p.frames ?? []).map((v) => r.upload(meshVolume(v)))),
  };
}

/** One part of a vehicle on the road: it has blocks to lose, and can come off. */
export class RigPart extends Solid {
  joint: Mat4;

  constructor(
    model: Model,
    readonly part: Part,
    readonly on: RigPart | null,
    readonly frames: readonly Handle[],
  ) {
    super(model, translation(0, 0, 0));
    this.joint = this.m;
  }
}

const NONE: Vec3 = [0, 0, 0];

/** A vehicle's parts, each hung where it belongs. */
export class Rig {
  readonly parts: readonly RigPart[];

  constructor(stock: Stock) {
    const parts: RigPart[] = [];
    stock.vehicle.parts.forEach((p, i) => {
      const on = p.on ? parts.find((o) => o.part.name === p.on)! : null;
      parts.push(new RigPart(stock.models[i]!, p, on, stock.frames[i]!));
    });
    this.parts = parts;
  }

  part(name: string): RigPart {
    return this.parts.find((p) => p.part.name === name)!;
  }

  /** Put every part in its place: the vehicle at `at`, its parts turned by `pose`, moved up by `lift`. */
  place(at: Mat4, pose: Pose, lift: Readonly<Record<string, number>> = {}): void {
    for (const s of this.parts) {
      if (s.gone) continue;
      if (s.on?.gone) {
        s.gone = true;
        continue;
      }
      const { part: p } = s;
      const t = pose[p.name] ?? NONE;
      const left = p.flip ?? false;
      s.joint = chain(
        s.on ? s.on.joint : at,
        translation(p.at[0], p.at[1], p.at[2] + (lift[p.name] ?? 0)),
        rotation(2, t[2] + (left ? Math.PI : 0)),
        rotation(1, left ? -t[1] : t[1]),
        rotation(0, t[0]),
      );
      s.m = chain(s.joint, translation(-p.pivot[0], -p.pivot[1], -p.pivot[2]));
      s.moved();
    }
    this.at = at;
  }

  private at: Mat4 = translation(0, 0, 0);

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

  /** `ran`: how far each part with later pictures has run, in pictures. */
  draw(r: Renderer, ran: Readonly<Record<string, number>> = {}): void {
    for (const s of this.parts) {
      if (s.gone) continue;
      const n = s.frames.length + 1;
      const f = ((Math.floor(ran[s.part.name] ?? 0) % n) + n) % n;
      // one that was hit has only the picture of itself as it is now
      if (f > 0 && !s.own) r.draw(s.frames[f - 1]!, s.m);
      else s.draw(r);
    }
  }
}
