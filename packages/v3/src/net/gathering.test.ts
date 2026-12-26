import { describe, expect, it } from 'vitest';
import { heatOf, type Cup, type Result } from '../game/cup';
import { idle } from '../game/vehicle';
import { Days, HOURS } from '../world/moods';
import type { WorldName } from '../world/worlds';
import { GONE } from './log';
import { TURN } from './match';
import { Air, BAD, dicing, GOOD, pass, Phone, type Link } from './testing';

/** Some who came together to race, one after another, each with hands that do this and that. */
class Party {
  readonly air: Air;
  readonly phones: Phone[] = [];
  private readonly moves: (() => void)[] = [];
  /** What the race had come to at last on each phone, by each second of it. */
  private readonly came = new Map<Phone, Map<number, number>>();

  constructor(
    n: number,
    link: Link = GOOD,
    private readonly world?: WorldName,
  ) {
    this.air = new Air(link);
    for (const name of ['a0', 'b1', 'c2', 'd3', 'e4'].slice(0, n)) this.comes(name);
    this.pass(3);
  }

  comes(name: string, id = name): Phone {
    const phone = new Phone(name, this.air, this.world, id);
    const roll = dicing(name.charCodeAt(0));
    let next = 0;
    this.moves.push(() => {
      if (this.air.now < next) return;
      next = this.air.now + roll() * 600;
      phone.hands = { ...idle(), want: roll() * 6 - 3, gas: 1, fire: roll() < 0.5 };
    });
    this.phones.push(phone);
    this.came.set(phone, new Map());
    return phone;
  }

  /** One goes, and what they saw at last nobody else ever will. */
  goes(phone: Phone): void {
    phone.room.leave();
    this.phones.splice(this.phones.indexOf(phone), 1);
    this.came.delete(phone);
  }

  /** So many seconds. */
  pass(seconds: number): void {
    pass(this.air, this.phones, seconds, () => {
      for (const m of this.moves) m();
      for (const p of this.phones)
        for (const [turn, print] of p.prints) this.came.get(p)!.set(turn, print);
    });
  }

  begin(seconds = 0): void {
    this.boss.room.begin();
    this.pass(seconds);
  }

  get boss(): Phone {
    return this.phones.find((p) => p.room.mine)!;
  }

  /** Whom each of them takes for the one who has the say, and who each of them sees there. */
  get say(): string {
    return this.phones.map((p) => p.room.members.find((m) => m.leads)?.name).join(' ');
  }

  get seen(): string[] {
    return this.phones.map((p) => p.room.members.map((m) => m.name).join(' '));
  }

  /** The seconds at which not all had come to the same. */
  get odd(): number[] {
    const by = new Map<number, Set<number>>();
    for (const came of this.came.values())
      for (const [turn, print] of came) by.set(turn, (by.get(turn) ?? new Set()).add(print));
    return [...by].filter(([, prints]) => prints.size > 1).map(([turn]) => (turn * TURN) / 120);
  }

  /** How many seconds of the race are behind each of them. */
  get at(): number[] {
    return this.phones.map(({ room: { match: m } }) =>
      m ? ((m.log.length - m.behind) * TURN) / 120 : -1,
    );
  }

  /** How often each of them had to work it out from its beginning. */
  get plays(): number[] {
    return this.phones.map((p) => p.match?.plays ?? 0);
  }
}

