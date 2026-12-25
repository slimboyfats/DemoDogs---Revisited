import type { Does } from '../game/ahead';
import { STEP, type Game, type Heat } from '../game/game';
import type { Make } from '../game/garage';
import type { Tally } from '../game/tally';
import { idle, type Controls } from '../game/vehicle';
import type { WorldName } from '../world/worlds';
import { GONE, lasting, Log, merged, pack, unpack } from './log';

/** Steps of the rules in a turn: once a turn everyone's hands are looked at. */
export const TURN = 4;
/** Turns in a second. */
export const SECOND = Math.round(1 / STEP / TURN);

/** Turns without a word from somebody until their dog drives by itself. */
const AWAY = 3 * SECOND;
/** The most turns told to everyone again and again: whoever is further behind is told by themselves,
 * so many letters at a time and not twice the same within so many turns. */
const TELLS = { turns: 60, letters: 2200, again: 9 } as const;
/** How many of the last turns those who are left without anybody who leads tell each other. */
export const REST = 2 * SECOND;
/** How many turns one keeps in hand against a connection that comes and goes: at first, how many
 * more each time they run out, at the most, and after how many good pictures it is one less again. */
const SPARE = { first: 1, more: 1.5, most: 8, less: 900 } as const;
/** Over how many pictures it is seen how many turns are always left in hand, and how much faster it
 * goes for each that is not needed, and at the most. */
const EASES = { looks: 90, each: 0.03, most: 0.1 } as const;
/** From so many turns behind on it goes twice as fast; from so many on nobody looks at it any more,
 * and so many are made up at a time. */
const BEHIND = { much: 12, lost: 45, makes: 12 } as const;
/** How many times a race is worked out anew when it is not the one the others see. */
const AGAIN = 3;

/** Somebody in a race. */
export interface Seat {
  /** Who they are, whatever page or phone they come from. */
  readonly key: string;
  readonly name: string;
  readonly make: Make;
  /** What they have won and have on (`wornAs`), if anything. */
  readonly wears?: string;
}

/** All there is to know to have the same race as everyone else. */
export interface Start {
  /** Which one it is since they came together. */
  readonly no: number;
  readonly world: WorldName;
  readonly laps: number;
  readonly seed: number;
  readonly rivals: number;
  readonly crew: readonly Seat[];
  /** What it is to be like as one round of a cup, if it is one. */
  readonly heat?: Heat;
  /** How it stands between the crew before it, if they have played before. */
  readonly tally?: Tally;
}

/** Somebody who has been leading: by what number, which of the crew, and from which turn on. */
export type Reign = readonly [epoch: number, seat: number, turn: number];

/** What everybody's hands did from a turn on, and who has been leading, one after another. */
export interface Turns {
  readonly since: readonly Reign[];
  readonly from: number;
  readonly turns: string;
}

/** What whoever leads a race tells all the others again and again. */
export interface Leads extends Turns {
  /** How many turns there have been. */
  readonly long: number;
  /** How many looks at each one's hands are in there. */
  readonly used: readonly number[];
  /** What it had all come to by a turn. */
  readonly print: readonly [turn: number, print: number];
}

/** What each of the others tells whoever leads. */
export interface Follows {
  /** How many turns are known there, and by whom they were told. */
  readonly have: number;
  readonly by: Reign | null;
  /** What the hands there did, look after look, from one on. */
  readonly from: number;
  readonly hands: string;
  /** The last turns that are known there, while nobody leads: for whoever will. */
  readonly rest?: Turns;
}

/** All that a match asks of a game. */
export type Played = Pick<Game, 'lineUp' | 'begin' | 'seat' | 'step' | 'print'>;

const same = (a?: Reign | null, b?: Reign | null): boolean =>
  a && b ? a.every((n, i) => n === b[i]) : !a && !b;

/** One pair of hands, as whoever leads knows them. */
class Hand {
  /** How many looks at them were heard of. */
  heard = 0;
  /** The turn in which anything new was last heard, and how many turns are known there. */
  at = 0;
  has = 0;
  /** What was last told to them alone: from which turn on, and when. */
  told = { from: -1, at: 0 };
  private last = pack(idle());
  private due: number | null = null;

  /** One more look at them. */
  does(n: number): void {
    this.due = this.due === null ? n : merged(this.due, n);
    this.last = lasting(n);
  }

  /** What they do in a turn: all that was heard since the one before, or what they last did. */
  next(): number {
    const n = this.due ?? this.last;
    this.due = null;
    return n;
  }
}

/**
 * One race or mission of a party, here on this phone. One of them leads: that phone says in which
 * turn everyone's hands count, and tells the others. All work out the same race from that, each at
 * its own pace: nobody ever waits for somebody whose connection is bad. If whoever leads is gone
 * any of the others can go on in their place, as all of them know all that anybody did.
 */
