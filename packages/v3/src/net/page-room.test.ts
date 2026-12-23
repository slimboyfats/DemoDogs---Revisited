import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageRoom, shut } from './page-room';

type Presence = Record<string, unknown>;

/** What pages are given to reach each other: who is in which room, and what they tell there. */
class Hall {
  private readonly rooms = new Map<string, Map<string, Presence>>();
  /** The most that was ever told of anybody, in letters. */
  longest = 0;

  /** As one page has it. */
  page(peer: string, joins = true): object {
    const room = (name: string): object => {
      const all = this.rooms.get(name) ?? new Map<string, Presence>();
      this.rooms.set(name, all);
      all.set(peer, {});
      return {
        connected: () => true,
        peers: () =>
          [...all].map(([id, presence]) => ({ peer: id, sameTab: id === peer, presence })),
        presence: (patch: Presence) => {
          const now = { ...all.get(peer), ...patch };
          for (const [k, v] of Object.entries(now)) if (v === null) Reflect.deleteProperty(now, k);
          this.longest = Math.max(this.longest, JSON.stringify(now).length);
          all.set(peer, structuredClone(now));
          return Promise.resolve();
        },
        leave: () => {
          all.delete(peer);
          return Promise.resolve();
        },
      };
    };
    const join = (name: string): Promise<object> =>
      joins ? Promise.resolve(room(name)) : Promise.reject(new Error('there are no rooms'));
    return { use: () => Promise.resolve({ ...room('hall'), join }) };
  }
}

const enter = async (hall: Hall, name: string, joins = true) => {
  vi.stubGlobal('claude', hall.page(name, joins));
  return (await pageRoom())!;
};
afterEach(() => vi.unstubAllGlobals());

describe('phones that hear of each other through the page', () => {
  it('know what all of them last told, and nothing of who only looks at the page', async () => {
    const hall = new Hall();
    const [a, b] = [await enter(hall, 'a'), await enter(hall, 'b')];
    expect(a.peers).toEqual([]);
    a.tell({ n: 1 });
    a.tell({ n: 2 });
    expect(b.peers).toEqual([{ id: 'a', told: { n: 2 } }]);
    a.leave();
    expect(b.peers).toEqual([]);
    expect(b.up).toBe(true);
  });

  it('meet in the hall where there are no rooms in it', async () => {
    const hall = new Hall();
    const [a, b] = [await enter(hall, 'a', false), await enter(hall, 'b', false)];
    a.tell({ n: 1 });
    expect(b.peers).toHaveLength(1);
  });

  it('hear what is said to them alone, and that only once', async () => {
    const hall = new Hall();
    const [a, b, c] = [await enter(hall, 'a'), await enter(hall, 'b'), await enter(hall, 'c')];
    const heard: unknown[] = [];
    b.hears = (from, what) => heard.push([from, what]);
    c.hears = () => heard.push('nobody else');
    a.say('b', { turns: 'abc' });
    for (let n = 0; n < 5; n++) {
      a.tell({ n });
      // they look more often than there is something new
      for (const w of [b, c, b]) expect(w.peers).toHaveLength(1);
    }
    expect(heard).toEqual([['a', { turns: 'abc' }]]);
  });

  it('never tell more at once than is let through: a letter waits until there is room', async () => {
    const hall = new Hall();
    const [a, b] = [await enter(hall, 'a'), await enter(hall, 'b')];
    const heard: unknown[] = [];
    b.hears = (_, what) => heard.push(what);
    a.say('b', { turns: 'x'.repeat(2000) });
    a.tell({ long: 'y'.repeat(2500) });
    expect(b.peers).toHaveLength(1);
    expect(heard).toHaveLength(0);
    a.tell({ long: 'y'.repeat(900) });
    expect(b.peers).toHaveLength(1);
    expect(heard).toHaveLength(1);
    expect(hall.longest).toBeLessThan(4096);
  });

  it('are on their own where the page knows of nobody', async () => {
    expect(await pageRoom()).toBe(null);
    expect(shut()).toBe(undefined);
    vi.stubGlobal('claude', { use: () => Promise.resolve(null) });
    expect(await pageRoom()).toBe(null);
    expect(shut()).toMatch(/no way to other phones/);
    vi.stubGlobal('claude', { use: () => Promise.reject(new Error('not here')) });
    expect(await pageRoom()).toBe(null);
  });
});