describe('those who come together', () => {
  it('sees who is on the way, but waits for nobody who has no game yet', () => {
    const p = new Party(2);
    const seen = (): string => p.phones.map((o) => o.room.coming.join()).join(' ');
    const way = p.air.wire('e9');
    way.tell({ comes: 'Milo' });
    p.pass(0.5);
    expect(seen()).toBe('Milo Milo');
    p.begin(1);
    expect(p.phones.map((o) => o.match?.start.crew.length)).toEqual([2, 2]);
    p.comes('e9');
    p.pass(1);
    expect(seen()).toBe('  ');
    expect(p.seen[0]).toBe('a0 b1 e9');
  });

  it('see each other, and whoever came first has the say', () => {
    const p = new Party(3);
    expect(p.seen).toEqual(['a0 b1 c2', 'a0 b1 c2', 'a0 b1 c2']);
    expect(p.say).toBe('a0 a0 a0');
    // the plan is that of whoever has the say
    p.phones[0]!.room.plans({ world: 'town', laps: 5 });
    p.phones[1]!.room.plans({ world: 'canyon', laps: 1 });
    p.pass(1);
    expect(p.phones.map((q) => q.room.plan.world)).toEqual(['town', 'town', 'town']);
  });

  it('have their first round in an arena by day, and the next ones there at other hours', () => {
    const p = new Party(3);
    const plays = (world: 'arena' | 'moon'): string => {
      p.boss.room.plans({ world, laps: 1 });
      p.begin(1);
      const hours = p.phones.map(({ room }) =>
        new Days({ arena: 1, moon: 3 }).next(world, HOURS[world], room.start!.seed),
      );
      p.boss.room.end();
      p.pass(1);
      expect(new Set(hours).size).toBe(1);
      return hours[0]!.name;
    };
    expect([plays('arena'), plays('moon'), plays('arena')]).toEqual(['sunny', 'sunny', 'golden']);
    // whoever has the say after that knows how often they have been there
    p.goes(p.boss);
    p.pass(3);
    expect([plays('arena'), plays('arena')]).toEqual(['sunny', 'rainbow']);
  });

  it('do not play with a page of another build, but say that there is one', () => {
    const air = new Air(GOOD);
    const page = (name: string, build: string) => new Phone(name, air, undefined, name, build);
    const [old, ...anew] = [page('a0', 'monday'), page('b1', 'friday'), page('c2', 'friday')];
    const all = [old!, ...anew];
    pass(air, all, 3);
    expect(all.map((p) => p.room.members.map((m) => m.name).join(' '))).toEqual([
      'a0',
      'b1 c2',
      'b1 c2',
    ]);
    expect(all.map((p) => p.room.strange)).toEqual([true, true, true]);
    // it is loaded anew, and comes back as one of them
    old!.room.leave();
    pass(air, anew, 1);
    const back = page('a0', 'friday');
    pass(air, [back, ...anew], 8);
    expect(anew.map((p) => p.room.members.map((m) => m.name).join(' '))).toEqual([
      'a0 b1 c2',
      'a0 b1 c2',
    ]);
    expect([back, ...anew].some((p) => p.room.strange)).toBe(false);
  });

  it('go on when somebody leaves, or is out of reach', () => {
    const p = new Party(3);
    p.goes(p.phones[0]!);
    p.pass(2);
    expect(p.say).toBe('b1 b1');
    p.air.deaf.add('b1');
    p.pass(12);
    expect(p.seen).toEqual(['b1', 'c2']);
    expect(p.say).toBe('b1 c2');
    // and are together again once they hear each other
    p.air.deaf.clear();
    p.pass(4);
    expect(p.seen).toEqual(['b1 c2', 'b1 c2']);
    expect(p.say).toBe('b1 b1');
  });

  it('never drive the same', () => {
    const p = new Party(3);
    p.phones[2]!.room.be({ make: 'wasp' });
    p.phones[1]!.room.be({ make: 'wasp' });
    p.pass(2);
    const makes = p.phones.map((q) => q.room.members.map((m) => m.make));
    expect(new Set(makes[0]).size).toBe(3);
    expect(makes[1]).toEqual(makes[0]);
    expect(makes[2]).toEqual(makes[0]);
    expect(makes[0]![1]).toBe('wasp');
  });
});

describe('what those who play together have on', () => {
  const seen = (p: Party): (string | undefined)[][] =>
    p.phones.map((q) => q.room.members.map((m) => m.wears));

  it('is known to all of them, and none of it may be nonsense', () => {
    const p = new Party(3);
    expect(seen(p)).toEqual([
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
    ]);
    p.phones[1]!.room.be({ wears: '4431' });
    p.pass(1);
    for (const all of seen(p)) expect(all).toEqual(['', '4431', '']);
    // of whoever says what cannot be the others know what they said before that
    p.phones[2]!.room.be({ wears: 'x'.repeat(4000) });
    p.pass(6);
    expect(seen(p)[0]).toEqual(['', '4431', '']);
  });
});

