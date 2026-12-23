import { sq } from '../engine/exact';
import { M } from '../engine/materials';
import { Volume } from '../engine/volume';
import { curve, tube, wheel, within, type Part, type Vehicle } from './kit';

/** A clockwork mouse, wound up and full of powder: it runs at whoever is near and goes off. */
const L = 30;
const W = 24;
const mid = W / 2;

function body(): Volume {
  const v = new Volume(L + 10, W, 24);
  const half = curve([
    [8, 3],
    [12, 7],
    [20, 8],
    [30, 5.6],
    [38, 1.4],
  ]);
  const top = curve([
    [8, 7],
    [13, 14],
    [20, 15.5],
    [30, 11],
    [38, 6],
  ]);
  v.shape((x, y, z) => {
    if (!within(x, 8, 38.5) || z < 3 || z > top(x)) return 0;
    const a = Math.abs(y - mid);
    const h = half(x) * Math.sqrt(Math.max(0, 1 - sq((z - 7) / (top(x) - 5.5))));
    if (a > h) return 0;
    if (x > 37) return M.signalRed;
    // a band of warning round its middle: there is powder in there
    if (within(x, 15, 19)) return Math.floor((y + z) / 2.5) % 2 ? M.yellow : M.black;
    return z < 5 ? M.steelDark : M.stoneLight;
  });
  // eyes, whiskers, big round ears with pink in them
  v.pair(31, 3, 9, 34, 5, 11, M.signalRed);
  for (const s of [-1, 1]) {
    tube(v, [36, mid + s * 2, 7], [33, mid + s * 9, 8], 0.7, M.black, true);
    v.shape(
      (x, y, z, was) => {
        const r = Math.hypot(y - mid - s * 7.4, z - 17);
        if (!within(x, 24, 27) || r > 5.2) return was;
        return x > 26 && r < 3.6 ? M.catPink : M.stoneDark;
      },
      [24, 0, 11, 27, W, 23],
    );
  }
  tube(v, [9, mid, 7], [4, mid, 9], 0.9, M.catPink);
  tube(v, [4, mid, 9], [0, mid, 14], 0.9, M.catPink);
  return v;
}

/** The key that winds it, going round on its back. */
function key(): Volume {
  const v = new Volume(4, 15, 9);
  v.box(1, 6, 0, 3, 9, 4, M.steelDark);
  v.shape((x, y, z, was) => {
    if (!within(x, 1, 3)) return was;
    const r = Math.hypot(Math.abs(y - 7.5) - 3.6, z - 5.4);
    return r < 3.4 ? (r < 1.5 ? 0 : M.brass) : was;
  });
  return v;
}

export function mouse(): Vehicle {
  const tyre = wheel({ r: 3.5, wide: 3, rim: 1.8 });
  const axle = (name: string, x: number, side: number): Part => ({
    name,
    vol: tyre,
    pivot: [3.5, 0, 3.5],
    at: [x, side * 8.6, 3.5],
    flip: side > 0,
  });
  return {
    name: 'cat-mouse',
    size: [L, W, 24],
    parts: [
      { name: 'body', vol: body(), pivot: [L / 2 + 8, mid, 0], at: [0, 0, 0] },
      axle('wheel-rr', -8, -1),
      axle('wheel-rl', -8, 1),
      axle('wheel-fr', 8, -1),
      axle('wheel-fl', 8, 1),
      { name: 'key', vol: key(), pivot: [2, 7.5, 0], at: [-3, 0, 15], on: 'body' },
    ],
  };
}
