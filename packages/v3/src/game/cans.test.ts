import { beforeAll, describe, expect, it, test, vi } from 'vitest';
import { M } from '../engine/materials';
import type { Mat4 } from '../engine/math';
import type { Renderer } from '../engine/renderer';
import type { Row } from '../world/rows';
import type { ArenaName } from '../world/worlds';
import { LOOMS } from './cans';
import { MAKES } from './garage';
import { alone, foeOf, phones, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** The row on the side of whoever drives here: the one home through the air, or the one out over the ground. */
function rowOf({ game, me }: Stage, high: boolean): Row {
  const home = game.bout!.arena.homes[me.team]!;
  const far = (r: Row): number => Math.hypot(r.cans[0]!.x - home.x, r.cans[0]!.y - home.y);
  const rows = game.bout!.cans.rows.filter((r) => r.high === high);
  return rows.sort((a, b) => far(a) - far(b))[0]!;
}

/** What comes of a drive along a row, from right before the one end of it to the other. */
interface Drive {
  /** Cans they had, blocks that flew out of those, and all the blocks they got meanwhile. */
  readonly had: number;
  readonly flew: number;
  readonly got: number;
  /** The least there was in the tank on the way, once they had the first one. */
  readonly least: number;
  readonly high: number;
  readonly seconds: number;
}

/** Whoever drives goes from can to can, `home` the other way than they lie. One that is up there is gone
 * along on a road out of their own blocks. */
function along(on: Stage, row: Row, home: boolean, boost: number): Drive {
  on.again('bruiser');
  on.goes(0.8, () => ({}));
  const { me, game } = on;
  const cans = home ? [...row.cans].reverse() : row.cans;
  const [a, b] = [cans[0]!, cans[1]!];
  const way = Math.atan2(b.y - a.y, b.x - a.x);
  on.put(me, a.x - Math.cos(way) * 90, a.y - Math.sin(way) * 90, way, 330);
  on.loads(me, 200);
  me.boost = boost;
  // (what they had is no longer on them once they are home)
  const { gets, scrap } = game.bout!;
  const throws = vi.spyOn(scrap, 'throws');
  const who = game.vehicles.indexOf(me);
  const [n, from] = [gets[who]!, game.time];
  let [k, had, least, high, till] = [0, 0, 1, 0, game.time];
  for (let i = 0; i < 1200 && k < cans.length; i++) {
    // the next one that is not beside them or behind yet
    const ahead = ({ x, y }: { x: number; y: number }): number =>
      (x - me.x) * Math.cos(me.a) + (y - me.y) * Math.sin(me.a);
    while (k < cans.length && ahead(cans[k]!) < 26) k++;
    const c = cans[Math.min(k, cans.length - 1)]!;
    const before = me.boost;
    on.goes(1 / 120, () => ({
      gas: 1,
      want: Math.atan2(c.y - me.y, c.x - me.x),
      jump: row.high && i < 5,
      boost: row.high && i > 5,
    }));
    if (me.boost > before + 0.05 || (before > 0.93 && me.boost >= 1)) had++;
    if (had) least = Math.min(least, me.boost);
    high = Math.max(high, me.up);
    till = game.time;
  }
  const gone = game.bout!.cans.rows.find((r) => r.cans === row.cans)!;
  had = gone.back.filter((t) => t > game.time).length;
  on.goes(0.8, () => ({ gas: 1, want: me.a }));
  const flew = throws.mock.calls.filter(([, , m]) => m === M.charge).length;
  throws.mockRestore();
  return { had, flew, got: gets[who]! - n, least, high, seconds: till - from };
}

describe('the cans in a row', () => {
  it('fill the tank of whoever drives along them, with more blocks in each one after another', () => {
    const row = rowOf(stage, false);
    const { had, flew, got, seconds } = along(stage, row, false, 0);
    expect(had).toBeGreaterThan(row.cans.length - 2);
    // 4, 8, 12 and so on up to 20, and all of them get to whoever drives
    expect(flew).toBeGreaterThan(110);
    expect(flew).toBeLessThan(180);
    expect(got).toBeGreaterThanOrEqual(flew);
    expect(seconds).toBeLessThan(4.5);
  });

  it('are there again after a while', () => {
    const row = stage.game.bout!.cans.rows.find((r) => r.back.some((t) => t > stage.game.time))!;
    stage.goes(4, () => ({}));
    const left = (): number => [...row.back].filter((t) => t > stage.game.time).length;
    expect(left()).toBeGreaterThan(5);
    stage.goes(5, () => ({}));
    expect(left()).toBe(0);
  });

  it('are there for every make, however tall: on the ground, and up where a road goes', () => {
    for (const make of MAKES) {
      stage.again(make);
      const { me, game } = stage;
      const { cans } = game.bout!;
      for (const high of [false, true]) {
        const row = cans.rows.find((r) => r.high === high)!;
        const { x, y, up } = row.cans[4]!;
        // its wheels are on the road there (game/roads.ts), and that goes by right under them
        stage.put(me, x, y, 0);
        me.up = high ? up - 12 : 0;
        cans.meets(me, game.vehicles.indexOf(me));
        expect(row.back[4], `${make} ${high ? 'up there' : 'on the ground'}`).toBeGreaterThan(
          game.time,
        );
      }
    }
  });

  it('are left to others by one that nobody drives, unless it runs dry', () => {
    stage.again('bruiser');
    const foe = foeOf(stage.game);
    const { cans } = stage.game.bout!;
    const row = rowOf(stage, false);
    const comes = (boost: number): number => {
      const n = foe.load!.n;
      for (const c of row.cans) {
        stage.put(foe, c.x, c.y, 0);
        foe.boost = boost;
        cans.meets(foe, stage.game.vehicles.indexOf(foe));
      }
      expect(foe.load!.n).toBe(n);
      return foe.boost;
    };
    expect(comes(0.6)).toBe(0.6);
    expect(comes(0.2)).toBeGreaterThan(0.3);
  });
});

it('is no bigger right before the eye than beside the one who drives', () => {
  const { cans } = alone('bruiser').game.bout!;
  const row = cans.rows.find((r) => r.high)!;
  const { x, y } = row.cans[5]!;
  const z = row.z[5]!;
  /** How high the one is that hangs there, and where its middle is, seen from so far off. */
  const seen = (off: number): [high: number, middle: number] => {
    const drawn: Mat4[] = [];
    const r = { sees: () => true, draw: (_: unknown, m: Mat4) => drawn.push(m.slice()) };
    cans.draw(r as unknown as Renderer, { x0: 0, y0: 0, x1: 0, y1: 0 }, [x + off, y, z]);
    const nearest = (m: Mat4): number => Math.hypot(m[12]! - x, m[13]! - y);
    const m = drawn.sort((a, b) => nearest(a) - nearest(b))[0]!;
    return [m[10]! * 21, m[14]! + (m[10]! * 21) / 2];
  };
  const [near, by, far] = [40, 120, 600].map(seen);
  expect(near![0]).toBeCloseTo(40 * LOOMS, 3);
  expect(by![0]).toBeCloseTo(120 * LOOMS, 3);
  expect(far![0]).toBe(42);
  // and it hangs where it did
  for (const [, middle] of [near!, by!, far!]) expect(Math.abs(middle - z)).toBeLessThan(6);
});

describe.each(['arena', 'moon', 'gulch'] as const)('the way home in %s', (name: ArenaName) => {
  it('is one ride through the air from the middle to the door, and the tank does not run dry', () => {
    const on = alone('bruiser', name);
    const row = rowOf(on, true);
    const { had, flew, got, least, high } = along(on, row, true, 0.4);
    expect(had).toBeGreaterThanOrEqual(row.cans.length - 1);
    expect(flew).toBeGreaterThan(200);
    expect(got).toBeGreaterThan(flew * 0.9);
    expect(least).toBeGreaterThan(0.2);
    expect(high).toBeGreaterThan(80);
    // and there one is home, or right before it
    const home = on.game.bout!.arena.homes[on.me.team]!;
    const v: Vehicle = on.me;
    expect(Math.hypot(v.x - home.x, v.y - home.y)).toBeLessThan(home.r + 160);
  });
});

test('who has which of them, and what comes out of the ground, is the same on every phone', () => {
  let [had, tore] = [0, 0];
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'wasp'], 6, (game) => {
    const { cans, tears } = game.bout!;
    const low = cans.rows.filter((r) => !r.high);
    for (const [k, v] of game.people.entries()) {
      const [a, b] = low[k % 2]!.cans;
      const way = Math.atan2(b!.y - a!.y, b!.x - a!.x);
      const [x, y] = [a!.x - Math.cos(way) * 90, a!.y - Math.sin(way) * 90 - k * 20];
      Object.assign(v, { x, y, a: way, vx: Math.cos(way) * 300, vy: Math.sin(way) * 300 });
    }
    // from can to can as long as there are some, and round in a slide after that
    const step = game.step.bind(game);
    let i = 0;
    game.step = (hands): void => {
      i++;
      step(
        (hands as Controls[]).map((c, k) => {
          const { cans } = low[k % 2]!;
          const { x, y } = cans[Math.min(cans.length - 1, Math.floor(i / 34))]!;
          const v = game.people[k]!;
          return i < 330
            ? { ...c, want: Math.atan2(y - v.y, x - v.x), boost: false, brake: false, jump: false }
            : { ...c, want: null, steer: 0.5, brake: true, boost: false, jump: false };
        }),
      );
      had = Math.max(had, cans.rows.flatMap((r) => [...r.back]).filter((t) => t).length);
      tore += game.people.filter((v) => tears.does(v)).length;
    };
  });
  expect(two).toEqual(one);
  expect(three).toEqual(one);
  expect(had).toBeGreaterThan(8);
  expect(tore).toBeGreaterThan(200);
}, 60_000);
