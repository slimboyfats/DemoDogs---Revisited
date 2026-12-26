/** Small matrix and vector help. Matrices are column-major `Float32Array(16)`, as GL wants them. */
export type Vec3 = readonly [number, number, number];
export type Mat4 = Float32Array;

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function normalize(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mul(a: Mat4, b: Mat4, m: Mat4 = new Float32Array(16)): Mat4 {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!;
      m[c * 4 + r] = s;
    }
  return m;
}

export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

export function ortho(l: number, r: number, b: number, t: number, near: number, far: number): Mat4 {
  const m = identity();
  m[0] = 2 / (r - l);
  m[5] = 2 / (t - b);
  m[10] = -2 / (far - near);
  m[12] = -(r + l) / (r - l);
  m[13] = -(t + b) / (t - b);
  m[14] = -(far + near) / (far - near);
  return m;
}

export function lookAt(eye: Vec3, at: Vec3, up: Vec3): Mat4 {
  const z = normalize(sub(eye, at));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  const m = identity();
  for (let i = 0; i < 3; i++) {
    m[i * 4] = x[i]!;
    m[i * 4 + 1] = y[i]!;
    m[i * 4 + 2] = z[i]!;
  }
  m[12] = -dot(x, eye);
  m[13] = -dot(y, eye);
  m[14] = -dot(z, eye);
  return m;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

/** So many times as big, or as long, wide and high. */
export function scaling(x: number, y = x, z = x): Mat4 {
  const m = identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}

/** Turned about an axis of the world: 0 is x (a roll), 1 is y (a pitch), 2 is z (a heading). */
export function rotation(axis: 0 | 1 | 2, a: number): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const m = identity();
  const i = (axis + 1) % 3;
  const j = (axis + 2) % 3;
  m[i * 4 + i] = c;
  m[i * 4 + j] = s;
  m[j * 4 + i] = -s;
  m[j * 4 + j] = c;
  return m;
}

/** Turned about a way through the world, one that is 1 long: so far to the left as seen against it. */
export function about(x: number, y: number, z: number, a: number, out: Mat4): Mat4 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const o = 1 - c;
  out[0] = c + x * x * o;
  out[1] = x * y * o + z * s;
  out[2] = x * z * o - y * s;
  out[4] = x * y * o - z * s;
  out[5] = c + y * y * o;
  out[6] = y * z * o + x * s;
  out[8] = x * z * o + y * s;
  out[9] = y * z * o - x * s;
  out[10] = c + z * z * o;
  out[3] = out[7] = out[11] = out[12] = out[13] = out[14] = 0;
  out[15] = 1;
  return out;
}

/**
 * How one thing hangs on another: `m` moved by a place in it, then turned by angles about z, y and
 * x. The same as a chain of four, without making any on the way.
 */
export function hung(
  m: Mat4,
  x: number,
  y: number,
  z: number,
  ax: number,
  ay: number,
  az: number,
  out: Mat4,
): Mat4 {
  const [cx, sx] = [Math.cos(ax), Math.sin(ax)];
  const [cy, sy] = [Math.cos(ay), Math.sin(ay)];
  const [cz, sz] = [Math.cos(az), Math.sin(az)];
  const u = cz * sy;
  const w = sz * sy;
  for (let r = 0; r < 3; r++) {
    const a = m[r]!;
    const b = m[4 + r]!;
    const c = m[8 + r]!;
    const d = m[12 + r]!;
    out[r] = a * cz * cy + b * sz * cy - c * sy;
    out[4 + r] = a * (u * sx - sz * cx) + b * (w * sx + cz * cx) + c * cy * sx;
    out[8 + r] = a * (u * cx + sz * sx) + b * (w * cx - cz * sx) + c * cy * cx;
    out[12 + r] = a * x + b * y + c * z + d;
  }
  out[3] = out[7] = out[11] = 0;
  out[15] = 1;
  return out;
}

/** `m` moved by a place in it. */
export function moved(m: Mat4, x: number, y: number, z: number, out: Mat4): Mat4 {
  if (out !== m) out.set(m);
  for (let r = 0; r < 3; r++) out[12 + r] = m[r]! * x + m[4 + r]! * y + m[8 + r]! * z + m[12 + r]!;
  return out;
}

/** The same place, and all there `k` times as big. */
export function sized(m: Mat4, k: number, out: Mat4): Mat4 {
  if (out !== m) out.set(m);
  for (let i = 0; i < 12; i++) out[i]! *= k;
  return out;
}

/**
 * How a thing stands at a place of the world: turned about z, `k` times as big, and with (`u`, `v`,
 * `w`) of its own right there. The same as a chain of four, without making any on the way.
 */
