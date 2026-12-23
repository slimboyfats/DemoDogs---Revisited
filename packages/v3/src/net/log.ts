import { idle, type Controls } from '../game/vehicle';

/** Which way a thumb points is told in so many steps all round, and how far a wheel is turned that
 * no thumb points anywhere with in so many to either side. */
const WAYS = 256;
const STEP = (Math.PI * 2) / WAYS;
const WHEEL = 100;

const HAS = 1 << 8;
const [GAS, BRAKE, BOOST, FIRE, BIG, MINE, TOW] = [11, 12, 13, 14, 15, 16, 17].map(
  (n) => 1 << n,
) as [number, number, number, number, number, number, number];
/** What counts even if it was only for a moment. */
const PRESSED = BRAKE | BOOST | FIRE | BIG | MINE | TOW;

/** Nobody has the wheel. No hands could do what this would say. */
export const GONE = (1 << 18) - 1;

/** What a pair of hands does, in one number of 18 bits, of which two are never set. */
export function pack(c: Controls): number {
  const way =
    c.want === null
      ? Math.round((Math.max(-1, Math.min(1, c.steer)) + 1) * WHEEL)
      : HAS | (Math.round(c.want / STEP) & (WAYS - 1));
  const on = (is: boolean, bit: number): number => (is ? bit : 0);
  return (
    way |
    on(c.gas > 0.5, GAS) |
    on(c.brake, BRAKE) |
    on(c.boost, BOOST) |
    on(c.fire, FIRE) |
    on(c.big, BIG) |
    // where one can jump there are no mines: it is the same button
    on(c.mine || c.jump, MINE) |
    on(c.tow, TOW)
  );
}

export function unpack(n: number): Controls {
  if (n === GONE) return idle();
  const way = n & (WAYS - 1);
  const points = Boolean(n & HAS);
  return {
    want: points ? (way < WAYS / 2 ? way : way - WAYS) * STEP : null,
    steer: points ? 0 : way / WHEEL - 1,
    gas: n & GAS ? 1 : 0,
    brake: Boolean(n & BRAKE),
    boost: Boolean(n & BOOST),
    fire: Boolean(n & FIRE),
    big: Boolean(n & BIG),
    mine: Boolean(n & MINE),
    jump: Boolean(n & MINE),
    tow: Boolean(n & TOW),
  };
}

/** What hands do now, with whatever they pressed since they were last looked at. */
export const merged = (before: number, now: number): number => now | (before & PRESSED);

/** What they go on doing when nothing more is heard of them. */
export const lasting = (n: number): number => n & ~TOW;

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUES = new Map([...DIGITS].map((c, i) => [c, i]));
/** The same as the turn before. */
const SAME = '.';

/**
 * What the hands of all who drive did, turn after turn, from the start of a race: from this alone
 * any phone can work out all the rest of it.
 */
export class Log {
  private readonly all: number[] = [];

  /** How many pairs of hands there are. */
  constructor(readonly seats: number) {}

  /** How many turns it knows of. */
  get length(): number {
    return this.all.length / this.seats;
  }

  /** One more turn: what each of them did. */
  add(turn: readonly number[]): void {
    this.all.push(...turn);
  }

  at(turn: number, seat: number): number {
    return this.all[turn * this.seats + seat]!;
  }

  /** Forget all from a turn on. */
  cut(turn: number): void {
    this.all.length = Math.min(this.all.length, turn * this.seats);
  }

  /** The turns from one to before another, as letters: three for a pair of hands, one if they do
   * what they did in the turn before; and no more than so many letters. */
  text(from: number, to = this.length, most = Infinity): string {
    let out = '';
    for (let t = from; t < to; t++) {
      let turn = '';
      for (let s = 0; s < this.seats; s++) {
        const n = this.at(t, s);
        if (t > from && n === this.at(t - 1, s)) turn += SAME;
        else turn += DIGITS[n >> 12]! + DIGITS[(n >> 6) & 63]! + DIGITS[n & 63]!;
      }
      if (out.length + turn.length > most) break;
      out += turn;
    }
    return out;
  }

  /** Take in what `text` made of the turns from one on: those that are not known yet. Gives false
   * when there are some missing in between, or it is no such text. */
  take(from: number, text: string): boolean {
    if (!Number.isInteger(from) || from < 0 || from > this.length) return false;
    const turn: number[] = [];
    let before: number[] = [];
    let t = from;
    for (let i = 0; i < text.length;) {
      let n: number | undefined;
      if (text[i] === SAME) {
        n = before[turn.length];
        i++;
      } else {
        const [a, b, c] = [0, 1, 2].map((k) => VALUES.get(text[i + k] ?? ''));
        if (a !== undefined && b !== undefined && c !== undefined) n = (a << 12) | (b << 6) | c;
        i += 3;
      }
      if (n === undefined) return false;
      turn.push(n);
      if (turn.length < this.seats) continue;
      if (t === this.length) this.add(turn);
      t++;
      before = turn.splice(0);
    }
    return turn.length === 0;
  }
}
