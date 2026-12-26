import { cupOf, heatOf, isHeat, seated, type Cup } from '../game/cup';
import { MAKES, type Make } from '../game/garage';
import { isTally, type Tally } from '../game/tally';
import { nth, nthOf } from '../world/moods';
import { WORLD_NAMES, type WorldName } from '../world/worlds';
import { BUILD } from './build';
import {
  Match,
  REST,
  SECOND,
  type Follows,
  type Leads,
  type Reign,
  type Seat,
  type Start,
  type Turns,
} from './match';
import { WANTS, type Want } from './picks';
import type { Wire } from './wire';

/** The most who can be in one race. */
export const MOST = 8;
/** Milliseconds between two words of somebody who only sits there, and between two looks at who
 * does. */
const IDLE = 400;
const LOOKS = 150;
/** Milliseconds without a word until somebody is taken for gone: in a race, where they talk all the
 * time, and out of it. */
const SILENT = { racing: 2500, idle: 7000 } as const;
/** Milliseconds one waits for somebody who has the say before one takes it: at first; later; in a
 * race, until all have told the last they know; how much longer whoever has to let another go first,
 * and one who hears nobody at all: it may well be their own connection. */
const WAITS = { first: 1300, later: 400, told: 1200, each: 900, deaf: 9000 } as const;
/** For so many milliseconds the better of two who have the say goes on; after that it is whoever
 * has been there longer. */
const QUARREL = 1200;

/** What is to be driven next. */
export interface Plan {
  readonly world: WorldName;
  readonly laps: number;
  /** The cup that is the next round of, if it is one, as it stands before that. */
  readonly cup?: Cup;
  /** How it stands between those who play it, if they have played before. */
  readonly tally?: Tally;
}

/** Whoever has been there longest goes first. */
interface Came {
  readonly key: string;
  /** When they came, by the clock of their own phone. */
  readonly since: number;
}

/** Somebody who is there. */
interface There extends Seat, Came {
  /** By what number they have the say, 0 if they do not. */
  readonly leads: number;
  /** Whether nobody looks at their page any more. */
  readonly away?: boolean;
}

/** What everyone tells all the others of themselves. */
interface Word extends There {
  /** One more with each word: even one that says nothing new shows that somebody is there. */
  readonly n: number;
  /** Which build of the game they have, where there is more than one. */
  readonly build?: string;
  /** Whom they go by, if there is anybody. */
  readonly by: string;
  /** Which race was the last they were told of, by its seed, and what they want to come after it. */
  readonly wants?: readonly [race: number, what: Want | null];
  /** What they say, if they have the say: what is next, and the race that is on. */
  readonly plan: Plan;
  readonly start: Start | null;
  readonly led?: Leads;
  /** How that goes for one who has no say; `race`: which it is, by its seed. */
  readonly race?: number;
  readonly followed?: Follows;
}

/** Somebody who is there, for all to see. */
export interface Member extends Seat {
  readonly me: boolean;
  /** Whether they have the say, and whether they are in the race that is on. */
  readonly leads: boolean;
  readonly racing: boolean;
  /** Whether nobody looks at their page now. */
  readonly away: boolean;
  /** Whether they were in the race that was on last, and still know of it: somebody who has loaded
   * the page anew since then does not; and what they want to come after it. */
  readonly played: boolean;
  readonly wants: Want | null;
}

interface Heard {
  readonly id: string;
  word: Word;
  /** When they last said anything, and which of all pages theirs is. */
  at: number;
  readonly page: number;
}

/** Somebody who has the say, how many turns there have been in their race, and whether one can go on
 * with it from what one knows. */
interface Boss extends Came {
  readonly long: number;
  readonly fits: boolean;
}

const before = (a: Came, b: Came): boolean =>
  a.since === b.since ? a.key < b.key : a.since < b.since;

/**
 * Those who came together to drive: who is there and in what, who of them has the say, and the race
 * they are in. Each phone has one of these and all of them come to the same by themselves: whoever
 * has been there longest has the say, for as long as they are there.
 */
