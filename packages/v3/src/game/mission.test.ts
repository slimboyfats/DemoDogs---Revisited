import { beforeEach, describe, expect, test } from 'vitest';
import { DT, type Game } from './game';
import { Scout } from './mates';
import { LIVES, type Mission } from './mission';
import { blankGame } from './testing';
import { idle, type Vehicle } from './vehicle';

const { game } = blankGame('bruiser', undefined, 'milk');

function run(g: Game, seconds: number): void {
  for (let i = 0; i < seconds / DT; i++) g.step(idle());
}

/** Whoever is on the driver's side, and not the driver. */
const mates = (g: Game): Vehicle[] => g.vehicles.filter((v) => !v.cat && v !== g.me);

/** The driver stands so far along the road, the others behind, and nobody is safe any more. */
function stand(g: Game, s: number, d = 0): void {
  for (const [i, v] of [g.me, ...mates(g)].entries()) {
    const p = g.world.course.stand(s - i * 70, d);
    const z = g.world.height(p.x, p.y);
    Object.assign(v, { x: p.x, y: p.y, z, a: p.a, vx: 0, vy: 0, safe: 0 });
    Object.assign(g.entry(v), { s: s - i * 70, run: s });
  }
}

/** Every cat at its post again and the dogs off. */
function out(g = game, s?: number): Mission {
  g.lineUp('bruiser');
  g.begin(1);
  g.race.clock = 0.5;
  if (s !== undefined) stand(g, s);
  run(g, 0.3);
  return g.mission!;
}

const cat = (g: Game, name: string): Vehicle => g.vehicles.find((v) => v.name === name)!;

/** Whatever is to go for what is asked now is gone, by the driver's own hand. */
function does(g: Game, tag: string): void {
  const m = g.mission!;
  for (const t of [...m.targets(tag)]) {
    const s = g.world.marked.find((o) => o.x === t.x && o.y === t.y && o.tag === tag);
    if (s) g.ruins.batter(s, 1e6, g.me);
    else g.wreck(t as unknown as Vehicle, g.me);
  }
}

describe('who is there', () => {
  test('two dogs come along, none of them the driver, and cats wait all the way', () => {
    const m = out();
    const dogs = game.vehicles.filter((v) => !v.cat);
    expect(dogs.length).toBe(3);
    expect(new Set(dogs.map((v) => v.name)).size).toBe(3);
    expect(dogs.includes(game.me)).toBe(true);
    expect(game.vehicles.length).toBeGreaterThan(30);
    expect(m.lives).toBe(LIVES);
    expect(m.task?.tag).toBe('radar');
  });

  test('cats sleep until a dog comes near them, and do nothing until then', () => {
    out();
    const far = (v: Vehicle): number => Math.hypot(v.x - game.me.x, v.y - game.me.y);
    const cats = game.vehicles.filter((v) => v.cat && !v.away);
    const awake = cats.filter((v) => !v.asleep);
    for (const v of awake) expect(far(v)).toBeLessThan(1100);
    const radar = cats.find((v) => v.tag === 'radar')!;
    expect(radar.asleep).toBe(true);
    stand(game, 3000);
    run(game, 0.3);
    expect(radar.asleep).toBe(false);
  });

  test('the giant cat is not there until his turn has come, though he is to be stopped', () => {
    const m = out();
    const king = cat(game, 'cat-king');
    expect(king.away).toBe(true);
    expect([...m.targets('king')].length).toBe(1);
    expect(m.boss).toBeNull();
  });
});

