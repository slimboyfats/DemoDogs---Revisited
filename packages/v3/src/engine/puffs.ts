import type { Shades } from './batch';
import { ROUGHLY } from './digits';
import type { Vec3 } from './math';
import { linear, MATERIALS, materialOf } from './materials';
import { CLOUDED, CUBE_EDGED, CUBED, HEAD, LIGHTS, SHADE, SHOWN } from './shaders';

/** How many cubes a puff has at most: few and big ones, all square with the world as the clouds of the sky
 * are. Of many small ones, each turned its own way, it was a round grey stone, and every one of them costs
 * the chip as much as a big one. */
export const HEAP = 18;
/** How big those are beside the puff, from its middle to its rim, when it has all of them; and with less
 * than such a part of them it is thin, and throws no shadow. */
const SIDE = 0.69;
const THIN = HEAP * 0.32;
/** Corners of a cube that are ever seen, and what is drawn of it (engine/swarm.ts). */
const CORNERS = 7;
const SEEN = [0, 2, 4, 3, 0, 4, 0, 3, 5, 1, 0, 5, 0, 1, 6, 2, 0, 6] as const;

/** Where the cubes of a puff lie: all over a ball of one block, a dice for each; so that the first
 * few of them are spread over all of it too. */
const HEAPED = Array.from({ length: HEAP }, (_, i) => {
  const at = (i * 11) % HEAP;
  const z = 1 - (2 * at + 1) / HEAP;
  const far = 0.42 + 0.58 * Math.sqrt(((i * 7) % HEAP) / HEAP);
  const a = at * 2.39996;
  const flat = Math.sqrt(1 - z * z) * far;
  return [Math.cos(a) * flat, Math.sin(a) * flat, z * far * 0.88, ((i * 5) % HEAP) / HEAP];
});

/** What something that burns gives off as it cools: white hot, gold, orange, red, and nothing any
 * more; the last number is how much of that shines through the air about it. */
const HEAT = [
  [3.6, 3, 1.5, 1],
  [3.2, 2, 0.42, 1],
  [2.7, 1.12, 0.1, 0.9],
  [2, 0.5, 0.03, 0.7],
  [1.1, 0.16, 0.015, 0.4],
  [0.36, 0.045, 0.01, 0.16],
  [0, 0, 0, 0],
] as const;

const rows = (l: readonly (readonly number[])[]): string =>
  l.map((v) => `vec4(${v.map((n) => n.toFixed(4)).join(', ')})`).join(', ');

/**
 * A puff of smoke, of dust or of fire is one thing to the page, and the chip makes its cubes: solid
 * ones, light on top and dark below as a cloud is, each with a time of its own at which it is there
 * and gone again. So it breaks up into small bits as it goes, and nothing of it is ever see-through:
 * nobody has to put it in order. What burns cools from its middle outwards, is soot then, and turns
 * into the smoke it is made of.
 */
const PUFF = `
layout(location=0) in vec4 a_at;       // its middle, and how far it is from there to its rim
layout(location=1) in vec4 a_age;      // its own dice; how far on it is, 0 to 1; how much it has cooled; how many cubes
layout(location=2) in vec4 a_paint;    // the root of its colour
${CUBED}
const vec4 HEAP[${HEAP}] = vec4[${HEAP}](${rows(HEAPED)});
// where one of its cubes is off its middle; how big it is just now; its dice
vec4 heaped(int k, out float side) {
  vec4 q = HEAP[k];
  // no two of them are quite as round
  q.xy *= vec2(0.84, 1.16) + (a_age.x - 0.5) * vec2(0.3, -0.3);
  float roll = fract(q.w + a_age.x * 7.31), t = a_age.y;
  // far off it has fewer of them, and those are bigger
  float n = max(a_age.w * clamp(a_at.w / distance(u_eye, a_at.xyz) * 42.0, 0.4, 1.0), min(a_age.w, 5.0));
  float left = clamp((1.0 - 0.6 * roll - t) * 1.8, 0.0, 1.0);
  float there = clamp(n - float(k), 0.0, 1.0) * left * (2.0 - left) * min(1.0, 0.4 + t * 9.0);
  side = a_at.w * ${SIDE} * (0.66 + 0.68 * fract(roll * 5.7)) * sqrt(${HEAP.toFixed(1)} / n) * there;
  float turn = a_age.x * 6.2832 + t * (a_age.x - 0.5) * 3.0;
  float c = cos(turn), s = sin(turn);
  return vec4(c * q.x - s * q.y, s * q.x + c * q.y, q.z, roll);
}
`;

