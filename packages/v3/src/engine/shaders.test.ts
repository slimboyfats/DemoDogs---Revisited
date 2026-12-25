import { describe, expect, it } from 'vitest';
import { ROUGHLY } from './digits';
import { MOTES_FS } from './motes';
import { COAT_FS, coatVS, groundFS, groundVS } from './painter';
import { PUFF_FS } from './puffs';
import * as S from './shaders';
import { SKY_FS } from './skies';
import { WATER_FS, waterVS } from './water';
import { WEAVE_VS } from './weave';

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

  it('has a colour worked out in as many bits as it needs, and no more', () => {
    // (a phone takes twice as long over the others, and nothing here ever shows that)
    const all = [S.blockFS(), S.thingFS(), S.FAR_FS, S.paneFS(), S.CUBE_FS, S.HALO_FS];
    for (const fs of [...all, groundFS(), groundFS(true), PUFF_FS, MOTES_FS, SKY_FS])
      expect(
        fs
          .slice(0, fs.indexOf('void main'))
          .match(/^precision \w+ float;/gm)!
          .at(-1),
      ).toBe(ROUGHLY);
  });

  it('says the same of a number in both halves of a program', () => {
    // else a chip will not have it at all: how fine each number is that is handed in, by its name
    const told = (src: string): Map<string, string> => {
      const all = new Map<string, string>();
      const usual = new Map<string, string>();
      for (const [, how, kind, own, of, name] of src.matchAll(
        /^precision (\w+) (\w+);|uniform +(?:(highp|mediump) )?(\w+) (\w+)/gm,
      ))
        if (how) usual.set(kind!, how);
        else if (name)
          all.set(name, own ?? usual.get(/^(?:vec|mat)\d$/.test(of!) ? 'float' : of!) ?? 'unsaid');
      return all;
    };
    const pairs = {
      block: [S.blockVS(true, true), S.blockFS(true)],
      thing: [S.thingVS(true, true), S.thingFS(true)],
      far: [S.farVS(true), S.FAR_FS],
      pane: [S.blockVS(true, true), S.paneFS(true)],
      ground: [groundVS(true), groundFS()],
      lawn: [groundVS(true, true), groundFS(true)],
      water: [waterVS(true), WATER_FS],
      coat: [coatVS(true, 8), COAT_FS],
      marks: [S.MARK_VS, S.MARK_FS],
      above: [S.aboveVS(true), S.ABOVE_FS],
    };
    for (const [program, [vs, fs]] of Object.entries(pairs)) {
      const [one, other] = [told(vs!), told(fs!)];
      const both = [...one.keys()].filter((name) => other.has(name));
      expect(both.length, program).toBeGreaterThan(0);
      for (const name of both) expect(one.get(name), `${program}: ${name}`).toBe(other.get(name));
    }
  });

  it('goes by the points of the screen where fewer are drawn', () => {
    // what stands is drawn into a smaller picture (weave.ts): whatever asks how broad a point is has to
    // take that by `FINER`, or it is coarser than it looks. What only lies over the picture need not
    const over = ['./domes.ts', './water.ts'];
    let n = 0;
    for (const [file, text] of Object.entries(SOURCES))
      for (const line of text.split('\n'))
        for (const [, after] of line.matchAll(/\b(?:fwidth|dFdx|dFdy)\(\w[\w.]*\)(.{0,9})/g)) {
          n++;
          if (!over.includes(file)) expect(after, `${file}: ${line}`).toMatch(/^\)? \* FINER/);
        }
    expect(n).toBeGreaterThan(12);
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
      weave: WEAVE_VS,
    };
    for (const [name, vs] of Object.entries(all)) {
      const out = [
        ...vs.matchAll(/^(?:flat )?out (?:highp |mediump )?(\w+) \w+(?:\[(\d+)\])?;/gm),
      ].flatMap((l) => Array.from({ length: Number(l[2] ?? 1) }, () => l));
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
