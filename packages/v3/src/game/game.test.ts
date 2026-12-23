import { expect, test } from 'vitest';
import type { Area } from '../engine/area';
import { DT, nth, STEP, type Game } from './game';
import { Rival } from './rival';
import { blankGame, onTheRoad, run } from './testing';
import { idle, type Vehicle } from './vehicle';

/** Another one parked so far ahead of the driver. */
const parked = (g: Game, ahead: number): Vehicle => {
  const v = g.vehicles[0]!;
  return Object.assign(v, { x: g.me.x + ahead, y: 0, vx: 0, vy: 0 });
};

test('nobody goes before the lights are green', () => {
  const { game } = blankGame();
  const at = game.vehicles.map((v) => v.x);
  run(game, 1, { want: 0, gas: 1 });
  game.begin(1);
  run(game, 3.3, { want: 0, gas: 1 });
  game.vehicles.forEach((v, i) => expect(v.x).toBeCloseTo(at[i]!, 0));
  expect(game.news.splice(0).map((n) => n.text)).toEqual(['3', '2', '1']);
  run(game, 1, { want: 0, gas: 1 });
  expect(game.me.speed).toBeGreaterThan(100);
  expect(game.news.map((n) => n.text)).toEqual(['GO!']);
});

test('a race goes the same way however often it is drawn, on whatever screen', () => {
  const [once, often] = [30, 1].map((every) => {
    const { game, r } = blankGame();
    // one of them has nothing at all in its picture
    if (every === 1) r.shows = (): Area => ({ x0: 1e6, y0: 1e6, x1: 1e6 + 1, y1: 1e6 + 1 });
    game.begin(1);
    game.autopilot = new Rival(9, { fierce: 0.7, rough: 0.5, sharp: 0.8 });
    for (let i = 0; i < 12 / DT; i++) {
      game.step(idle());
      if (i % every === 0) game.draw(game.camera(2.2));
    }
    return game.vehicles.map((v) => [v.x, v.y, v.a, v.strain, v.rockets]);
  });
  expect(often).toEqual(once);
});

test('an arrow stands over the driver on the grid and in a crowd, and nowhere else', () => {
  const { game } = blankGame('wasp', ['mule']);
  run(game, 1);
  expect(game.pointed).toBe(0);
  game.begin(1);
  run(game, 1);
  expect(game.pointed).toBeGreaterThan(0.9);
  const road = onTheRoad('wasp', ['mule']).game;
  Object.assign(road.me, { age: 9 });
  parked(road, 900);
  run(road, 1);
  expect(road.pointed).toBeLessThan(0.05);
  parked(road, 100);
  run(road, 1);
  expect(road.pointed).toBeGreaterThan(0.9);
});

test('a place of the world is found on the picture', () => {
  const { game } = onTheRoad();
  run(game, DT);
  const { at } = game.view.camera(2);
  const [x, y, z] = at;
  expect(game.view.spot(x, y, z)).toEqual([0.5, 0.5]);
  const [east, north] = [game.view.spot(x + 50, y, z), game.view.spot(x, y + 50, z)];
  expect(east[0]).toBeGreaterThan(0.53);
  expect(east[1]).toBeCloseTo(0.5);
  expect(north[0]).toBeCloseTo(0.5);
  expect(north[1]).toBeLessThan(0.45);
});

test('a thumb that points along the road drives the car down it', () => {
  const { game } = onTheRoad();
  run(game, 3, { want: 0, gas: 1 });
  expect(game.me.speed).toBeGreaterThan(270);
  expect(Math.abs(game.me.y)).toBeLessThan(5);
});

test('the brake with the foot down takes a car round a bend sideways, and pays when it is let go', () => {
  const { game } = onTheRoad();
  const { me } = game;
  Object.assign(me, { vx: 300, boost: 0 });
  let out = 0;
  for (let i = 0; i < 0.8 / DT; i++) {
    // the thumb goes round with the bend, and into it as the tail comes out
    const into = Math.atan2(me.aside, Math.max(60, me.ahead));
    run(game, DT, { want: i * DT * 0.8 + 0.25 - into * 0.8, gas: 1, brake: true });
    out = Math.max(out, Math.abs(into));
  }
  expect(out).toBeGreaterThan(0.25);
  expect(me.speed).toBeGreaterThan(210);
  expect(me.boost).toBeGreaterThan(0.3);
  expect(me.pays).toBe(true);
  run(game, 0.1, { want: me.a, gas: 1 });
  expect(me.slid).toBe(0);
  expect(me.boosting).toBe(true);
});