export class Gathering {
  /** Everyone, whoever has been there longest first. */
  members: readonly Member[] = [];
  /** What those are called who are on the way here, and have no game yet (comes.ts); '' if they gave no name. */
  coming: readonly string[] = [];
  plan: Plan;
  /** The race that is on, and how it goes for the one here if they are in it. */
  start: Start | null = null;
  match: Match | null = null;
  /** The one that was on last, and what the one here wants to come after that. */
  private last: Start | null = null;
  private want: Want | null = null;
  /** How many rounds they have begun in each arena, as far as the one here knows: their first one there
   * is by day, and the next ones at other hours. */
  private readonly been: Partial<Record<WorldName, number>> = {};
  /** How good the others are that nobody drives. */
  rivals = 1;
  private leads = 0;
  /** Whom the one here goes by. */
  private boss = '';
  private highest = 0;
  private n = 0;
  private races = 0;
  /** What was last heard of everyone, by who they are. */
  private readonly heard = new Map<string, Heard>();
  /** Every page that ever said anything: which one it was, and the number of its last word. */
  private readonly pages = new Map<string, { readonly page: number; n: number }>();
  private now = 0;
  /** Since when nobody has had the say, for how long that is borne, and since when two have. */
  private quiet: number | null = null;
  private waits: number = WAITS.first;
  private quarrel: number | null = null;
  private toldAt = -Infinity;
  private lookedAt = -Infinity;
  private strangeAt = -Infinity;

  constructor(
    private readonly wire: Wire,
    private me: Seat & Came,
    plan: Plan,
    /** Chance: for the race itself, and who stands where. */
    private readonly roll: () => number = Math.random,
    private readonly build = BUILD,
  ) {
    this.plan = plan;
    wire.hears = (from, what) => {
      this.hears(from, what);
    };
    this.gather();
  }

  /** Whether the one here has the say. */
  get mine(): boolean {
    return this.leads > 0;
  }

  /** Whether there is somebody whose page is of another build: theirs would not be the same race, so
   * they are not counted in. */
  get strange(): boolean {
    return this.now - this.strangeAt < SILENT.idle;
  }

  /** Whether it is still being found out who is there. */
  get asking(): boolean {
    return !this.mine && !this.boss;
  }

  // ---- what the one here does

  /** To drive something else, to be called something else or to wear it. */
  be(seat: Partial<Pick<Seat, 'name' | 'make' | 'wears'>>): void {
    this.me = { ...this.me, ...seat };
    this.gather();
    this.toldAt = -Infinity;
  }

  /** Which race was the last to begin, by its seed. */
  get raced(): number | null {
    return this.last?.seed ?? null;
  }

  /** What the one here wants to come after that. */
  wants(what: Want): void {
    this.want = what;
    this.gather();
    this.toldAt = -Infinity;
  }

  /** Whether somebody else has that one. */
  taken(make: Make): boolean {
    return this.members.some((m) => !m.me && m.make === make);
  }

  /** Whoever has the say says what is next. */
  plans(plan: Plan): void {
    if (this.mine) this.plan = plan;
    this.toldAt = -Infinity;
  }

  /** Off they go, all who are there. */
  begin(): void {
    if (!this.mine) return;
    this.gather();
    const { cup, world, laps, tally } = this.plan;
    let crew = this.members.slice(0, MOST).map(({ key, name, make }) => ({ key, name, make }));
    // whoever stands last this time stands somewhere else the next
    for (let i = crew.length - 1; i > 0; i--) {
      const k = Math.floor(this.roll() * (i + 1));
      [crew[i], crew[k]] = [crew[k]!, crew[i]!];
    }
    if (cup) crew = seated(crew, cup);
    const seed = nth(Math.floor(this.roll() * 0x7fffffff), this.been[world] ?? 0);
    const start = { no: ++this.races, world, laps, seed, rivals: this.rivals, crew };
    // a cup has a table of its own
    if (cup) this.enter({ ...start, heat: heatOf(cup) });
    else this.enter(tally ? { ...start, tally } : start);
    this.match?.lead(this.leads);
    this.toldAt = -Infinity;
  }

  /** Back to where they came together. */
  end(): void {
    if (!this.mine) return;
    this.enter(null);
    this.toldAt = -Infinity;
  }

  leave(): void {
    this.rests();
    this.wire.leave();
  }

