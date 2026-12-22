/**
 * What the lighting needs to know about every texel of a strip, worked out from the strip's own
 * shape: which way its surface faces, whether it is open to the sky, and whether it glows. Two
 * bytes a texel, in the same layout as the strip's image, so the atlas keeps them in a second
 * texture beside the colours.
 *
 * The facing is the idea of loktar00's sprite-stack-engine (normals baked from the stack) and of
 * danielwh2's sprite-stacking (`compute_normals`: the gradient of what is solid), both MIT, written
 * afresh here for strips that change while they are drawn: a dent bakes again, a few slices a
 * frame, and until it has the old facing is still shown.
 *
 * Byte 0: 0 for "not known" (lit flat), 1 to 5 for the five plain ways a box faces (see `PLAIN`),
 * else one of `SPIRAL` ways spread evenly over the half ball above the ground, about 9 degrees
 * apart wherever they lie: a bonnet that falls away a little is told from a flat one.
 * Byte 1: bit 7 set when nothing of the strip is above the texel; bits 0 to 2 how much it glows;
 * bits 3 and 4 how it shines (0 dull, 1 painted, 2 metal, 3 polished); bit 5 set for a pane of glass
 * and bit 6 for metallic paint (`SHINE_PANE`, `SHINE_FLAKE` in shared/looks.ts, shifted up three).
 */

/** The ways a box's faces look, which most of what is built has: kept exactly. */
const PLAIN = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 0],
  [-1, 0, 0],
  [0, -1, 0],
] as const;
/** How many ways the rest of the codes stand for: points of a spiral down the half ball. */
const SPIRAL = 250;
/** How far round the spiral goes from one to the next: the golden angle, which spreads them evenly. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** What byte 0 (as a whole number over 0) stands for, in the strip's own axes: for a shader. */
export const FACING_GLSL = `vec3 facing(int b) {
  if (b < 6) {
    if (b == 1) return vec3(0.0, 0.0, 1.0);
    float s = b < 4 ? 1.0 : -1.0;
    return (b & 1) == 0 ? vec3(s, 0.0, 0.0) : vec3(0.0, s, 0.0);
  }
  float k = float(b - 6);
  float nz = 1.0 - (k + 0.5) / ${SPIRAL.toFixed(1)};
  float az = k * ${GOLDEN.toFixed(8)};
  return vec3(vec2(cos(az), sin(az)) * sqrt(1.0 - nz * nz), nz);
}
`;
/** Byte 1's flag for a texel with only sky above it. */
export const SKY = 128;
/** The most a texel can glow. */
export const GLOW_MAX = 7;

/** How a strip's slices lie in its image, and how fine it is (texels per art px). */
export interface AuxLayout {
  cw: number;
  ch: number;
  n: number;
  cols: number;
  res: number;
}

/** Byte 0 back to a unit vector (as the shader reads it); null for "not known". */
export function unpackNormal(b: number): [number, number, number] | null {
  if (b === 0) return null;
  const plain = PLAIN[b - 1];
  if (plain) return [...plain];
  const k = b - 6;
  const nz = 1 - (k + 0.5) / SPIRAL;
  const h = Math.sqrt(1 - nz * nz);
  return [Math.cos(k * GOLDEN) * h, Math.sin(k * GOLDEN) * h, nz];
}

/**
 * The nearest code to every way there is, looked up by where it lies on a square laid over the
 * half ball (the octahedral map, `SIDE` cells a side).
 */
const SIDE = 96;
const NEAREST = new Uint8Array(SIDE * SIDE);
{
  const all = Array.from({ length: PLAIN.length + SPIRAL }, (_, i) => unpackNormal(i + 1)!);
  for (let v = 0; v < SIDE; v++)
    for (let u = 0; u < SIDE; u++) {
      const p = ((u + 0.5) / SIDE) * 2 - 1;
      const q = ((v + 0.5) / SIDE) * 2 - 1;
      const x = (p + q) / 2;
      const y = (p - q) / 2;
      const z = 1 - Math.abs(x) - Math.abs(y);
      let best = -9;
      for (let i = 0; i < all.length; i++) {
        const [a, b, c] = all[i]!;
        const d = a * x + b * y + c * z;
        if (d > best) {
          best = d;
          NEAREST[v * SIDE + u] = i + 1;
        }
      }
    }
}

/** A facing as byte 0 holds it. Anything that faces down counts as a wall. */
export function packNormal(nx: number, ny: number, nz: number): number {
  const z = Math.max(0, nz);
  const l = Math.abs(nx) + Math.abs(ny) + z;
  if (l < 1e-6) return 1;
  // (a wall or a floor exactly: the lookup's cells are a little wide for those)
  if (z > l * 0.985) return 1;
  if (Math.abs(nx) > l * 0.985) return nx > 0 ? 2 : 4;
  if (Math.abs(ny) > l * 0.985) return ny > 0 ? 3 : 5;
  const x = nx / l;
  const y = ny / l;
  const u = Math.min(SIDE - 1, Math.floor(((x + y + 1) / 2) * SIDE));
  const v = Math.min(SIDE - 1, Math.floor(((x - y + 1) / 2) * SIDE));
  return NEAREST[v * SIDE + u]!;
}

/**
 * One strip's bake, done a few slices at a time. `px` is read as it is when each slice is done,
 * so a strip dented half way through comes out a little mixed; the atlas bakes it again anyway.
 */
