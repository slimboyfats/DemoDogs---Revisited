import { expect, test } from 'vitest';
import { BENCHES, HOLDS, SHIRTS } from './cheers';
import { joined } from './joined';
import { M, materialTable } from './materials';
import { FINER, meshFiner, meshVolume, type Mesh } from './mesher';
import { HOMES, LINE, PRINT, printed, SHADED, SHADY, WEARS } from './prints';
import { shaped } from './shaped';
import { PASS, Store } from './store';
import { Volume } from './volume';

const TABLE = materialTable();
/** What a material looks like, and how much of it glows, as the chip looks it up for what is not printed. */
const ink = (m: number, tone: number): number[] => [
  ...TABLE.subarray(((3 + tone) * 256 + m) * 4, ((3 + tone) * 256 + m) * 4 + 3),
];
const glow = (m: number): number => TABLE[m * 4 + 3]!;

/** The rectangles of a mesh: where each of them is, how many faces go each way, and where those are. */
function* rectangles(mesh: Mesh): Generator<{
  at: number;
  shape: number;
  w: number;
  h: number;
  first: number;
  more: number;
}> {
  for (let i = 0; i < mesh.quadCount * 4; i += 4) {
    const [at, shape, first, more] = mesh.quads.subarray(i, i + 4) as unknown as number[];
    const by = shape! & FINER ? 2 : 1;
    const [w, h] = [(shape! & 1023) * by, ((shape! >> 10) & 1023) * by];
    yield { at: at!, shape: shape!, w, h, first: first!, more: more! };
  }
}
const point = (mesh: Mesh, k: number): number[] => [...mesh.faces.subarray(k * 4, k * 4 + 4)];

/** A thing with some of all there is: steps, colours that change from block to block, a lamp, a window. */
function thing(): Volume {
  const v = new Volume(70, 40, 30).box(0, 0, 0, 70, 40, 6, M.stone);
  for (let x = 0; x < 70; x++)
    for (let y = 0; y < 40; y++) v.set(x, y, 5, (x * y) % 7 ? M.white : M.navy);
  v.box(8, 8, 6, 50, 20, 24, M.red).box(10, 4, 10, 16, 8, 14, M.lamp);
  return v.box(20, 7, 10, 40, 8, 20, M.pane);
}

test('each face is there as a point, in its colour and with the light that gets to it', () => {
  const vol = thing();
  for (const raw of [meshVolume(vol), meshFiner(vol, vol.halved())]) {
    const is = printed(raw);
    const [was, now] = [[...rectangles(raw)], [...rectangles(is)]];
    expect(now.length).toBe(was.length);
    let glowing = 0;
    now.forEach(({ at, shape, w, h, first, more }, i) => {
      const old = was[i]!;
      expect([at, shape]).toEqual([old.at, old.shape]);
      const row = (more >> PRINT.row) & 1023;
      let some = false;
      for (let b = 0; b < h; b++)
        for (let a = 0; a < w; a++) {
          const [m, corners, seen] = point(raw, old.first + b * w + a) as [number, number, number];
          const dark = [0, 2, 4, 6].reduce((n, by) => n + ((corners >> by) & 3), 0) / 12;
          const light = Math.round(((seen >> 4) / 15) * (1 - 0.55 * dark) * 255);
          expect(point(is, first + b * row + a)).toEqual([...ink(m, seen & 15), light]);
          some ||= glow(m) > 0;
        }
      // and what glows is there a second time below, as that alone
      expect((more & PRINT.glows) !== 0).toBe(some);
      if (!some) return;
      glowing++;
      for (let b = 0; b < h; b++)
        for (let a = 0; a < w; a++)
          expect(point(is, first + (h + b) * row + a)).toEqual([
            ...[0, 0, 0],
            glow(point(raw, old.first + b * w + a)[0]!),
          ]);
    });
    expect(glowing).toBeGreaterThan(0);
    expect(glowing).toBeLessThan(now.length);
  }
});

