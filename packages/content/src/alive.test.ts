import { describe, expect, it } from 'vitest';
import { offWay } from '@demodogs/sim';
import { loadContent } from './index';
import { makeWorld } from './testing';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** What a world has going on round it, as one line: the ways, the sights, what flies over. */
const told = (w: ReturnType<typeof makeWorld>): string =>
  [
    ...w.treks.map((K) => `${K.rule.lead ?? K.rule.prop} ${K.xs.map(Math.round).join(' ')}`),
    ...w.statics.map((s) => `${s.def.id} ${Math.round(s.x)} ${Math.round(s.y)}`),
    ...w.flyby.map((f) => `${f.prop} ${f.every}`),
  ].join('|');

/**
 * What goes on round a race (a venue's `life`) is drawn afresh for each race from the race's
 * seed: the same seed lays the same, so every screen of an online race agrees, and another seed
 * lays something else. Whatever is drawn, what travels has its way to itself: nothing solid
 * stands on it (not what a rule laid, nor what the venue put down by hand), no tile or bump lies
 * where something heavy crosses, and nothing crosses near the start.
 */
describe('life round a race', () => {
  for (const v of loadContent().venue.values()) {
    if (!v.life) continue;
    it(`${v.id}: every race is laid out afresh, and fairly`, () => {
      const seen = new Set<string>();
      let ways = 0;
      let sights = 0;
      for (const seed of SEEDS) {
        const w = makeWorld({ venue: v.id, rivals: 0, seed });
        const found: string[] = [];
        for (const K of w.treks) {
          ways++;
          for (const s of w.statics) {
            if (!s.def.solid || s.def.pad || s.def.id === K.rule.ends) continue;
            if (offWay(K, s.x, s.y) < K.size + s.def.radius)
              found.push(
                `${s.def.id} at ${Math.round(s.x)}, ${Math.round(s.y)} on the way of ${K.rule.prop}`,
              );
          }
          if (K.heavy && K.rule.cross)
            for (const s of [...w.pads, ...w.mounds])
              if (offWay(K, s.x, s.y) < 60) found.push(`${s.def.id} where ${K.rule.prop} crosses`);
          if (K.rule.cross && (K.rule.cross.at < 0.05 || K.rule.cross.at > 0.94))
            found.push(`${K.rule.prop} crosses at the start`);
        }
        expect(found, `seed ${seed}`).toEqual([]);
        expect(w.treks.filter((K) => K.heavy && K.rule.cross).length).toBeLessThanOrEqual(2);
        expect(w.flyby.length).toBeGreaterThan(0);
        sights += w.statics.filter(
          (s) => s.def.id === 'prop.fans' || s.def.spout || s.def.float,
        ).length;
        seen.add(told(w));
      }
      // (no two of them alike, and none of them bare)
      expect(seen.size).toBe(SEEDS.length);
      expect(ways).toBeGreaterThanOrEqual(SEEDS.length);
      expect(sights).toBeGreaterThan(SEEDS.length * 6);
    });
    it(`${v.id}: the same seed lays the same race`, () => {
      const a = makeWorld({ venue: v.id, rivals: 0, seed: 77 });
      const b = makeWorld({ venue: v.id, rivals: 0, seed: 77 });
      expect(told(a)).toBe(told(b));
      expect(a.critters.map((k) => [k.def.id, k.x, k.y])).toEqual(
        b.critters.map((k) => [k.def.id, k.x, k.y]),
      );
    });
  }
});
