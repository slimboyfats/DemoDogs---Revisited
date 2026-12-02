import { describe, expect, it } from 'vitest';
import { makeWorld, runUntil } from '../../../src/testing';

const V = 'venue.mirror-mile';

describe(V, () => {
  it('an all-AI race runs to the finish', () => {
    const w = makeWorld({ venue: V, car: 'car.mutt', autopilot: true });
    runUntil(w, (w) => w.phase === 'over', 60 * 360);
    expect(w.phase).toBe('over');
    expect(w.finishers.length).toBeGreaterThanOrEqual(1);
  });

  it('is a glass Manhattan: skyscrapers right by the road, many times as tall as a car', () => {
    const w = makeWorld({ venue: V });
    const towers = w.statics.filter((s) => s.def.id.startsWith('prop.skyscraper-'));
    expect(new Set(towers.map((s) => s.group)).size).toBeGreaterThan(40);
    expect(towers.every((s) => s.storeys! >= 8 && s.lean !== undefined)).toBe(true);
    // (close enough to the kerb that a phone shows them as you drive by)
    const near = towers.filter((s) => (w.grid?.at(s.x, s.y) ?? 0) < w.road / 2 + 30);
    expect(near.length).toBeGreaterThan(100);
    expect(towers.every((s) => w.offroad(s.x, s.y))).toBe(true);
  });
});
