import { bite, march, type Bit, type Hit, type Root } from '../engine/breaking';
import { apply, scaling, mul, within, type Mat4 } from '../engine/math';
import { meshVolume } from '../engine/mesher';
import { PASS, type Handle, type Renderer } from '../engine/renderer';
import type { Volume } from '../engine/volume';
import type { Pool } from '../work/pool';

/** How a thing takes a blow from something that drives into it. */
export interface Kind {
  /** Nothing touches it; it gives way (a bush); it flies off whole (a crate); it stands (a tree). */
  readonly hold: 'none' | 'soft' | 'loose' | 'fixed';
  /** How heavy it is, a car being 1. Only for what flies off. */
  readonly mass?: number;
  /** It goes up in flames when it is shot. */
  readonly bursts?: boolean;
}

/** What many things that look the same share, for as long as they are whole. */
export interface Model {
  readonly name: string;
  readonly vol: Volume;
  readonly h: Handle;
  /** The same in coarse, for the picture from above; null when the fine one does for that too. */
  readonly rough: Handle | null;
  readonly count: number;
  readonly kind: Kind;
}

/** How many blocks to one of what is only looked at from far above. */
export const COARSE = 4;

export function makeModel(
  r: Renderer,
  name: string,
  vol: Volume,
  kind: Kind,
  small = false,
): Model {
  // from far above a big thing in coarse does as well
  const big = !small && Math.min(vol.sx, vol.sy) > 16;
  return {
    name,
    vol,
    h: r.upload(meshVolume(vol), small ? PASS.picture : big ? PASS.picture | PASS.sun : PASS.all),
    rough: big ? r.upload(meshVolume(vol.coarse(COARSE), { look: 0 }), PASS.above) : null,
    count: vol.count(),
    kind,
  };
}

const p = new Float64Array(3);
const q = new Float64Array(3);

/**
 * One thing of blocks in the world: a crate, a tree, a car's body, a piece knocked off something.
 * It shares its looks with the others of its kind until it is hurt; then it has blocks of its own.
 */
export class Solid {
  vol: Volume;
  h: Handle;
  rough: Handle | null;
  /** Its middle in the world, and how far it reaches from there. */
  x = 0;
  y = 0;
  z = 0;
  readonly reach: number;
  /** Blocks it has left. */
  left: number;
  /** Whether its blocks and its picture are its own by now. */
  own = false;
  gone = false;
  busy = false;
  stale = false;
  /** Which way it was last hit, and when it may give way again. */
  blowX = 0;
  blowY = 0;
  cool = 0;

  constructor(
    readonly model: Model,
    public m: Mat4,
  ) {
    ({ vol: this.vol, h: this.h, rough: this.rough, count: this.left } = model);
    this.reach = model.h.reach;
    this.moved();
  }

  /** Called when `m` changed: where its middle is now. */
  moved(): void {
    [this.x, this.y, this.z] = apply(this.m, this.model.h.middle);
  }

  /** A place in the world in its own blocks. The array given back is used again by the next call. */
  local(x: number, y: number, z: number, out = p): Float64Array {
    return within(this.m, x, y, z, out);
  }

  /** Whether there is a block of it at a place in the world. */
  at(x: number, y: number, z: number): boolean {
    this.local(x, y, z);
    return this.vol.get(Math.floor(p[0]!), Math.floor(p[1]!), Math.floor(p[2]!)) !== 0;
  }