describe('how it stands between friends', () => {
  it('is told by whoever has the say, and stays when that is somebody else', () => {
    const p = new Party(3);
    const now = { has: { 'key-b1': 2 }, crown: 'key-c2', cone: '' };
    p.boss.room.plans({ ...p.boss.room.plan, tally: now });
    p.pass(1);
    p.goes(p.phones[0]!);
    p.pass(3);
    expect(p.say).toBe('b1 b1');
    p.begin(1);
    for (const { room } of p.phones) expect(room.start!.tally).toEqual(now);
    // what cannot be is not believed: the others go by what was said before that
    p.boss.room.plans({ ...p.boss.room.plan, tally: { ...now, has: { 'key-b1': 77 } } });
    p.pass(1);
    expect(p.phones[1]!.room.plan.tally).toEqual(now);
  });
});

describe('a cup of several phones', () => {
  const round: Result = {
    who: '43210567',
    had: [2801, 2411, 1980, 1702, 1555, 1207, 1100, 1023],
    on: '00001111',
    sides: [14250, 13805],
  };

  it('is known to all, and in each round of it they are on the sides they were on', () => {
    const p = new Party(5);
    const cup: Cup = { from: 'arena', done: [round] };
    p.boss.room.plans({ world: 'moon', laps: 1, cup });
    p.begin(1);
    for (const { room } of p.phones) {
      expect(room.plan.cup).toEqual(cup);
      expect(room.start).toMatchObject({ world: 'moon', heat: heatOf(cup) });
      // the first four are on one side, and whoever came first was on the other one before
      expect(room.start!.crew.map((s) => s.name)).toHaveLength(5);
      expect(room.start!.crew.at(-1)!.name).toBe('a0');
    }
    // somebody else has the say now, and all there is to know
    p.goes(p.phones[0]!);
    p.pass(3);
    expect(p.boss.name).toBe('b1');
    for (const { room } of p.phones) expect(room.plan.cup).toEqual(cup);
  });

  it('is only believed if it can be one', () => {
    const p = new Party(2);
    const spoilt = { from: 'arena', done: [{ ...round, who: '00000000' }] } as Cup;
    p.boss.room.plans({ world: 'moon', laps: 1, cup: spoilt });
    p.pass(1);
    expect(p.phones[1]!.room.plan.cup).toBeUndefined();
  });

  it('fits into what a page may tell of itself, with a race going on and all of them there', () => {
    const p = new Party(5, BAD);
    for (const name of ['f5', 'g6', 'h7']) p.comes(name);
    for (const { room } of p.phones) room.be({ name: 'MMMMMMMMMMMM' });
    p.pass(3);
    p.boss.room.plans({
      world: 'lake',
      laps: 1,
      cup: { from: 'arena', done: Array(4).fill(round) },
    });
    p.begin(12);
    expect(p.seen[0]!.split(' ')).toHaveLength(8);
    // that is 3,900 letters, and a page that comes late has to be told of thousands of turns as well
    expect(p.air.longest).toBeLessThan(2000);
  });
});

