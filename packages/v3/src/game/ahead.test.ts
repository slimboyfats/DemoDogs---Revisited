import { describe, expect, it } from 'vitest';
import { turn } from '../world/course';
import type { Solid } from '../world/solid';
import type { Does } from './ahead';
import { DT, type Game } from './game';
import { alone, blankGame, onTheRoad, thumb } from './testing';
import { idle, type Controls } from './vehicle';

/** After how many steps hands count in here: a quarter of a second. */
const LATE = 30;

/** Drives for so many steps by hands that only count later, sixty pictures a second, and looks
 * ahead if it is to; `each` step it is told what there is to be seen. */
function drives(
  game: Game,
  steps: number,
  hands: (step: number) => Controls,
  { looks = true, late = LATE, each = (): void => undefined } = {},
): void {
  const due: Controls[] = [];
  for (let i = 0; i < steps; i++) {
    due.push(hands(i));
    game.step(due.length > late ? due.shift()! : idle());
    if (looks && i % 2) game.ahead.looks(due.length ? due.map((c): Does => [c, 1]) : [], 2 * DT);
    each();
  }
}
const goes = (want: number, more: Partial<Controls> = {}): Controls => ({
  ...idle(),
  want,
  gas: 1,
  ...more,
});

describe('hands that only count later', () => {
  it('turn the vehicle at once, as far as anybody can see', () => {
    const { game } = onTheRoad('wasp');
    const a0 = game.me.a;
    drives(game, 240, () => goes(a0));
    drives(game, 14, () => goes(a0 + 0.9));
    expect(Math.abs(turn(a0, game.me.a))).toBeLessThan(0.01);
    expect(turn(a0, game.shown().a)).toBeGreaterThan(0.1);
  });

  it('are seen to do what they will have done', () => {
    for (const make of ['bruiser', 'tank', 'mech', 'puffer'] as const) {
      const { game } = onTheRoad(make);
      const a0 = game.me.a;
      const seen: number[] = [];
      let [most, n] = [0, 0];
      const each = (): void => {
        seen.push(game.shown().a);
        const then = seen.length > LATE ? seen.shift()! : null;
        if (then === null || n++ < 200) return;
        most = Math.max(most, Math.abs(turn(then, game.me.a)));
      };
      const sways = (i: number): Controls => goes(a0 + 0.35 * Math.sign(Math.cos(i * DT * 2.2)));
      drives(game, 5.8 / DT, sways, { each });
      expect(most, make).toBeLessThan(0.1);
    }
  });

  it('move it off its place no further than it will go off its way', () => {
    const { game } = onTheRoad('wasp');
    const a0 = game.me.a;
    const off = (): number => {
      const { me } = game;
      const { x, y } = game.shown();
      return Math.hypot(x - me.x, y - me.y);
    };
    // straight on, as fast as it gets, it is where it is
    drives(game, 500, () => goes(a0));
    expect(off()).toBeLessThan(1.5);
    drives(game, 30, () => goes(a0 + 1.2));
    expect(off()).toBeGreaterThan(2);
    expect(off()).toBeLessThan(30);
  });

  it('leave its gun on whom it is after', () => {
    const { game } = onTheRoad('wasp', ['bruiser']);
    const a0 = game.me.a;
    drives(game, 200, () => goes(a0));
    drives(game, 25, () => goes(a0 + 1.2));
    const { me } = game;
    const seen = game.shown();
    expect(Math.abs(turn(me.a, seen.a))).toBeGreaterThan(0.15);
    expect(turn(me.a + me.aim, seen.a + seen.aim)).toBeCloseTo(0, 6);
  });

  it('are only to be looked at: the race is the same whether one looks ahead or not', () => {
    const prints = [true, false].map((looks) => {
      const { game } = blankGame('wasp');
      game.begin(1);
      drives(game, 9 / DT, (i) => thumb(game, 0, i), {
        looks,
        each: () => {
          if (looks && game.time % 0.1 < DT) game.draw(game.camera(2.2));
        },
      });
      return game.print;
    });
    expect(prints[0]).toBe(prints[1]);
  }, 30000);

  it('are where they are when they count at once', () => {
    const { game } = onTheRoad('wasp');
    drives(game, 60, () => goes(game.me.a), { late: 0 });
    expect(game.shown() === game.me).toBe(true);
  });
});

describe('what hands mean that only count further on', () => {
  /** How far off the middle of the road one gets who points along it from where the vehicle is seen,
   * on the average. */
  const strays = (means: boolean): number => {
    const { game } = onTheRoad('wasp');
    const { me, ahead } = game;
    let [sum, n] = [0, 0];
    const hands = (): Controls => {
      const { x, y } = game.shown();
      const to = game.world.course.stand(me.spot.s + 200);
      const c = goes(Math.atan2(to.y - y, to.x - x));
      return means ? ahead.means(c) : c;
    };
    const each = (): void => {
      sum += Math.abs(me.spot.d);
      n++;
    };
    drives(game, 25 / DT, hands, { each });
    return sum / n;
  };

  it('is the lane of the road they point at', () => {
    const without = strays(false);
    expect(strays(true)).toBeLessThan(without * 0.7);
  });

  it('is what it is for whoever points across the road, or whose hands count at once', () => {
    const { game } = onTheRoad('wasp');
    const { a } = game.me;
    expect(game.ahead.means(goes(a + 0.2)).want).toBe(a + 0.2);
    drives(game, 200, () => goes(a));
    expect(game.ahead.means(goes(a + Math.PI / 2)).want).toBe(a + Math.PI / 2);
    expect(game.ahead.means(idle()).want).toBe(null);
  });

  it('is a place out on the lawn where there is nothing else, seen from where one is by then', () => {
    for (const late of [LATE, 2 * LATE]) {
      const stage = alone('bruiser');
      const { game } = stage;
      const { me, world, ahead } = game;
      const all: Solid[] = [];
      world.near(0, 0, 4000, (s) => all.push(s));
      for (const s of all) world.remove(s);
      stage.put(me, -900, 0, 0, 380);
      drives(game, 90, () => goes(0, { boost: true }), { late });
      // straight on is straight on, however fast one is and however late it counts
      expect(ahead.means(goes(0)).want).toBeCloseTo(0, 1);
      const aside = ahead.means(goes(1.2)).want! - 1.2;
      expect(aside).toBeGreaterThan(0.2);
      expect(aside).toBeLessThan(1);
    }
  });
});

it('is shown somewhere else by a soft push, not by a hop, when it will be somewhere else', () => {
  const { game, put } = alone('bruiser');
  const { me, ahead } = game;
  put(me, -900, 0, 0, 380);
  drives(game, 60, () => goes(0));
  const [x, y] = [me.x, me.y];
  const off = Array.from({ length: 30 }, () => {
    ahead.looks([[goes(1.4), 60]], 2 * DT);
    return Math.hypot(ahead.shown.x - x, ahead.shown.y - y);
  });
  const all = off.at(-1)!;
  expect(all).toBeGreaterThan(10);
  // it sets off with less than a tenth of the way, and is nearly there a fifth of a second later
  expect(off[0]! / all).toBeLessThan(0.1);
  expect(off[12]! / all).toBeGreaterThan(0.9);
});
