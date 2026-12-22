import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Handle, Renderer } from '../engine/renderer';
import { meshVolume } from '../engine/mesher';
import type { Vehicle } from './kit';

/** How a vehicle's own parts are turned, by name: about x, y and z, in radians. */
export type Pose = Readonly<Record<string, Vec3>>;

/** A vehicle that lies ready to be drawn. */
export class Built {
  private readonly handles: Handle[];

  constructor(
    r: Renderer,
    readonly vehicle: Vehicle,
  ) {
    const seen = new Map<unknown, Handle>();
    this.handles = vehicle.parts.map((p) => {
      let h = seen.get(p.vol);
      if (!h) seen.set(p.vol, (h = r.upload(meshVolume(p.vol))));
      return h;
    });
  }

  draw(r: Renderer, at: Mat4, pose: Pose = {}): void {
    const placed = new Map<string, Mat4>();
    this.vehicle.parts.forEach((p, i) => {
      const t = pose[p.name] ?? [0, 0, 0];
      const left = p.flip ?? false;
      const joint = chain(
        p.on ? placed.get(p.on)! : at,
        translation(...p.at),
        rotation(2, t[2] + (left ? Math.PI : 0)),
        rotation(1, left ? -t[1] : t[1]),
        rotation(0, t[0]),
      );
      placed.set(p.name, joint);
      r.draw(this.handles[i]!, chain(joint, translation(-p.pivot[0], -p.pivot[1], -p.pivot[2])));
    });
  }
}