  /** Nobody looks at this page any more, and before long nothing will go on in it: somebody else has
   * to have the say, and has to know all that is known here. For as long as anything still goes on
   * in it this is said again and again, so that the others know that one is still there. */
  rests(): void {
    if (this.mine && (this.heard.size || this.others)) {
      this.leads = 0;
      this.match?.follow();
    }
    this.quiet = this.now;
    this.wire.tell({ ...this.word, away: true });
  }

  /** How many others there are, whether anything was heard of them or not. */
  private get others(): number {
    return this.wire.peers.length - this.coming.length;
  }

  // ---- again and again

  /** `now`: milliseconds, by any clock. */
  step(now: number): void {
    this.now = now;
    this.listen();
    this.sorts();
    if (now - this.lookedAt >= LOOKS) this.gather();
    if (now - this.toldAt < (this.match ? this.wire.every : IDLE)) return;
    this.toldAt = now;
    this.wire.tell(this.word);
  }

  private get word(): Word {
    const { leads, plan, match } = this;
    const { key, name, make, wears = '', since } = this.me;
    const start = leads ? this.start : null;
    const by = this.quiet === null ? this.boss : '';
    const own = {
      ...(this.build && { build: this.build }),
      ...(this.last && { wants: [this.last.seed, this.want] as const }),
    };
    const w = { n: ++this.n, ...own, key, name, make, wears, since, leads, by, plan, start };
    if (!match) return w;
    if (match.leads) return { ...w, led: match.told as Leads };
    const followed = match.told as Follows;
    const alone = this.quiet !== null;
    return {
      ...w,
      race: match.start.seed,
      followed: alone ? { ...followed, rest: match.rest } : followed,
    };
  }

  /** What everyone said since the last time. */
  private listen(): void {
    const { heard, pages, now, match } = this;
    const nobody = !heard.size;
    const there = new Set<string>();
    const coming: string[] = [];
    for (const { id, told } of this.wire.peers) {
      there.add(id);
      const page = pages.get(id) ?? { page: pages.size, n: -1 };
      if ((told as Word | null)?.n === page.n) continue;
      if (some(told) && (told.build ?? '') !== this.build) {
        this.strangeAt = now;
        continue;
      }
      if (some(told) && letters(told.comes, 24)) {
        coming.push(told.comes);
        continue;
      }
      const word = understood(told);
      if (!word || word.key === this.me.key) continue;
      pages.set(id, page);
      page.n = word.n;
      // of somebody with two pages the one that was opened last counts
      const other = heard.get(word.key);
      if (other && other.page > page.page) continue;
      heard.set(word.key, { id, word, at: now, page: page.page });
      this.highest = Math.max(this.highest, word.leads);
      this.races = Math.max(this.races, word.start?.no ?? 0);
      this.asks(id, word);
    }
    this.coming = coming;
    for (const [key, { id, word, at }] of heard) {
      const talks = match && (word.race ?? word.start?.seed) === match.start.seed;
      if (!there.has(id) || now - at > (talks ? SILENT.racing : SILENT.idle)) heard.delete(key);
    }
    // one who was cut off first has to hear who has the say
    if (nobody && heard.size && this.quiet !== null) this.quiet = now;
  }

  /** One of the others told how the race goes there. */
  private asks(id: string, { key, race, followed }: Word): void {
    const { match } = this;
    if (!match || !followed || race !== match.start.seed) return;
    if (followed.rest) match.shares(followed.rest);
    const seat = match.start.crew.findIndex((s) => s.key === key);
    const more = match.hears(seat, followed);
    if (more) this.wire.say(id, { race, ...more });
  }

  /** Something was said to the one here alone: turns they lack. */
  private hears(from: string, what: unknown): void {
    const { match } = this;
    if (!match || match.leads || this.heard.get(this.boss)?.id !== from) return;
    if (some(what) && what.race === match.start.seed && turnsOf(what)) match.learns(what);
  }

  // ---- who has the say

  private sorts(): void {
    if (this.mine) {
      const other = this.best();
      if (!other) this.quarrel = null;
      else if (this.yields(other)) {
        this.leads = 0;
        this.match?.follow();
        this.follows(other);
      }
      return;
    }
    // one goes by the same as before for as long as that one has the say
    const last = this.heard.get(this.boss)?.word;
    const boss = last?.leads ? last : this.best();
    if (boss) this.follows(boss);
    else this.stepsIn();
  }

