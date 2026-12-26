import { beforeEach, describe, expect, it } from 'vitest';
import type { News } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import { Lines } from './lines';

const [biscuit, duke] = [{ name: 'BISCUIT' }, { name: 'DUKE' }] as unknown as [Vehicle, Vehicle];
const twist: News = { text: 'MOON JUMPS!', big: true };
const missile: News = { text: 'MISSILE! JUMP!', tone: 'bad' };
const nice: News = { text: 'ROCKET READY', tone: 'good' };
const hooked = (who: Vehicle): News => ({
  text: `HOOKED BY ${(who as { name: string }).name}`,
  tone: 'bad',
  who,
});

describe('what stands at the top of the picture', () => {
  let lines: Lines;
  beforeEach(() => (lines = new Lines((v) => v.name)));

  it('is one line at a time, there long enough to be read', () => {
    expect(lines.takes([nice], 10)).toBe(nice);
    expect(lines.stands(10.5)).toBe(true);
    // the next one waits until this one was read
    expect(lines.takes([missile], 10.5)).toBe(null);
    expect(lines.takes([], 10.8)).toBe(null);
    expect(lines.takes([], 11)).toBe(missile);
    expect(lines.stands(13.5)).toBe(true);
    expect(lines.stands(13.7)).toBe(false);
  });

  it('is great news before what is bad, and that before all else', () => {
    expect(lines.takes([nice, twist, missile], 10)).toBe(twist);
    // it has all of its time, and what is no news any more by then is let be
    expect(lines.takes([missile], 10.1)).toBe(null);
    for (let t = 10.2; t < 13; t += 0.1) expect(lines.takes([], t)).toBe(null);
    expect(lines.takes([missile], 12)).toBe(null);
    expect(lines.takes([], 12.7)).toBe(missile);
  });

  it('is a warning no more than twice in a round', () => {
    for (const t of [10, 30]) expect(lines.takes([missile], t)).toBe(missile);
    expect(lines.takes([missile], 60)).toBe(null);
    for (const t of [70, 90, 110]) expect(lines.takes([nice], t)).toBe(nice);
  });

  it('is not what is to be seen anyway', () => {
    expect(lines.takes([{ ...twist, extra: true }], 10)).toBe(null);
  });

  it('is not the same thing again right away, whoever does it and however much of it', () => {
    const took = (n: number): News => ({ text: `THEY TOOK ${n}`, tone: 'bad' });
    expect(lines.takes([hooked(biscuit)], 10)?.text).toBe('HOOKED BY BISCUIT');
    expect(lines.takes([hooked(duke)], 15)).toBe(null);
    expect(lines.takes([took(300)], 16)?.text).toBe('THEY TOOK 300');
    expect(lines.takes([took(500)], 20)).toBe(null);
    expect(lines.takes([hooked(duke)], 26)?.text).toBe('HOOKED BY DUKE');
  });

  it('begins anew with another round', () => {
    expect(lines.takes([missile], 100)).toBe(missile);
    expect(lines.takes([missile], 3)).toBe(missile);
  });
});
