import { heatOf, nextOf, resultOf, type Cup } from './game/cup';
import type { Game } from './game/game';
import type { Make } from './game/garage';
import { idle, type Controls, type Vehicle } from './game/vehicle';
import { wearOf } from './game/prizes';
import { Gathering, MOST, type Plan } from './net/gathering';
import { scores, signs, tally, type Tally } from './game/tally';
import type { Match, Seat } from './net/match';
import { onward } from './net/onward';
import { Picks } from './net/picks';
import type { Wire } from './net/wire';
import type { Company } from './ui/board';
import type { Word } from './ui/dressing';
import { among, dareAmong, type Told as Points } from './ui/feud';
import { nameOf, type Lobby } from './ui/lobby';
import { Names } from './ui/names';
import { fill, inPaint } from './work/shelf';
import { ARENA_NAMES, type WorldName } from './world/worlds';

/** Hears how much of something is done, 0 to 1. */
export type Told = (done: number) => void;

/** For how many milliseconds a frame one who is far behind works at that. */
const CATCHES = 30;
/** How many steps the race has stood still when one is told why: a hiccup needs no words. */
const WAITED = 80;
/** Milliseconds between two looks whether the one here is behind the times, and what is said when
 * somebody is. */
const ASKS = 10_000;
const STRANGE = 'Somebody here has another version of the game. Both of you load the page anew.';

/** Whether two phones speak of the same cup, as it stands after the same round. */
const same = (a: Cup | undefined, b: Cup): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What the page does for those who play together. */
export interface Page {
  /** Off to another world: done when everything in it is made. */
  travel(name: WorldName, told: Told): Promise<void>;
  /** How much of the one that is next is there. */
  readonly built: Told;
  /** They stand on the grid together, or look at how a cup stands after a round of it. */
  gathers(cup: Cup | null): void;
  /** They are off; `dare`: how it stands between them. */
  begins(dare: Word | null): void;
  /** How it stands between them after a round, to go on with another day. */
  stands(now: Tally): void;
  /** Somebody else has what is driven here: it is this one now. */
  drives(make?: Make): void;
  /** Somebody has another build of the game: it may be that this one is an old one. */
  strange(): void;
}

/** Those who play together, as they are on this phone: on the grid between races, all in the world
 * that is next, and in the race that is on. */
export class Online {
  readonly room: Gathering;
  /** What everybody wants next, once a round of an arena is over. */
  readonly picks: Picks;
  private readonly names: Names;
  private match: Match | null = null;
  /** The world that is being built, and until when that takes. */
  private to: WorldName | null = null;
  private going = Promise.resolve();
  /** Who stands on the grid, what the others wear, and what paint is on what they drive. */
  private stood = '';
  private worn = '';
  private coats = '';
  /** What comes once everyone is home. */
  private next: (() => void) | null = null;
  /** Those of the others who are there in the race. */
  private there: readonly Vehicle[] = [];
  private make: Make;
  /** How many rounds of a cup there had been as the one that is on began; and the cup itself for as
   * long as the one here looks at how it stands. */
  private rounds = 0;
  private looks: Cup | null = null;
  /** How it stands between them now that a round is over: whoever has the say tells that. */
  private now: Tally | null = null;
  private askedAt = -Infinity;

  constructor(
    private readonly game: Game,
    private readonly wire: Wire,
    me: Seat,
    plan: Plan,
    private readonly lobby: Lobby,
    private readonly page: Page,
  ) {
    this.room = new Gathering(wire, { ...me, since: Date.now() }, plan);
    this.picks = new Picks(this.room);
    this.names = new Names(game);
    this.make = me.make;
  }

  /** Whether there is a race here now, or a mission. */
  get racing(): boolean {
    return this.match !== null;
  }

  /** The cup they are in, if they are in one. */
  get cup(): Cup | null {
    return this.room.plan.cup ?? null;
  }

  /** How much of what happened without them those have seen who are far behind, 0 to 1. */
  get behind(): number | null {
    const { match } = this;
    return match?.lost ? 1 - match.behind / match.log.length : null;
  }

  /** What whoever has the say is called; for a moment that may be nobody. */
  private get boss(): string {
    const boss = this.room.members.find((m) => m.leads);
    return boss ? nameOf(boss) : 'the others';
  }

  /** Why it does not go on, if it does not. */
  get trouble(): string {
    const { match, wire } = this;
    if (!match) return '';
    if (!wire.up) return 'NO CONNECTION';
    return match.waits > WAITED ? `WAITING FOR ${this.boss}` : '';
  }

  /** How many are there, and after how long what the one here does counts. */
  get far(): string {
    const { room, game } = this;
    const late = Math.round(game.ahead.late * 100) * 10;
    return `${room.members.length} HERE${this.match && !room.mine ? ` · ${late} MS` : ''}`;
  }

