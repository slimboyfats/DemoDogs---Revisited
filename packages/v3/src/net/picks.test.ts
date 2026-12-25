import { describe, expect, it } from 'vitest';
import type { Cup } from '../game/cup';
import { tally } from '../game/tally';
import { Picks, type Want } from './picks';
import { Air, BAD, GOOD, pass, Phone, type Link } from './testing';

/** Friends who are at the end of a round they played together. */
class Friends {
  readonly air: Air;
  readonly all: { readonly phone: Phone; readonly picks: Picks }[] = [];
  /** How many races began since then, by those who began them. */
  readonly began: string[] = [];

  constructor(n: number, link: Link = GOOD, cup?: Cup) {
    this.air = new Air(link);
    for (const name of ['a0', 'b1', 'c2', 'd3'].slice(0, n)) this.comes(name);
    this.pass(3);
    const { room } = this.all[0]!.phone;
    room.plans({ world: 'arena', laps: 1, ...(cup && { cup }) });
    room.begin();
    this.pass(2);
    if (cup) room.end();
    this.pass(1);
    for (const { picks } of this.all) picks.opens();
  }

  /** `id`: which page of theirs it is. */
  comes(name: string, id = name): void {
    const phone = new Phone(name, this.air, undefined, id);
    const { room } = phone;
    const begin = room.begin.bind(room);
    room.begin = () => {
      if (this.all.some((f) => f.picks.on)) this.began.push(name);
      begin();
    };
    this.all.push({ phone, picks: new Picks(room) });
  }

  pass(seconds: number): void {
    const phones = this.all.map((f) => f.phone);
    pass(this.air, phones, seconds, () => {
      for (const { phone, picks } of this.all) if (phone.awake) picks.step(this.air.now);
    });
  }

  picks(i: number, what: Want): void {
    this.all[i]!.picks.wants(what);
  }

  /** What each of them sees of the others' picks. */
  get seen(): string[] {
    return this.all.map(({ picks }) => picks.votes?.of.map((v) => v.wants ?? '-').join(' ') ?? '');
  }

  /** Where each of them is now. */
  get worlds(): (string | undefined)[] {
    return this.all.map((f) => f.phone.room.match?.start.world);
  }
}

describe('what comes after a round', () => {
  it('is what all of them have picked, a moment after the last one has', () => {
    const f = new Friends(3);
    f.picks(2, 'again');
    f.picks(0, 'again');
    f.pass(1);
    expect(f.seen).toEqual(['again - again', 'again - again', 'again - again']);
    expect(f.all[1]!.picks.votes!.left).toBeLessThan(0.95);
    expect(f.began).toEqual([]);
    f.picks(1, 'again');
    f.pass(0.4);
    expect(f.began).toEqual([]);
    f.pass(1);
    expect(f.began).toEqual(['a0']);
    expect(f.worlds).toEqual(['arena', 'arena', 'arena']);
    // whatever is picked now is too late, and is not taken for what they want after the next one
    f.picks(1, 'next');
    f.pass(12);
    expect(f.began).toEqual(['a0']);
    for (const { phone } of f.all)
      expect(phone.room.members.map((m) => m.wants)).toEqual([null, null, null]);
  });

  it('is what most of them have picked, and if that is even the next arena', () => {
    const most = new Friends(3);
    (['again', 'next', 'again'] as const).forEach((w, i) => most.picks(i, w));
    most.pass(2);
    expect(most.worlds).toEqual(['arena', 'arena', 'arena']);
    const even = new Friends(2);
    (['again', 'next'] as const).forEach((w, i) => even.picks(i, w));
    even.pass(2);
    expect(even.worlds).toEqual(['moon', 'moon']);
    // one may think better of it
    const other = new Friends(2);
    other.picks(0, 'next');
    other.pass(1);
    (['again', 'again'] as const).forEach((w, i) => other.picks(i, w));
    other.pass(2);
    expect(other.worlds).toEqual(['arena', 'arena']);
  });

  it('does not wait for ever for one who does not pick, nor at all for one who is away', () => {
    const f = new Friends(3);
    f.pass(30);
    expect(f.began).toEqual([]);
    f.picks(1, 'next');
    f.pass(9);
    expect(f.began).toEqual([]);
    f.pass(1.6);
    expect(f.worlds).toEqual(['moon', 'moon', 'moon']);
    const g = new Friends(3);
    g.all[1]!.phone.awake = false;
    g.all[1]!.phone.room.rests();
    g.picks(0, 'again');
    g.picks(2, 'again');
    g.pass(1.5);
    expect(g.began).toEqual(['a0']);
  });

  it('comes as well when whoever has the say leaves in the middle of it', () => {
    const f = new Friends(3);
    f.picks(1, 'again');
    f.pass(0.5);
    f.all[0]!.phone.room.leave();
    f.all.shift();
    f.pass(3);
    expect(f.began).toEqual([]);
    f.picks(1, 'again');
    f.pass(2);
    expect(f.began).toEqual(['b1']);
    expect(f.worlds).toEqual(['arena', 'arena']);
  });

  it('is not held up by somebody who came in the meantime, and they are in the next one', () => {
    const f = new Friends(2);
    f.comes('c2');
    f.pass(1);
    expect(f.seen).toEqual(['- -', '- -', '']);
    f.picks(0, 'again');
    f.picks(1, 'again');
    f.pass(2);
    expect(f.worlds).toEqual(['arena', 'arena', 'arena']);
  });

  it('does not wait for one who has loaded the page anew, and is not asked any more', () => {
    const f = new Friends(3, GOOD, { from: 'arena', done: [] });
    f.all.pop()!.phone.room.leave();
    f.comes('c2', 'c2-anew');
    f.pass(3);
    expect(f.all[0]!.phone.room.members.map((m) => m.played)).toEqual([true, true, false]);
    f.picks(0, 'again');
    f.picks(1, 'again');
    f.pass(1.5);
    expect(f.began).toHaveLength(1);
    expect(f.worlds).toEqual(['arena', 'arena', 'arena']);
  });

  it('comes once, also where many words are lost', () => {
    for (const n of [2, 4]) {
      const f = new Friends(n, BAD);
      for (let i = 0; i < n; i++) f.picks(i, i ? 'again' : 'next');
      f.pass(6);
      expect(f.began).toHaveLength(1);
      expect(new Set(f.worlds)).toEqual(new Set([n > 2 ? 'arena' : 'moon']));
    }
  });

  it('is the next round where they are in a cup, whatever they pick', () => {
    const cup: Cup = { from: 'arena', done: [] };
    const f = new Friends(2, GOOD, cup);
    expect(f.worlds).toEqual([undefined, undefined]);
    f.picks(0, 'again');
    f.pass(1);
    f.picks(1, 'next');
    f.pass(2);
    expect(f.worlds).toEqual(['arena', 'arena']);
    expect(f.began).toHaveLength(1);
  });

  it('takes how it stands between them along', () => {
    const f = new Friends(2);
    const now = { ...tally(), has: { 'key-a0': 2 } };
    const { room } = f.all[0]!.phone;
    room.plans({ ...room.plan, tally: now });
    f.picks(0, 'next');
    f.picks(1, 'next');
    f.pass(2);
    for (const { phone } of f.all)
      expect(phone.room.match!.start).toMatchObject({ world: 'moon', tally: now });
  });
});
