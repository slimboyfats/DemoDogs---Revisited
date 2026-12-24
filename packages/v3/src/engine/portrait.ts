import { materialOf, MATERIALS } from './materials';
import type { Volume } from './volume';

/**
 * A small picture of something made of blocks, for a slab or a sign: a ray for each of its points,
 * worked out here and not by the renderer, which has the whole screen to do. It is seen from a
 * corner, each side of a block in a light of its own, with a dark line round all of it as every sign
 * has.
 */

/** How light a block's faces are that look forward, to the left and up. */
const LIGHT = [0.86, 0.66, 1.06] as const;
/** What gives off light of its own is never darker than that. */
const SHINES = 0.96;
/** How much darker the edge of a block is, how much of its side that is, and how many points broad a
 * block has to be for it to have one. */
const EDGE = { dark: 0.86, part: 0.1, from: 3.4 } as const;
const LINE = [0x14, 0x26, 0x4f, 255] as const;

/** Where one looks at it from: how far round it, from right before it to its left, and how high up. */
export interface Angle {
  readonly turn: number;
  readonly up: number;
}

/** Every material's colour: red, green and blue. */
const COLORS = ((): Uint8Array => {
  const l = new Uint8Array((MATERIALS + 1) * 3);
  for (let m = 1; m <= MATERIALS; m++) {
    const n = Number.parseInt(materialOf(m).color.slice(1), 16);
    l.set([n >> 16, (n >> 8) & 255, n & 255], m * 3);
  }
  return l;
})();