test('a row of faces is all in one line, or a chip would not find two that lie side by side', () => {
  for (const [w, h] of [
    [3, 500],
    [200, 300],
    [511, 4],
    [512, 2],
    [300, 1],
    [1, 1],
  ] as const) {
    // many sizes at once: a wall, and steps on it that get smaller and smaller
    const v = new Volume(w, 1, h).box(0, 0, 0, w, 1, h, M.red);
    const all = joined(
      [thing(), v].map((vol, i) => ({ mesh: meshVolume(vol), x: 0, y: 0, z: 0, own: i })),
      [1023, 1023, 1023],
    );
    const is = printed(all);
    const taken = new Uint8Array(is.faceCount);
    for (const r of rectangles(is)) {
      const row = (r.more >> PRINT.row) & 1023;
      const often = r.more & PRINT.worn ? WEARS.length : r.more & PRINT.glows ? 2 : 1;
      expect(row).toBeGreaterThanOrEqual(r.w);
      for (let b = 0; b < r.h * often; b++) {
        const from = r.first + b * row;
        expect(Math.floor(from / LINE)).toBe(Math.floor((from + r.w - 1) / LINE));
        for (let a = 0; a < r.w; a++) taken[from + a]!++;
      }
    }
    expect(taken.reduce((a, b) => Math.max(a, b))).toBe(1);
    expect(is.faceCount % LINE).toBe(0);
    // and there is not much room for nothing: rows of a power of two, and what is left in the last lines
    expect(is.faceCount).toBeLessThan(all.faceCount * 2.6 + LINE);
  }
});

test('a rectangle says on which sides it ends, and on which it goes on in the next one', () => {
  // an L of one height: its top is two rectangles, one of them on the whole of a side of the other, or on less of it
  for (const [broad, on] of [
    [12, true],
    [5, false],
  ] as const) {
    const vol = new Volume(30, 12, 2)
      .box(0, 0, 0, 10, 12, 2, M.red)
      .box(10, 0, 0, 30, broad, 2, M.red);
    // (with a slot in it, or both would be one rectangle)
    if (on) vol.box(10, 4, 1, 30, 6, 2, 0);
    const is = printed(meshVolume(vol));
    const tops = [...rectangles(is)].filter(
      (r) => ((r.shape >>> 20) & 7) === 4 && r.at >>> 20 === 1,
    );
    expect(tops.length).toBeGreaterThan(1);
    const sides = tops.map((r) => (r.more >>> PRINT.on) & 15);
    // what stands alone on all of a side goes on there, and nothing ends in the open that says it does
    expect(sides.some((s) => s !== 0)).toBe(true);
    for (const [i, r] of tops.entries()) {
      const [x, y] = [r.at & 1023, (r.at >>> 10) & 1023];
      // of the top: rows go along the first way, one after another up the second
      const open = (a: number, b: number): boolean => vol.get(a, b, 1) === 0;
      const half = (l: boolean[]): boolean => l.filter(Boolean).length * 2 < l.length;
      const along = Array.from({ length: r.w }, (_, a) => a);
      const up = Array.from({ length: r.h }, (_, b) => b);
      const has = [
        half(up.map((b) => open(x - 1, y + b))),
        half(along.map((a) => open(x + a, y - 1))),
        half(up.map((b) => open(x + r.w, y + b))),
        half(along.map((a) => open(x + a, y + r.h))),
      ];
      expect([0, 1, 2, 3].map((k) => ((sides[i]! >> k) & 1) === 1)).toEqual(has);
    }
  }
  // and a box ends on all sides
  for (const r of rectangles(printed(meshVolume(new Volume(4, 5, 6).box(0, 0, 0, 4, 5, 6, M.red)))))
    expect(r.more >>> PRINT.on).toBe(0);
});

test('what is longer than a line is cut, and all of it stays where it was', () => {
  const vol = new Volume(700, 3, 2);
  for (let x = 0; x < 700; x++) vol.box(x, 0, 0, x + 1, 3, 2, x % 3 ? M.red : M.blue);
  const [plain, fine] = [meshVolume(vol), meshFiner(vol, vol.halved())];
  for (const raw of [plain, fine]) {
    /** What there is to see at each place, by where it is. */
    const seen = (mesh: Mesh, look: (k: number) => string): Map<string, string> => {
      const out = new Map<string, string>();
      for (const { at, shape, w, h, first, more } of rectangles(mesh)) {
        const row = mesh.printed ? (more >> PRINT.row) & 1023 : w;
        const u = [1, 2, 2, 0, 0, 1][(shape >>> 20) & 7]!;
        for (let b = 0; b < h; b++)
          for (let a = 0; a < w; a++) {
            const by = shape & FINER ? 2 : 1;
            const place = [at & 1023, (at >>> 10) & 1023, at >>> 20].map((p) => p * by);
            place[u]! += a;
            const key = `${place.join()},${b},${(shape >>> 20) & 7}`;
            expect(out.has(key)).toBe(false);
            out.set(key, look(first + b * row + a));
          }
      }
      return out;
    };
    const is = printed(raw);
    expect(is.quadCount).toBeGreaterThan(raw.quadCount);
    for (const { w } of rectangles(is)) expect(w).toBeLessThanOrEqual(LINE);
    const was = seen(raw, (k) => ink(raw.faces[k * 4]!, raw.faces[k * 4 + 2]! & 15).join());
    expect(seen(is, (k) => point(is, k).slice(0, 3).join())).toEqual(was);
  }
});