describe('who hurts whom', () => {
  test('dogs never hurt each other, cats hardly, and each side hurts the other', () => {
    const m = out();
    const [a, b, tank] = [game.me, mates(game)[0]!, cat(game, 'cat-tank')];
    expect(m.bears(a, b)).toBe(0);
    expect(m.bears(b, a)).toBe(0);
    expect(m.bears(a, tank)).toBeGreaterThan(0.2);
    expect(m.bears(a, tank)).toBeLessThan(0.6);
    expect(m.bears(tank, a)).toBe(1);
    expect(m.bears(tank, b)).toBeLessThan(1);
    expect(m.bears(tank, cat(game, 'cat-tower'))).toBeLessThan(0.5);
  });

  test('a blast by a mate beside the driver takes nothing off, one by a cat does', () => {
    out(game, 900);
    const { me: v } = game;
    for (const o of game.vehicles) o.safe = 0;
    game.blast(v.x + 20, v.y, v.z + 6, 14, mates(game)[0]!);
    expect(v.strain).toBe(0);
    game.blast(v.x + 20, v.y, v.z + 6, 14, cat(game, 'cat-tower'));
    expect(v.strain).toBeGreaterThan(0);
  });

  test('the guns of the dogs turn to cats, and to what is to go, never to dogs', () => {
    out(game, 3060);
    run(game, 0.5);
    const { prey } = game.me;
    expect(prey !== null).toBe(true);
    expect((prey as Partial<Vehicle>).cat ?? true).toBe(true);
  });

  test('they are not shot at from outside the picture', () => {
    const m = out(game, 900);
    const tower = game.vehicles.find((v) => v.name === 'cat-tower' && !v.asleep)!;
    const sight = { fair: () => true } as never;
    Object.assign(game.me, { x: tower.x - 200, y: tower.y });
    for (const o of mates(game)) Object.assign(o, { x: 0, y: 9000 });
    expect(m.sees(tower, sight) === game.me).toBe(true);
    Object.assign(game.me, { x: tower.x, y: tower.y - 300 });
    expect(m.sees(tower, sight) === null).toBe(true);
  });
});

describe('what there is to do', () => {
  let m: Mission;
  beforeEach(() => (m = out(game, 900)));

  test('one thing after another, a moment between them, and then it is won', () => {
    const { tasks } = m.orders;
    const seen: string[] = [];
    for (let i = 0; i < 90 && !m.over; i++) {
      const { task } = m;
      if (task && seen.at(-1) !== task.tag) {
        seen.push(task.tag);
        expect(m.shown).toBe(task);
        const [gone, all] = m.done(task);
        expect(gone).toBe(0);
        expect(all).toBeGreaterThan(0);
        does(game, task.tag);
        // the last of them takes his time
        expect(m.done(task)[0], task.tag).toBe(task.tag === 'king' ? 0 : all);
      }
      // nobody lives long enough here to be shot at
      Object.assign(game.me, { strain: 0, safe: 1 });
      run(game, 0.5);
    }
    expect(seen).toEqual(tasks.map((t) => t.tag));
    expect(m.over).toBe('won');
    expect(m.shown).toBe(tasks.at(-1));
    expect(m.bones).toEqual([true, true, true]);
    expect(game.over).not.toBeNull();
  });

  test('it counts what is gone, and says so', () => {
    game.news.length = 0;
    const [radar] = [...m.targets('radar')];
    game.wreck(radar as unknown as Vehicle, game.me);
    expect(m.done(m.task!)).toEqual([1, 3]);
    expect(game.news.map((n) => n.text)).toContain('RADAR DOWN: 1 OF 3');
    expect(m.downed).toBe(1);
  });

  test('blowing up a cat pays a rocket and fills the boost, for the driver alone', () => {
    Object.assign(game.me, { rockets: 0, boost: 0 });
    const [a, b] = game.vehicles.filter((v) => v.name === 'cat-tower');
    game.wreck(a!, mates(game)[0]!);
    expect(game.me.rockets).toBe(0);
    game.wreck(b!, game.me);
    expect(game.me.rockets).toBe(1);
    expect(game.me.boost).toBeGreaterThan(0.3);
  });

  test('three vehicles are the driver’s to lose, and then the cats have won', () => {
    for (let left = LIVES - 1; left >= 0; left--) {
      expect(m.over).toBeNull();
      game.wreck(game.me, cat(game, 'cat-tower'));
      expect(m.lives).toBe(left);
      run(game, 2.6);
      expect(game.me.alive).toBe(left > 0);
    }
    expect(m.over).toBe('lost');
    expect(m.bones).toEqual([false, false, false]);
    expect(m.shown).toBe(m.orders.tasks[0]);
    expect(game.over).toBeGreaterThan(1);
  });

  test('a mate that is blown up costs nothing and is back', () => {
    const [name] = mates(game).map((v) => v.name);
    game.wreck(mates(game)[0]!, cat(game, 'cat-tower'));
    expect(m.lives).toBe(LIVES);
    run(game, 3.4);
    expect(mates(game).some((v) => v.name === name && v.alive)).toBe(true);
  });

  test('whoever is put back is where they were, or before it, never beyond', () => {
    stand(game, 5200);
    game.wreck(game.me, null);
    run(game, 2.6);
    expect(game.me.alive).toBe(true);
    const { s } = game.world.course.near(game.me.x, game.me.y)!;
    expect(s).toBeLessThan(5260);
    expect(s).toBeGreaterThan(3900);
  });

  test('the way there is along the road while it is far, and straight there when it is near', () => {
    const [radar] = [...m.targets('radar')];
    const far = m.lead(game.me)!;
    const on = game.world.course.near(far.x, far.y)!;
    expect(Math.abs(on.d)).toBeLessThan(2);
    expect(on.s).toBeGreaterThan(game.me.spot.s);
    stand(game, 3200);
    run(game, DT);
    expect(m.lead(game.me)).toMatchObject({ x: radar!.x, y: radar!.y });
  });
});

