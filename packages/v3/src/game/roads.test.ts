import { beforeAll, describe, expect, it, test } from 'vitest';
import type { Renderer } from '../engine/renderer';
import type { List } from '../engine/swarm';
import type { Bone } from './bone';
import { Coach, known } from './coach';
import type { Road } from './roads';
import { alone, phones, type Stage } from './testing';
import type { Controls, Vehicle } from './vehicle';

let stage: Stage;
beforeAll(() => {
  stage = alone();
});

/** Out on the open lawn, on its way to the right with so many on it and a full tank, and nobody else about.
 * There is nothing in the way there for 2,400 blocks. */
function set(n: number, x = -900, y = 300): Vehicle {
  stage.again('bruiser');
  const { me } = stage;
  // BOOST right as the lights go green is something else
  stage.goes(0.8, () => ({}));
  stage.put(me, x, y, 0, 330);
  stage.loads(me, n);
  me.boost = 1;
  return me;
}

/** What there was of a road, step by step. */
interface Seen {
  readonly t: number;
  readonly up: number;
  readonly vz: number;
  readonly road: Road | null;
}

/** So many seconds of it with these hands, everybody else out of the way but one of them. */
function goes(
  seconds: number,
  hands: (t: number) => Partial<Controls>,
  foe?: Vehicle,
  each?: () => void,
): Seen[] {
  const seen: Seen[] = [];
  const { me } = stage;
  for (let i = 0; i < seconds * 120; i++) {
    const t = i / 120;
    each?.();
    stage.goes(1 / 120, () => ({ gas: 1, want: 0, ...hands(t) }), foe);
    seen.push({ t, up: me.up, vz: me.vz, road: me.road && { ...me.road } });
  }
  return seen;
}
/** A jump, and BOOST from then on until so many seconds are over. */
const rides =
  (till: number) =>
  (t: number): Partial<Controls> => ({ jump: t < 0.05, boost: t > 0.05 && t < till });
const had = (seen: readonly Seen[]): Seen[] => seen.filter((s) => s.road);
const high = (seen: readonly Seen[]): number => Math.max(...seen.map((s) => s.up));