export const PUFF_VS = `${HEAD}
${LIGHTS}
${SHOWN}
${PUFF}
uniform vec3 u_sun;
${SHADE}
${CLOUDED}
const vec4 HEAT[${HEAT.length}] = vec4[${HEAT.length}](${rows(HEAT)});
flat out vec4 v_color;
flat out vec3 v_side;          // which way that side of a cube looks
out vec3 v_on;                 // where on the cube, -1 to 1
void main() {
  int k = gl_VertexID / ${CORNERS}, c = gl_VertexID - k * ${CORNERS};
  float side;
  vec4 off = heaped(k, side);
  vec3 n;
  gl_Position = u_vp * vec4(cubed(a_at.xyz + off.xyz * a_at.w, side, 0.0, vec2(0.0), c, n), 1.0);
  v_color = vec4(0.0);
  v_side = vec3(0.0);
  v_on = CORNERS[c];
  if (c < OWN) return;
  v_side[c - OWN] = 1.0;
  // it is lit as the whole heap is, more than as this one cube is
  vec3 way = normalize(off.xyz + n * 0.62);
  float sun = 0.5 + 0.5 * dot(way, u_sun);
  sun *= sun * (0.25 + 0.75 * sunlit(throws(a_at.xyz + u_sun * (a_at.w * 1.5 + 2.0))));
  vec3 cloud = clouded(a_at.xy);
  float cools = a_age.z + (length(off.xyz) - 0.66) * 0.24 + (off.w - 0.5) * 0.2 + 0.07 * (1.0 - max(n.z, 0.0));
  float smoke = a_age.z < 0.0 ? 1.0 : clamp(a_age.z - 1.0 + (off.w - 0.5) * 0.4, 0.0, 1.0);
  vec3 color = mix(vec3(0.085, 0.07, 0.064), a_paint.rgb * a_paint.rgb, smoke) * (0.88 + 0.24 * off.w);
  vec3 seen = (color + 0.012) * (SUN * sun * 0.94 + mix(BACK * 0.5, SKY, 0.5 + 0.5 * way.z) * (1.05 + 0.25 * off.z)) * cloud * cloud;
  float shines = 0.0;
  if (a_age.z >= 0.0 && cools < 1.0) {
    float f = max(cools, 0.0) * ${(HEAT.length - 1).toFixed(1)};
    int i = min(int(f), ${HEAT.length - 2});
    vec4 hot = mix(HEAT[i], HEAT[i + 1], f - float(i));
    seen += hot.rgb;
    shines = hot.a;
  }
  v_color = vec4(shown(seen), shines);
}`;
export const PUFF_FS = `${HEAD}
${CUBE_EDGED}
flat in mediump vec4 v_color;
flat in mediump vec3 v_side;
in vec3 v_on;
out vec4 o_color;
${ROUGHLY}
void main() {
  o_color = vec4(v_color.rgb, says(v_color.a, edged(v_on, v_side), gl_FragCoord.xy));
}`;
export const PUFF_SUN_VS = `${HEAD}
${PUFF}
void main() {
  int k = gl_VertexID / ${CORNERS}, c = gl_VertexID - k * ${CORNERS};
  float side;
  vec4 off = heaped(k, side);
  vec3 n;
  // what burns throws no shadow, thin dust none either, and the higher up it is the less is left of it
  float left = a_age.w < ${THIN.toFixed(1)} || (a_age.z >= 0.0 && a_age.z < 0.9) ? 0.0 : clamp((170.0 - a_at.z) / 90.0, 0.0, 1.0);
  gl_Position = left > 0.0
    ? u_vp * vec4(cubed(a_at.xyz + off.xyz * a_at.w, side * left, 0.0, vec2(0.0), c, n), 1.0)
    : vec4(2.0, 2.0, 2.0, 1.0);
}`;

