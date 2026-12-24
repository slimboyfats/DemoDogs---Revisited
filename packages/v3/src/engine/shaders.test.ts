import { describe, expect, it } from 'vitest';
import { coatVS, groundVS } from './painter';
import * as S from './shaders';
import { waterVS } from './water';

const SOURCES = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** How many numbers go into one of a kind. */
const WIDE: Readonly<Record<string, number>> = { float: 1, int: 1, uint: 1 };
const wide = (kind: string): number => WIDE[kind] ?? Number(kind.at(-1));

describe('what the shaders ask of a chip', () => {
  it('is told how finely each texture is to be read', () => {
    // one that nothing is said of is read in eleven bits by some phones: things stand elsewhere then
    let n = 0;
    for (const [file, text] of Object.entries(SOURCES))
      for (const [line, own, kind] of text.matchAll(
        /uniform +(highp |mediump )?(\w*sampler\w*) /g,
      )) {
        n++;
        if (!own) expect(S.HEAD, `${file}: ${line}`).toContain(`precision highp ${kind};`);
      }
    expect(n).toBeGreaterThan(30);
  });

  it('is no more than every phone has room for from a corner to a point', () => {
    const all = {
      block: S.blockVS(true, true),
      thing: S.thingVS(true, true),
      ground: groundVS(true),
      lawn: groundVS(true, true),
      far: S.farVS(true),
      water: waterVS(true),
      coat: coatVS(true, 8),
    };
    for (const [name, vs] of Object.entries(all)) {
      const out = [...vs.matchAll(/^(?:flat )?out (?:highp |mediump )?(\w+) \w+;/gm)];
      expect(out.length, name).toBeGreaterThan(0);
      // WebGL2 promises fifteen rows of four numbers
      expect(out.length, name).toBeLessThanOrEqual(15);
      expect(
        out.reduce((all, [, kind]) => all + wide(kind!), 0),
        name,
      ).toBeLessThanOrEqual(60);
    }
  });
});