describe('whoever holds BOOST after a jump with blocks on them', () => {
  it('has a road of them, that goes up and on level for as long as there is boost', () => {
    const me = set(200);
    const seen = goes(1.8, rides(9));
    const road = had(seen);
    // it is there as soon as one is off the ground
    expect(road[0]!.t).toBeLessThan(0.25);
    expect(road.at(-1)!.t).toBeGreaterThan(1.7);
    expect(high(seen)).toBeGreaterThan(85);
    expect(high(seen)).toBeLessThan(110);
    const level = seen.filter((s) => s.t > 1.4);
    expect(Math.max(...level.map((s) => Math.abs(s.vz)))).toBeLessThan(60);
    // not a block of it is gone
    expect(me.load!.on).toBe(200);
    expect(me.boost).toBeLessThan(0.5);
  });

  it('comes down on it softly once they let go, and just drives on', () => {
    const me = set(200);
    const seen = goes(3, rides(1));
    const last = had(seen).at(-1)!;
    expect(last.t).toBeGreaterThan(1.3);
    expect(last.t).toBeLessThan(2.4);
    // down to the ground on it, not off the end of it
    expect(last.up).toBeLessThan(5);
    const down = seen.filter((s) => s.t > 1);
    expect(Math.min(...down.map((s) => s.vz))).toBeGreaterThan(-260);
    expect([me.road, me.flying]).toEqual([null, false]);
    expect(me.up).toBeLessThan(3);
    expect(me.speed).toBeGreaterThan(250);
  });

  it('leads down as well once the tank is empty', () => {
    const me = set(200, -1500);
    me.boost = 0.3;
    const seen = goes(3.4, rides(9));
    expect(me.boost).toBe(0);
    expect(had(seen).at(-1)!.up).toBeLessThan(5);
    expect(me.road).toBe(null);
  });

  it('goes over all there is on it, and steers as ever', () => {
    // two houses stand there, and one would drive into the first after 675 blocks
    const over = set(200, 100, 636);
    const { world } = stage.game;
    const stands = (): number =>
      [775, 980].filter((x) => {
        let is = false;
        world.near(x, 636, 60, (s) => (is ||= s.top - s.z > 30 && s.left === s.model.count));
        return is;
      }).length;
    expect(stands()).toBe(2);
    goes(2, rides(9));
    expect(over.x).toBeGreaterThan(1000);
    expect(stands()).toBe(2);
    set(200);
    const { me } = stage;
    goes(1.6, (t) => ({ ...rides(9)(t), want: t > 0.5 ? 1.4 : 0 }));
    expect(me.road).not.toBe(null);
    expect(Math.atan2(me.vy, me.vx)).toBeGreaterThan(0.9);
  });

  it('is home at the foot of it: it leads down before their own dome', () => {
    const me = set(200, -900, 40);
    const { bout } = stage.game;
    const planet = stage.has(me.team, 100);
    stage.put(me, -900, 40, Math.PI, 330);
    const seen: Seen[] = [];
    for (let t = 0; t < 4 && !bout!.domed(me, me.x, me.y); t += 0.05)
      seen.push(...goes(0.05, (more) => ({ ...rides(9)(t + more), want: Math.PI })));
    expect(high(seen)).toBeGreaterThan(80);
    // in at the door, and not through the roof
    expect(me.up).toBeLessThan(25);
    expect(me.x).toBeLessThan(-1900);
    goes(1.2, () => ({ want: Math.PI, gas: 0, brake: true }));
    expect(me.load!.on).toBeLessThan(60);
    expect(planet.n).toBeGreaterThan(250);
  });

  test.each<[string, (me: Vehicle) => void]>([
    [
      'with too few on them',
      ({ load }) => {
        while (load!.n > 20) load!.loses(load!.n - 1);
      },
    ],
    ['with an empty tank', (me) => (me.boost = 0)],
    [
      'with the golden bone on the roof',
      (me) => {
        const bone = stage.game.bout!.bone as Bone;
        Object.assign(bone, { state: 'held', holder: me });
      },
    ],
    ['at home', (me) => stage.put(me, -2270, 0, 0, 200)],
    ['where that is switched off', () => (stage.game.roads = false)],
  ])('flies as ever %s', (_, but) => {
    const me = set(200);
    but(me);
    const seen = goes(0.8, rides(9));
    stage.game.roads = true;
    expect(had(seen).length).toBe(0);
    expect(high(seen)).toBeGreaterThan(9);
  });

  it('has none after a blow that throws them up, nor by BOOST alone', () => {
    const me = set(200);
    me.vz = 200;
    expect(had(goes(0.8, () => ({ boost: true }))).length).toBe(0);
    set(200);
    expect(had(goes(0.8, () => ({ boost: true }))).length).toBe(0);
  });
});

describe('up there', () => {
  it('JUMP throws the pile as ever, and the road goes on once that is back', () => {
    const me = set(200);
    goes(0.8, rides(9));
    expect(me.road).not.toBe(null);
    goes(0.05, () => ({ jump: true, boost: true }));
    expect(me.road).toBe(null);
    expect(me.load!.out).not.toBe(null);
    expect(me.flips).toBeGreaterThan(0);
    const after = goes(1.6, () => ({ boost: true }));
    expect(had(after).length).toBeGreaterThan(0);
    expect(me.load!.on).toBe(200);
  });

  it('a blow breaks it, and one falls', () => {
    const me = set(200);
    goes(1, rides(9));
    expect(me.up).toBeGreaterThan(60);
    me.reels = 0.6;
    const after = goes(1.7, () => ({ boost: true }));
    expect(had(after).length).toBe(0);
    expect(after.at(-1)!.up).toBeLessThan(5);
  });
});

