import { beforeAll, describe, expect, it, test } from 'vitest';
import { Pointer, type Behind } from '../input/hands';
import { turn } from '../world/course';
import { ARENA } from '../world/arena';
import type { Solid } from '../world/solid';
import type { Does } from './ahead';
import { Chase } from './chase';
import { MOST } from './load';
import { DT, type Game } from './game';
import type { Gloves } from './gloves';
import { MAKES } from './garage';
import { alone, aside, blankGame, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

const gas = { gas: 1 } as const;

/** A thumb on the picture from behind, that points at a place all the while: by what is to be seen
 * there, and late as thumbs are. */
function thumb(game: Game, at: { readonly x: number; readonly y: number }): () => Controls {
  const chase = new Chase(game);
  const pointer = new Pointer();
  const says: { when: number; way: number }[] = [];
  let way = 0;
  let n = 0;
  return () => {
    const { time } = game;
    const v = game.shown();
    chase.step(DT);
    if (n++ % 12 === 0)
      says.push({
        when: time + 0.2,
        way: turn(Math.atan2(at.y - v.y, at.x - v.x), chase.a),
      });
    while (says[0] && says[0].when <= time) way = says.shift()!.way;
    const c = idle();
    const behind = { time, looks: chase.seen, faces: v.a, ahead: game.me.ahead };
    pointer.tells(c, Math.sin(way) * 40, -Math.cos(way) * 40 * 0.62, behind);
    return c;
  };
}

/** The same hands with others on other phones: what they do counts so many steps later, and the
 * picture goes ahead of that. */
function later(game: Game, steps: number, hands: () => Controls): () => Controls {
  const due: Controls[] = [];
  let n = 0;
  return () => {
    due.push(game.ahead.means(hands()));
    const coming = due.map((c): Does => [c, 1]);
    if (n++ % 2) game.ahead.looks(coming, 2 * DT);
    return due.length > steps ? due.shift()! : { ...idle(), ...gas };
  };
}

describe('an arena', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone();
  });

  it('is the same from both homes', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const all: Solid[] = [];
    game.world.near(0, 0, 4000, (o) => all.push(o));
    expect(all.length).toBeGreaterThan(200);
    const key = (name: string, x: number, y: number): string =>
      `${name} ${Math.round(x)} ${Math.round(y)}`;
    // the boards, the stands and the flags are their own
    const own = all.filter((s) => ARENA.inside(s.x, s.y) > 20);
    const there = new Set(own.map((s) => key(s.model.name, s.x, s.y)));
    for (const s of own) expect(there).toContain(key(s.model.name, -s.x, -s.y));
  });

  it('has something to smash right before everyone who sets out', () => {
    for (const make of ['bruiser', 'mech', 'puffer'] as const) {
      stage.again(make);
      const { a } = stage.me;
      stage.goes(3.2, () => ({ ...gas, want: a }));
      expect(stage.me.load!.n, make).toBeGreaterThan(8);
    }
  });

  it('is played without a gun', () => {
    stage.again('tank');
    const shots = Reflect.get(stage.game, 'shots') as unknown[];
    for (let i = 0; i < 10; i++) {
      stage.goes(0.15, () => ({ ...gas, fire: true, big: true }));
      expect(shots.length).toBe(0);
    }
  });

  it('has light ones and heavy ones on both sides, whatever one drives', () => {
    for (const make of MAKES) {
      stage.again(make);
      const { me, game } = stage;
      const others = game.vehicles.filter((v) => v !== me);
      const heavy = (team: number): number => {
        const all = others.filter((v) => v.team === team);
        expect(all.length).toBe(team === me.team ? 3 : 4);
        return all.reduce((n, v) => n + v.spec.mass, 0) / all.length;
      };
      const [ours, theirs] = [heavy(me.team), heavy(1 - me.team)];
      expect(Math.max(ours, theirs) / Math.min(ours, theirs), make).toBeLessThan(1.5);
    }
  });

  it('is kept close by those that nobody drives, and by nobody else', () => {
    const { game } = stage;
    const of = (team: number): Vehicle[] => game.vehicles.filter((v) => v.team === team);
    /** How fast each goes once the one side has so many cubes more than the other. */
    const goes = (mine: number, theirs: number): { mates: number; foes: number } => {
      stage.again('bruiser');
      stage.has(0, mine);
      stage.has(1, theirs);
      stage.goes(0.6, () => ({}));
      expect(stage.me.help).toBe(1);
      const [mate, foe] = [of(0).find((v) => v !== stage.me)!, of(1)[0]!];
      return { mates: mate.help, foes: foe.help };
    };
    const [behind, ahead] = [goes(400, 3600), goes(5200, 400)];
    expect(behind.foes).toBeLessThan(0.9);
    expect(behind.mates).toBeGreaterThan(1.1);
    expect(ahead.foes).toBeGreaterThan(1.1);
    expect(ahead.mates).toBeLessThan(0.9);
    // a lead that is not much yet is left to the side that people are on
    const little = goes(600, 400);
    expect(little.foes).toBeLessThanOrEqual(1);
    expect(little.mates).toBeGreaterThanOrEqual(1);
    // and those against one are as good as they are set to be
    game.rivals = 0.8;
    const easy = goes(400, 3600);
    game.rivals = 1;
    expect(easy.foes).toBeCloseTo(behind.foes * 0.8, 5);
    expect(easy.mates).toBe(behind.mates);
    // people against people: that is up to them
    game.lineUp({
      crew: ['bruiser', 'wasp', 'mule', 'tank', 'mech'],
      mine: 0,
      seed: 3,
      rivals: 1,
    });
    game.begin(1);
    while (!game.race.running) game.step(idle());
    stage.has(1, 3600);
    for (let i = 0; i < 80; i++) game.step(idle());
    for (const v of game.vehicles) if (!v.driven && !v.load!.n) expect(v.help).toBe(1);
  });

  it('counts what is brought home, and no more', () => {
    stage.again('bruiser');
    const { me, game } = stage;
    const planet = game.bout!.planets[me.team]!;
    const home = game.bout!.home(me)!;
    stage.put(me, home.x + 330, 60, Math.PI);
    stage.loads(me, 120);
    const { n } = me.load!;
    expect(n).toBe(120);
    stage.goes(1, () => ({}));
    expect(planet.n).toBe(0);
    stage.goes(6, (v) => {
      const off = Math.hypot(v.x - home.x, v.y - home.y);
      return off < 90 ? { brake: true } : { ...gas, want: Math.atan2(home.y - v.y, home.x - v.x) };
    });
    expect(me.load!.n).toBe(0);
    expect(planet.n).toBeGreaterThan(105);
    expect(planet.n).toBeLessThanOrEqual(135);
  });

  it('goes by what everyone had when the time was up, and by nothing after that', () => {
    stage.again('bruiser');
    const { me, game } = stage;
    const bout = game.bout!;
    const home = bout.home(me)!;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    // one is home just in time with all of it on, the other never gets there
    stage.put(me, home.x + 330, 60, Math.PI);
    bout.left = 0.2;
    stage.goes(0.1, () => ({}));
    stage.put(me, home.x + 20, home.y, 0);
    for (let i = 0; i < 150; i++) me.load!.takes(me, 3, i, me.x, me.y, 20);
    for (let i = 0; i < 200; i++) foe.load!.takes(foe, 3, i, foe.x, foe.y, 20);
    stage.goes(0.3, () => ({}));
    expect(bout.over).toBe(true);
    expect(bout.won).toBe(true);
    const [ours, theirs] = [bout.score(me.team), bout.score(foe.team)];
    // and as late as that each of them counts twice
    expect(ours).toBe(300);
    expect(theirs).toBe(0);
    expect(bout.share(game.vehicles.indexOf(me))).toBe(300);
    stage.goes(2, () => ({}));
    expect([bout.score(me.team), bout.score(foe.team)]).toEqual([ours, theirs]);
    expect([game.deeds.of('round'), game.deeds.of('win')]).toEqual([1, 1]);
  });

  it('keeps the place of one who is blown up right after it is over, each for themselves', () => {
    const { me, game } = alone('bruiser', 'solo');
    const bout = game.bout!;
    const own = game.vehicles.indexOf(me);
    for (let i = 0; i < 90; i++) me.load!.takes(me, 3, i, me.x, me.y, 20);
    bout.left = 0.01;
    game.step(idle());
    game.step(idle());
    expect(bout.over).toBe(true);
    expect(bout.order[0]).toBe(own);
    bout.sheds(me, 80, me.x, me.y, me.z, 1);
    expect(me.load!.n).toBe(10);
    expect(bout.order[0]).toBe(own);
    expect(bout.score(own)).toBe(90);
  });

  it('has a blow take less of what one has had for long, but only where there are no homes', () => {
    const costs = (world: 'arena' | 'solo'): number[] => {
      const here = alone('bruiser', world);
      const { me, game } = here;
      const foe = game.vehicles.find((v) => game.foes(me, v))!;
      const mild = (): number => game.bout!.mild(foe, me);
      here.loads(foe, 600);
      const all = [mild()];
      here.goes(4, () => ({}));
      all.push(mild());
      for (let i = 0; i < 40 * 120; i++) if (world === 'solo') foe.load!.sets(1 / 120);
      all.push(mild());
      // what comes now is as loose as ever
      here.loads(foe, 600);
      all.push(mild());
      return all;
    };
    const [fresh, soon, late, more] = costs('solo') as [number, number, number, number];
    expect(soon).toBeLessThan(fresh * 0.9);
    expect(late).toBeLessThan(fresh * 0.2);
    expect(more).toBeGreaterThan(fresh * 0.5);
    expect(new Set(costs('arena')).size).toBe(1);
  });

  test.each([
    ['still has what held, each for themselves', 'solo', true],
    ['has lost all they had on, in teams', 'arena', false],
  ] as const)('whoever drives and is blown up %s', (_, world, keeps) => {
    const here = alone('bruiser', world);
    const { game } = here;
    const bout = game.bout!;
    const own = game.vehicles.indexOf(here.me);
    const foe = game.vehicles.find((v) => game.foes(here.me, v))!;
    for (const v of [here.me, foe]) {
      here.loads(v, 600);
      if (keeps) for (let i = 0; i < 30 * 120; i++) v.load!.sets(1 / 120);
      here.put(v, v === foe ? 300 : 0, 700, 0);
    }
    // all of it is off one that nobody drives, wherever it is
    game.wreck(foe, here.me);
    expect(foe.load!.n).toBe(0);
    game.wreck(here.me, foe);
    const left = here.me.load!.n;
    expect(left).toBeGreaterThan(keeps ? 400 : -1);
    expect(left).toBeLessThan(keeps ? 480 : 1);
    const was = here.me;
    const says: string[] = [];
    for (let i = 0; i < 6 * 120 && here.me === was; i++) {
      for (const [k, v] of game.vehicles.entries()) if (k !== own) aside(v, k);
      game.step(idle());
      says.push(...game.news.map((n) => n.text));
      game.news.length = 0;
    }
    expect(here.me).not.toBe(was);
    expect(here.me.load!.n).toBeGreaterThanOrEqual(left);
    expect(bout.mild(here.me, foe)).toBeLessThan(keeps ? 0.1 : 1);
    expect(says.some((s) => s.endsWith('HELD ON'))).toBe(keeps);
  });

  it('never has a vehicle carry more than there is room for', () => {
    stage.again('bruiser');
    const { load } = stage.me;
    for (let i = 0; i < MOST + 200; i++) load!.takes(stage.me, 3, i & 255, 0, 0, 20);
    expect(load!.n).toBe(MOST);
    // and all of it can be had off it again
    const roll = (): number => stage.game.roll();
    while (load!.n) load!.loses(load!.loosest(stage.me, 0, 0, 20, roll));
    expect(load!.reach).toBe(0);
  });

  test.each([
    ['flat out on a boost blows up whoever it hits', 1.42, true],
    ['only knocks them when it is not that fast', 0.9, false],
  ])('one that is %s', (_, much, blown) => {
    stage.again('bruiser');
    const { game, me } = stage;
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    const top = me.spec.top * me.tuned!.zip * much;
    stage.put(me, 200, 600, 0, top);
    stage.put(foe, 330, 600, 1.4);
    me.boost = 1;
    for (let i = 0; i < 60; i++) game.step({ ...idle(), ...gas, want: 0, boost: blown });
    expect(foe.alive).toBe(!blown);
    expect(me.alive).toBe(true);
  });

  it('has a golden bone that stands up to a few rams, and then goes to hundreds of blocks', () => {
    stage.again('mule');
    const { game } = stage;
    const { drops } = game.bout!;
    game.bout!.left = 72.02;
    stage.goes(4.5, () => ({}));
    const prize = drops.prize!;
    expect(prize).toBeTruthy();
    stage.put(stage.me, prize.x - 420, prize.y, 0);
    const hands = thumb(game, prize);
    let took = 0;
    for (; took < 25 && !prize.gone; took++) stage.goes(1, hands);
    expect(prize.gone).toBe(true);
    expect(took).toBeGreaterThan(3);
    expect(took).toBeLessThan(20);
    stage.goes(4, hands);
    expect(stage.me.load!.n).toBeGreaterThan(60);
  });
});

