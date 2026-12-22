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
  /** Four numbers a rectangle. The third counts faces from the mesh's own first. */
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

export function meshVolume(
  vol: Volume,
  { pad = 0, floor = true, look = STEPS.length }: MeshOptions = {},
): Mesh {
  const { cells } = vol;
  const layer = vol.sx * vol.sy;
  let top = vol.sz;
  while (top > 0 && !cells.subarray((top - 1) * layer, top * layer).some((c) => c !== 0)) top--;
  const size = [vol.sx, vol.sy, vol.sz] as const;
  const stride = [1, vol.sx, vol.sx * vol.sy] as const;
  const quads: number[] = [];
  const faces: number[] = [];
  const solid = (p: readonly number[]): boolean =>
    p[0]! >= 0 &&
    p[1]! >= 0 &&
    p[2]! >= 0 &&
    p[0]! < size[0] &&
    p[1]! < size[1] &&
    p[2]! < size[2] &&
    cells[p[0]! + p[1]! * stride[1] + p[2]! * stride[2]] !== 0;

  const rays = look > 3 ? RAYS : LOW_RAYS;
  const p = [0, 0, 0];
  const q = [0, 0, 0];

  /** How much of the sky a face sees past the rest of its own thing, 0 to 255. */
  const sky = (axis: number, sign: number, u: number, v: number): number => {
    let open = 0;
    let all = 0;
    for (const [up, ru, rv] of rays) {
      let seen = 1;
      for (let i = 0; i < look; i++) {
        const d = STEPS[i]!;
        const n = p[axis]! + 0.5 + sign * (0.5 + up * d);
        const a = p[u]! + 0.5 + ru * d;
        const b = p[v]! + 0.5 + rv * d;
        if (n < 0 || n >= size[axis]! || a < 0 || b < 0 || a >= size[u]! || b >= size[v]!) break;
        // above everything there is only sky
        if (axis === 2 && sign === 1 && n >= top) break;
        const c =
          Math.floor(n) * stride[axis]! + Math.floor(a) * stride[u]! + Math.floor(b) * stride[v]!;
        if (cells[c]) {
          seen = Math.min(1, (d - 1) / 16);
          break;
        }
      }
      open += seen * up;
      all += up;
    }
    return Math.round((open / all) * 255);
  };

  const from = [pad, pad, 0] as const;
  const to = [vol.sx - pad, vol.sy - pad, top] as const;
  DIRS.forEach(({ axis, sign, u, v }, dir) => {
    if (!floor && dir === 5) return;
    const nu = to[u];
    const nv = to[v];
    const mask = new Uint8Array(nu * nv);
    for (let d = from[axis]; d < to[axis]; d++) {
      let any = false;
      for (let b = from[v]; b < nv; b++)
        for (let a = from[u]; a < nu; a++) {
          const i = d * stride[axis] + a * stride[u] + b * stride[v];
          const out = d + sign;
          const open =
            cells[i] !== 0 &&
            (out < 0 || out >= size[axis] || cells[i + sign * stride[axis]] === 0);
          mask[a + b * nu] = open ? 1 : 0;
          any ||= open;
        }
      if (!any) continue;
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
          p[axis] = d;
          p[u] = a;
          p[v] = b;
          quads.push(
            ((p[0]! - pad) | ((p[1]! - pad) << 10) | (p[2]! << 20)) >>> 0,
            (w | (h << 10) | (dir << 20)) >>> 0,
            faces.length / 4,
            0,
          );
          for (let j = 0; j < h; j++)
            for (let k = 0; k < w; k++) {
              mask[a + k + (b + j) * nu] = 0;
              p[u] = a + k;
              p[v] = b + j;
              // the eight cells round it, one step out: what stands there darkens its corners
              q[axis] = d + sign;
              let ring = 0;
              for (let n = 0; n < 9; n++) {
                q[u] = p[u]! + (n % 3) - 1;
                q[v] = p[v]! + Math.floor(n / 3) - 1;
                if (solid(q)) ring |= 1 << n;
              }
              const corner = (s1: number, s2: number, c: number): number => {
                const e = (ring >> s1) & 1;
                const f = (ring >> s2) & 1;
                return e && f ? 3 : e + f + ((ring >> c) & 1);
              };
              const dark =
                corner(3, 1, 0) |
                (corner(5, 1, 2) << 2) |
                (corner(3, 7, 6) << 4) |
                (corner(5, 7, 8) << 6);
              q[axis] = d;
              const edge = (du: number, dv: number, n: number): number => {
                if ((ring >> n) & 1) return 2;
                q[u] = p[u]! + du;
                q[v] = p[v]! + dv;
                return solid(q) ? 0 : 1;
              };
              const edges =
                edge(-1, 0, 3) |
                (edge(1, 0, 5) << 2) |
                (edge(0, -1, 1) << 4) |
                (edge(0, 1, 7) << 6);
              faces.push(
                cells[p[0]! + p[1]! * stride[1] + p[2]! * stride[2]]!,
                dark,
                // on open ground what does not touch a face hardly shades it
                look <= 3 && !ring ? 255 : sky(axis, sign, u, v),
                edges,
              );
            }
          p[u] = a;
          p[v] = b;
        }
    }
  });
  return {
    quads: new Uint32Array(quads),
    quadCount: quads.length / 4,
    faces: new Uint8Array(faces),
    faceCount: faces.length / 4,
    size: [vol.sx - pad * 2, vol.sy - pad * 2, top],
  };
}