  // ---- once it is over

  get company(): Company {
    const waits = this.next ? this.out.join(' and ') : '';
    return { mine: this.room.mine, boss: this.boss, waits, votes: this.picks.votes };
  }

  /** A round of an arena is over here, and from now on all who were in it pick what is next. Gives
   * back what it came to between them, if it is not one of a cup: that has a table. */
  over(): Points | null {
    const { match, game } = this;
    if (!match || !game.bout) return null;
    this.picks.opens();
    const { start } = match;
    if (start.heat) return null;
    const { bout, vehicles, me } = game;
    const came = start.crew.flatMap((s) => {
      const i = vehicles.findIndex((v) => v.name === s.make);
      const v = vehicles[i];
      // one whose dog has driven to the end was not there for it
      return v?.driven ? [{ ...s, had: bout.share(i), v }] : [];
    });
    const scored = scores(start.tally ?? tally(), came);
    if (!scored) return null;
    this.now = scored.next;
    this.tells();
    this.page.stands(scored.next);
    const own = came.findIndex(({ v }) => v === me);
    return among(came, scored, own);
  }

  /** It may be that whoever had the say left before they told it. */
  private tells(): void {
    const { room, now } = this;
    if (room.mine && now && room.plan.tally !== now) room.plans({ ...room.plan, tally: now });
  }

  /** The others who are still out on the track, by name: a mission or a round in an arena is over
   * for all of them at once. */
  private get out(): string[] {
    const { game, match } = this;
    if (!match || game.mission || game.bout) return [];
    return game.people.filter((v) => v !== game.me && !game.home(v)).map((v) => game.called(v));
  }

  /** What whoever has the say picked: it comes once everyone is home, or at once if it is asked for
   * again. */
  soon(does: () => void): void {
    if (!this.room.mine) return;
    const now = this.next !== null || !this.out.length;
    this.next = now ? null : does;
    if (now) does();
  }

  /** A round of a cup is over here. Whoever has the say tells the others how that stands now and
   * where it goes on, and all of them look at it. */
  counts(): void {
    const { cup, room, game, match } = this;
    if (!cup || !match || !room.mine || room.match !== match) return;
    const now: Cup = { from: cup.from, done: [...cup.done, resultOf(game)] };
    room.plans({ ...room.plan, world: nextOf(now) ?? game.world.name, cup: now });
    room.end();
  }

  /** The one here has seen how the cup stands. */
  looked(): void {
    this.looks = null;
    this.picks.closes();
    this.stood = '';
    this.page.gathers(null);
  }

  /** Once a frame; `now` in milliseconds. */
  frame(now: number): void {
    const { room, game } = this;
    room.step(now);
    if (this.next && !this.out.length) this.soon(this.next);
    this.tells();
    this.picks.step(now);
    const { match, plan } = room;
    if (room.strange && !match && now - this.askedAt > ASKS) {
      this.askedAt = now;
      this.page.strange();
    }
    // what is over is left before one goes anywhere else
    if (this.match && !match) this.turns(null);
    const { world } = match?.start ?? plan;
    if (this.keeps(world)) return;
    if (this.to) return;
    if (world !== game.world.name) {
      void this.goes(world, this.page.built);
      return;
    }
    if (match !== this.match) this.turns(match);
    this.dresses();
    if (!this.match && !this.looks) this.stands();
  }

  /** The others may put on something else at any time: one sees that at once, but another coat of
   * paint only when they stand on the grid, and as soon as the builders have made it. */
  private dresses(): void {
    const { game, match, room } = this;
    const all = room.members.filter((m) => !m.me && (m.racing || !match));
    const is = all.map((m) => `${m.make} ${m.wears}`).join();
    if (is === this.worn) return;
    this.worn = is;
    const wears = all.map((m) => [m.make, wearOf(m.wears)] as const);
    game.finery.said = new Map(wears);
    const coats = wears.flatMap(([m, { paint }]) => (paint ? [[m, paint] as const] : []));
    if (coats.join() === this.coats) return;
    this.coats = coats.join();
    const looks = coats.map(([m, paint]) => inPaint(m, paint));
    void fill(game.pool, looks, () => undefined).then(() => this.anew());
  }

  /** They are to stand on the grid anew: one of them is in another coat of paint. */
  anew(): void {
    this.stood = '';
  }

  /** Whether one stays where one is, to look at how a cup came out: that is for as long as one
   * likes, or until the others go on. Between two rounds of it one goes where whoever has the say
   * goes. */
  private keeps(world: WorldName): boolean {
    const { looks, room, game } = this;
    if (!looks) return false;
    const over = !nextOf(looks);
    if (over && !room.match) return true;
    if (over ? world !== game.world.name : !same(room.plan.cup, looks)) this.looked();
    return false;
  }

