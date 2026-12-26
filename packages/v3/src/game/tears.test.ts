import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Marks } from '../engine/marks';
import { M } from '../engine/materials';
import { Pointer } from '../input/hands';
import type { Solid } from '../world/solid';
import { Chase } from './chase';
import { DT } from './game';
import type { Make } from './garage';
import { Scrap } from './scrap';
import { alone, type Stage } from './testing';
import { bump } from './touching';
import { EVERYTHING, unpacked } from './unpacks';
import { idle, type Controls, type Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** What comes of so many seconds with these hands, out on the open ground at full speed: how many
 * blocks more are on them, once those that fly have come. */
function drives(on: Stage, seconds: number, hands: Partial<Controls>, start = 330): number {
  on.again('bruiser');
  const { me } = on;
  on.goes(0.8, () => ({}));
  on.put(me, -900, 300, 0, start);
  me.boost = 1;
  on.goes(seconds, () => ({ gas: 1, want: null, ...hands }));
  const slid = me.load!.n;
  // and they come to a stop where they are, so that nothing else is in their way
  on.goes(0.8, () => ({ want: null }));
  return Math.max(slid, me.load!.n);
}

const SLIDES: Partial<Controls> = { steer: 0.5, brake: true };

/** Half as broad is the broadest of the marks on the ground. */
function broad({ game }: Stage): number {
  const { marks } = game.tracks as unknown as { marks: Marks };
  return Math.max(0, ...Array.from({ length: marks.n }, (_, i) => marks.at(i)[4]));
}

describe('whoever goes round in a slide in an arena', () => {
  it('tears blocks out of the ground, the more the longer it goes on', () => {
    const [short, long] = [drives(stage, 0.9, SLIDES), drives(stage, 2.4, SLIDES)];
    expect(short).toBeGreaterThan(8);
    expect(long).toBeGreaterThan(short + 25);
    expect(long).toBeLessThan(120);
  });

  it('strikes gold once they have held it for long enough, and again after as long as that', () => {
    const gold = (seconds: number): number => {
      const threw = vi.spyOn(Scrap.prototype, 'throws');
      const rings = vi.spyOn(stage.game, 'noise');
      drives(stage, seconds, SLIDES);
      const n = threw.mock.calls.filter(([, , m]) => m === M.gold || m === M.goldLight).length;
      threw.mockRestore();
      // each time with a bell, a higher one than the last
      const bells = rings.mock.calls.filter(([what]) => what === 'can').map((c) => c[4]!);
      rings.mockRestore();
      expect(bells).toHaveLength(n / 12);
      expect(bells).toEqual([...bells].sort((a, b) => a - b));
      return n;
    };
    expect(gold(0.6)).toBe(0);
    expect(gold(1.3)).toBe(12);
    expect(gold(2.3)).toBe(24);
  });

  it('has none of them for driving on, or for a bend without a slide', () => {
    expect(drives(stage, 1.2, {})).toBe(0);
    expect(drives(stage, 1.2, { steer: 0.4 })).toBe(0);
  });

  it('and leaves furrows where they came out', () => {
    drives(stage, 1.5, SLIDES);
    // the broadest there are
    expect(broad(stage)).toBe(7.5);
    drives(stage, 1.5, { steer: 0.4 });
    expect(broad(stage)).toBeLessThan(6);
  });

  it('nor one who has it switched off', () => {
    stage.game.roads = false;
    expect(drives(stage, 2.4, SLIDES)).toBe(0);
    stage.game.roads = true;
  });

  it('but whoever is new has it from the very first round on, long before they unpack a road', () => {
    const { game } = stage;
    game.unpacks = () => unpacked(0);
    expect(drives(stage, 1.5, SLIDES)).toBeGreaterThan(20);
    expect(game.bout!.roads.none).toBe(true);
    game.unpacks = () => EVERYTHING;
  });

  it('nor one that nobody drives: it is one thing less to watch', () => {
    stage.again('bruiser');
    const { game, me } = stage;
    const { tears } = game.bout!;
    const seen = (v: Vehicle): boolean =>
      tears.does(Object.assign(v, { slid: 1, vx: 300, vy: 0, x: 0, y: 300, z: 0 }));
    expect(seen(me)).toBe(true);
    for (const v of game.vehicles) if (v !== me) expect(seen(v), v.name).toBe(false);
  });
});

describe('a thumb held to the side', () => {
  /** Seconds until gold comes out of the ground, on the picture from behind, with the thumb held so far round from
   * straight on (or let go for a moment after so many seconds); never is `Infinity`. */
  function strikes(make: Make, way: number, load: number, boost: boolean, lets?: number): number {
    stage.again(make);
    const { game, me } = stage;
    stage.put(me, -900, 300, 0, 330);
    stage.loads(me, load);
    me.boost = 1;
    const [chase, pointer] = [new Chase(game), new Pointer()];
    let held = 0;
    const hands = (): Controls => {
      chase.step(DT);
      const c = idle();
      const behind = { time: game.time, looks: chase.seen, faces: me.a, ahead: me.ahead };
      pointer.tells(c, Math.sin(held) * 40, -Math.cos(held) * 40 * 0.62, behind);
      c.boost = boost;
      return c;
    };
    stage.goes(0.6, hands);
    const threw = vi.spyOn(Scrap.prototype, 'throws');
    let t = 0;
    for (; t < 2.6 && !threw.mock.calls.some(([, , m]) => m === M.gold); t += 1 / 120) {
      const to = lets !== undefined && t > lets && t < lets + 0.7 ? 0.01 : way;
      held += Math.max(-14 * DT, Math.min(14 * DT, to - held));
      stage.goes(1 / 120, hands);
    }
    threw.mockRestore();
    return t < 2.6 ? t : Infinity;
  }

  it.each(['bruiser', 'bigpaw', 'mech', 'puffer'] as const)(
    'strikes gold within about a second in %s, though the picture only comes round after it',
    (make) => {
      for (const way of [1.2, 1.35, 1.5])
        for (const [load, boost] of [
          [0, true],
          [1500, false],
        ] as const)
          expect(strikes(make, way, load, boost), `${way} ${load}`).toBeLessThan(1.3);
    },
  );

  it('does not where it only points a little to the side, and begins anew once let go', () => {
    expect(strikes('bruiser', 0.7, 0, false)).toBe(Infinity);
    expect(strikes('bruiser', 1.5, 0, false, 0.5)).toBeGreaterThan(1.7);
  });
});

it('fewer come out of the ice, where one slides all the while', () => {
  const ice = alone('bruiser', 'lake');
  const n = drives(ice, 2.4, SLIDES);
  expect(n).toBeGreaterThan(5);
  expect(n).toBeLessThan(drives(stage, 2.4, SLIDES));
});

describe('with a mate on the leash beside them', () => {
  /** A thumb held to the left for so long, on an empty lawn: where they are after it, and how often the two of
   * them touched. The mate is on that side of them, or there is none. */
  function slides(on: Stage, side: number, load: number): readonly [number, number, number] {
    on.again('bruiser');
    const { game, me } = on;
    const mate = game.vehicles.find((v) => v.team === me.team && v !== me)!;
    on.loads(me, load);
    on.put(me, -900, 700, 0, 320);
    me.boost = 1;
    on.put(mate, -840, 700 + side * 205, 0, 320);
    let [touched, slid] = [0, 0];
    const goes = (seconds: number, want: () => number): void => {
      for (let i = 0; i < seconds * 120; i++) {
        on.goes(1 / 120, () => ({ gas: 1, boost: true, want: want() }), side ? mate : true);
        if (bump(me, mate)) touched++;
        slid = Math.max(slid, me.slid);
      }
    };
    goes(1, () => 0);
    expect(game.bout!.leashes!.of(me)?.mate ?? null).toBe(side ? mate : null);
    goes(1.5, () => me.a + 1.3);
    expect(slid).toBeGreaterThan(1);
    return [me.x, me.y, touched];
  }

  it.each([0, 1500])(
    'a slide with %i blocks on goes as it does alone, and never into them',
    (load) => {
      const empty = alone();
      const { world } = empty.game;
      const all: Solid[] = [];
      world.near(0, 0, 4000, (s) => void all.push(s));
      for (const s of all) world.remove(s);
      const [x, y] = slides(empty, 0, load);
      for (const side of [1, -1]) {
        const [ax, ay, touched] = slides(empty, side, load);
        expect(touched).toBe(0);
        expect(Math.hypot(ax - x, ay - y)).toBeLessThan(4);
      }
    },
  );
});
