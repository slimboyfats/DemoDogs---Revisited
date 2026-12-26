import { beforeEach, expect, test, vi } from 'vitest';
import type { Game } from '../game/game';
import type { Clear } from './clear';
import { Goals } from './goals';
import type { Ink } from './ink';

const [W, H] = [750, 290];
const HOMES = [
  { x: -1000, y: 0, r: 150 },
  { x: 1000, y: 0, r: 150 },
];

interface Who {
  x: number;
  y: number;
  z: number;
  readonly team: number;
  readonly alive: boolean;
  readonly load: { n: number };
}
const who = (team: number, x: number, n: number): Who => ({
  ...{ x, y: 0, z: 0, team, alive: true, load: { n } },
});

/** Whoever drives here in the middle with so many cubes, a mate and one of the others; and the golden
 * bone with one of them, on the ground (`null`) or not out. */
function pitch(n: number, solo = false) {
  const [me, mate, foe] = [who(0, 0, n), who(0, -300, 0), who(1, 400, 0)];
  const lot = { x: 300, y: 500, top: 40 };
  const bone = { out: false, holder: null as Who | null, calls: false };
  const bout = {
    ...{ bone, over: false, great: null },
    home: (v: Who) => (solo ? null : HOMES[v.team]!),
    domed: () => false,
    get gold() {
      const { holder, calls } = bone;
      return calls ? { ...(holder ?? { x: 0, y: 700 }), top: 60, told: Boolean(holder) } : lot;
    },
  };
  const game = {
    ...{ bout, me, mission: null, time: 0, arms: { comes: () => null } },
    view: { behind: true, chase: { a: 0 } },
  };
  /** Who has it, and whether one gets to them yet. */
  const has = (holder: Who | null, yet = holder?.team !== me.team || solo): void => {
    Object.assign(bone, { out: true, holder, calls: yet });
  };
  const drawn: string[] = [];
  const ink = { arrow: (is: string) => void drawn.push(is) } as unknown as Ink;
  const tops = { over: () => null, lifts: (_: number, y: number) => y, signed: () => false };
  const goals = new Goals(game as unknown as Game, tops as unknown as Clear, ink);
  /** Which place it is that the arrow stands over, or points to while nothing is in the picture. */
  const aims = (): string => {
    let at = 'none';
    // nothing is in the picture, so the last place that is asked for is where it points from
    goals.draw(W, H, (x, y) => [x === me.x && y === me.y ? 0.5 : -1, 0.5]);
    const { aim } = goals as unknown as { aim: { x: number; y: number } | null };
    if (aim) at = aim.x === HOMES[0]!.x ? 'home' : aim.x === lot.x ? 'lot' : 'bone';
    // home it has the colour of the side, and is golden for all else
    expect(drawn.splice(0)).toEqual(aim ? [at === 'home' ? 'way0' : 'way'] : []);
    return at;
  };
  return { game, me, mate, foe, aims, has };
}

beforeEach(() => vi.stubGlobal('document', { querySelector: () => ({ childElementCount: 0 }) }));

test('there is one arrow: to the bone if it is to be had, else home with a lot, else to a lot', () => {
  const { me, mate, aims, has } = pitch(0);
  expect(aims()).toBe('lot');
  me.load.n = 200;
  expect(aims()).toBe('home');
  has(null);
  expect(aims()).toBe('bone');
  // a mate has it: that is their business
  has(mate);
  expect(aims()).toBe('home');
  me.load.n = 0;
  expect(aims()).toBe('lot');
  has(me);
  expect(aims()).toBe('home');
});

test('it lets go of whoever makes off with the bone once nobody gets to them, and not to and fro', () => {
  const { game, me, foe, aims, has } = pitch(200);
  has(foe);
  expect(aims()).toBe('bone');
  has(foe, false);
  expect(aims()).toBe('home');
  // one could get to them again, but that may be over in a moment
  has(foe);
  game.time = 2;
  expect(aims()).toBe('home');
  me.load.n = 20;
  expect(aims()).toBe('none');
  game.time = 4;
  expect(aims()).toBe('bone');
  // it lies there again, or one of the others has it: that is another matter
  has(foe, false);
  expect(aims()).toBe('lot');
  has(null);
  expect(aims()).toBe('bone');
});

test('there is no home to go to where everyone is for themselves', () => {
  const { foe, aims, has } = pitch(900, true);
  expect(aims()).toBe('lot');
  has(foe);
  expect(aims()).toBe('bone');
});