describe('driving in an arena', () => {
  let stage: Stage;
  beforeAll(() => {
    stage = alone();
  });
  const back = (v: Vehicle, a: number): Partial<Controls> => ({
    ...gas,
    want: a,
    brake: Math.abs(turn(v.a, a)) > 1.05,
  });

  it('turns round on the spot, whatever one drives, even with the nose at the boards', () => {
    for (const make of MAKES) {
      stage.again(make);
      const { me } = stage;
      const { long } = me.spec.hull;
      stage.put(me, 0, -2267 + long + 6, -Math.PI / 2);
      stage.goes(1.7, (v) => back(v, Math.PI / 2 - 0.05));
      expect(Math.abs(turn(me.a, Math.PI / 2)), make).toBeLessThan(0.5);
      stage.goes(1, (v) => back(v, Math.PI / 2 - 0.05));
      expect(me.y, make).toBeGreaterThan(-2267 + long + 60);
    }
  });

  it.each([
    ['', 0, 3.6, ['bruiser', 'tank'], [0.9, 1.7, 2.6]],
    [', and with friends on other phones', 30, 4.2, ['bruiser', 'hauler'], [0.5, 0.7, 2.6]],
  ] as const)('gets to what a thumb points at and never circles round it%s', (...of) => {
    const [, late, most, makes, offs] = of;
    for (const make of makes) {
      stage.again(make);
      const { game, me } = stage;
      const all: Solid[] = [];
      game.world.near(0, 0, 1800, (s) => {
        const { kind } = s.model;
        if (kind.hold === 'loose' && !game.bout!.rim(s) && Math.abs(s.y) < 1300) all.push(s);
      });
      // those that stand most by themselves
      const alone = (s: Solid): number =>
        Math.min(...all.map((o) => (o === s ? Infinity : Math.hypot(o.x - s.x, o.y - s.y))));
      const some = [...all].sort((p, q) => alone(q) - alone(p));
      for (const far of [150, 300, 600])
        for (const off of offs) {
          const thing = some.shift()!;
          const { x, y } = thing;
          const a = Math.atan2(y, x) + off;
          stage.put(me, x - Math.cos(a) * far, y - Math.sin(a) * far, a - off, 380);
          game.ahead.clear();
          const points = thumb(game, { x, y });
          const hands = late ? later(game, late, points) : points;
          // right at it, or it went over the one beside it
          const there = (): boolean =>
            thing.gone || Math.hypot(me.x - x, me.y - y) < me.spec.hull.long + 18;
          let t = 0;
          for (; t < 6 && !there(); t += 0.1) stage.goes(0.1, hands);
          expect(t, `${make} ${far} ${off}`).toBeLessThan(most);
        }
    }
  });

  it.each([
    ['', 'arena', 0, 4],
    [', on ice', 'lake', 0, 4],
    [', with friends on other phones', 'arena', 30, 4.6],
    [', with friends on ice', 'lake', 30, 5.6],
  ] as const)('comes round to what is beside it with keys as well, foot down%s', (...of) => {
    const [, where, late, most] = of;
    const on = where === 'arena' ? stage : alone('bruiser', where);
    for (const make of ['bruiser', 'tank', 'puffer', 'mech'] as const)
      for (const [far, off] of [
        [100, 1.5],
        [150, -1.5],
        [250, 2.5],
      ] as const) {
        on.again(make);
        const { game, me } = on;
        const [x, y] = [0, where === 'arena' ? 700 : 900];
        on.put(me, x - far * Math.cos(off), y - far * Math.sin(off), 0, 380);
        game.ahead.clear();
        const says: { when: number; steer: number }[] = [];
        let [t, steer] = [0, 0];
        let there = Infinity;
        const keys = (): Controls => {
          const v = game.shown();
          const by = turn(v.a, Math.atan2(y - v.y, x - v.x)) - v.spin * 0.12;
          says.push({ when: t + 0.2, steer: Math.abs(by) > 0.12 ? Math.sign(by) : 0 });
          while (says[0] && says[0].when <= t) steer = says.shift()!.steer;
          t += 1 / 120;
          if (Math.hypot(x - me.x, y - me.y) < 70) there = Math.min(there, t);
          return { ...idle(), gas: 1, steer };
        };
        on.goes(6, late ? later(game, late, keys) : keys);
        expect(there, `${make} ${far} ${off}`).toBeLessThan(most);
      }
  });

  it('gets one through a wall one stands before, by stepping on it for a moment', () => {
    for (const make of ['bruiser', 'wasp'] as const)
      for (const off of [0, 0.3, 0.6]) {
        stage.again(make);
        const { game, me } = stage;
        let house: Solid | null = null;
        game.world.near(0, 0, 4000, (s) => {
          if (s.model.name === 'house6') house ??= s;
        });
        const { x, y, reach } = house!;
        // its nose at the wall, the middle of the house before it or a little to the side
        stage.put(me, x - reach, y + off * reach, 0);
        let t = 0;
        let there = Infinity;
        stage.goes(5, () => {
          t += 1 / 120;
          if (me.x > x + reach + 40) there = Math.min(there, t);
          return { gas: 1, want: 0 };
        });
        expect(there, `${make} ${off}`).toBeLessThan(3.4);
      }
  });

  it('is led round by the boards instead of stopped by them', () => {
    for (const make of MAKES) {
      stage.again(make);
      const { me } = stage;
      const fast = me.spec.top * me.tuned!.zip;
      stage.put(me, 400, -2267 + 260, -Math.PI / 2 + 0.05, fast);
      // straight at them all the while, as one does who looks elsewhere
      stage.goes(0.45, () => ({ ...gas, want: -Math.PI / 2 + 0.05 }));
      let least = Infinity;
      for (let i = 0; i < 8; i++) {
        stage.goes(0.1, () => gas);
        least = Math.min(least, me.speed);
      }
      expect(least, make).toBeGreaterThan(fast * 0.3);
      expect(ARENA.inside(me.x, me.y), make).toBeGreaterThan(0);
      expect(Math.abs(me.vx), make).toBeGreaterThan(Math.abs(me.vy));
    }
  });

  it.each([
    ['', false, 560, 760],
    [', and less so if somebody drives it', true, 200, 440],
  ] as const)('is thrown about by a glove, however tall whoever punches%s', (...of) => {
    const [, driven, least, most] = of;
    for (const tall of ['mech', 'bigpaw', 'bruiser'] as const) {
      const { game } = stage;
      // the glove alone, and not what whoever punches can do besides
      game.tricks = false;
      const there = (): Vehicle | undefined => game.vehicles.find((v) => v.name === tall);
      // two sit out, others each time
      do stage.again('wasp');
      while (!there());
      const { me } = stage;
      const foe = there()!;
      foe.team = 1 - me.team;
      stage.put(me, 260, 600, 0, 420);
      stage.put(foe, 130, 600, 0, 420);
      me.driven = driven;
      for (let i = 0; i < 100; i++) me.load!.takes(me, 3, i, me.x, me.y, 20);
      (Reflect.get(game.arms, 'gloves') as Gloves).throws(foe, 0);
      let fast = 0;
      for (let i = 0; i < 40; i++) {
        game.step({ ...idle(), ...gas, want: 0 });
        fast = Math.max(fast, me.speed);
      }
      expect(me.load!.n, tall).toBeLessThan(75);
      expect(me.reels, tall).toBeGreaterThan(0);
      expect(fast, tall).toBeGreaterThan(least);
      expect(fast, tall).toBeLessThan(most);
      game.tricks = true;
    }
  });
});