test('on a straight it slows one down that points ahead, and backs one up that lets go', () => {
  const { game } = onTheRoad();
  game.me.vx = 300;
  run(game, 1.5, { want: 0, gas: 1, brake: true });
  expect(game.me.ahead).toBeCloseTo(60, -1);
  run(game, 1.5, { brake: true });
  expect(game.me.ahead).toBeLessThan(-50);
});

test('close behind another the tank fills faster', () => {
  const after = (gap: number): number => {
    const { game } = onTheRoad('bruiser', ['wasp']);
    const o = parked(game, gap);
    game.me.boost = 0;
    for (let i = 0; i < 1 / DT; i++) {
      Object.assign(o, { x: game.me.x + gap, y: 0, vx: 260, vy: 0 });
      game.me.vx = 260;
      run(game, DT, { want: 0, gas: 1 });
    }
    return game.me.boost;
  };
  expect(after(110)).toBeGreaterThan(after(330) * 2);
});

test('a driver who gets nowhere with the foot down is put back on the road', () => {
  const { game } = onTheRoad();
  const { me } = game;
  const { x } = me;
  for (let i = 0; i < 3 / DT; i++) {
    if (i * DT < 2.7) Object.assign(me, { x, y: 200, vx: 0, vy: 0 });
    run(game, DT, { want: 0, gas: 1 });
  }
  expect(game.news.map((n) => n.text)).toContain('BACK ON THE ROAD');
  expect(me.paved).toBe(true);
});

test('and so are the others, who get a little longer to find their own way out', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const o = game.vehicles[0]!;
  const { x } = o;
  const back = { ...idle(), want: 0, gas: 1 };
  Object.assign(game, { drivers: [{ drive: () => back, reset: () => undefined }, null] });
  const until = (seconds: number): void => {
    for (let i = 0; i < seconds / DT; i++) {
      if (game.race.clock < 4.4) Object.assign(o, { x, y: 200, vx: 0, vy: 0 });
      run(game, DT);
    }
  };
  until(4.2);
  expect(o.paved).toBe(false);
  until(0.6);
  expect(o.paved).toBe(true);
  expect(game.news.map((n) => n.text)).not.toContain('BACK ON THE ROAD');
});

test('a driver who is hurt finds a repair in the rows ahead', () => {
  const { game } = onTheRoad();
  const { me, crates, mark } = game;
  for (const c of crates.all) if (c.what === 'repair') c.what = 'mines';
  me.strain = 0.8;
  run(game, 1);
  const gaps = crates.all
    .filter((c) => c.what === 'repair')
    .map((c) => game.world.course.gap(mark.s, c.s));
  expect(gaps.length).toBeGreaterThan(1);
  // but none where the driver would see it turn into one
  for (const g of gaps) expect(g).toBeGreaterThan(440);
});

test('a driver on three wheels is sent a repair, just out of sight', () => {
  const { game } = onTheRoad();
  const { me, crates, mark, world } = game;
  const { course } = world;
  const p = course.stand(1100);
  Object.assign(me, { x: p.x, y: p.y, a: p.a });
  Object.assign(mark, { s: 1100, run: 1100 });
  const rows = crates.all.length;
  me.rig.part('wheel-fl').gone = true;
  run(game, 1);
  const sent = crates.all[rows]!;
  expect(sent.what).toBe('repair');
  expect(course.gap(mark.s, sent.s)).toBeGreaterThan(500);
  // one is enough
  run(game, 1);
  expect(crates.all.length).toBe(rows + 1);
  Object.assign(me, { x: sent.x, y: sent.y });
  run(game, 1);
  expect(crates.all.length).toBe(rows);
  expect(me.lame).toBe(0);
});

test('one that was blown up far behind is let in again at the back of the pack', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const e = game.race.entries[0]!;
  const o = game.vehicles[0]!;
  const p = game.world.course.stand(-2400);
  Object.assign(o, { x: p.x, y: p.y, strain: 1 });
  Object.assign(e, { run: -2400, s: game.world.course.wrap(-2400) });
  game.blast(p.x + 20, p.y, 4, 17);
  expect(o.alive).toBe(false);
  run(game, 3.1);
  expect(game.vehicles[0]!.alive).toBe(true);
  const gap = e.run - game.mark.run;
  expect(gap).toBeGreaterThan(-700);
  expect(gap).toBeLessThan(-500);
});