test('a crowd is there in the colours of all it may hold with, and says whose each of them is', () => {
  const dog = new Volume(4, 1, 6).box(0, 0, 0, 4, 1, 3, M.jersey).box(0, 0, 3, 4, 1, 6, M.fur);
  const seat = new Volume(6, 1, 2).box(0, 0, 0, 6, 1, 2, M.bench);
  const raw = joined(
    [1, 2, 9].flatMap((own) => [
      { mesh: meshVolume(dog, { floor: false }), x: own * 10, y: 0, z: 0, own },
      { mesh: meshVolume(seat, { floor: false }), x: own * 10, y: 4, z: 0, own },
    ]),
    [120, 8, 8],
  );
  for (let i = 0; i < raw.faces.length; i += 4)
    if (raw.faces[i] === M.bench) raw.faces[i + 1] = SHADY;
  const is = printed(raw);
  const [was, now] = [[...rectangles(raw)], [...rectangles(is)]];
  // along the sides each has on what it had: their numbers begin at 1
  const shirt = (own: number): number => SHIRTS[(own - 1) % SHIRTS.length]!;
  let worn = 0;
  now.forEach(({ w, h, first, more }, i) => {
    const own = was[i]!.more;
    expect(more & PRINT.whose).toBe(own);
    if (!(more & PRINT.worn)) return;
    worn++;
    const row = (more >> PRINT.row) & 1023;
    const which = [(more >> PRINT.wears) & 7, HOMES, HOMES + 1];
    which.forEach((k, side) => {
      for (let b = 0; b < h; b++)
        for (let a = 0; a < w; a++) {
          const [m, , seen] = point(raw, was[i]!.first + b * w + a) as [number, number, number];
          const has =
            m === M.jersey
              ? side
                ? HOLDS[side - 1]!
                : shirt(own)
              : m === M.bench
                ? BENCHES[side]!
                : m;
          const [x, y, z, light] = point(is, first + (k * h + b) * row + a);
          expect([x, y, z]).toEqual(ink(has, seen & 15));
          if (m === M.bench && seen >> 4 === 15) expect(light).toBe(Math.round(SHADED * 255));
        }
    });
  });
  expect(worn).toBeGreaterThan(5);
  // what looks the same is there once, whoever it is of
  expect(new Set(now.map((r) => r.first)).size).toBe(new Set(was.map((r) => r.first)).size);
});

test('whoever builds a thing prints all of it that is seen from afar alone', () => {
  const { mesh, distant } = shaped(thing(), 1, {}, true);
  expect(mesh.printed).toBeUndefined();
  expect(distant!.looks.length).toBeGreaterThan(1);
  for (const { mesh: far } of distant!.looks) {
    expect(far.printed).toBe(true);
    expect(printed(far)).toBe(far);
    // (what one sees through is drawn as the rest of that is, near and far)
    if (far.glass) expect(far.glass.printed).toBeUndefined();
  }
});

test('what is printed lies in whole lines on a page of its own, and gives back what it took', () => {
  const gl = new Proxy({}, { get: () => (): object => ({}) }) as WebGL2RenderingContext;
  const store = new Store(gl);
  const vol = thing();
  const near = store.upload(meshVolume(vol), PASS.picture);
  const all = Array.from({ length: 40 }, () =>
    store.upload(meshFiner(vol, vol.halved()), PASS.far),
  );
  const { page } = all[0]!;
  expect(page.far).toBe(true);
  expect(near.page).not.toBe(page);
  for (const [i, h] of all.entries()) {
    expect(h.page).toBe(page);
    expect(h.base % LINE).toBe(0);
    for (const other of all.slice(0, i)) expect(other.base).not.toBe(h.base);
  }
  for (const h of all) store.release(h);
  // all of its room is one again
  const whole = page.faces.take(page.faces.size);
  expect(whole).toBe(0);
});