export class Match {
  readonly log: Log;
  /** Whether the one here leads. */
  leads = false;
  /** Everyone's hands, for whoever leads; and the hands here, look after look, for one who does
   * not, with how many of the looks whoever leads knew of when they last told. */
  private readonly hands: Hand[];
  private readonly own = new Log(1);
  private used: readonly number[];
  private since: Leads['since'] = [];
  private game: Played | null = null;
  /** Steps of the clock since it began, or since the last look at the hands here. */
  private clock = 0;
  /** The turn it is at here, and which step of it is next. */
  private turn = 0;
  private step = 0;
  private controls: readonly Controls[] = [];
  /** What it had come to here by some turns; what it should have by one. */
  readonly prints = new Map<number, number>();
  private truth: Leads['print'] = [0, 0];
  /** How often it was worked out from its beginning, and how often because it was not what the others
   * saw. */
  plays = 0;
  wrongs = 0;
  /** Steps of the clock for which there has been nothing to go on with. */
  waits = 0;
  private spare: number = SPARE.first;
  private good = 0;
  private least = Infinity;
  private looks = 0;
  private haste = 0;
  private more = 0;

  constructor(
    readonly start: Start,
    /** Which of the crew is the one here. */
    readonly mine: number,
  ) {
    this.log = new Log(start.crew.length);
    this.hands = start.crew.map(() => new Hand());
    this.used = this.hands.map(() => 0);
  }

  /** The world is there: they are off in it, or off once more. */
  play(game: Played): void {
    const { crew, seed, rivals, laps, heat } = this.start;
    this.game = game;
    this.plays++;
    game.lineUp({ crew: crew.map((s) => s.make), mine: this.mine, seed, rivals }, heat);
    game.begin(laps);
    this.turn = this.step = 0;
    this.prints.clear();
  }

  /** How many turns are known that are still to come here. */
  get behind(): number {
    return this.log.length - this.turn - this.step / TURN;
  }

  /** Whether it is so far behind that there is no use in looking at it. */
  get lost(): boolean {
    return this.behind > BEHIND.lost;
  }

  // ---- who leads

  /** The one here leads from now on, from the last turn on that is known. */
  lead(epoch: number): void {
    const { length } = this.log;
    this.leads = true;
    this.since = [...this.since, [epoch, this.mine, length]];
    this.clock = length * TURN;
    this.hands.forEach((h, k) => {
      [h.heard, h.at, h.has] = [this.used[k]!, length, length];
    });
  }

  /** Somebody else does. */
  follow(): void {
    this.leads = false;
    this.clock = 0;
  }

  // ---- what is told and heard

  /** What is to be told to all, again and again. */
  get told(): Leads | Follows {
    const { log, own, since, first: from } = this;
    if (!this.leads) {
      const next = Math.max(this.used[this.mine]!, own.length - SECOND);
      return { have: log.length, by: since.at(-1) ?? null, from: next, hands: own.text(next) };
    }
    const used = this.hands.map((h) => h.heard);
    return { since, long: log.length, from, turns: log.text(from), used, print: this.truth };
  }

  /** The first turn that everyone is told: the first that somebody lacks who is there and not too far
   * behind. */
  private get first(): number {
    const { length } = this.log;
    let from = length;
    for (const [k, h] of this.hands.entries())
      if (k !== this.mine && length - h.at < AWAY) from = Math.min(from, h.has);
    return Math.max(from, length - TELLS.turns);
  }

  /** One of the others told how it is there. Gives back what is to be said to them alone, if they
   * are too far behind for what everyone is told. */
  hears(seat: number, f: Follows): Turns | null {
    const h = this.hands[seat];
    if (!this.leads || !h) return null;
    const { log, since } = this;
    const l = new Log(1);
    if (l.take(0, f.hands))
      for (let i = Math.max(h.heard, f.from); i < f.from + l.length; i++) {
        h.does(l.at(i - f.from, 0));
        h.heard = i + 1;
        h.at = log.length;
      }
    // what somebody told them who led before may be more than ever counted
    const by = since.findIndex((s) => same(s, f.by));
    const parted = Math.min(...since.slice(by < 0 ? 0 : by + 1).map((s) => s[2]));
    h.has = f.by ? Math.min(f.have, parted, log.length) : 0;
    if (h.has >= log.length - TELLS.turns) return null;
    if (h.told.from === h.has && log.length - h.told.at < TELLS.again) return null;
    h.told = { from: h.has, at: log.length };
    const turns = log.text(h.has, log.length, TELLS.letters);
    return { since, from: h.has, turns };
  }

  /** The last that is known here: whoever will lead has to know all that anybody does. */
  get rest(): Turns {
    const from = Math.max(0, this.log.length - REST);
    return { since: this.since, from, turns: this.log.text(from) };
  }

  /** Somebody told the last they know, now that nobody leads. */
  shares({ since, from, turns }: Turns): void {
    const { since: mine } = this;
    if (this.leads || since.length !== mine.length || !same(mine.at(-1), since.at(-1))) return;
    this.log.take(from, turns);
  }

  /** The first turn from which on it was not the same who led here and there. */
  private parted(since: Turns['since']): number {
    const { since: mine } = this;
    let i = 0;
    while (i < mine.length && same(mine[i], since[i])) i++;
    return Math.min(...[...mine.slice(i), ...since.slice(i)].map((r) => r[2]));
  }

