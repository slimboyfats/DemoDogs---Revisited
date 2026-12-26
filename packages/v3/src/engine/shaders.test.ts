import { describe, expect, it } from 'vitest';
import { ROUGHLY } from './digits';
import { DOME_FS, DOME_VS } from './domes';
import { ABOUT_VS, CALM_FS, lensFS } from './lens';
import { MOTES_FS } from './motes';
import { COAT_FS, coatVS, groundFS, groundVS } from './painter';
import { polishFS } from './polish';
import { PUFF_FS } from './puffs';
import * as S from './shaders';
import { SKY_FS } from './skies';
import { BLADES_FS, BLADES_VS, SOWN_FS, SOWN_VS } from './sown';
import { WATER_FS, WATER_VS } from './water';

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

  it('leaves alone what else is told with how many faces a rectangle has each way', () => {
    // (over those two numbers lies where it begins in its thing: coats were painted with the wrong blocks once)
    let n = 0;
    for (const [file, text] of Object.entries(SOURCES))
      for (const [line, coat] of text.matchAll(/(v_coat = .*)?face\.y >> 10.{0,9}/g)) {
        n++;
        // (a coat hands all of it on, and the program that is given it takes that apart)
        if (!coat) expect(line, file).toMatch(/>> 10\) & 1023u$/);
      }
    expect(n).toBeGreaterThan(3);
    expect(S.thingFS()).toContain('v_coat.z & 1023');
  });

  it('has a colour worked out in as many bits as it needs, and no more', () => {
    // (a phone takes twice as long over the others, and nothing here ever shows that)
    const all = [S.blockFS(), polishFS(), S.thingFS(), S.paneFS(), S.CUBE_FS, S.HALO_FS];
    for (const fs of [
      ...all,
      S.FAR_FS,
      S.PRINT_FS,
      groundFS(),
      groundFS(true),
      PUFF_FS,
      MOTES_FS,
      SKY_FS,
      DOME_FS,
      lensFS('flies'),
    ])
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
      block: [S.blockVS(true), S.blockFS(true)],
      fine: [S.blockVS(), polishFS()],
      thing: [S.thingVS(true), S.thingFS(true)],
      far: [S.FAR_VS, S.FAR_FS],
      print: [S.PRINT_VS, S.PRINT_FS],
      pane: [S.blockVS(true), S.paneFS(true)],
      ground: [groundVS(), groundFS()],
      lawn: [groundVS(true), groundFS(true)],
      water: [WATER_VS, WATER_FS],
      coat: [coatVS(8), COAT_FS],
      marks: [S.MARK_VS, S.MARK_FS],
      flies: [ABOUT_VS, lensFS('flies')],
      calm: [ABOUT_VS, CALM_FS],
      above: [S.ABOVE_VS, S.ABOVE_FS],
      sown: [SOWN_VS, SOWN_FS],
      blades: [BLADES_VS, BLADES_FS],
      dome: [DOME_VS, DOME_FS],
    };
    for (const [program, [vs, fs]] of Object.entries(pairs)) {
      const [one, other] = [told(vs!), told(fs!)];
      const both = [...one.keys()].filter((name) => other.has(name));
      expect(both.length, program).toBeGreaterThan(0);
      for (const name of both) expect(one.get(name), `${program}: ${name}`).toBe(other.get(name));
    }
  });

  it('is no more than every phone has room for from a corner to a point', () => {
    const all = {
      block: S.blockVS(true),
      thing: S.thingVS(true),
      ground: groundVS(),
      lawn: groundVS(true),
      far: S.FAR_VS,
      print: S.PRINT_VS,
      water: WATER_VS,
      coat: coatVS(8),
      dome: DOME_VS,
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
