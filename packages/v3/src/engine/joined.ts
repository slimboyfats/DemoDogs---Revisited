import { ORDER, sidesOf } from './facing';
import type { Mesh } from './mesher';

/** One of the many that are put together: what it looks like, where its corner goes, and a number of
 * its own, 1 to 255, by which the shaders tell it from the others. */
export interface Placed {
  readonly mesh: Mesh;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly own: number;
}

/** Many small meshes as one of a `size`. Those that look alike share their faces, so a thousand of a
 * few kinds are little more than a list of rectangles; and in the fourth number of each of those is
 * whose it is. */
export function joined(l: readonly Placed[], size: Mesh['size']): Mesh {
  const kinds = new Map<Mesh, { base: number; sides: readonly number[] }>();
  // (some may be the same but for a side that is not there: those have their faces in common)
  const bases = new Map<Uint8Array, number>();
  let faceCount = 0;
  let quadCount = 0;
  for (const { mesh } of l) {
    quadCount += mesh.quadCount;
    if (kinds.has(mesh)) continue;
    let base = bases.get(mesh.faces);
    if (base === undefined) {
      bases.set(mesh.faces, (base = faceCount));
      faceCount += mesh.faceCount;
    }
    kinds.set(mesh, { base, sides: sidesOf(mesh.quads) });
  }
  const faces = new Uint8Array(faceCount * 4);
  for (const [own, base] of bases) faces.set(own, base * 4);
  const quads = new Uint32Array(quadCount * 4);
  let o = 0;
  for (let side = 0; side < ORDER.length; side++)
    for (const { mesh, x, y, z, own } of l) {
      const { base, sides } = kinds.get(mesh)!;
      const { quads: q } = mesh;
      const by = x | (y << 10) | (z << 20);
      for (let i = sides[side]! * 4; i < sides[side + 1]! * 4; i += 4) {
        quads[o++] = q[i]! + by;
        quads[o++] = q[i + 1]!;
        quads[o++] = q[i + 2]! + base;
        quads[o++] = own;
      }
    }
  return { quads, quadCount, faces, faceCount, size };
}