export class AuxBake {
  /** Two bytes a texel, rows `W` wide, as the strip's image. */
  readonly out: Uint8Array;
  private readonly occ: Uint8Array;
  private readonly top: Int16Array;
  private readonly pad: number;
  private readonly st: number;
  private readonly sx: number;
  private readonly sy: number;
  private z = 0;
  /** The part of every slice that is baked (texels; the last two not included). */
  private readonly x0: number;
  private readonly y0: number;
  private readonly x1: number;
  private readonly y1: number;

  /**
   * `part` bakes only that box of every slice (and as far round it as a facing looks), over a
   * copy of `from`, the strip's bytes from before whatever changed in the box: a dent in a car is
   * a few hundredths of the work of the whole car.
   */
  constructor(
    private readonly px: Uint8ClampedArray,
    private readonly W: number,
    H: number,
    private readonly lay: AuxLayout,
    private readonly glow?: Uint8Array,
    private readonly gloss?: Uint8Array,
    part?: readonly [number, number, number, number] | null,
    from?: Uint8Array | null,
  ) {
    const { cw, ch, n, cols, res } = lay;
    // look the same distance round a texel however fine the strip is (as strips.ts shades it)
    const st = (this.st = Math.max(1, Math.round(res / 3)));
    const p = (this.pad = st * 2);
    if (part && from && from.length === W * H * 2) {
      this.out = new Uint8Array(from);
      this.x0 = Math.max(0, part[0] - p);
      this.y0 = Math.max(0, part[1] - p);
      this.x1 = Math.min(cw, part[2] + p);
      this.y1 = Math.min(ch, part[3] + p);
    } else {
      this.out = new Uint8Array(W * H * 2);
      this.x0 = this.y0 = 0;
      this.x1 = cw;
      this.y1 = ch;
    }
    const sx = (this.sx = cw + p * 2);
    const sy = (this.sy = ch + p * 2);
    // what is solid, with a margin all round so nothing below has to check its bounds: empty to
    // the sides and above, solid underneath (the ground), so the foot of a wall does not face down
    const occ = (this.occ = new Uint8Array(sx * sy * (n + p * 2)));
    occ.fill(1, 0, sx * sy * p);
    const top = (this.top = new Int16Array(cw * ch).fill(-1));
    // (a part bake reads only its box and as far round it as a facing looks: the rest of the
    // strip is never asked about, so it is not gathered, which was most of a dent's cost)
    const fx0 = Math.max(0, this.x0 - p);
    const fy0 = Math.max(0, this.y0 - p);
    const fx1 = Math.min(cw, this.x1 + p);
    const fy1 = Math.min(ch, this.y1 + p);
    for (let z = 0; z < n; z++) {
      const ox = (z % cols) * cw;
      const oy = Math.floor(z / cols) * ch;
      const base = (z + p) * sx * sy + p * sx + p;
      for (let y = fy0; y < fy1; y++) {
        let j = ((oy + y) * W + ox + fx0) * 4 + 3;
        let o = base + y * sx + fx0;
        const t = y * cw;
        for (let x = fx0; x < fx1; x++, j += 4, o++)
          if (px[j]! >= 128) {
            occ[o] = 1;
            top[t + x] = z;
          }
      }
    }
  }

  /** Bake slices until `enough()` says stop (it is asked after each one). True when all are done. */
  step(enough?: () => boolean): boolean {
    const { cw, ch, n, cols } = this.lay;
    const { occ, top, out, W, glow, gloss, st, sx, sy, x0, y0, x1, y1 } = this;
    const p = this.pad;
    const layer = sx * sy;
    while (this.z < n) {
      const z = this.z++;
      const ox = (z % cols) * cw;
      const oy = Math.floor(z / cols) * ch;
      for (let y = y0; y < y1; y++) {
        const row = (z + p) * layer + (y + p) * sx + p;
        for (let x = x0; x < x1; x++) {
          const i = row + x;
          const j = (oy + y) * W + ox + x;
          // (over older bytes, when only a part is baked: what is gone or buried is cleared)
          out[j * 2] = 0;
          if (!occ[i]) {
            out[j * 2 + 1] = 0;
            continue;
          }
          let b1 = top[y * cw + x] === z ? SKY : 0;
          if (glow) b1 |= Math.min(GLOW_MAX, glow[j]!);
          if (gloss) b1 |= (gloss[j]! & 15) << 3;
          out[j * 2 + 1] = b1;
          // only the surface is ever seen; what is inside stays "not known" until a dent bares it
          if (occ[i + layer] && occ[i + 1] && occ[i - 1] && occ[i + sx] && occ[i - sx]) continue;
          // which way the surface faces: away from the solid around the texel
          let nx = 0;
          let ny = 0;
          let nz = 0;
          for (let dz = -2; dz <= 2; dz++) {
            const iz = i + dz * st * layer;
            for (let dy = -2; dy <= 2; dy++) {
              const iy = iz + dy * st * sx;
              for (let dx = -2; dx <= 2; dx++) {
                if (occ[iy + dx * st]) continue;
                nx += dx;
                ny += dy;
                nz += dz;
              }
            }
          }
          out[j * 2] = packNormal(nx, ny, nz);
        }
      }
      if (enough?.()) break;
    }
    return this.z >= n;
  }
}

/** A whole strip's bake at once (tests, and anything that can wait for it). */
export function bakeAux(
  px: Uint8ClampedArray,
  W: number,
  H: number,
  lay: AuxLayout,
  glow?: Uint8Array,
  gloss?: Uint8Array,
): Uint8Array {
  const b = new AuxBake(px, W, H, lay, glow, gloss);
  b.step();
  return b.out;
}