export function placed(
  x: number,
  y: number,
  z: number,
  a: number,
  k: number,
  u: number,
  v: number,
  w: number,
  out: Mat4,
): Mat4 {
  const c = Math.cos(a) * k;
  const s = Math.sin(a) * k;
  out.fill(0);
  out[0] = out[5] = c;
  out[1] = s;
  out[4] = -s;
  out[10] = k;
  out[12] = x - c * u + s * v;
  out[13] = y - s * u - c * v;
  out[14] = z - k * w;
  out[15] = 1;
  return out;
}

/** What `chain` puts by while it is at it. */
const LINKS = [new Float32Array(16), new Float32Array(16)] as const;
export function chain(...ms: Mat4[]): Mat4 {
  let m = ms[0]!;
  const last = ms.length - 1;
  for (let i = 1; i <= last; i++) m = mul(m, ms[i]!, i < last ? LINKS[i & 1] : undefined);
  return m;
}

export function apply(m: Mat4, p: Vec3): Vec3 {
  const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
  return [
    (m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!) / w,
    (m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!) / w,
    (m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!) / w,
  ];
}

/** The same place, `n` times as wide and as high as ever: for what was made in coarse. */
export function spread(m: Mat4, n: number): Mat4 {
  const w = m.slice();
  w[0] = w[5] = n;
  return w;
}

/** A place in the world as a thing sees it that `m` turns and moves and makes `scale` times as big. */
export function within(
  m: Mat4,
  x: number,
  y: number,
  z: number,
  out: Float64Array,
  scale = 1,
): Float64Array {
  const k = 1 / (scale * scale);
  const dx = (x - m[12]!) * k;
  const dy = (y - m[13]!) * k;
  const dz = (z - m[14]!) * k;
  out[0] = m[0]! * dx + m[1]! * dy + m[2]! * dz;
  out[1] = m[4]! * dx + m[5]! * dy + m[6]! * dz;
  out[2] = m[8]! * dx + m[9]! * dy + m[10]! * dz;
  return out;
}

/** What a matrix does the other way round, finer than one is. There has to be such a way. */
export function inverse(m: ArrayLike<number>): Float64Array {
  const from = Float64Array.from(m);
  const out = new Float64Array(16);
  for (let i = 0; i < 4; i++) out[i * 5] = 1;
  for (let r = 0; r < 4; r++) {
    // the column with the most in this row is the next one, or something would be lost
    let p = r;
    for (let c = r + 1; c < 4; c++)
      if (Math.abs(from[c * 4 + r]!) > Math.abs(from[p * 4 + r]!)) p = c;
    const k = 1 / from[p * 4 + r]!;
    for (const l of [from, out])
      for (let i = 0; i < 4; i++) {
        const v = l[p * 4 + i]!;
        l[p * 4 + i] = l[r * 4 + i]!;
        l[r * 4 + i] = v * k;
      }
    for (let c = 0; c < 4; c++) {
      if (c === r) continue;
      const much = from[c * 4 + r]!;
      for (const l of [from, out])
        for (let i = 0; i < 4; i++) l[c * 4 + i]! -= much * l[r * 4 + i]!;
    }
  }
  return out;
}

/** The planes that shut in what a matrix shows, four numbers each: left, right, bottom, top, near. */
export function sides(m: Mat4): Float64Array {
  const out = new Float64Array(20);
  for (let p = 0; p < 5; p++) {
    const sign = p % 2 ? -1 : 1;
    const row = p >> 1;
    const a = m[3]! + m[row]! * sign;
    const b = m[7]! + m[4 + row]! * sign;
    const c = m[11]! + m[8 + row]! * sign;
    const l = 1 / Math.sqrt(a * a + b * b + c * c);
    out[p * 4] = a * l;
    out[p * 4 + 1] = b * l;
    out[p * 4 + 2] = c * l;
    out[p * 4 + 3] = (m[15]! + m[12 + row]! * sign) * l;
  }
  return out;
}

/**
 * Of a row of places in the ground that lie equally far north, `y`, and reach `room` each: from where to where
 * they are seen between these planes. `out` holds the least and the most there is to the east, and is narrowed.
 */
export function narrows(planes: Float64Array, y: number, room: number, out: Float64Array): void {
  for (let p = 0; p < planes.length; p += 4) {
    const a = planes[p]!;
    const short = -room - planes[p + 1]! * y - planes[p + 3]!;
    if (a > 0) out[0] = Math.max(out[0]!, short / a);
    else if (a < 0) out[1] = Math.min(out[1]!, short / a);
    // one that runs along the row, as whoever looks due north has two of, has all of it on one side
    else if (short > 0) out[1] = -Infinity;
  }
}