  /** To the world that is next, which the one here picked. How it stands between them stays. */
  async plans(plan: Plan, told: Told): Promise<void> {
    const { tally } = this.room.plan;
    this.room.plans(tally ? { tally, ...plan } : plan);
    await this.goes(plan.world, told);
  }

  private goes(world: WorldName, told: Told): Promise<void> {
    this.to = world;
    return (this.going = this.page.travel(world, told).then(() => {
      this.to = null;
      this.stood = '';
      this.page.built(1);
    }));
  }

  /** Done when the world that is next is there. */
  arrives(): Promise<void> {
    return this.going;
  }

  /** A race begins here, or it is over. */
  private turns(match: Match | null): void {
    this.match = match;
    this.stood = '';
    this.next = null;
    this.now = null;
    this.picks.closes();
    this.there = [];
    this.names.clear();
    const { cup } = this;
    const rounds = cup?.done.length ?? 0;
    if (!match) {
      // one that was stopped on the way does not count
      this.looks = rounds > this.rounds ? cup : null;
      if (this.looks && nextOf(this.looks)) this.picks.opens();
      this.page.gathers(this.looks);
      return;
    }
    this.looks = null;
    this.rounds = rounds;
    const { crew, laps, heat, tally: stands = tally() } = match.start;
    this.calls(crew);
    this.game.finery.signs = signs(stands, crew);
    match.play(this.game);
    // in a cup it is the table that says so
    const dare = heat || !this.game.bout ? null : dareAmong(crew, stands, match.mine);
    if (laps) this.page.begins(dare);
  }

  private calls(crew: readonly { readonly name: string; readonly make: Make }[]): void {
    this.game.names = new Map(crew.map((s) => [s.make, nameOf(s)]));
  }

  /** Between two races all who are there stand on the grid. */
  private stands(): void {
    const { room, game, lobby, wire } = this;
    // one cup is over: the next one begins where that ended
    const from = ARENA_NAMES.find((n) => n === room.plan.world);
    if (room.mine && room.plan.cup && !nextOf(room.plan.cup) && from)
      room.plans({ ...room.plan, cup: { from, done: [] } });
    lobby.show(room, room.strange ? STRANGE : wire.how, wire.link);
    const crew = room.members.slice(0, MOST);
    const stands = room.plan.tally ?? tally();
    const mine = Math.max(
      0,
      crew.findIndex((m) => m.me),
    );
    const is = JSON.stringify([stands, crew.map(({ name, make }) => [name, make])]);
    if (is === this.stood) return;
    const { make } = crew[mine]!;
    this.page.drives(make === this.make ? undefined : (this.make = make));
    this.stood = is;
    this.calls(crew);
    game.finery.signs = signs(stands, crew);
    this.names.clear();
    const { cup } = this;
    const party = { crew: crew.map((m) => m.make), mine, seed: 1, rivals: 1 };
    game.lineUp(party, cup && heatOf(cup));
  }

  /** Something else to drive for the one here. */
  drives(make: Make): void {
    this.make = make;
    this.room.be({ make });
  }

  /** So many steps are due, and this is what the hands here do. Gives back how many were taken. */
  run(due: number, hands: Controls): number {
    const { room, match, game } = this;
    if (!room.match || room.match !== match) {
      // the world is still being built: whoever leads goes on, whoever does not says they are here
      if (room.match) room.match.run(due, idle());
      else for (let i = 0; i < due; i++) game.step(hands);
      return due;
    }
    const n = onward(match, game, due, hands);
    const t = performance.now();
    while (match.lost && performance.now() - t < CATCHES) match.run(0, hands);
    return n;
  }

  /** Put the names over those who drive along, and say who does not any more. */
  draw(): void {
    const { game, there } = this;
    const now = game.people.filter((v) => v !== game.me);
    if (this.match && game.over === null) {
      // one that was blown up comes back in another
      const is = (l: readonly Vehicle[], v: Vehicle): boolean => l.some((o) => o.name === v.name);
      for (const v of there)
        if (!is(now, v)) game.news.push({ text: `${game.called(v)} IS GONE`, tone: 'bad' });
      for (const v of now)
        if (there.length && !is(there, v))
          game.news.push({ text: `${game.called(v)} IS BACK`, tone: 'good' });
    }
    this.there = now;
    // in a round everybody has a sign over them already, and that says it
    this.names.draw(game.bout && !game.waiting ? [] : now);
  }

  leave(): void {
    this.names.clear();
    this.game.names = new Map();
    this.game.finery.said = new Map();
    this.game.finery.signs = new Map();
    this.room.leave();
  }
}