  /** The first of its blocks on the way from one place in the world to another. */
  way(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Hit | null {
    // not even near it: most ways end here
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const l = dx * dx + dy * dy + dz * dz || 1;
    const t = Math.max(
      0,
      Math.min(1, ((this.x - ax) * dx + (this.y - ay) * dy + (this.z - az) * dz) / l),
    );
    const far =
      (ax + dx * t - this.x) ** 2 + (ay + dy * t - this.y) ** 2 + (az + dz * t - this.z) ** 2;
    if (far > this.reach * this.reach) return null;
    this.local(ax, ay, az, p);
    this.local(bx, by, bz, q);
    return march(this.vol, p[0]!, p[1]!, p[2]!, q[0]!, q[1]!, q[2]!);
  }

  /**
   * Take a ball of blocks out of it round a place in the world. `out` is told where in the world
   * each block was and what it was made of. Gives back how many went.
   */
  bite(
    x: number,
    y: number,
    z: number,
    r: number,
    out?: (x: number, y: number, z: number, m: number) => void,
  ): number {
    if (this.gone) return 0;
    this.local(x, y, z);
    const [a, b, c] = [p[0]!, p[1]!, p[2]!];
    const { sx, sy, sz } = this.vol;
    if (a < -r || b < -r || c < -r || a > sx + r || b > sy + r || c > sz + r) return 0;
    if (!this.own) {
      this.own = true;
      this.vol = this.vol.clone();
    }
    const { m } = this;
    const n = bite(this.vol, a, b, c, r, (i, j, k, stuff) => {
      if (!out) return;
      const [u, v, w] = [i + 0.5, j + 0.5, k + 0.5];
      out(
        m[0]! * u + m[4]! * v + m[8]! * w + m[12]!,
        m[1]! * u + m[5]! * v + m[9]! * w + m[13]!,
        m[2]! * u + m[6]! * v + m[10]! * w + m[14]!,
        stuff,
      );
    });
    this.left -= n;
    return n;
  }

  draw(r: Renderer): void {
    r.draw(this.h, this.m);
    if (this.rough) r.draw(this.rough, mul(this.m, COARSER));
  }

  /** Give its own picture back to the renderer: it is not drawn any more. */
  free(r: Renderer): void {
    this.gone = true;
    if (this.h !== this.model.h) r.release(this.h);
    if (this.rough && this.rough !== this.model.rough) r.release(this.rough);
  }

  /** Every block it ever lost is back: it is what its model is again. */
  renew(r: Renderer): void {
    this.free(r);
    const { model } = this;
    ({ vol: this.vol, h: this.h, rough: this.rough, count: this.left } = model);
    this.own = this.gone = this.busy = this.stale = false;
  }
}

const COARSER = scaling(COARSE);

/** What fell off something: its blocks, and where they are in the world. */
export type Fell = (bit: Bit, from: Solid) => void;

/**
 * Has things that were hit looked over by the builders and puts what comes back in place: the new
 * picture of what is left, the pieces that came away. A thing is looked over by one builder at a
 * time; hit again meanwhile, it goes round once more.
 */
export class Mender {
  constructor(
    private readonly r: Renderer,
    private readonly pool: Pool,
    private readonly fell: Fell,
    private readonly crumb: (x: number, y: number, z: number, m: number) => void,
  ) {}

  mend(s: Solid, root: Root): void {
    if (s.gone) return;
    if (s.busy) {
      s.stale = true;
      return;
    }
    s.busy = true;
    s.stale = false;
    const { vol } = s;
    const size = [vol.sx, vol.sy, vol.sz] as const;
    this.pool.do(
      { kind: 'settle', cells: vol.cells.slice(), size, root, coarse: s.rough ? COARSE : 0 },
      (done) => {
        // it is gone meanwhile, or whole again
        if (s.gone || s.vol !== vol) return;
        s.busy = false;
        // take out here what came away there
        let off = 0;
        const clear = (i: number): number => {
          const m = vol.cells[i]!;
          if (m) off++;
          vol.cells[i] = 0;
          return m;
        };
        for (const b of done.bits)
          for (let i = 0, z = 0; z < b.size[2]; z++)
            for (let y = 0; y < b.size[1]; y++)
              for (let x = 0; x < b.size[0]; x++, i++)
                if (b.cells[i]) clear(vol.index(x + b.at[0], y + b.at[1], z + b.at[2]));
        for (const i of done.crumbs) {
          const at = [i % vol.sx, Math.floor(i / vol.sx) % vol.sy, Math.floor(i / vol.sx / vol.sy)];
          const m = clear(i);
          if (m) this.crumb(...apply(s.m, [at[0]! + 0.5, at[1]! + 0.5, at[2]! + 0.5]), m);
        }
        s.left -= off;
        const old = [s.h, s.rough];
        const { model } = s;
        // it keeps its own blocks' middle, or it would jump on the screen
        s.h = done.mesh
          ? this.r.upload(done.mesh, model.h.passes)
          : this.r.upload(NOTHING, model.h.passes);
        if (s.rough) s.rough = this.r.upload(done.rough ?? NOTHING, PASS.above);
        for (const h of old) if (h && h !== model.h && h !== model.rough) this.r.release(h);
        for (const b of done.bits) this.fell(b, s);
        if (!done.count) s.gone = true;
        else if (s.stale) this.mend(s, root);
      },
    );
  }
}

const NOTHING = {
  quads: new Uint32Array(0),
  quadCount: 0,
  faces: new Uint8Array(0),
  faceCount: 0,
  size: [1, 1, 1],
} as const;
