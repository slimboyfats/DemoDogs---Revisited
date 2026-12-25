import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Sound } from './sound';
import { Takes } from './takes';

/** A room to take something down in: what comes out is a second of ones and twos, turn by turn. */
class Room {
  constructor(
    readonly channels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    if (refuses) throw new Error('none here');
  }
  createBuffer(_: number, n: number): { length: number; getChannelData: () => Float32Array } {
    const d = new Float32Array(n);
    return { length: n, getChannelData: () => d };
  }
  startRendering(): Promise<unknown> {
    const b = this.createBuffer(1, this.length);
    b.getChannelData().forEach((_, i, d) => (d[i] = 1 + (i % 2)));
    return Promise.resolve(b);
  }
}
let refuses = false;

const made: string[] = [];
beforeEach(() => {
  refuses = false;
  made.length = 0;
  vi.stubGlobal('OfflineAudioContext', Room);
  vi.spyOn(Sound, 'once').mockImplementation((what) => {
    made.push(what);
    return 0.5;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/** So many pictures in which there is nothing else to do. */
const calm = async (t: Takes, n: number): Promise<void> => {
  for (let i = 0; i < n; i++) {
    t.step();
    await Promise.resolve();
  }
};

test('one of each is taken down before a second one of any, and then no more of them', async () => {
  const t = new Takes();
  expect(t.of('blast')).toBeNull();
  await calm(t, 400);
  const kinds = new Set(made);
  expect(made[0]).toBe('blast');
  expect(new Set(made.slice(0, kinds.size))).toEqual(kinds);
  for (const k of kinds) expect(made.filter((m) => m === k)).toHaveLength(3);
});

test('they are played in turn, and are as long as what is heard', async () => {
  const t = new Takes();
  await calm(t, 400);
  const three = [t.of('blast'), t.of('blast'), t.of('blast')];
  expect(new Set(three).size).toBe(3);
  expect(t.of('blast')).toBe(three[0]);
  expect(three[0]!.length).toBe(16_000);
});

test('what belongs to one arena is taken down once it was heard, a voice never', async () => {
  const t = new Takes();
  await calm(t, 400);
  expect(made).not.toContain('ice');
  expect(t.of('ice')).toBeNull();
  expect(t.of('bark')).toBeNull();
  await calm(t, 400);
  expect(t.of('ice')).not.toBeNull();
  expect(made).not.toContain('bark');
});

test('a browser that cannot has all of it made on the spot', async () => {
  refuses = true;
  const t = new Takes();
  await calm(t, 5);
  expect(t.of('blast')).toBeNull();
  expect(made).toHaveLength(0);
});
