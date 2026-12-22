import { ORDER } from './facing';
import type { Volume } from './volume';

/**
 * Turns blocks into faces to draw. Faces that lie in one plane are joined into as few rectangles
 * as will do, whatever they are made of; what each block's face looks like goes into a list beside
 * them, one entry a face, which the shader looks up. So a car's flank is a handful of rectangles
 * and still shows every block, and a hole shot in it only needs that list and those rectangles again.
 *
 * A rectangle (four numbers): place (10 bits an axis), size and direction, where its faces start.
 * A face (four bytes): material; how dark its four corners are (2 bits each); how much sky it sees;
 * what its four edges are (2 bits each: 0 goes on flat, 1 an outer edge, 2 an inner corner).
 */
export interface Mesh {
  /** Four numbers a rectangle, side by side (`ORDER`). The third counts faces from the mesh's own
   * first. */
  readonly quads: Uint32Array;
  readonly quadCount: number;
  /** Four bytes a face. */
  readonly faces: Uint8Array;
  readonly faceCount: number;
  readonly size: readonly [number, number, number];
}

/** For each direction: its normal's axis and sign, and the axes its rectangles run along (u × v = n). */
export const DIRS = [
  { axis: 0, sign: 1, u: 1, v: 2 },
  { axis: 0, sign: -1, u: 2, v: 1 },
  { axis: 1, sign: 1, u: 2, v: 0 },
  { axis: 1, sign: -1, u: 0, v: 2 },
  { axis: 2, sign: 1, u: 0, v: 1 },
  { axis: 2, sign: -1, u: 1, v: 0 },
] as const;

/** How far out a face looks for something in the way of its light. */
const STEPS = [1.1, 2.1, 3.2, 4.6, 6.6, 9.5, 13.5];

/** Rays over the half-dome a face looks out on: along its normal, u and v, weighed by the cosine. */
const RAYS: readonly (readonly [number, number, number])[] = (() => {
  const out: [number, number, number][] = [[1, 0, 0]];
  for (const [up, n, twist] of [
    [0.78, 6, 0],
    [0.4, 8, 0.4],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + twist) / n) * Math.PI * 2;
      const r = Math.sqrt(1 - up * up);
      out.push([up, Math.cos(a) * r, Math.sin(a) * r]);
    }
  return out;
})();

/** The low ones alone, for ground that only has small bumps on it. */
const LOW_RAYS = [RAYS[0]!, ...RAYS.slice(7)];

export interface MeshOptions {
  /**
   * How many cells round the sides (x and y) belong to the neighbours: they stand in the light and
   * close off the edges, but get no faces. The mesh's corner is the first cell that is its own.
   */
  readonly pad?: number;
  /** Leave out the faces that look down, for what lies on the ground for good. */
  readonly floor?: boolean;
  /** How many steps out to look for what is in the way of the light: fewer is quicker. */
  readonly look?: number;
}

/** A list of numbers that grows by doubling: much quicker than an array for the many a mesh has. */
class Growing<T extends Uint32Array | Uint8Array> {
  n = 0;
  constructor(
    private readonly make: (n: number) => T,
    public all: T = make(1024),
  ) {}

  add(a: number, b: number, c: number, d: number): void {
    if (this.n + 4 > this.all.length) {
      const more = this.make(this.all.length * 2);
      more.set(this.all);
      this.all = more;
    }
    const { all, n } = this;
    all[n] = a;
    all[n + 1] = b;
    all[n + 2] = c;
    all[n + 3] = d;
    this.n += 4;
  }

  get done(): T {
    return this.all.slice(0, this.n) as T;
  }
}

/** The cells the rays go through, step by step, seen from a face: along its normal, u and v. */
const paths = new Map<string, Int8Array>();
function pathsOf(sign: number, look: number, rays: typeof RAYS): Int8Array {
  const key = `${sign},${look}`;
  let l = paths.get(key);
  if (!l) {
    l = new Int8Array(rays.length * look * 3);
    let o = 0;
    for (const [up, ru, rv] of rays)
      for (let i = 0; i < look; i++) {
        const d = STEPS[i]!;
        l[o++] = Math.floor(0.5 + sign * (0.5 + up * d));
        l[o++] = Math.floor(0.5 + ru * d);
        l[o++] = Math.floor(0.5 + rv * d);
      }
    paths.set(key, l);
  }
  return l;
}