describe('what one sees of it', () => {
  const looks = (): { n: number; x: number[]; z: number[]; size: number } => {
    const out = { n: 0, x: [] as number[], z: [] as number[], size: 0 };
    const takes = ({ n, floats }: List): void => {
      for (let o = 0; o < n * 8; o += 8) {
        out.x.push(floats[o]!);
        out.z.push(floats[o + 2]!);
        out.size = Math.max(out.size, floats[o + 3]!);
      }
      out.n += n;
    };
    stage.game.bout!.roads.draw({ cubes: { takes } } as unknown as Renderer);
    return out;
  };

  it.each([40, 90, 200, 900])('is made of what one has on, and no more than that: %i', (n) => {
    const me = set(n);
    let most = 0;
    for (let i = 0; i < 90; i++) {
      goes(1 / 60, () => ({ jump: i < 3, boost: i > 3 }));
      const seen = looks();
      most = Math.max(most, seen.n);
      expect(seen.n).toBeLessThanOrEqual(n);
      // what lies there is not on the pile meanwhile
      expect(me.load!.lent).toBeLessThanOrEqual(n);
      if (seen.n && me.road) expect(me.load!.lent).toBeGreaterThan(0);
    }
    expect(most).toBeGreaterThan(Math.min(n, 200) * 0.7);
  });

  it('lies ahead of the wheels as well as behind them, and right under them', () => {
    const me = set(200);
    goes(1.2, rides(9));
    const { x, z } = looks();
    expect(Math.max(...x) - me.x).toBeGreaterThan(150);
    expect(me.x - Math.min(...x)).toBeGreaterThan(80);
    const under = z.filter((_, k) => Math.abs(x[k]! - me.x) < 10);
    expect(under.length).toBeGreaterThanOrEqual(5);
    // (the middle of a cube, half of one under the wheels)
    for (const at of under) expect(Math.abs(at - (me.z - 7))).toBeLessThan(7);
  });

  it('is back on the pile soon after', () => {
    const me = set(200);
    goes(1, rides(9));
    expect(looks().n).toBeGreaterThan(100);
    expect(me.load!.lent).toBeGreaterThan(100);
    me.reels = 0.3;
    goes(0.1, () => ({}));
    expect(looks().n).toBeGreaterThan(0);
    goes(0.4, () => ({}));
    expect([looks().n, me.load!.lent]).toEqual([0, 0]);
  });
});

test('on the moon it goes higher, and JUMP comes down from it as from any leap', () => {
  const moon = alone('bruiser', 'moon');
  const { me } = moon;
  const at = (seconds: number, hands: (t: number) => Partial<Controls>): void => {
    let t = 0;
    moon.goes(seconds, () => ({ gas: 1, want: 0, ...hands((t += 1 / 120)) }));
  };
  moon.put(me, -900, 300, 0, 330);
  moon.loads(me, 200);
  me.boost = 1;
  at(1.7, rides(9));
  expect(me.road).not.toBe(null);
  expect(me.up).toBeGreaterThan(110);
  at(0.05, () => ({ jump: true, boost: true }));
  expect(me.road).toBe(null);
  expect(me.slams).toBeGreaterThan(0);
  at(0.6, () => ({}));
  expect(me.up).toBeLessThan(5);
});

test('whoever knows all the rest is told of it once they could do it, until they did', () => {
  const me = set(200);
  const { game } = stage;
  const knows = new Set([...known(9), 'throw']);
  const coach = new Coach(game, knows);
  const says = (hands: Partial<Controls> = {}): string => {
    goes(0.05, () => hands);
    return coach.says(false);
  };
  Object.assign(game, { twist: ['none'], tricks: false });
  me.boost = 0.2;
  expect(says()).toBe('');
  me.boost = 1;
  // that is so of a sudden once there are cans up in the air right ahead, or late in the round
  expect(says()).toBe('');
  const foot = game.bout!.cans.rows.find((r) => r.high)!.cans[0]!;
  const { x, y } = me;
  stage.put(me, foot.x - 300, foot.y, 0, 300);
  expect(says()).toBe('JUMP, then hold BOOST: your blocks become a road');
  stage.put(me, x, y, 0, 300);
  for (let i = 0; i < 40; i++) says();
  says({ jump: true });
  for (let i = 0; i < 20 && !knows.has('road'); i++) says({ boost: true });
  expect(knows.has('road')).toBe(true);
  Object.assign(game, { twist: [], tricks: true });
});

test('all of it is the same on every phone', () => {
  let n = 0;
  const [one, two, three] = phones('arena', ['bruiser', 'mule', 'mech'], 6, (game) => {
    for (const [k, v] of game.people.entries()) {
      Object.assign(v, { x: -900, y: k * 300 - 300, a: 0, vx: 300, vy: 0, boost: 1 });
      for (let i = 0; i < 260; i++) v.load!.takes(v, 3, i & 255, v.x, v.y, v.z + 20);
    }
    // all of them jump now and then, and are up there as long as their tanks last
    const step = game.step.bind(game);
    let i = 0;
    game.step = (hands): void => {
      i++;
      step(
        (hands as Controls[]).map((c, k) => ({
          ...c,
          want: Math.sin(i / 90 + k),
          brake: false,
          jump: (i + k * 40) % 400 > 390,
          boost: (i + k * 40) % 400 < 300,
        })),
      );
      n += game.people.filter((v) => v.road).length;
    };
  });
  expect(n).toBeGreaterThan(500);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