  /** Whether one can go on with what they know there who had these for leaders: nothing has happened
   * here that never did there. */
  fits(since: Turns['since']): boolean {
    return this.parted(since) >= this.turn + this.step / TURN;
  }

  /** Whoever leads told what everybody's hands did. */
  learns(l: Turns & Partial<Leads>): void {
    if (this.leads) return;
    const parted = this.parted(l.since);
    if (parted < Infinity) {
      this.log.cut(parted);
      this.since = l.since;
      if (this.game && this.behind < 0) this.play(this.game);
    }
    this.log.take(l.from, l.turns);
    if (l.used) this.used = l.used;
    if (l.print) this.truth = l.print;
    this.check();
  }

  // ---- turn after turn

  /** What the hands here did that has yet to happen: what each look at them came to, one after
   * another, and for how many steps. What hands do where the race is led counts at once. */
  coming(now: Controls): Does[] {
    const { log, own, mine, turn } = this;
    const out: Does[] = [];
    if (this.leads) return out;
    for (let t = turn; t < log.length; t++) {
      const n = log.at(t, mine);
      if (n === GONE) return [];
      out.push([unpack(n), t === turn ? TURN - this.step : TURN]);
    }
    for (let i = this.used[mine]!; i < own.length; i++) out.push([unpack(own.at(i, 0)), TURN]);
    out.push([now, this.clock]);
    return out;
  }

  /** So many steps are due by the clock, and this is what the hands here do. Gives back how many
   * steps were taken. */
  run(due: number, hands: Controls): number {
    this.hands[this.mine]!.does(pack(hands));
    this.clock += due;
    if (this.leads) while (this.log.length * TURN < this.clock) this.stamp();
    else
      for (; this.clock >= TURN; this.clock -= TURN) this.own.add([this.hands[this.mine]!.next()]);
    const { game } = this;
    if (!game) return 0;
    const n = this.leads ? this.keeps(due) : this.paced(due);
    let done = 0;
    while (done < n && this.goes(game)) done++;
    this.runsOut(n - done);
    return done;
  }

  /** One step on, if it is known what everybody does. */
  private goes(game: Played): boolean {
    const { log, turn } = this;
    if (this.step === 0) {
      if (turn >= log.length) return false;
      this.controls = this.hands.map((_, k) => {
        const n = log.at(turn, k);
        game.seat(k, n !== GONE);
        return unpack(n);
      });
    }
    game.step(this.controls);
    if (++this.step < TURN) return true;
    this.step = 0;
    this.turn++;
    if (this.turn % SECOND) return true;
    this.prints.set(this.turn, game.print);
    this.prints.delete(this.turn - 20 * SECOND);
    if (this.leads) this.truth = [this.turn, game.print];
    else this.check();
    return true;
  }

  /** Whoever leads says what everybody does in one more turn. */
  private stamp(): void {
    const { log, mine } = this;
    const { length } = log;
    log.add(this.hands.map((h, k) => (k !== mine && length - h.at > AWAY ? GONE : h.next())));
  }

  /** How many steps whoever leads takes: as the clock goes, or more, if it has been slower. */
  private keeps(due: number): number {
    const back = this.clock - this.turn * TURN - this.step;
    if (back > BEHIND.lost * TURN) return BEHIND.makes * TURN;
    return Math.min(back, due * 2);
  }

  /** How many steps one takes who is told what happened: as the clock goes, a little more when there
   * are more turns in hand than are needed, and many more when it is far behind. */
  private paced(due: number): number {
    const { behind } = this;
    this.least = Math.min(this.least, behind);
    if (++this.looks >= EASES.looks) {
      this.haste = Math.min(EASES.most, Math.max(0, this.least - this.spare) * EASES.each);
      this.least = Infinity;
      this.looks = 0;
    }
    if (behind > BEHIND.lost) return BEHIND.makes * TURN;
    if (behind > BEHIND.much) return Math.min(due * 2, behind * TURN);
    this.more += due * this.haste;
    const more = Math.floor(this.more);
    this.more -= more;
    return due + more;
  }

  /** There was nothing to go on with for so many steps: one keeps more in hand from now on. */
  private runsOut(steps: number): void {
    if (steps > 0) {
      if (!this.waits) this.spare = Math.min(SPARE.most, this.spare + SPARE.more);
      this.waits += steps;
      this.good = this.haste = 0;
      return;
    }
    this.waits = 0;
    if (++this.good < SPARE.less) return;
    this.good = 0;
    this.spare = Math.max(SPARE.first, this.spare - 1);
  }

  /** Whether it is the same race here as where it is led. If it is not it is worked out anew, from
   * its beginning. */
  private check(): void {
    const [turn, print] = this.truth;
    const mine = this.prints.get(turn);
    if (mine === undefined || mine === print) return;
    this.prints.delete(turn);
    this.wrongs++;
    if (this.game && this.wrongs <= AGAIN) this.play(this.game);
  }
}
