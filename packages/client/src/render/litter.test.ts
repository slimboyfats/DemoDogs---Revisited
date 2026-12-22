import { describe, expect, it } from 'vitest';
import { Litter } from './litter';
import type { Voxel } from './voxels';

const block = (x: number, y = 0): Voxel => ({
  x,
  y,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  rot: 0,
  spin: 0,
  rgb: 0xffffff,
  s: 1,
  age: 0,
});

describe('blocks lying about', () => {
  it('keeps the newest, and gives back the oldest when there is no room', () => {
    const l = new Litter();
    expect([1, 2, 3].map((x) => l.lay(block(x), 3))).toEqual([null, null, null]);
    expect(l.lay(block(4), 3)?.x).toBe(1);
    expect(l.lay(block(5), 3)?.x).toBe(2);
    expect(l.lying.map((b) => b.x).sort()).toEqual([3, 4, 5]);
  });

  it('lets them go when fewer may lie, and keeps none at none', () => {
    const l = new Litter();
    for (let x = 0; x < 6; x++) l.lay(block(x), 6);
    const gone: number[] = [];
    l.trim(2, (b) => gone.push(b.x));
    expect(gone).toHaveLength(4);
    expect(l.lying).toHaveLength(2);
    l.trim(0, () => {});
    expect(l.lay(block(9), 0)?.x).toBe(9);
  });

  it('is sent flying by a car at speed, and lies still under a slow one', () => {
    const l = new Litter();
    l.lay(block(3), 9);
    l.lay(block(80), 9);
    const up: Voxel[] = [];
    l.kick(
      { x: 0, y: 0, vx: 20, vy: 0, r: 8 },
      (v) => up.push(v),
      () => 0.5,
    );
    expect(up).toHaveLength(0);
    l.kick(
      { x: 0, y: 0, vx: 150, vy: 0, r: 8 },
      (v) => up.push(v),
      () => 0.5,
    );
    expect(up).toHaveLength(1);
    expect(up[0]!.vx).toBeGreaterThan(0);
    // (never so hard that it breaks up again where it lands)
    expect(up[0]!.vz).toBeLessThan(80);
    expect(l.lying.map((b) => b.x)).toEqual([80]);
  });
});