  /** How many go by somebody who has the say. */
  private followers(key: string): number {
    let n = Number(!this.mine && this.boss === key);
    for (const { word } of this.heard.values()) if (word.by === key) n++;
    return n;
  }

  /** Whether it is better to go by one than by another: one need not begin anew with them, or more
   * do, or their race has gone on for longer, or they came first. */
  private better(a: Boss, b: Boss): boolean {
    const more =
      Number(a.fits) - Number(b.fits) ||
      this.followers(a.key) - this.followers(b.key) ||
      Math.trunc((a.long - b.long) / (2 * SECOND));
    return more ? more > 0 : before(a, b);
  }

  private bossOf({ key, since, led }: Word): Boss {
    // whoever has the say does not ask what is easier for themselves
    const fits = this.mine || !led || !this.match || this.match.fits(led.since);
    return { key, since, long: led?.long ?? 0, fits };
  }

  /** The one to go by of those who have the say. */
  private best(): Word | null {
    let best: Word | null = null;
    for (const { word } of this.heard.values()) {
      if (!word.leads || this.strays(word)) continue;
      if (!best || this.better(this.bossOf(word), this.bossOf(best))) best = word;
    }
    return best;
  }

  /** Somebody who went on alone from long ago, and whom nobody goes by: that is not the race that
   * is known here. */
  private strays({ key, led }: Word): boolean {
    const { match, mine } = this;
    if (mine || !match || !led || match.fits(led.since) || this.followers(key)) return false;
    return led.long < match.log.length - 3 * SECOND;
  }

  /** Whether the one here has nothing to say any more, now that there is somebody else who has. */
  private yields(other: Word): boolean {
    this.quarrel ??= this.now;
    if (this.now - this.quarrel > QUARREL) return before(other, this.me);
    const { key, since } = this.me;
    const long = this.match?.log.length ?? 0;
    return this.better(this.bossOf(other), { key, since, long, fits: true });
  }

  private follows(boss: Word): void {
    this.quiet = this.quarrel = null;
    this.waits = WAITS.later;
    this.boss = boss.key;
    this.plan = boss.plan;
    if (boss.start?.seed !== this.start?.seed) this.enter(boss.start);
    if (boss.led) this.match?.learns(boss.led);
  }

  /** Nobody has the say: whoever knows most of the race that is on takes it, or whoever has been
   * there longest; and if they do not, the next. */
  private stepsIn(): void {
    const { match, me, now, start, wire } = this;
    this.quiet ??= now;
    let wait: number = match ? 0 : this.waits;
    // one who hears nobody, though somebody is there; or only those who hear whoever has the say
    let deaf = Boolean(match) && !this.heard.size && (this.others > 0 || !wire.up);
    for (const { word } of this.heard.values()) {
      if (word.away) continue;
      if (word.by && word.by !== me.key) deaf = true;
      const theirs = start && word.race === start.seed ? word.followed : undefined;
      if (theirs && !theirs.rest) wait = Math.max(wait, WAITS.told);
      // a few turns more or less do not count: one is told of them
      const more = Math.trunc(((theirs?.have ?? -REST) - (match?.log.length ?? -REST)) / REST);
      if (more ? more > 0 : before(word, me)) wait += WAITS.each;
    }
    if (now - this.quiet < wait + (deaf ? WAITS.deaf : 0)) return;
    this.quiet = null;
    this.boss = '';
    this.leads = ++this.highest;
    // nobody is left of those who were in it
    if (!match) this.enter(null);
    match?.lead(this.leads);
    this.toldAt = -Infinity;
  }

  /** A race begins, or it is over. */
  private enter(start: Start | null): void {
    this.start = start;
    if (start && start.seed !== this.last?.seed) {
      this.last = start;
      this.want = null;
      this.been[start.world] = nthOf(start.seed) + 1;
    }
    const seat = start?.crew.findIndex((s) => s.key === this.me.key) ?? -1;
    this.match = start && seat >= 0 ? new Match(start, seat) : null;
  }

