import { expect, test } from 'vitest';
import type { Breakers } from './breakers';
import type { Burglar } from './burglar';
import type { Cannon } from './cannon';
import type { Catfish } from './catfish';
import { DT } from './game';
import type { Heist } from './heist';
import type { Horse, Horses } from './horses';
import type { Pair } from './pair';
import type { Rocket } from './rocket';
import { phones } from './testing';
import type { Wheel } from './wheel';

test('a party gets the same round in the stadium, with one of them fired out of the cannon', () => {
  const sees = new Set<string>();
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder, planets } = game.bout!;
    for (const p of planets)
      for (let i = 0; i < 900; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    const v = game.people[0]!;
    Object.assign(v, { x: 0, y: 130, z: 0, a: -Math.PI / 2, vx: 0, vy: -400, safe: 0 });
    const step = wonder!.step.bind(wonder);
    wonder!.step = (dt) => (step(dt), sees.add((wonder as Cannon).does), undefined);
  });
  expect([...sees]).toEqual(expect.arrayContaining(['holds', 'fired', 'sinks', 'away']));
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('a party gets the same round on the moon, with the rocket up there and its cubes coming down', () => {
  let over = 0;
  const [one, two, three] = phones('moon', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder } = game.bout!;
    (wonder as Rocket).hit(null);
    expect((wonder as Rocket).does).toBe('burns');
    over++;
  });
  expect(over).toBe(3);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and with a cat burglar there, struck by one out of its light and one out of the sky', () => {
  const sees = new Set<string>();
  const [one, two, three] = phones('moon', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const burglar = (game.bout!.great as Pair).second as Burglar;
    const own = burglar as unknown as { sets(): void; to: { x: number; y: number } };
    own.sets();
    // it is nearly there
    burglar.saucer.puts(own.to.x, own.to.y - 400, 90, 0);
    const [lifted, falls] = game.people;
    const step = burglar.step.bind(burglar);
    let robs = 0;
    burglar.step = (dt) => {
      step(dt);
      sees.add(`${burglar.does} ${burglar.lives}`);
      if (burglar.does !== 'robs') return;
      const { x, y } = burglar.saucer;
      const at = { x, y, vx: 0, vy: 0, safe: 0 };
      if (++robs === 60) Object.assign(lifted!, { ...at, z: 0 });
      if (robs === 260)
        Object.assign(falls!, { ...at, z: 260, up: 260, vz: -500, flying: true, slams: 1 });
    };
  });
  expect([...sees]).toEqual(expect.arrayContaining(['comes 2', 'robs 1', 'falls 0', 'away 0']));
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and the same one at the fair, with the giant wheel on its way through all of it', () => {
  const [one, two, three] = phones('fair', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder, planets } = game.bout!;
    // there is something for it to knock about, at the end of its way
    for (const p of planets)
      for (let i = 0; i < 900; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    const v = game.vehicles[0]!;
    const { x, y } = game.bout!.arena.homes[1 - v.team]!;
    const a = Math.atan2(y, x);
    Object.assign(v, { x: -Math.cos(a) * 60, y: -Math.sin(a) * 60, a });
    Object.assign(v, { vx: Math.cos(a) * 560, vy: Math.sin(a) * 560 });
    const wheel = wonder as Wheel;
    expect(wheel.rammed(v, 560, wheel.s)).toBe(true);
  });
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and with the horses of a carousel run off, one of them run down and one burst in a blast', () => {
  const gone: number[] = [];
  const [one, two, three] = phones('fair', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const horses = (game.bout!.great as Pair).second as Horses;
    const ride = horses.rides[0]!;
    const v = game.people[0]!;
    const { x, y } = ride.s;
    Object.assign(v, { x: x + 180, y, z: 0, a: Math.PI, vx: -420, vy: 0, safe: 0 });
    const step = horses.step.bind(horses);
    let [runs, had] = [0, 0];
    horses.step = (dt) => {
      step(dt);
      if (ride.does === 'runs') runs++;
      if (runs === 240) {
        // one that is on the ground just now, and the one that is furthest from there
        const { x, y } = ride.horses.reduce((a, b) => (b.z < a.z ? b : a));
        const far = (h: Horse): number => Math.hypot(h.x - x, h.y - y);
        const other = ride.horses.reduce((a, b) => (far(b) > far(a) ? b : a));
        had = ride.horses.length;
        Object.assign(game.people[0]!, { x, y, z: 0, vx: 300, vy: 0 });
        game.blast(other.x, other.y, other.z + 30, 26, game.people[1]);
      } else if (runs === 260) gone.push(had - ride.horses.length);
    };
  });
  expect(gone.length).toBeGreaterThanOrEqual(3);
  for (const n of gone) expect(n).toBeGreaterThanOrEqual(2);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and the same one in the canyon, with a gold train robbed on its way through it', () => {
  const sees = new Set<string>();
  const [one, two, three] = phones('gulch', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const heist = (game.bout!.great as Pair).second as Heist;
    const [train, other] = heist.all;
    const v = game.people[0]!;
    const c = train!.cars[2]!;
    Object.assign(v, { x: c.x + 90, y: c.y, z: 0, a: Math.PI, vx: -420, vy: 0, safe: 0 });
    // and the engine of the other one is off the rails
    const e = other!.cars[0]!;
    game.blast(e.x - 40, e.y, 10, 24, game.people[1]);
    const step = heist.step.bind(heist);
    heist.step = (dt) => {
      step(dt);
      for (const { does, cars } of heist.all) sees.add(`${does} ${cars.length}`);
      // it is under way by then
      if (other!.does === 'runs' && other!.v > 250) game.blast(e.x - 40, e.y, 10, 24, null);
    };
  });
  expect([...sees]).toEqual(expect.arrayContaining(['runs 6', 'leaps 7', 'away 0']));
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and the same one on the lake, with the catfish after whoever has the bone, and holes that freeze over', () => {
  const sees = new Set<string>();
  const [one, two, three] = phones('lake', ['bruiser', 'mule', 'mech'], 9, (game) => {
    const { wonder, planets } = game.bout!;
    for (const p of planets)
      for (let i = 0; i < 900; i++) p.takes(p.x + 60, p.y, 40, 3 + (i % 5), i & 255);
    // one of them has it, not far from the others' dome
    const fish = wonder as Catfish;
    const bone = game.bout!.bone!;
    const v = game.people[0]!;
    const { x, y } = game.bout!.arena.homes[1 - v.team]!;
    Object.assign(v, { x: x * 0.5, y: y * 0.5, z: 0, a: Math.atan2(y, x), safe: 0 });
    bone.told.comes = 1;
    Object.assign(bone, { state: 'lies', x: v.x, y: v.y, z: 0, t: 0, age: 0 });
    bone.step(DT);
    expect(bone.holder).toBe(v);
    fish.step(DT);
    fish.step(DT);
    expect(fish.holder?.name).toBe(v.name);
    game.blast(x * 0.5, y * 0.5 + 160, 4, 24);
    game.blast(-300, 500, 4, 30);
    const step = fish.step.bind(fish);
    fish.step = (dt) => (step(dt), sees.add(fish.does), undefined);
  });
  expect([...sees]).toEqual(expect.arrayContaining(['hunts', 'lunges', 'leaps']));
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});

test('and with one of them on the bridge of an icebreaker, until that goes down', () => {
  let sees = new Set<string>();
  const [one, two, three] = phones('lake', ['bruiser', 'mule', 'mech'], 9, (game) => {
    sees = new Set();
    const ships = (game.bout!.great as Pair).second as Breakers;
    const ship = ships.all[0]!;
    const v = game.people[0]!;
    // right before its side
    const [x, y] = ship.at(0, 140);
    const [c, s] = [Math.cos(ship.a), Math.sin(ship.a)];
    Object.assign(v, { x, y, z: 0, a: ship.a - Math.PI / 2, vx: s * 300, vy: -c * 300 });
    const step = ships.step.bind(ships);
    ships.step = (dt) => {
      step(dt);
      // most of its coal is burnt already
      if (!sees.has(ship.does) && ship.does === 'sails') v.boost = 0.3;
      sees.add(ship.does);
    };
  });
  expect([...sees]).toEqual(expect.arrayContaining(['boards', 'sails', 'sinks', 'away']));
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