test('rounds take blocks out of the car ahead until it goes up, and it comes back whole', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const o = parked(game, 150);
  run(game, 0.6, { fire: true });
  const body = o.rig.part('body');
  expect(body.left).toBeLessThan(body.model.count);
  let t = 0;
  while (o.alive && t < 12) {
    run(game, 0.1, { fire: true });
    t += 0.1;
  }
  expect(o.alive).toBe(false);
  expect(t).toBeGreaterThan(1);
  expect(game.mark.wrecks).toBe(1);
  // it paid: a rocket more than it came with
  expect(game.me.rockets).toBe(game.me.spec.big.holds + 1);
  expect(game.pieces.all.length).toBeGreaterThan(5);
  run(game, 6);
  const back = game.vehicles[0]!;
  expect(back).not.toBe(o);
  expect(back.name).toBe('wasp');
  expect(back.rig.part('body').left).toBe(back.rig.part('body').model.count);
});

test('a rocket digs a hole in the road that stays, and a car feels it', () => {
  const { game } = onTheRoad();
  const x = game.me.x + 420;
  game.blast(x, 0, 4, 17);
  expect(game.world.height(x, 0)).toBeLessThan(-5);
  run(game, 1);
  expect(game.world.height(x, 0)).toBeLessThan(-5);
  let nose = 0;
  for (let i = 0; i < 3 / DT; i++) {
    game.step({ ...idle(), want: 0, gas: 1 });
    nose = Math.min(nose, game.me.pitch);
  }
  expect(nose).toBeLessThan(-0.08);
});

test('a blast some way off rocks a car on its springs and takes nothing from it', () => {
  const { game } = onTheRoad();
  run(game, 0.5);
  const { me } = game;
  game.blast(me.x, me.y + 105, 3, 19);
  let most = 0;
  for (let i = 0; i < 40; i++) {
    run(game, DT);
    most = Math.max(most, Math.abs(me.roll));
  }
  expect(most).toBeGreaterThan(0.04);
  expect(me.strain).toBe(0);
  for (const s of me.rig.parts) expect(s.left).toBe(s.model.count);
  run(game, 2);
  expect(Math.abs(me.roll)).toBeLessThan(0.01);
});

test('time all but stops for a moment when the driver blows someone up', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  parked(game, 150);
  expect(game.tempo).toBe(1);
  while (game.vehicles[0]!.alive && game.time < 12) run(game, DT, { fire: true });
  expect(game.tempo).toBeLessThan(0.5);
  // so many seconds of whoever looks at it, not of the game
  let t = 0;
  for (; game.tempo < 1 && t < 5; t += STEP) game.step(idle());
  expect(t).toBeGreaterThan(0.4);
  expect(t).toBeLessThan(0.7);
});

test('whoever drives alone has time go as fast as they like, and those who play together do not', () => {
  const { game } = onTheRoad();
  const goes = (): number => {
    const since = game.time;
    for (let i = 0; i < 24; i++) game.step(idle());
    return game.time - since;
  };
  const usual = goes();
  game.pace = 1.4;
  expect(goes()).toBeCloseTo(usual * 1.4, 6);
  game.lineUp({ crew: ['bruiser', 'wasp'], mine: 0, seed: 1, rivals: 1 });
  expect(goes()).toBeCloseTo(usual, 6);
});

test('a part that is shot to bits comes off with what it did, and a repair brings it back', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const o = parked(game, 150);
  o.settle();
  const gun = o.rig.part('gun');
  const wheel = o.rig.part('wheel-rl');
  game.blast(gun.x, gun.y, gun.z + 2, 17);
  expect(o.has('gun')).toBe(false);
  expect(o.alive).toBe(true);
  o.settle();
  game.blast(wheel.x, wheel.y + 2, wheel.z, 15);
  expect(o.lame).toBeGreaterThan(0);
  game.give(o, 'repair');
  run(game, 3);
  expect(o.has('gun')).toBe(true);
  expect(o.lame).toBe(0);
  // what came off it may have come down on it since
  expect(o.strain).toBeLessThan(0.1);
  for (const p of o.rig.parts) expect(p.left / p.model.count, p.part.name).toBeGreaterThan(0.99);
});