  /** Who is there now, nobody in the same as somebody who goes before them. */
  private gather(): void {
    this.lookedAt = this.now;
    const all: There[] = [...this.heard.values()].map((h) => h.word);
    const others = new Set(all.map((w) => w.make));
    if (all.some((w) => w.make === this.me.make && before(w, this.me))) {
      const make = MAKES.find((m) => !others.has(m)) ?? this.me.make;
      this.me = { ...this.me, make };
      this.toldAt = -Infinity;
    }
    const { last, want } = this;
    const me: There = { ...this.me, leads: this.leads };
    // those who know of the race that was on last, and what they want after it
    const wants = new Map<There, Want | null>([[me, want]]);
    for (const { word } of this.heard.values())
      if (last && word.wants?.[0] === last.seed) wants.set(word, word.wants[1]);
    this.members = [...all, me]
      .sort((a, b) => (before(a, b) ? -1 : 1))
      .map((w) => ({
        key: w.key,
        name: w.name,
        make: w.make,
        wears: w.wears ?? '',
        me: w === me,
        leads: w.leads > 0,
        racing: Boolean(this.start?.crew.some((s) => s.key === w.key)),
        away: w.away === true,
        played: wants.has(w) && Boolean(last?.crew.some((s) => s.key === w.key)),
        wants: wants.get(w) ?? null,
      }));
  }
}

// ---- what others tell is only believed if it can be so

const some = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const count = (v: unknown, most = 1e9): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
const letters = (v: unknown, most: number): v is string =>
  typeof v === 'string' && v.length <= most;
const list = (v: unknown, most: number, is: (o: unknown) => boolean): v is unknown[] =>
  Array.isArray(v) && v.length <= most && v.every(is);

const seatOf = (v: unknown): v is Seat =>
  some(v) &&
  letters(v.key, 40) &&
  letters(v.name, 24) &&
  MAKES.includes(v.make as Make) &&
  (v.wears === undefined || letters(v.wears, 8));
const planOf = (v: unknown): v is Plan =>
  some(v) &&
  WORLD_NAMES.includes(v.world as WorldName) &&
  count(v.laps, 20) &&
  (v.cup === undefined || cupOf(v.cup) !== null) &&
  (v.tally === undefined || isTally(v.tally));
const startOf = (v: unknown): v is Start =>
  some(v) &&
  planOf(v) &&
  count(v.no) &&
  count(v.seed, 0x7fffffff) &&
  typeof v.rivals === 'number' &&
  v.rivals > 0.2 &&
  v.rivals < 3 &&
  (v.heat === undefined || isHeat(v.heat)) &&
  list(v.crew, MOST, seatOf) &&
  new Set(v.crew.map((s) => (s as Seat).make)).size === Math.max(1, v.crew.length);
const reign = (v: unknown): v is Reign => list(v, 3, (n) => count(n)) && v.length === 3;
const turnsOf = (v: unknown): v is Turns =>
  some(v) && list(v.since, 400, reign) && count(v.from) && letters(v.turns, 4000);
const ledIn = (v: unknown, { crew }: Start): v is Leads =>
  some(v) &&
  turnsOf(v) &&
  count(v.long) &&
  list(v.used, crew.length, (n) => count(n)) &&
  v.used.length === crew.length &&
  list(v.print, 2, (n) => count(n, 0xffffffff)) &&
  v.print.length === 2;
const followed = (v: unknown): v is Follows =>
  some(v) &&
  count(v.have) &&
  (v.by === null || reign(v.by)) &&
  count(v.from) &&
  letters(v.hands, 400) &&
  (v.rest === undefined || turnsOf(v.rest));

const wantIn = ([race, what]: unknown[]): boolean =>
  count(race, 0x7fffffff) && (what === null || WANTS.includes(what as Want));

/** What somebody told, if it is what one of these tells. */
function understood(v: unknown): Word | null {
  if (!some(v) || !seatOf(v)) return null;
  const w: Record<string, unknown> = { ...v };
  const good =
    count(w.n) &&
    count(w.since, 1e16) &&
    count(w.leads) &&
    letters(w.by, 40) &&
    planOf(w.plan) &&
    (w.start === null || startOf(w.start)) &&
    (w.led === undefined || (w.start !== null && ledIn(w.led, w.start))) &&
    (w.race === undefined || count(w.race, 0x7fffffff)) &&
    (w.wants === undefined || (list(w.wants, 2, () => true) && wantIn(w.wants))) &&
    (w.followed === undefined || followed(w.followed));
  return good ? (v as unknown as Word) : null;
}