describe('a race of several phones', () => {
  it('is the same on all of them', () => {
    const p = new Party(3, GOOD, 'canyon');
    p.begin(7);
    expect(p.odd).toEqual([]);
    expect(Math.min(...p.at)).toBeGreaterThan(6.6);
    expect(p.phones.map((q) => q.match!.wrongs)).toEqual([0, 0, 0]);
  });

  it('is the same over a bad connection', () => {
    const p = new Party(4, BAD);
    p.begin(60);
    expect(p.odd).toEqual([]);
    expect(Math.min(...p.at)).toBeGreaterThan(59);
    expect(p.plays).toEqual([1, 1, 1, 1]);
  });

  it('goes on when whoever has the say leaves', () => {
    for (const link of [GOOD, BAD]) {
      const p = new Party(4, link);
      p.begin(10);
      p.goes(p.phones[0]!);
      p.pass(10);
      expect(p.say).toBe('b1 b1 b1');
      expect(p.odd).toEqual([]);
      // it stood still for a moment, and nobody had to begin anew
      expect(Math.min(...p.at)).toBeGreaterThan(18.8);
      expect(p.plays).toEqual([1, 1, 1]);
    }
  });

  it('goes on when nobody looks at the page of whoever has the say, and with them again', () => {
    const p = new Party(3);
    p.begin(10);
    const [a] = p.phones;
    a!.room.rests();
    a!.awake = false;
    p.pass(2);
    expect(p.say).toBe('a0 b1 b1');
    expect(p.phones[1]!.room.members.map((m) => m.away)).toEqual([true, false, false]);
    p.pass(8);
    expect(p.at[1]).toBeGreaterThan(19.3);
    // a dog drives for whoever is not there
    const at = p.phones[1]!.match!.log.length - 10;
    const seat = (q: Phone): number => p.phones[1]!.match!.log.at(at, q.match!.mine);
    expect(p.phones.map((q) => seat(q) === GONE)).toEqual([true, false, false]);
    a!.awake = true;
    p.pass(5);
    expect(p.say).toBe('b1 b1 b1');
    expect(p.at[0]).toBeGreaterThan(24);
    expect(p.plays).toEqual([1, 1, 1]);
    expect(p.odd).toEqual([]);
  });

  it('waits for nobody, and whoever was cut off is soon with the others again', () => {
    const p = new Party(3);
    p.begin(10);
    p.air.deaf.add('c2');
    p.pass(6);
    expect(p.at[1]).toBeGreaterThan(15.8);
    expect(p.at[2]).toBeLessThan(10);
    p.air.deaf.clear();
    p.pass(1.5);
    expect(p.at[2]).toBeGreaterThan(17);
    expect(p.plays).toEqual([1, 1, 1]);
    expect(p.odd).toEqual([]);
  });

  it('goes on when whoever has the say was cut off, and with them again', () => {
    const p = new Party(3);
    p.begin(10);
    p.air.deaf.add('a0');
    p.pass(6);
    expect(p.say).toBe('a0 b1 b1');
    p.air.deaf.clear();
    p.pass(6);
    expect(p.say).toBe('b1 b1 b1');
    // what one did alone never was
    expect(p.plays).toEqual([2, 1, 1]);
    expect(p.at[0]).toBeGreaterThan(18.5);
    expect(p.odd).toEqual([]);
  });

  it('is worth coming back to with a page loaded anew', () => {
    const p = new Party(3);
    p.begin(20);
    p.goes(p.phones[2]!);
    p.comes('c2', 'again');
    p.pass(5);
    expect(p.seen[0]).toBe('a0 b1 c2');
    expect(p.at[2]).toBeGreaterThan(24.5);
    expect(p.odd).toEqual([]);
  });

  it('is over for one who comes when all who were in it are gone', () => {
    const p = new Party(2);
    p.begin(5);
    p.comes('e4');
    p.pass(3);
    const e = p.phones[2]!;
    expect(e.room.start).not.toBeNull();
    expect(e.room.match).toBeNull();
    p.goes(p.phones[1]!);
    p.goes(p.phones[0]!);
    p.pass(3);
    expect(e.room.mine).toBe(true);
    expect(e.room.start).toBeNull();
  });

  it('comes through anything', () => {
    for (const seed of [1, 2, 3, 4]) {
      const roll = dicing(seed * 7919);
      const p = new Party(2 + seed, seed % 2 ? GOOD : BAD);
      p.begin(5);
      const all = [...p.phones];
      for (let i = 0; i < 25; i++) {
        const one = all[Math.floor(roll() * all.length)]!;
        const dice = roll();
        if (dice < 0.3) p.air.deaf.add(one.name);
        else if (dice < 0.6) p.air.deaf.clear();
        else if (dice < 0.8 && one.awake) {
          one.room.rests();
          one.awake = false;
        } else for (const q of all) q.awake = true;
        p.pass(roll() * 8);
      }
      p.air.deaf.clear();
      for (const q of all) q.awake = true;
      p.pass(20);
      expect(new Set(p.say.split(' ')).size).toBe(1);
      expect(Math.max(...p.at) - Math.min(...p.at)).toBeLessThan(1);
      expect(p.odd).toEqual([]);
    }
  });
});