test('a tank goes through a wall that stops a car', () => {
  const through = (make: 'bruiser' | 'tank'): number => {
    const { game } = onTheRoad(make);
    Object.assign(game.me, { x: -500, y: 50, a: Math.PI / 2, vx: 0, vy: 200 });
    run(game, 1.1, { want: Math.PI / 2, gas: 1 });
    return game.me.y;
  };
  expect(through('tank')).toBeGreaterThan(through('bruiser') + 15);
});

test('a crate is taken by driving through it, and is back later as something else', () => {
  const { game } = onTheRoad();
  const crate = game.crates.all.find((c) => c.what === 'mines')!;
  const p = game.world.course.stand(crate.s - 80, crate.d);
  Object.assign(game.me, { x: p.x, y: p.y, a: p.a, vx: Math.cos(p.a) * 200 });
  game.me.vy = Math.sin(p.a) * 200;
  Object.assign(game.mark, { s: crate.s - 80, run: crate.s - 80 });
  run(game, 0.8, { want: p.a, gas: 1 });
  expect(game.me.mines).toBe(2);
  expect(game.crates.there(crate)).toBe(false);
  run(game, 6);
  expect(game.crates.there(crate)).toBe(true);
  expect(crate.what).not.toBe('mines');
});

test('a mine goes up under whoever comes after', () => {
  const { game } = onTheRoad('bruiser', ['wasp']);
  const { me } = game;
  const o = parked(game, -200);
  me.mines = 1;
  run(game, DT, { mine: true });
  expect(game.mines.all.length).toBe(1);
  run(game, 1, { want: 0, gas: 1 });
  expect(o.strain).toBe(0);
  o.vx = 200;
  run(game, 1.3);
  expect(game.mines.all.length).toBe(0);
  expect(o.lame).toBe(1);
  expect(o.strain).toBeGreaterThan(0);
});

test('the one that was picked is let down on to the grid, and its dog says so', () => {
  const { game } = blankGame();
  game.lineUp('tank');
  const { me } = game;
  expect(me.z).toBeGreaterThan(30);
  run(game, 2);
  expect(me.z).toBeLessThan(3);
  expect(game.noises.filter((n) => n.what === 'bark')).toHaveLength(1);
});

test('a mech jumps over what a car runs into', () => {
  const { game } = onTheRoad('mech', ['wasp']);
  const o = parked(game, 120);
  run(game, 0.2, { want: 0, gas: 1 });
  let top = 0;
  for (let i = 0; i < 1.4 / DT; i++) {
    game.step({ ...idle(), want: 0, gas: 1, boost: true });
    top = Math.max(top, game.me.z);
  }
  expect(top).toBeGreaterThan(25);
  expect(game.me.x).toBeGreaterThan(o.x);
});

/** Everyone drives by themselves, from so far before the line. */
function pack(short: number): ReturnType<typeof blankGame> {
  const made = blankGame();
  const { game } = made;
  // everybody has been looked at, those who sit this one out too
  for (const m of ['mule', 'hauler', 'bruiser'] as const) game.lineUp(m);
  game.begin(1);
  game.race.clock = -0.001;
  game.autopilot = new Rival(9, { fierce: 0.7, rough: 0.5, sharp: 0.8 });
  const { course } = game.world;
  game.race.entries.forEach((e, i) => {
    e.run = course.length - short - i * 50;
    e.s = course.wrap(e.run);
    const p = course.stand(e.s, e.d);
    Object.assign(game.vehicles[i]!, { x: p.x, y: p.y, a: p.a });
  });
  return made;
}

test('a race goes the same way each time', () => {
  const race = (): string => {
    const { game } = pack(5000);
    run(game, 7);
    return game.vehicles.map((v) => `${v.x.toFixed(3)},${v.y.toFixed(3)}`).join(' ');
  };
  expect(race()).toBe(race());
});

test('all of them come home, and the next race finds the forest as it was', () => {
  const { game, r } = pack(1700);
  const before = r.held;
  run(game, 17);
  const { entries } = game.race;
  for (const e of entries) expect(e.time, e.make).not.toBeNull();
  expect(new Set(entries.map((e) => e.place)).size).toBe(8);
  const { x } = game.world.course.stand(300);
  game.blast(x, 0, 4, 17);
  game.lineUp('bruiser');
  expect(game.world.height(x, 0)).toBeGreaterThan(-1);
  expect(r.held - before).toBeLessThan(12);
});

test('places are said as people say them', () => {
  expect([1, 2, 3, 4, 8].map(nth)).toEqual(['1ST', '2ND', '3RD', '4TH', '8TH']);
});