describe('a thumb that points on the picture from behind', () => {
  const tells = (p: Pointer, way: number, behind: Behind): Controls => {
    const c = idle();
    p.tells(c, Math.sin(way) * 40, -Math.cos(way) * 40 * 0.62, behind);
    return c;
  };

  it('drives straight on until it has moved', () => {
    const c = idle();
    new Pointer().tells(c, 2, 3, { time: 1, looks: 1, faces: 1, ahead: 300 });
    expect(c).toMatchObject({ gas: 1, want: null, brake: false });
  });

  it('points a way on the ground, by where the picture looks', () => {
    const c = tells(new Pointer(), 0.8, { time: 1, looks: 1, faces: 1, ahead: 300 });
    expect(c.want).toBeCloseTo(0.2);
    expect(c.brake).toBe(false);
  });

  it('means one and the same way back while the picture comes round after the vehicle', () => {
    const p = new Pointer();
    let time = 1;
    const first = tells(p, Math.PI - 0.1, { time, looks: 0, faces: 0, ahead: 300 });
    expect(first.brake).toBe(true);
    // a thumb is there for a moment before the picture moves, and never quite still
    for (let i = 0; i < 96; i++) {
      const looks = -2.7 * Math.max(0, (i - 30) / 65);
      const way = Math.PI - 0.1 + Math.sin(i / 9) * 0.1 * Math.min(1, i / 60);
      const now = { time: (time += 1 / 60), looks, faces: looks - 0.2, ahead: 100 };
      const c = tells(p, way, now);
      if (i > 40) expect(Math.abs(turn(c.want!, first.want!)), `${i}`).toBeLessThan(0.12);
    }
    // it lies where the nose points by now: on with it
    const on = { looks: -2.7, faces: first.want!, ahead: 100 };
    expect(tells(p, Math.PI, { time: (time += 1 / 60), ...on }).brake).toBe(false);
    // to the side is to the side again
    const aside = tells(p, 0.5, { time: time + 0.3, looks: -2.8, faces: -2.8, ahead: 300 });
    expect(aside.want).toBeCloseTo(-3.3);
  });

  it('goes on after what it points at when that gets behind the vehicle, however slowly', () => {
    const p = new Pointer();
    let c = idle();
    // the picture turns nearly as fast as what lies there goes round
    for (let i = 0; i < 150; i++) {
      const [way, looks] = [1.4 + Math.min(1.3, i * 0.02) + i * 0.001, i / 40];
      c = tells(p, way, { time: 1 + i / 60, looks, faces: looks, ahead: 200 });
      if (i > 90) expect(turn(looks - way, c.want!), `${i}`).toBeCloseTo((60 / 40 - 0.06) * 0.2, 1);
    }
    expect(c.brake).toBe(true);
  });

  it('goes back once more when it is held back until the picture has come round, or moves', () => {
    const p = new Pointer();
    const back = Math.PI - 0.1;
    const { want } = tells(p, back, { time: 1, looks: 0, faces: 0, ahead: 300 });
    const there = { looks: want! + 0.05, faces: want!, ahead: 300 };
    const again = tells(p, back, { time: 4, ...there });
    expect(Math.abs(turn(want!, again.want!))).toBeGreaterThan(2.8);
    expect(again.brake).toBe(true);
    const moved = tells(p, back - 0.5, { time: 4.3, looks: 1, faces: 1, ahead: 300 });
    expect(turn(moved.want!, 1 - back + 0.5)).toBeCloseTo(0);
  });

  it('is a moment late, and what goes round has gone on since', () => {
    const p = new Pointer();
    let c = idle();
    for (let i = 0; i < 40; i++)
      c = tells(p, 0.3 + i * 0.02, { time: 1 + i / 60, looks: 0, faces: -0.5, ahead: 300 });
    // at 1.2 a second, for 0.2 of one
    expect(c.want).toBeCloseTo(-(0.3 + 39 * 0.02) - 0.24, 2);
    // somewhere else all of a sudden is not on
    c = tells(p, -0.4, { time: 1 + 40 / 60, looks: 0, faces: 0, ahead: 300 });
    expect(c.want).toBeCloseTo(0.4);
  });

  it('throws the vehicle round sooner the slower it is', () => {
    const at = (ahead: number): boolean =>
      tells(new Pointer(), 1.1, { time: 1, looks: 0, faces: 0, ahead }).brake;
    expect(at(60)).toBe(true);
    expect(at(400)).toBe(false);
  });
});
