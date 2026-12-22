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

export function mul(a: Mat4, b: Mat4): Mat4 {
  const m = new Float32Array(16);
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

export function scaling(s: number): Mat4 {
  const m = identity();
  m[0] = m[5] = m[10] = s;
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

export function chain(...ms: Mat4[]): Mat4 {
  return ms.reduce((a, b) => mul(a, b));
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

/** A place in the world as a thing sees it that `m` only turns and moves. */
export function within(m: Mat4, x: number, y: number, z: number, out: Float64Array): Float64Array {
  const dx = x - m[12]!;
  const dy = y - m[13]!;
  const dz = z - m[14]!;
  out[0] = m[0]! * dx + m[1]! * dy + m[2]! * dz;
  out[1] = m[4]! * dx + m[5]! * dy + m[6]! * dz;
  out[2] = m[8]! * dx + m[9]! * dy + m[10]! * dz;
  return out;
}
