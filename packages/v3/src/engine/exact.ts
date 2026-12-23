/**
 * Sums that come out the same on every phone. What the sine of a number is each browser works out
 * in a way of its own: an iPhone and an Android phone differ in the last of sixteen digits, and
 * after three seconds that is two different races. These are made of nothing but + - * / and the
 * square root, which are the same everywhere, after fdlibm (Sun Microsystems, free to pass on).
 *
 * This is loaded before anything else and puts them in the place of what `Math` has, so nobody has
 * to think of them. Only `**` cannot be replaced like that: it is `sq`, `cube` or `pow` here.
 */

export const sq = (x: number): number => x * x;
export const cube = (x: number): number => x * x * x;

const PI = 3.141592653589793;
/** What that is short of. */
const PI_LOW = 1.2246467991473532e-16;

/** A quarter of a turn in two parts, the first so short that a good many times that is still exact. */
const QUARTER = 1.57079632673412561417;
const QUARTER_LOW = 6.07710050650619224932e-11;

/** The sine of a place on a wave that many quarters of a turn further on. */
function wave(x: number, on: number): number {
  let y = x;
  let q = on;
  if (x > PI / 4 || x < -PI / 4) {
    const n = Math.round(x * 0.63661977236758138243);
    q += n;
    y = x - n * QUARTER - n * QUARTER_LOW;
  }
  const z = y * y;
  let up;
  if (q & 1) {
    const w = 1 - 0.5 * z;
    const r =
      4.16666666666666019037e-2 +
      z *
        (-1.38888888888741095749e-3 +
          z *
            (2.48015872894767294178e-5 +
              z *
                (-2.75573143513906633035e-7 +
                  z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11))));
    up = w + (1 - w - 0.5 * z + z * z * r);
  } else {
    const r =
      8.33333333332248946124e-3 +
      z *
        (-1.98412698298579493134e-4 +
          z *
            (2.75573137070700676789e-6 +
              z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
    up = y + z * y * (-1.66666666666666324348e-1 + z * r);
  }
  return q & 2 ? -up : up;
}

export const sin = (x: number): number => wave(x, 0);
export const cos = (x: number): number => wave(x, 1);
export const tan = (x: number): number => wave(x, 0) / wave(x, 1);

/** How much less than x its arc is, to one of x; `z`: x times x. */
function less(z: number): number {
  const w = z * z;
  const even =
    3.33333333333329318027e-1 +
    w *
      (1.42857142725034663711e-1 +
        w *
          (9.09088713343650656196e-2 +
            w *
              (6.66107313738753120669e-2 +
                w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2))));
  const odd =
    -1.99999999998764832476e-1 +
    w *
      (-1.1111110405462355788e-1 +
        w *
          (-7.69187620504482999495e-2 +
            w * (-5.83357013379057348645e-2 + w * -3.6531572744216915527e-2)));
  return z * even + w * odd;
}

/** The arc of t and one that is known, both parts of it. */
const past = (hi: number, lo: number, t: number): number => hi - (t * less(t * t) - lo - t);

/** The arc of what is not less than nothing, from the nearest of a few that are known. */
function arc(a: number): number {
  if (a < 0.4375) return a - a * less(a * a);
  if (a < 0.6875)
    return past(0.46364760900080609352, 2.26987774529616870924e-17, (2 * a - 1) / (2 + a));
  if (a < 1.1875) return past(PI / 4, PI_LOW / 4, (a - 1) / (a + 1));
  if (a < 2.4375)
    return past(0.98279372324732905408, 1.39033110312309984516e-17, (a - 1.5) / (1 + 1.5 * a));
  return past(PI / 2, PI_LOW / 2, -1 / a);
}

export const atan = (x: number): number => (x < 0 ? -arc(-x) : arc(x));

/** Whether it is less than nothing, or nothing coming from there. */
const under = (x: number): boolean => x < 0 || (x === 0 && 1 / x < 0);

export function atan2(y: number, x: number): number {
  if (x > 0) return atan(y / x);
  let a = PI / 2;
  if (x < 0) a = PI - (arc(Math.abs(y / x)) - PI_LOW);
  else if (y === 0) a = under(x) ? PI : 0;
  return under(y) ? -a : a;
}

const LN2 = 6.9314718036912381649e-1;
const LN2_LOW = 1.90821492927058770002e-10;

/** A number and what it is made of: the upper half says how large it is. */
const number = new Float64Array(1);
const halves = new Int32Array(number.buffer);

export function exp(x: number): number {
  if (x > 709.7) return Infinity;
  if (x < -708) return 0;
  const n = Math.round(x * 1.442695040888963387);
  const hi = x - n * LN2;
  const lo = n * LN2_LOW;
  const r = hi - lo;
  const t = r * r;
  const c =
    r -
    t *
      (1.66666666666666019037e-1 +
        t *
          (-2.77777777770155933842e-3 +
            t *
              (6.61375632143793436117e-5 +
                t * (-1.6533902205465251539e-6 + t * 4.13813679705723846039e-8))));
  const y = 1 - (lo - (r * c) / (2 - c) - hi);
  // twice as much, so many times
  halves[0] = 0;
  halves[1] = (Math.min(n, 1023) + 1023) << 20;
  return n > 1023 ? y * number[0]! * 2 : y * number[0]!;
}

export function log(x: number): number {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  if (x === Infinity) return x;
  number[0] = x;
  let n = (halves[1]! >> 20) - 1023;
  halves[1] = (halves[1]! & 0xfffff) | 0x3ff00000;
  let f = number[0];
  if (f > 1.4142135623730951) {
    f /= 2;
    n++;
  }
  f -= 1;
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const r =
    w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1)) +
    z *
      (6.66666666666673513e-1 +
        w *
          (2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)));
  const half = 0.5 * f * f;
  return n * LN2 - (half - (s * (half + r) + n * LN2_LOW) - f);
}

/** x to the power of y; of less than nothing only a whole one. */
export function pow(x: number, y: number): number {
  if (y === 0) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x > 0) return exp(y * log(x));
  if (Math.floor(y) !== y) return NaN;
  const up = exp(y * log(-x));
  return y % 2 ? -up : up;
}

export const hypot = (x: number, y = 0, z = 0): number => Math.sqrt(x * x + y * y + z * z);

Object.assign(Math, { sin, cos, tan, atan, atan2, exp, log, hypot });