/** Numbers to one: its middle and size, its dice, age, heat and cubes, and its colour in one. */
const SIZE = 9;
/** So many cubes a puff is drawn with: the least of these that is enough for it. */
const HEAPS = [5, 8, 11, 14, HEAP] as const;
/** Which of them that is, for each number of cubes. */
const ENOUGH = Uint8Array.from({ length: HEAP + 1 }, (_, n) => HEAPS.findIndex((h) => h >= n));
/** How many of its cubes throw a shadow: as few as from very far off (`heaped`). */
const SHADED = Math.ceil(HEAP * 0.45);
/** Higher up than this a puff throws none (PUFF_SUN_VS). */
const HIGH = 170;

/** Each material's colour in one number: the root of it as light, a byte each, red lowest. */
const PAINTS = Uint32Array.from({ length: MATERIALS + 1 }, (_, m) => {
  if (!m) return 0;
  const [r, g, b] = linear(materialOf(m).color).map((c) =>
    Math.round(Math.sqrt(Math.min(1, c)) * 255),
  );
  return (r! | (g! << 8) | (b! << 16)) >>> 0;
});

export class Puffs {
  n = 0;
  private floats = new Float32Array(SIZE * 128);
  private bytes = new Uint32Array(this.floats.buffer);
  private readonly vaos: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }[] = [];
  private turn = 0;
  /** As the chip gets them: those of as many cubes one after another, and then once more those that
   * throw a shadow. */
  private sent = new Float32Array(0);
  private kinds = new Uint8Array(0);
  private readonly heads = new Uint32Array(HEAPS.length + 1);
  private lit = new Uint32Array(0);
  private casts = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    const seen = gl.createBuffer();
    for (let i = 0; i < 3; i++) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (let k = 0; k < 3; k++) {
        gl.enableVertexAttribArray(k);
        gl.vertexAttribDivisor(k, 1);
      }
      this.starts(0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, seen);
      if (!i)
        gl.bufferData(
          gl.ELEMENT_ARRAY_BUFFER,
          Uint16Array.from({ length: HEAP * SEEN.length }, (_, j) => {
            const k = Math.floor(j / SEEN.length);
            return k * CORNERS + SEEN[j - k * SEEN.length]!;
          }),
          gl.STATIC_DRAW,
        );
      this.vaos.push({ vao, buffer });
    }
    gl.bindVertexArray(null);
  }

  /** One more: `wide` from its middle to its rim, `own` its dice, `t` how far on it is, 0 to 1;
   * `heat`: 0 white hot, 1 soot, 2 the smoke it is made of, under 0 it never burnt; `thick`: how
   * many cubes of all it has, 0 to 1. */
  add(
    x: number,
    y: number,
    z: number,
    wide: number,
    own: number,
    t: number,
    heat: number,
    thick: number,
    m: number,
  ): void {
    const o = this.n++ * SIZE;
    if (o === this.floats.length) {
      const more = new Float32Array(o * 2);
      more.set(this.floats);
      this.floats = more;
      this.bytes = new Uint32Array(more.buffer);
    }
    const f = this.floats;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = z;
    f[o + 3] = wide;
    f[o + 4] = own;
    f[o + 5] = t;
    f[o + 6] = heat;
    f[o + 7] = thick * HEAP;
    this.bytes[o + 8] = PAINTS[m]!;
  }

  /** Forget them all. */
  clear(): void {
    this.n = 0;
  }

  /** Tell of all their shadows, but of what throws none: what burns, thin dust, what is high up. */
  shade(g: Shades): void {
    const { floats: f, n } = this;
    if (this.lit.length < n) this.lit = new Uint32Array(n * 2);
    this.casts = 0;
    for (let i = 0, o = 0; i < n; i++, o += SIZE) {
      const [wide, heat] = [f[o + 3]!, f[o + 6]!];
      // (one of no size is there to try everything out)
      if (wide) {
        if (f[o + 7]! < THIN || (heat >= 0 && heat < 0.9) || f[o + 2]! > HIGH) continue;
        if (!g.speck(f[o]!, f[o + 1]!, f[o + 2]!, wide * 1.3)) continue;
      }
      this.lit[this.casts++] = o;
    }
  }

  /** Hand the list to the graphics chip, for a picture taken from `eye`: `draw` may then be called
   * for each pass. */
  send(eye: Vec3): void {
    const { gl, n, floats: f, heads, casts, lit } = this;
    if (!n) return;
    const all = (n + casts) * SIZE;
    if (this.sent.length < all) this.sent = new Float32Array(all * 2);
    if (this.kinds.length < n) this.kinds = new Uint8Array(n * 2);
    const { sent, kinds } = this;
    heads.fill(0);
    for (let i = 0, o = 0; i < n; i++, o += SIZE) {
      const kind = ENOUGH[cubesOf(f, o, eye)]!;
      kinds[i] = kind;
      heads[kind + 1]!++;
    }
    for (let k = 0; k < HEAPS.length; k++) heads[k + 1]! += heads[k]!;
    const put = (to: number, o: number): void => {
      for (let j = 0; j < SIZE; j++) sent[to + j] = f[o + j]!;
    };
    for (let i = 0; i < n; i++) put(heads[kinds[i]!]!++ * SIZE, i * SIZE);
    // each head is where the next kind begins by now
    for (let i = 0; i < casts; i++) put((n + i) * SIZE, lit[i]!);
    this.turn = (this.turn + 1) % 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vaos[this.turn]!.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, sent, gl.DYNAMIC_DRAW, 0, all);
  }

  /** Where in the list what is drawn next begins, with that list bound. */
  private starts(at: number): void {
    const { gl } = this;
    const o = at * SIZE * 4;
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, SIZE * 4, o);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, SIZE * 4, o + 16);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, SIZE * 4, o + 32);
  }

  /** Draw them all, each with no more cubes than it has; or only those that throw a shadow. */
  draw(casts = false): void {
    const { gl, n, heads } = this;
    if (!n || (casts && !this.casts)) return;
    const { vao, buffer } = this.vaos[this.turn]!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const some = (from: number, many: number, cubes: number): void => {
      if (!many) return;
      this.starts(from);
      gl.drawElementsInstanced(gl.TRIANGLES, cubes * SEEN.length, gl.UNSIGNED_SHORT, 0, many);
    };
    if (casts) some(n, this.casts, SHADED);
    else
      HEAPS.forEach((cubes, k) => {
        const from = k ? heads[k - 1]! : 0;
        some(from, heads[k]! - from, cubes);
      });
    gl.bindVertexArray(null);
  }
}

/** How many cubes one of the list has, seen from there: what `heaped` says in the shader. */
function cubesOf(f: Float32Array, o: number, eye: Vec3): number {
  const [x, y, z] = [f[o]! - eye[0], f[o + 1]! - eye[1], f[o + 2]! - eye[2]];
  const far = Math.sqrt(x * x + y * y + z * z);
  const all = f[o + 7]!;
  const part = Math.max(0.4, Math.min(1, (f[o + 3]! / far) * 42));
  // the least bit more, as the chip counts less finely
  return Math.min(HEAP, Math.ceil(Math.max(all * part, Math.min(all, 5)) + 0.01));
}