export function meshVolume(
  vol: Volume,
  { pad = 0, floor = true, look = STEPS.length }: MeshOptions = {},
): Mesh {
  const { cells } = vol;
  const layer = vol.sx * vol.sy;
  let top = vol.sz;
  while (top > 0 && !cells.subarray((top - 1) * layer, top * layer).some((c) => c !== 0)) top--;
  // the lowest layers of the ground are blocks through and through: nothing to see there
  let low = 0;
  if (pad && !floor) {
    while (low < top && !cells.subarray(low * layer, (low + 1) * layer).includes(0)) low++;
    low = Math.max(0, low - 1);
  }
  const size = [vol.sx, vol.sy, vol.sz] as const;
  const stride = [1, vol.sx, layer] as const;
  const quads = new Growing((n) => new Uint32Array(n));
  const faces = new Growing((n) => new Uint8Array(n));
  const rays = look > 3 ? RAYS : LOW_RAYS;
  let all = 0;
  for (const [up] of rays) all += up;

  const from = [pad, pad, low] as const;
  const to = [vol.sx - pad, vol.sy - pad, top] as const;
  const corner = [0, 0, 0];
  for (const dir of ORDER) {
    if (!floor && dir === 5) continue;
    const { axis, sign, u, v } = DIRS[dir];
    const nu = to[u];
    const nv = to[v];
    const [zn, zu, zv] = [size[axis], size[u], size[v]];
    const [sn, su, sv] = [stride[axis], stride[u], stride[v]];
    const path = pathsOf(sign, look, rays);
    // above everything there is only sky
    const roof = axis === 2 && sign === 1 ? Math.min(top, zn) : zn;

    /** How much of the sky a face sees past the rest of its own thing, 0 to 255. */
    const sky = (n0: number, a0: number, b0: number): number => {
      let open = 0;
      for (let k = 0, o = 0; k < rays.length; k++) {
        let seen = 1;
        for (let i = 0, q = o; i < look; i++, q += 3) {
          const n = n0 + path[q]!;
          const a = a0 + path[q + 1]!;
          const b = b0 + path[q + 2]!;
          if (n < 0 || n >= roof || a < 0 || b < 0 || a >= zu || b >= zv) break;
          if (cells[n * sn + a * su + b * sv]) {
            seen = Math.min(1, (STEPS[i]! - 1) / 16);
            break;
          }
        }
        o += look * 3;
        open += seen * rays[k]![0];
      }
      return Math.round((open / all) * 255);
    };

    const mask = new Uint8Array(nu * nv);
    for (let d = from[axis]; d < to[axis]; d++) {
      let any = 0;
      const out = d + sign;
      const beyond = out < 0 || out >= zn;
      const next = sign * sn;
      for (let b = from[v]; b < nv; b++) {
        let i = d * sn + from[u] * su + b * sv;
        for (let a = from[u]; a < nu; a++, i += su)
          any |= mask[a + b * nu] = cells[i] && (beyond || !cells[i + next]) ? 1 : 0;
      }
      if (!any) continue;
      /** Whether there is a block at a place in the layer in front of the faces, or in their own. */
      const at = (n: number, a: number, b: number): number =>
        n < 0 || n >= zn || a < 0 || b < 0 || a >= zu || b >= zv
          ? 0
          : cells[n * sn + a * su + b * sv]
            ? 1
            : 0;
      for (let b = from[v]; b < nv; b++)
        for (let a = from[u]; a < nu; a++) {
          if (!mask[a + b * nu]) continue;
          let w = 1;
          while (a + w < nu && mask[a + w + b * nu]) w++;
          let h = 1;
          grow: while (b + h < nv) {
            for (let k = 0; k < w; k++) if (!mask[a + k + (b + h) * nu]) break grow;
            h++;
          }
          corner[axis] = d;
          corner[u] = a;
          corner[v] = b;
          quads.add(
            ((corner[0]! - pad) | ((corner[1]! - pad) << 10) | (corner[2]! << 20)) >>> 0,
            (w | (h << 10) | (dir << 20)) >>> 0,
            faces.n / 4,
            0,
          );
          for (let j = b; j < b + h; j++)
            for (let k = a; k < a + w; k++) {
              mask[k + j * nu] = 0;
              // the eight cells round it, one step out: what stands there darkens its corners
              const sw = at(out, k - 1, j - 1);
              const s = at(out, k, j - 1);
              const se = at(out, k + 1, j - 1);
              const e = at(out, k + 1, j);
              const ne = at(out, k + 1, j + 1);
              const n = at(out, k, j + 1);
              const nw = at(out, k - 1, j + 1);
              const we = at(out, k - 1, j);
              const ring = sw | s | se | e | ne | n | nw | we;
              const dark = ring
                ? (we & s ? 3 : we + s + sw) |
                  ((e & s ? 3 : e + s + se) << 2) |
                  ((we & n ? 3 : we + n + nw) << 4) |
                  ((e & n ? 3 : e + n + ne) << 6)
                : 0;
              // each side: 2 where a wall goes up from it, 1 where it is the edge of a drop
              const edges =
                (we ? 2 : 1 - at(d, k - 1, j)) |
                ((e ? 2 : 1 - at(d, k + 1, j)) << 2) |
                ((s ? 2 : 1 - at(d, k, j - 1)) << 4) |
                ((n ? 2 : 1 - at(d, k, j + 1)) << 6);
              faces.add(
                cells[d * sn + k * su + j * sv]!,
                dark,
                // on open ground what does not touch a face hardly shades it
                look <= 3 && !ring ? 255 : sky(d, k, j),
                edges,
              );
            }
        }
    }
  }
  return {
    quads: quads.done,
    quadCount: quads.n / 4,
    faces: faces.done,
    faceCount: faces.n / 4,
    size: [vol.sx - pad * 2, vol.sy - pad * 2, top],
  };
}
