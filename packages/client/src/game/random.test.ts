import { describe, expect, it } from 'vitest';
import { SEED_COUNT, seedCode } from '@demodogs/sim';
import { noteRoll, recentRolls, rollSeed, seedLink, seedParam } from './random';

function store(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

describe('random track seeds', () => {
  it('rolls a seed a code can hold', () => {
    expect(rollSeed(() => 0)).toBe(0);
    expect(rollSeed(() => 0.999999999)).toBe(SEED_COUNT - 1);
  });

  it('a link carries the seed and the address reads it back', () => {
    const link = seedLink({ origin: 'https://x.test', pathname: '/game/' }, 123456);
    expect(link).toBe(`https://x.test/game/?random=${seedCode(123456)}`);
    expect(seedParam(new URL(link).searchParams.get('random'))).toBe(123456);
    expect(seedParam('')).toBeNull();
    expect(seedParam(null)).toBeNull();
    expect(seedParam('!!')).toBeNull();
  });

  it('keeps the last six raced, newest first, each once', () => {
    const s = store();
    for (let i = 0; i < 8; i++) noteRoll(s, i, `Track ${i}`);
    noteRoll(s, 5, 'Track 5');
    const all = recentRolls(s);
    expect(all).toHaveLength(6);
    expect(all[0]).toEqual({ code: seedCode(5), name: 'Track 5' });
    expect(all.filter((r) => r.code === seedCode(5))).toHaveLength(1);
    s.setItem('dd-random-v1', '{broken');
    expect(recentRolls(s)).toEqual([]);
    expect(recentRolls(null)).toEqual([]);
  });
});
