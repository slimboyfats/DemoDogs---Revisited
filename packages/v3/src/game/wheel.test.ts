import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PINS } from '../world/fair';
import type { Solid } from '../world/solid';
import { Shuns } from './shuns';
import { alone, aside, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';
import type { Wheel } from './wheel';

/** Flat out, straight on. */
const on = (): Partial<Controls> => ({ gas: 1 });
const still = (): Partial<Controls> => ({});

describe('the giant wheel', () => {
  let stage: Stage;
  let me: Vehicle;
  let foe: Vehicle;
  let mate: Vehicle;
  beforeAll(() => {
    stage = alone('bruiser', 'fair');
  });
  beforeEach(() => {
    stage.again('bruiser');
    const { game } = stage;
    me = game.me;
    foe = game.vehicles.find((v) => v.team !== me.team)!;
    mate = game.vehicles.find((v) => v !== me && v.team === me.team)!;
  });
  const wheel = (): Wheel => stage.game.bout!.wonder as Wheel;
  /** Somebody comes at it from so far off, along a way of their own. */
  const rams = (v: Vehicle, a: number, speed = 480): void => {
    stage.put(v, -Math.cos(a) * 175, -Math.sin(a) * 175, a, speed);
    stage.goes(0.5, v === me ? on : still, v === me);
    if (v !== me) return;
    // and stays where they are, out of its way
    stage.put(me, -200, -1900, 0);
  };
  /** One of the others sends it off that way. */
  const sent = (v: Vehicle, a: number): void => {
    stage.put(v, -Math.cos(a) * 60, -Math.sin(a) * 60, a, 480);
    wheel().rammed(v, 480, wheel().s);
  };
  /** Which way a side's home is, as seen from the middle. */
  const homeward = (team: number): number => {
    const { x, y } = stage.game.bout!.arena.homes[team]!;
    return Math.atan2(y, x);
  };
  /** Somebody is held so far along that way, everybody else where nobody goes. */
  const waits = (v: Vehicle, a: number, far: number, seconds: number): void => {
    let thrown = false;
    for (let t = 0; t < seconds && v.alive && wheel().bound !== null; t += 0.05) {
      // until it is thrown out of there
      thrown ||= t > 0.1 && Math.hypot(v.vx, v.vy) > 100;
      if (!thrown) {
        stage.put(v, Math.cos(a) * far, Math.sin(a) * far, a);
        // on its wheels: one that is in the air flips out of the way
        v.z = 0;
      }
      for (const [k, o] of stage.game.vehicles.entries()) if (o !== v) aside(o, k);
      stage.goes(0.05, still, false);
    }
  };

  it('bears with one who only leans on it, and rolls off if it is rammed', () => {
    stage.put(me, -112, 0, 0, 30);
    stage.goes(1, () => ({ gas: 0.1 }));
    expect(wheel().ready).toBe(true);
    rams(me, 1);
    const { vx, vy, whose, speed } = wheel();
    expect(Math.atan2(vy, vx)).toBeCloseTo(1, 1);
    expect(speed).toBeGreaterThan(400);
    expect(stage.game.vehicles[whose]!.name).toBe(me.name);
    expect(stage.game.deeds.of('rolls')).toBe(1);
  });

  it('is a rock to those nobody drives as long as it is not its turn', () => {
    const yields = vi.spyOn(stage.game.bout!.stage, 'yields').mockReturnValue(false);
    rams(foe, 0);
    expect(foe.speed).toBeLessThan(300);
    expect(wheel().bound).toBe(null);
    yields.mockReturnValue(true);
    rams(foe, 0);
    expect(wheel().bound).not.toBe(null);
    yields.mockRestore();
  });

  it('is led into the dome it is pushed at, and takes a good part of what is in there, once', () => {
    const theirs = 1 - me.team;
    stage.has(theirs, 2000);
    const planet = stage.game.bout!.planets[theirs]!;
    rams(me, homeward(theirs) + 0.25);
    expect(wheel().bound).toBe(theirs);
    stage.goes(4.4, still);
    const left = planet.n;
    expect(left).toBeGreaterThan(1100);
    expect(left).toBeLessThan(1500);
    // the next one to push it on in there has nothing of it
    if (wheel().bound !== null) wheel().rammed(me, 400, wheel().s);
    stage.goes(1, still);
    expect(planet.n).toBeGreaterThan(left - 40);
  });

  it('runs over whoever is not on the side of the one who pushed it', () => {
    const a = homeward(1 - me.team);
    rams(me, a);
    waits(foe, a, 800, 3);
    expect(foe.alive).toBe(false);
    const { deeds } = stage.game;
    expect(deeds.of('wreck')).toBe(1);
  });

  it('only shoves its own out of its way', () => {
    const a = homeward(1 - me.team);
    rams(me, a);
    waits(mate, a, 800, 2.2);
    expect(mate.alive).toBe(true);
    expect(Math.abs(mate.y)).toBeGreaterThan(20);
    expect(wheel().x * Math.cos(a)).toBeGreaterThan(800);
  });

  it('goes back where it came from if somebody drives right into it', () => {
    const a = homeward(me.team);
    sent(foe, a);
    expect(wheel().bound).toBe(me.team);
    stage.put(me, Math.cos(a) * 700, Math.sin(a) * 700, a + Math.PI, 420);
    me.boost = 1;
    stage.goes(0.8, () => ({ gas: 1, boost: true }));
    expect(me.alive).toBe(true);
    const { vx, vy, whose } = wheel();
    expect(stage.game.vehicles[whose]!.name).toBe(me.name);
    expect(Math.cos(Math.atan2(vy, vx) - a)).toBeLessThan(-0.9);
  });

  it('knocks all the skittles down at the end of the lane', () => {
    const { game } = stage;
    const a = homeward(1 - me.team);
    const pins = (): Solid[] => {
      const l: Solid[] = [];
      const x = Math.cos(a) * (PINS.x + 90);
      game.world.near(x, 0, 200, (s) => {
        if (s.model.name === 'skittle' && !s.gone) l.push(s);
      });
      return l;
    };
    expect(pins()).toHaveLength(10);
    // somebody has been there before, but they are set up again as it sets out
    for (const s of pins().slice(0, 7)) game.ruins.crumble(s);
    expect(pins()).toHaveLength(3);
    rams(me, a);
    expect(pins()).toHaveLength(10);
    stage.goes(2.6, still);
    expect(pins()).toHaveLength(0);
    expect(game.deeds.of('strike')).toBe(1);
  });

  it('is worth all that it is made of at home', () => {
    const planet = stage.has(me.team, 500);
    rams(me, homeward(me.team));
    stage.goes(4.4, still);
    expect(wheel().bound).toBeNull();
    expect(planet.n).toBeGreaterThan(800);
  });

  it('falls over in the end and goes to cubes, and then there is the next one', () => {
    const { scrap } = stage.game.bout!;
    rams(me, 1.1);
    const was = scrap.n;
    let seconds = 0;
    for (; wheel().bound !== null && seconds < 16; seconds += 0.25) stage.goes(0.25, still);
    expect(seconds).toBeLessThan(15);
    expect(wheel().rain).not.toBeNull();
    stage.goes(2, still);
    expect(scrap.n).toBeGreaterThan(was + 200);
    stage.goes(17.5, still);
    expect(wheel().ready).toBe(true);
    // and it can be set off just like the first
    rams(me, 1);
    expect(wheel().bound).not.toBeNull();
  });

  it('tells whoever is in its way in how many seconds it is there, and nobody else', () => {
    const a = homeward(me.team);
    sent(foe, a);
    const at = (v: Vehicle, along: number, aside: number): number | null => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      stage.put(v, c * along - s * aside, s * along + c * aside, a);
      return wheel().comes(v)?.in ?? null;
    };
    const { speed } = wheel();
    expect(at(me, 900, 0)).toBeCloseTo(800 / speed, 1);
    expect(at(me, 900, 160)).toBeNull();
    expect(at(me, -300, 0)).toBeNull();
    // it is theirs
    expect(at(foe, 900, 0)).toBeNull();
  });

  it('is in the way of whoever looks through it', () => {
    const { a } = wheel();
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const from = (d: number): [number, number, number] => [-s * d, c * d, 90];
    expect(wheel().bars(from(200), from(-200))).toBe(true);
    expect(wheel().bars(from(200), from(80))).toBe(false);
    expect(
      wheel().bars(
        [c * 160 - s * 99, s * 160 + c * 99, 60],
        [c * 160 + s * 99, s * 160 - c * 99, 60],
      ),
    ).toBe(false);
  });

  it('is gone right at by one whose home it is bound for, or got out of the way of', () => {
    const { game } = stage;
    const n = 14;
    const a = homeward(me.team);
    sent(foe, a);
    /** What becomes of it with so much in the tank: how often one way, how often the other. */
    const does = (boost: number): { aside: number; back: number } => {
      const is = { aside: 0, back: 0 };
      for (let k = 0; k < n; k++) {
        const shuns = new Shuns(game, game.bout!);
        const [vx, vy] = [Math.cos(a) * 500, Math.sin(a) * 500];
        Object.assign(wheel(), { x: 0, y: 0, t: 1, vx, vy });
        const c = { ...idle(), gas: 1, want: a };
        let least = 1;
        // as long as it takes one to see it and make up one's mind
        for (let t = 0; t < 1; t += 0.05) {
          stage.goes(0.05, still, false);
          stage.put(mate, Math.cos(a) * 700, Math.sin(a) * 700, a);
          mate.boost = boost;
          shuns.hands(mate, c);
          least = Math.min(least, Math.cos(c.want - a));
        }
        if (least < -0.8) is.back++;
        else if (least < 0.5) is.aside++;
      }
      return is;
    };
    const [full, empty] = [does(0.8), does(0)];
    expect(full.back).toBeGreaterThan(2);
    expect(empty.back).toBe(0);
    expect(empty.aside).toBeGreaterThan(2);
    // some of them never see it
    expect(full.back + full.aside + empty.aside).toBeLessThan(n * 2);
  });
});

describe('where everybody is for themselves', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone('bruiser', 'fair-solo');
  });

  it('the wheel is led at somebody, and runs over all but the one who pushed it', () => {
    const { game } = stage;
    const { me } = game;
    const wheel = game.bout!.wonder as Wheel;
    const [one, two] = game.vehicles.filter((v) => v !== me);
    stage.put(one!, 700, 120, 1);
    stage.put(me, -175, 0, 0, 480);
    for (let t = 0; t < 2.4; t += 0.05) {
      stage.goes(0.05, () => ({ gas: t < 0.5 ? 1 : 0, brake: t > 0.5 }), false);
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== one) aside(v, k);
      if (one!.alive) stage.put(one!, 700, 120, 1);
    }
    expect(one!.alive).toBe(false);
    expect(two!.alive).toBe(true);
    expect(me.alive).toBe(true);
    expect(wheel.tips).toHaveLength(2);
  });
});