describe('what they have built', () => {
  test('a building stands until it has had enough, and then all of it goes at once', () => {
    out(game, 900);
    const silo = game.world.marked.find((s) => s.model.name === 'camp-silo')!;
    const { ruins } = game;
    let n = 0;
    for (; n < 99 && !silo.gone; n++) ruins.batter(silo, 2, game.me);
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(60);
  });

  test('a hairball comes down where its ring was, when it was to', () => {
    out(game, 900);
    // nobody else does anything
    Object.assign(game, { drivers: [] });
    run(game, 2);
    const { me } = game;
    const by = cat(game, 'cat-radar');
    const hit = (dx: number): number => {
      Object.assign(me, { strain: 0, safe: 0 });
      game.lobs.throw(by, [me.x + 400, me.y, 150], me.x + dx, me.y, 1, 15);
      run(game, 0.95);
      expect(me.strain).toBe(0);
      run(game, 0.15);
      return me.strain;
    };
    expect(hit(90)).toBe(0);
    expect(hit(4)).toBeGreaterThan(0);
  });
});

test('the giant cat takes many hits, more to heart while he sees stars, and falls slowly', () => {
  const m = out(game, 900);
  for (const tag of ['radar', 'gate', 'base']) {
    does(game, tag);
    run(game, 0.3);
    // on to the next
    for (let i = 0; i < 20 && !m.task; i++) {
      Object.assign(game.me, { strain: 0, safe: 1 });
      run(game, 0.5);
    }
  }
  const king = cat(game, 'cat-king');
  expect(m.task?.tag).toBe('king');
  expect(king.alive).toBe(true);
  expect(m.boss).toBeCloseTo(1, 1);
  king.safe = 0;
  const usual = m.open(king, game.me);
  Object.assign((m as unknown as { mittens: object }).mittens, { dazed: true });
  expect(m.open(king, game.me)).toBeGreaterThan(usual * 1.5);
  Object.assign((m as unknown as { mittens: object }).mittens, { dazed: false });
  let n = 0;
  for (; n < 200 && king.strain < 1; n++) {
    const [a, up] = [n * 2.4, king.spec.mid + ((n % 5) - 2) * 9];
    game.blast(king.x + Math.cos(a) * 30, king.y + Math.sin(a) * 22, king.z + up, 13, game.me);
  }
  expect(n).toBeGreaterThan(20);
  expect(n).toBeLessThan(90);
  expect(king.alive).toBe(true);
  expect(m.boss).toBe(0);
  run(game, 3);
  expect(king.alive).toBe(false);
  expect(m.over).toBe('won');
});

test('a mission goes the same way however often it is drawn', () => {
  const [once, often] = [40, 2].map((every) => {
    const { game: g } = blankGame('bruiser', undefined, 'milk');
    out(g, 2960);
    g.autopilot = new Scout(g, 0);
    for (let i = 0; i < 5 / DT; i++) {
      g.step(idle());
      if (i % every === 0) g.draw(g.camera(2.2));
    }
    return g.vehicles.map((v) => [v.x, v.y, v.a, v.strain, v.rockets]);
  });
  expect(often).toEqual(once);
});
