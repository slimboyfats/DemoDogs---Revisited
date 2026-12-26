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
  const comes = (): unknown => null;
  const bone = { out: false, holder: null as Who | null, calls: false, comes };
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
  const has = (holder: Who | null): void => {
    Object.assign(bone, { out: true, holder, calls: !holder || holder.team !== me.team || solo });
  };
  const drawn: string[] = [];
  const ink = { arrow: (is: string) => void drawn.push(is) } as unknown as Ink;
  const tops = { over: () => null, lifts: (_: number, y: number) => y, signed: () => false };
  const goals = new Goals(game as unknown as Game, tops as unknown as Clear, ink);
  /** What arrows there are while all but whoever drives is so far along the picture, or not in it. */
  const draws = (u = -1): string[] => {
    // the last place that is asked for is where it points from
    goals.draw(W, H, (x, y) => [x === me.x && y === me.y ? 0.5 : u, 0.5]);
    return drawn.splice(0);
  };
  /** Which place it is that the arrow stands over, or points to while nothing is in the picture. */
  const aims = (): string => {
    let at = 'none';
    const all = draws();
    const { aim } = goals as unknown as { aim: { x: number; y: number } | null };
    if (aim) at = aim.x === HOMES[0]!.x ? 'home' : aim.x === lot.x ? 'lot' : 'bone';
    expect(all).toEqual(aim ? ['way'] : []);
    return at;
  };
  return { me, mate, foe, bone, aims, draws, has };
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

test('it leaves whoever makes off with the bone to it once they are not to be caught', () => {
  const { me, foe, aims, has } = pitch(200);
  has(foe);
  // 400 from it, which has 450 yet to go
  expect(aims()).toBe('bone');
  foe.x = 640;
  expect(aims()).toBe('home');
  // it does not go to and fro over that
  foe.x = 560;
  expect(aims()).toBe('home');
  me.x = 400;
  expect(aims()).toBe('bone');
  // whoever has nothing to bring home may as well be after it
  [me.x, foe.x] = [-600, 700];
  expect(aims()).toBe('home');
  me.load.n = 20;
  expect(aims()).toBe('bone');
});

test('there is no home to go to where everyone is for themselves', () => {
  const { foe, aims, has } = pitch(900, true);
  expect(aims()).toBe('lot');
  has(foe);
  foe.x = 990;
  expect(aims()).toBe('bone');
});

test('whoever has the bone is shown who comes at them, unless that one is in the picture', () => {
  const { me, foe, bone, draws, has } = pitch(0);
  has(me);
  expect(draws()).toEqual(['way']);
  bone.comes = () => ({ x: foe.x, y: foe.y, in: 1 });
  expect(draws()).toEqual(['beware']);
  expect(draws(0.3)).not.toContain('beware');
});
