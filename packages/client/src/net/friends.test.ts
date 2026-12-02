import { describe, expect, it } from 'vitest';
import { friendCodeOfKey } from '@demodogs/shared';
import {
  answer,
  answered,
  ask,
  asked,
  emptyBook,
  named,
  newKey,
  parseBook,
  unfriend,
} from './friends';
import { friendCodeFrom, showCode } from '@demodogs/shared';

const KEY = 'k'.repeat(32);
const A = 'ABCDEFGH';
const B = 'JKMNPQRS';
const SUB = { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } };

describe('friend book', () => {
  it('makes a key that is a valid player key, and a code from it', () => {
    let n = 0;
    const key = newKey((b) => b.forEach((_, i) => (b[i] = (n++ * 37) & 255)));
    expect(key).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(friendCodeOfKey(key)).toMatch(/^[A-Z2-9]{8}$/);
  });

  it('reads back what it wrote, and starts afresh from junk', () => {
    const b = ask(emptyBook(KEY), A, 1);
    expect(parseBook(JSON.stringify(b), () => 'x')).toEqual(b);
    const fresh = parseBook('{"key":"short"}', () => KEY);
    expect(fresh).toEqual(emptyBook(KEY));
    expect(parseBook(null, () => KEY).key).toBe(KEY);
    // a broken friend is dropped, not the book
    const odd = parseBook(
      JSON.stringify({ ...b, friends: [{ code: 'bad' }, { code: B, name: 'REX', push: 7 }] }),
      () => KEY,
    );
    expect(odd.friends).toEqual([{ code: B, name: 'REX', push: null }]);
  });

  it('asking puts them on the list and remembers to ask again', () => {
    const b = ask(emptyBook(KEY), A, 5);
    expect(b.friends.map((f) => f.code)).toEqual([A]);
    expect(b.sent).toEqual([{ code: A, at: 5 }]);
    // never yourself
    expect(ask(b, friendCodeOfKey(KEY), 6)).toBe(b);
  });

  it('a request waits for an answer; yes makes a friend, no is remembered', () => {
    const r = asked(emptyBook(KEY), A, 'REX', 1);
    expect(r.answer).toBeNull();
    expect(r.book.got).toEqual([{ code: A, name: 'REX', at: 1 }]);
    const yes = answer(r.book, A, true);
    expect(yes.friends).toEqual([{ code: A, name: 'REX', push: null }]);
    expect(yes.got).toEqual([]);
    const no = answer(r.book, A, false);
    expect(no.friends).toEqual([]);
    expect(asked(no, A, 'REX', 2).answer).toBe(false);
  });

  it('a request from someone already on the list is a yes at once', () => {
    const b = ask(emptyBook(KEY), A, 1);
    const r = asked(b, A, 'REX', 2);
    expect(r.answer).toBe(true);
    expect(r.book.friends[0]!.name).toBe('REX');
  });

  it('asking someone who asked first is a yes', () => {
    const b = asked(emptyBook(KEY), A, 'REX', 1).book;
    const c = ask(b, A, 2);
    expect(c.got).toEqual([]);
    expect(c.sent).toEqual([]);
    expect(c.friends[0]!.name).toBe('REX');
  });

  it('an answer settles a request sent; no takes them off the list', () => {
    const b = ask(ask(emptyBook(KEY), A, 1), B, 1);
    const yes = answered(b, A, 'REX', true);
    expect(yes.sent.map((s) => s.code)).toEqual([B]);
    expect(yes.friends.find((f) => f.code === A)!.name).toBe('REX');
    const no = answered(yes, B, 'FIDO', false);
    expect(no.friends.map((f) => f.code)).toEqual([A]);
  });

  it('seen online: their name and push are kept, and asking stops', () => {
    const b = ask(emptyBook(KEY), A, 1);
    const c = named(b, A, 'REX', SUB);
    expect(c.friends[0]).toEqual({ code: A, name: 'REX', push: SUB });
    expect(c.sent).toEqual([]);
    expect(named(c, A, 'REX', undefined)).toBe(c);
    expect(unfriend(c, A).friends).toEqual([]);
  });

  it('reads friend codes however they come', () => {
    expect(friendCodeFrom('abcd-efgh')).toBe('ABCDEFGH');
    expect(friendCodeFrom('https://x.io/game/?friend=ABCD-EFGH')).toBe('ABCDEFGH');
    expect(friendCodeFrom('https://x.io/?friend=ABCDEFGH&x=1')).toBe('ABCDEFGH');
    expect(showCode('ABCDEFGH')).toBe('ABCD-EFGH');
  });
});
