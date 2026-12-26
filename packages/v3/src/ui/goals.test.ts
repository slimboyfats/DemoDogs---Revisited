import { expect, test } from 'vitest';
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
  const ears = { on: false, behind: null as object | null };
  const game = {
    ...{ bout, me, mission: null, time: 0, arms: { comes: () => null }, ears },
    view: { behind: true, chase: { a: 0 } },
  };
  /** Who has it, and whether one gets to them yet. */
  const has = (holder: Who | null, yet = holder?.team !== me.team || solo): void => {
    Object.assign(bone, { out: true, holder, calls: yet });
  };
  const drawn: string[] = [];
  /** How far down the page the last one has its tip, and how far it is turned round: it points down by itself. */
  const last = { y: 0, turned: 0 };
  const sizes: number[] = [];
  const arrow = (is: string, _: number, y: number, turned = 0, size = 1): void => {
    drawn.push(is);
    sizes.push(size);
    Object.assign(last, { y, turned });
  };
  const ink = { arrow } as unknown as Ink;
  const words = { left: 375, right: 375, top: 32, bottom: 32 };
  const tops = {
    ...{ words, over: () => null, signed: () => false },
    lifts: (_: number, y: number) => y,
    read: (x: number, y: number, wide: number, high: number) =>
      x + wide > words.left && x - wide < words.right && y > words.top && y - high < words.bottom
        ? words.bottom
        : 0,
  };
  const goals = new Goals(game as unknown as Game, tops as unknown as Clear, ink);
  /** What arrows there are while all but whoever drives is so far along the picture and down it, or not in it. */
  const draws = (u = -1, v = 0.5): string[] => {
    // the last place that is asked for is where it points from
    goals.draw(W, H, (x, y) => (x === me.x && y === me.y ? [0.5, 0.5] : [u, v]));
    return drawn.splice(0);
  };
  /** Which place it is that the arrow stands over, or points to while nothing is in the picture. */
  const aims = (): string => {
    let at = 'none';
    const all = draws();
    const { aim } = goals as unknown as { aim: { x: number; y: number } | null };
    if (aim) at = aim.x === HOMES[0]!.x ? 'home' : aim.x === lot.x ? 'lot' : 'bone';
    // home it has the colour of the side, and is golden for all else
    expect(all).toEqual(aim ? [at === 'home' ? 'way0' : 'way'] : []);
    return at;
  };
  return { game, me, mate, foe, bone, ears, aims, draws, has, last, sizes, tops };
}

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

test('whoever has the bone is shown who comes at them, unless that one is in the picture', () => {
  const { me, foe, bone, draws, has } = pitch(0);
  has(me);
  expect(draws()).toEqual(['way0']);
  bone.comes = () => ({ x: foe.x, y: foe.y, in: 1 });
  expect(draws()).toEqual(['beware']);
  expect(draws(0.3)).not.toContain('beware');
});

test('what the dog at the wheel hears where one does not see it has a red arrow, bigger the nearer it is', () => {
  const { foe, bone, ears, draws, sizes } = pitch(0);
  ears.on = true;
  // it is the dog alone who says so
  bone.comes = () => ({ x: foe.x, y: foe.y, in: 1 });
  expect(draws()).not.toContain('beware');
  const size = (near: number, barks = 0): number => {
    ears.behind = { x: -400, y: 0, near, barks };
    sizes.length = 0;
    // it stays there all the while, also once the picture has leaned back far enough to show it
    expect(draws(0.5, 0.95)[0]).toBe('beware');
    return sizes[0]!;
  };
  const [far, near, barked] = [size(0.1), size(0.8), size(0.8, 1)];
  expect(near).toBeGreaterThan(far * 1.4);
  expect(barked).toBeGreaterThan(near * 1.2);
});

test('an arrow never hides the bone: far off, right under the words, it stands under it and points up', () => {
  const { me, tops, draws, has, last } = pitch(0);
  has(null);
  // near enough: over it, pointing down
  expect(draws(0.5, 0.5)).toEqual(['over']);
  expect(last).toEqual({ y: 145, turned: 0 });
  // far off
  expect(draws(0.5, 0.3)).toEqual(['over']);
  expect(last).toEqual({ y: 93, turned: Math.PI });
  // it does not go to and fro there
  draws(0.5, 0.39);
  expect(last.turned).toBe(Math.PI);
  draws(0.5, 0.42);
  expect(last.turned).toBe(0);
  draws(0.5, 0.39);
  expect(last.turned).toBe(0);
  // somebody is right before it, and what they have is to be read
  tops.lifts = (_: number, y: number) => y - 40;
  expect(draws(0.5, 0.3)).toEqual([]);
  // home is big: one sees it behind the arrow
  tops.lifts = (_: number, y: number) => y;
  has(me);
  expect(draws(0.5, 0.3)).toEqual(['over0']);
  expect(last.turned).toBe(0);
});

test('it goes down for the words that are told there, softly, and back when they are gone', () => {
  const { me, tops, draws, has, last } = pitch(0);
  has(me);
  // home is far off, its top as high up the page as the words
  const goes = (n: number, v = 0.25, u = 0.5): number => {
    for (let i = 0; i < n; i++) draws(u, v);
    return last.y;
  };
  expect(goes(1)).toBe(72.5);
  Object.assign(tops.words, { left: 235, right: 515, bottom: 56 });
  expect(goes(1)).toBeGreaterThan(72.5);
  expect(goes(1)).toBeLessThan(92);
  expect(goes(30)).toBeCloseTo(92, 1);
  // beside them there is room for it, and under them
  expect(goes(40, 0.25, 0.9)).toBeCloseTo(72.5, 1);
  expect(goes(40, 0.5)).toBeCloseTo(145, 1);
  Object.assign(tops.words, { bottom: 32 });
  expect(goes(40)).toBeCloseTo(72.5, 1);
});

test('where the words stand further down the page, as held upright, what is right under them is far off', () => {
  const { tops, draws, has, last } = pitch(0);
  Object.assign(tops.words, { left: 235, right: 515, top: 100, bottom: 124 });
  has(null);
  expect(draws(0.5, 0.55)).toEqual(['over']);
  // its foot is 160 down the page, 60 under where the words begin
  expect(last.turned).toBe(Math.PI);
  draws(0.5, 0.65);
  expect(last.turned).toBe(0);
});
