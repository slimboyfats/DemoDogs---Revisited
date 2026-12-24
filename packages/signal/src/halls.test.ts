import { describe, expect, it } from 'vitest';
import { HALL_VERSION, Halls } from './halls';

function setup() {
  let now = 1_000;
  const halls = new Halls(() => now);
  /** A phone: its connection, and all it was told. */
  const phone = (me = 'phone-one', key = `key-of-${me}`) => {
    const inbox: Record<string, unknown>[] = [];
    const is = { closed: false };
    const door = halls.connect(
      (text) => inbox.push(JSON.parse(text) as Record<string, unknown>),
      () => {
        is.closed = true;
      },
    );
    const send = (what: unknown): void => door.message(JSON.stringify(what));
    return {
      me,
      is,
      door,
      inbox,
      send,
      enter: (hall = 'ABCDEF', v = HALL_VERSION) => send({ v, hall, me, key }),
      take: () => inbox.splice(0),
    };
  };
  const inside = (me: string, hall?: string) => {
    const p = phone(me);
    p.enter(hall);
    p.take();
    return p;
  };
  return { halls, phone, inside, advance: (ms: number) => (now += ms) };
}

describe('halls', () => {
  it('opens for whoever comes first and is gone once nobody is left in it', () => {
    const { halls, phone } = setup();
    const a = phone('phone-one');
    const b = phone('phone-two');
    a.enter();
    expect(a.take()).toEqual([{ here: [] }]);
    b.enter();
    expect(b.take()).toEqual([{ here: ['phone-one'] }]);
    expect(a.take()).toEqual([{ here: ['phone-two'] }]);
    // whoever opened it goes: it stays, and can be come back to by the same name
    a.door.close();
    expect(b.take()).toEqual([{ here: [] }]);
    const c = phone('phone-six');
    c.enter();
    expect(c.take()).toEqual([{ here: ['phone-two'] }]);
    b.door.close();
    c.door.close();
    expect(halls.stats).toMatchObject({ halls: 0, guests: 0 });
    a.enter();
    expect(halls.stats).toMatchObject({ halls: 0 });
    const again = phone('phone-one');
    again.enter();
    expect(again.take()).toEqual([{ here: [] }]);
  });

  it('hands on what is said to those it is meant for, and to nobody in another hall', () => {
    const { halls, inside } = setup();
    const [a, b, c] = ['phone-one', 'phone-two', 'phone-six'].map((me) => inside(me));
    const far = inside('phone-far', 'ZZZZZZ');
    for (const p of [a!, b!]) p.take();
    a!.send({ to: ['phone-two', 'phone-two', 'phone-one', 'phone-far', 7], what: { n: 1 } });
    expect(b!.take()).toEqual([{ from: 'phone-one', what: { n: 1 } }]);
    for (const p of [a!, c!, far]) expect(p.take()).toEqual([]);
    b!.send({ to: ['phone-one', 'phone-six'], what: 'hello' });
    expect(a!.take()).toEqual(c!.take());
    expect(halls.stats).toMatchObject({ halls: 2, guests: 4, handed: 3 });
  });

  it('answers whoever asks whether the connection is good', () => {
    const { inside } = setup();
    const a = inside('phone-one');
    a.send({ ping: 12 });
    expect(a.take()).toEqual([{ ping: 12 }]);
  });

  it('gives a phone its place back on another connection, and nobody else', () => {
    const { phone, inside } = setup();
    const b = inside('phone-two');
    const a = inside('phone-one');
    b.take();
    const back = phone('phone-one');
    back.enter();
    expect(back.take()).toEqual([{ here: ['phone-two'] }]);
    expect(a.is.closed).toBe(true);
    // the others notice nothing, not even once the old connection is known to be dead
    a.door.close();
    a.send({ to: ['phone-two'], what: 'late' });
    expect(b.take()).toEqual([]);
    back.send({ to: ['phone-two'], what: 'here' });
    expect(b.take()).toEqual([{ from: 'phone-one', what: 'here' }]);
    const thief = phone('phone-one', 'another-key');
    thief.enter();
    expect(thief.take()).toEqual([{ no: 'taken' }]);
    expect([thief.is.closed, back.is.closed]).toEqual([true, false]);
  });

  it('says no to a page that is too old, to nonsense and to a ninth', () => {
    const { halls, phone, inside } = setup();
    const old = phone();
    old.enter('ABCDEF', HALL_VERSION + 1);
    expect(old.take()).toEqual([{ no: 'old' }]);
    const odd = phone();
    odd.enter('abc');
    expect(odd.take()).toEqual([{ no: 'bad' }]);
    odd.door.message('not json');
    odd.door.message('null');
    odd.door.message('7');
    expect(odd.take()).toEqual([]);
    expect(halls.stats).toMatchObject({ halls: 0 });
    for (let i = 0; i < 8; i++) inside(`phone-no-${i}`);
    const ninth = phone('phone-nine');
    ninth.enter();
    expect(ninth.take()).toEqual([{ no: 'full' }]);
    expect(ninth.is.closed).toBe(true);
    // one of the eight comes back all the same
    const back = phone('phone-no-3');
    back.enter();
    expect(back.take()).toHaveLength(1);
  });

  it('does not hand on more than one phone can have to say', () => {
    const { inside, advance } = setup();
    const [a, b] = [inside('phone-one'), inside('phone-two')];
    const says = (what: string): void => a.send({ to: ['phone-two'], what });
    for (let i = 0; i < 500; i++) says('spam');
    expect(b.take().length).toBeLessThanOrEqual(200);
    advance(1000);
    says('x'.repeat(30_000));
    expect(b.take()).toEqual([]);
    says('again');
    expect(b.take()).toHaveLength(1);
  });

  it('gives up a connection nothing is heard of any more', () => {
    const { halls, inside, advance } = setup();
    const [a, b] = [inside('phone-one'), inside('phone-two')];
    a.take();
    advance(60_000);
    b.send({ ping: 1 });
    advance(60_000);
    halls.sweep();
    expect([a.is.closed, b.is.closed]).toEqual([true, false]);
    expect(b.take()).toEqual([{ ping: 1 }, { here: [] }]);
  });
});
