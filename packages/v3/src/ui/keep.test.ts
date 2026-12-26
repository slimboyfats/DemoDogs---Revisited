import { afterEach, expect, test, vi } from 'vitest';
import { clock } from './board';
import { read } from './keep';

test('what was kept is read back, and nonsense in it is left out', () => {
  expect(read(null).zoom).toBe(100);
  expect(read('{"make":"tank","zoom":120,"loud":0}')).toMatchObject({
    make: 'tank',
    zoom: 120,
    loud: 0,
    calm: 100,
  });
  expect(read('{"calm":"very","zoom":null}')).toMatchObject({ calm: 100, zoom: 100 });
  expect(read('spoilt')).toMatchObject({ make: 'bruiser' });
  expect(read('{"bests":{"arena":412,"solo":"lots"}}').bests).toEqual({ arena: 412 });
});

test('the cups one is in the middle of are kept, each with what is driven in it', () => {
  const done = [{ who: '3012', had: [4, 3, 2, 1], on: '', sides: [] }];
  const solo = { from: 'gulch-solo', done, make: 'mule' };
  const kept = read(JSON.stringify({ cups: { solo }, cup: 'solo', won: { solo: 2, teams: '1' } }));
  expect(kept).toMatchObject({ cups: { solo }, cup: 'solo', won: { solo: 2 } });
  expect(kept.won.teams).toBeUndefined();
  // one that cannot be is gone, and so none is on
  const spoilt = { ...solo, done: [{ ...done[0], who: '3011' }] };
  expect(read(JSON.stringify({ cups: { solo: spoilt }, cup: 'solo' }))).toMatchObject({
    cups: {},
    cup: '',
  });
});

test('what they know of how it goes is kept, and who has played for long knows all of it', () => {
  expect(read(null).knows).toEqual([]);
  expect(read('{"knows":["drive","smash"],"rounds":7}').knows).toEqual(['drive', 'smash']);
  // from before there was anyone to tell them
  expect(read('{"rounds":1}').knows).toEqual([]);
  expect(read('{"rounds":7}').knows).toEqual(expect.arrayContaining(['drive', 'home', 'flip']));
});

test('what was won to wear is kept, and nobody has any of it at first', () => {
  expect(read(null).stash).toEqual({ has: [], fresh: [], far: {}, wears: '0000', chose: '0000' });
  const stash = { has: ['duck'], fresh: [], far: { tiger: 12 }, wears: '0007', chose: '0001' };
  expect(read(JSON.stringify({ stash })).stash).toEqual(stash);
  expect(read(JSON.stringify({ stash: { ...stash, has: 'all' } })).stash.wears).toBe('0000');
});

test('how many rounds were played in each arena is kept, for the hour the next one is played at', () => {
  expect(read(null).been).toEqual({});
  expect(read('{"been":{"arena":3,"lake":"two"}}').been).toEqual({ arena: 3 });
  // whoever has played before any of this was kept begins with a sunny day, as somebody new does
  expect(read('{"rounds":40,"bests":{"arena":900},"knows":["jump"]}').been).toEqual({});
});

test('who has it in for them is kept, and how that stands', () => {
  const feuds = { rival: 'wasp', stands: { wasp: [1, 2] }, beaten: ['tank'], hard: 1, wears: null };
  expect(read(JSON.stringify({ feuds })).feuds).toEqual(feuds);
  expect(read(null).feuds.rival).toBeNull();
  // nobody shares one with another who began anew
  read(null).feuds.beaten.push('tank');
  expect(read(null).feuds.beaten).toEqual([]);
});

test('how it stood between friends is kept with the room they were in', () => {
  const friends = { room: 'ABCDEF', tally: { has: { abc123: 2 }, crown: 'abc123', cone: '' } };
  expect(read(JSON.stringify({ friends })).friends).toEqual(friends);
  expect(read(null).friends).toBeNull();
  for (const odd of [7, {}, { ...friends, room: 3 }, { ...friends, tally: { has: { abc123: 9 } } }])
    expect(read(JSON.stringify({ friends: odd })).friends).toBeNull();
});

test('a time is said in minutes and tenths', () => {
  expect(clock(73.46)).toBe('1:13.5');
  expect(clock(59.96)).toBe('1:00.0');
  expect(clock(8.04)).toBe('0:08.0');
});

/** What windows of one browser share, and what each has of its own. */
class Browser {
  private readonly kept = new Map<string, string>();
  private readonly held = new Set<string>();

  private static store(all: Map<string, string>): object {
    return {
      getItem: (k: string) => all.get(k) ?? null,
      setItem: (k: string, v: string) => all.set(k, v),
    };
  }

  /** Who one is in a window: `own` is what it has of its own, and is still there when the page is
   * loaded anew. */
  async window(own = new Map<string, string>()): Promise<{ me: string; shut: () => void }> {
    let shut = (): void => undefined;
    vi.stubGlobal('localStorage', Browser.store(this.kept));
    vi.stubGlobal('sessionStorage', Browser.store(own));
    vi.stubGlobal('navigator', {
      locks: {
        request: (name: string, _: object, has: (lock: object | null) => unknown) => {
          const free = !this.held.has(name);
          has(free ? {} : null);
          if (free) this.held.add(name);
          if (free) shut = () => this.held.delete(name);
          return Promise.resolve();
        },
      },
    });
    vi.resetModules();
    const { whoami } = await import('./keep');
    const me = await whoami();
    expect(await whoami()).toBe(me);
    return { me, shut: () => shut() };
  }
}
afterEach(() => vi.unstubAllGlobals());

test('one is the same after the page was shut, but two windows are two people', async () => {
  const browser = new Browser();
  const one = await browser.window();
  const own = new Map<string, string>();
  const two = await browser.window(own);
  expect(two.me).not.toBe(one.me);
  // a copy of the first has all that the first has
  const copy = await browser.window(new Map([['demodogs.v3.me', one.me]]));
  expect(copy.me).not.toBe(one.me);
  // the second is loaded anew
  expect((await browser.window(own)).me).toBe(two.me);
  // the first is shut and opened again on another day
  one.shut();
  expect((await browser.window()).me).toBe(one.me);
});

test('a page that may keep nothing is somebody all the same', async () => {
  vi.stubGlobal('navigator', {});
  vi.resetModules();
  const { whoami } = await import('./keep');
  expect((await whoami()).length).toBeGreaterThan(8);
});
