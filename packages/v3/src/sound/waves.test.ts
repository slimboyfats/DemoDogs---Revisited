import { afterEach, expect, test, vi } from 'vitest';
import { Waves } from './waves';

afterEach(() => void vi.unstubAllGlobals());

/** Each wave that was asked for: how much there is of every tone in it. */
const asked: Float32Array[] = [];
const ac = {
  createPeriodicWave: (_: Float32Array, parts: Float32Array) => {
    asked.push(parts);
    return { parts };
  },
} as unknown as BaseAudioContext;

/** How far out a wave is at a place, once round being 1. */
const at = (parts: Float32Array, x: number): number =>
  parts.reduce((sum, much, n) => sum + much * Math.sin(n * x * Math.PI * 2), 0);

test('each has the shape it is called by, and is worked out once for all tapes', () => {
  vi.stubGlobal(
    'OscillatorNode',
    class {
      constructor(
        readonly on: unknown,
        readonly like: { type: string; periodicWave: { parts: Float32Array } },
      ) {}
    },
  );
  const waves = new Waves();
  const [sine, square, saw, triangle] = (['sine', 'square', 'sawtooth', 'triangle'] as const).map(
    (shape) => {
      const o = waves.hums(ac, shape) as unknown as {
        like: { type: string; periodicWave: { parts: Float32Array } };
      };
      expect(o.like.type).toBe('custom');
      return o.like.periodicWave.parts;
    },
  );
  expect(at(sine!, 0.25)).toBeCloseTo(1, 3);
  expect(at(sine!, 1 / 12)).toBeCloseTo(0.5, 3);
  for (const x of [0.1, 0.25, 0.4]) {
    expect(at(square!, x)).toBeCloseTo(1, 2);
    expect(at(square!, x + 0.5)).toBeCloseTo(-1, 2);
    expect(at(saw!, x)).toBeCloseTo(x * 2, 2);
  }
  expect(at(triangle!, 0.125)).toBeCloseTo(0.5, 2);
  expect(at(triangle!, 0.25)).toBeCloseTo(1, 2);
  expect(at(triangle!, 0.75)).toBeCloseTo(-1, 2);
  waves.hums(ac, 'square');
  expect(asked).toHaveLength(4);
});