/** How much lighter or darker a block is than the next one of the same stuff, -0.5 to 0.5. */
function wear(x: number, y: number, z: number): number {
  let n =
    Math.imul(x + 71, 374761393) ^ Math.imul(y + 13, 668265263) ^ Math.imul(z + 5, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296 - 0.5;
}

/** The box of what there is in it: from one corner up to the other. */
function filled(v: Volume): readonly [from: number[], to: number[]] {
  const from = [v.sx, v.sy, v.sz];
  const to = [0, 0, 0];
  for (let z = 0, i = 0; z < v.sz; z++)
    for (let y = 0; y < v.sy; y++)
      for (let x = 0; x < v.sx; x++, i++) {
        if (!v.cells[i]) continue;
        if (x < from[0]!) from[0] = x;
        if (x >= to[0]!) to[0] = x + 1;
        if (y < from[1]!) from[1] = y;
        if (y >= to[1]!) to[1] = y + 1;
        if (z < from[2]!) from[2] = z;
        if (z >= to[2]!) to[2] = z + 1;
      }
  return [from, to];
}

/** The picture of it, `w` by `h` points, four numbers to each, with a line round it so many points
 * broad. It fills all the room there is. */
export function portrait(
  v: Volume,
  w: number,
  h: number,
  { turn, up }: Angle,
  line = 2,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const [from, to] = filled(v);
  if (from[0]! >= to[0]!) return out;
  const [c, s, cu, su] = [Math.cos(turn), Math.sin(turn), Math.cos(up), Math.sin(up)];
  // which way one looks, and what is to the right and up in the picture
  const d = [-cu * c, -cu * s, -su] as const;
  const right = [-s, c, 0] as const;
  const over = [-su * c, -su * s, cu] as const;
  const { sx, sy, cells } = v;
  // how far it goes to each side in the picture, by the corners of what one sees of it
  const span = [Infinity, -Infinity, Infinity, -Infinity];
  for (let z = from[2]!; z < to[2]!; z++)
    for (let y = from[1]!; y < to[1]!; y++)
      for (let x = from[0]!; x < to[0]!; x++) {
        if (!cells[x + sx * (y + sy * z)]) continue;
        const [a, b] = [
          (x + 0.5) * right[0] + (y + 0.5) * right[1],
          (x + 0.5) * over[0] + (y + 0.5) * over[1] + (z + 0.5) * over[2],
        ];
        span[0] = Math.min(span[0]!, a);
        span[1] = Math.max(span[1]!, a);
        span[2] = Math.min(span[2]!, b);
        span[3] = Math.max(span[3]!, b);
      }
  // half of a block, seen from there
  const [wide, high] = [
    (Math.abs(s) + Math.abs(c)) / 2,
    (Math.abs(su * c) + Math.abs(su * s) + cu) / 2,
  ];
  const rim = Math.max(1, Math.round(line));
  const room = (rim + 1) * 2;
  const scale = Math.min(
    (w - room) / (span[1]! - span[0]! + wide * 2),
    (h - room) / (span[3]! - span[2]! + high * 2),
  );
  const [midA, midB] = [(span[0]! + span[1]!) / 2, (span[2]! + span[3]!) / 2];
  const edge = scale > EDGE.from ? EDGE.part : 0;
  const far = v.sx + v.sy + v.sz;
  const seen = new Uint8Array(w * h);
  const [o, next, step, at] = [[0, 0, 0], [0, 0, 0], d.map((k) => -1 / k), [0, 0, 0]];
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const [a, b] = [midA + (px + 0.5 - w / 2) / scale, midB + (h / 2 - py - 0.5) / scale];
      // where the ray comes in: all three of its ways lead down, so it is in at the last of them
      let [t, till, axis] = [-Infinity, Infinity, 0];
      for (let i = 0; i < 3; i++) {
        o[i] = right[i]! * a + over[i]! * b - d[i]! * far;
        const near = (to[i]! - o[i]!) / d[i]!;
        till = Math.min(till, (from[i]! - o[i]!) / d[i]!);
        if (near > t) [t, axis] = [near, i];
      }
      if (t >= till) continue;
      for (let i = 0; i < 3; i++) {
        const is = Math.floor(o[i]! + d[i]! * t + (i === axis ? -0.5 : 0));
        at[i] = Math.max(from[i]!, Math.min(to[i]! - 1, is));
        next[i] = (at[i]! - o[i]!) / d[i]!;
      }
      while (at[0]! >= from[0]! && at[1]! >= from[1]! && at[2]! >= from[2]!) {
        const m = cells[at[0]! + sx * (at[1]! + sy * at[2]!)]!;
        if (m) {
          const [i, j] = [(axis + 1) % 3, (axis + 2) % 3];
          const [u, q] = [(o[i]! + d[i]! * t) % 1, (o[j]! + d[j]! * t) % 1];
          const seam = edge && (u < edge || q < edge || u > 1 - edge || q > 1 - edge);
          const { grain = 0.1, glow = 0 } = materialOf(m);
          const lit = glow ? Math.max(LIGHT[axis]!, SHINES) : LIGHT[axis]!;
          const k = lit * (1 + wear(at[0]!, at[1]!, at[2]!) * grain * 1.6) * (seam ? EDGE.dark : 1);
          const p = (py * w + px) * 4;
          // what is lighter than its own colour goes towards white
          for (let n = 0; n < 3; n++) out[p + n] = COLORS[m * 3 + n]! * k + Math.max(0, k - 1) * 90;
          out[p + 3] = 255;
          seen[py * w + px] = 1;
          break;
        }
        axis = next[0]! < next[1]! ? (next[0]! < next[2]! ? 0 : 2) : next[1]! < next[2]! ? 1 : 2;
        t = next[axis]!;
        next[axis]! += step[axis]!;
        at[axis]!--;
      }
    }
  outlined(out, seen, w, h, rim);
  return out;
}

/** A dark line round what is seen, so many points broad. */
function outlined(
  out: Uint8ClampedArray,
  seen: Uint8Array,
  w: number,
  h: number,
  rim: number,
): void {
  const about: (readonly [number, number])[] = [];
  for (let y = -rim; y <= rim; y++)
    for (let x = -rim; x <= rim; x++) if (x * x + y * y <= rim * rim + 1) about.push([x, y]);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      // only the edge of it has anything to say
      if (!seen[i] || (seen[i - 1] && seen[i + 1] && seen[i - w] && seen[i + w])) continue;
      for (const [dx, dy] of about) {
        const [px, py] = [x + dx, y + dy];
        const k = py * w + px;
        if (px >= 0 && py >= 0 && px < w && py < h && !seen[k]) out.set(LINE, k * 4);
      }
    }
}
