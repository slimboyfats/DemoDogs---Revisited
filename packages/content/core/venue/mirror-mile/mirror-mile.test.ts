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

  it('is a glass city: big-window houses and cafés close by the road, towers behind', () => {
    const w = makeWorld({ venue: V });
    const ids = (p: (id: string) => boolean) => w.statics.filter((s) => p(s.def.id));
    const houses = ids((id) => id.startsWith('prop.townhouse-') || id === 'prop.glass-house');
    const cafes = ids((id) => id === 'prop.glass-cafe');
    expect(houses.length).toBeGreaterThan(60);
    expect(cafes.length).toBeGreaterThan(8);
    expect(ids((id) => id.startsWith('prop.tower-')).length).toBeGreaterThan(20);
    // (close enough to the kerb that a phone shows them as you drive by)
    const near = [...houses, ...cafes].filter((s) => (w.grid?.at(s.x, s.y) ?? 0) < w.road / 2 + 40);
    expect(near.length).toBeGreaterThan(houses.length * 0.6);
    // and none of them on the road
    expect([...houses, ...cafes].every((s) => w.offroad(s.x, s.y))).toBe(true);
  });
});
