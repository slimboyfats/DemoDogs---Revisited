import { describe, expect, it } from 'vitest';
import { turn } from '../world/course';
import type { Does } from './ahead';
import { DT, type Game } from './game';
import { blankGame, onTheRoad, thumb } from './testing';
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
      drives(game, 700, (i) => goes(a0 + 0.35 * Math.sign(Math.cos(i / 55))), { each });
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
  /** On the road at a place, on its way along it, with hands that count later. */
  const at = (s: number, looks = true): Game => {
    const { game } = onTheRoad('wasp');
    game.step(idle());
    const { course } = game.world;
    const p = course.stand(s);
    const [vx, vy] = [Math.cos(p.a) * 280, Math.sin(p.a) * 280];
    Object.assign(game.me, { x: p.x, y: p.y, a: p.a, vx, vy });
    course.near(p.x, p.y, game.me.spot);
    game.me.near = true;
    const due = Array.from({ length: LATE }, (): Does => [goes(p.a), 1]);
    if (looks) for (let i = 0; i < 200; i++) game.ahead.looks(due, 2 * DT);
    return game;
  };
  /** Somewhere the road bends well. */
  const bend = (): number => {
    const { course } = onTheRoad('wasp').game.world;
    let s = 0;
    while (Math.abs(course.bend(s)) < 0.002) s += 20;
    return s;
  };

  it('is along the road there, for whoever points along it here', () => {
    const s = bend();
    const game = at(s);
    const { course } = game.world;
    const here = course.stand(s).a;
    const there = course.stand(s + 280 * LATE * DT).a;
    expect(Math.abs(turn(here, there))).toBeGreaterThan(0.08);
    expect(turn(there, game.ahead.means(goes(here)).want!)).toBeCloseTo(0, 1);
    // as much to one side of it as they point
    expect(turn(there, game.ahead.means(goes(here + 0.3)).want!)).toBeCloseTo(0.3, 1);
  });

  it('is what it is for whoever points across it, or whose hands count at once', () => {
    const s = bend();
    const game = at(s);
    const across = game.world.course.stand(s).a + Math.PI / 2;
    expect(game.ahead.means(goes(across)).want).toBe(across);
    const { a } = game.me;
    expect(at(s, false).ahead.means(goes(a)).want).toBe(a);
    expect(game.ahead.means(idle()).want).toBe(null);
  });
});
