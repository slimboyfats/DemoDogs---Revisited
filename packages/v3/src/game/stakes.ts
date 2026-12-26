import { M } from '../engine/materials';
import { glints } from '../fx/arena';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/** Whoever brings that many home at one go has so many more for it: so there is something to be said
 * for one more house, and something to lose by it. Not where rounds are easy to follow (`Game.calms`): a
 * block is a block there. */
export const HAULS = [
  { from: 500, pays: 100 },
  { from: 900, pays: 300 },
  { from: 1400, pays: 600 },
] as const;
/** Whoever has had so many off others, or out of what those have at home, without being struck has a
 * price on their head: not in the first seconds, nor so near to the end that it would run into that,
 * and so many seconds after the last one. If somebody drives them they have it themselves if nobody strikes them for so long:
 * at home the clock stands still. Whoever is `driven` gets there sooner, as they lose more on the way, and
 * for the first `alone` seconds the price draws nobody but them. */
const WANTED = {
  from: { teams: 400, solo: 260 },
  driven: 0.6,
  after: 20,
  before: 42,
  rests: 14,
  lasts: 20,
  alone: 8,
} as const;
/** What the price is: so much, and such a part of what they had, up to `most`. */
const PRICE = { least: 150, part: 0.3, most: 400 } as const;
/** What part of what one carries, or of so many if that is less, has to come off for one to be
 * struck; and `hard` for somebody nobody drives to have a price by it, as they strike all the time. */
const STRUCK = { part: 0.12, room: 40, hard: 0.45 } as const;
/** Every so many seconds it is looked at who leads; by what part and by how many one has to; how often
 * in a row that has to be so, and for how many seconds it is not told again. */
const LEADS = { every: 0.5, part: 0.05, least: 40, times: 3, rests: 8 } as const;
/** While there are so many seconds left, something else is said. */
const QUIET = { from: 22, to: 17, end: 11 } as const;

/** Who has a price on their head, by their place in the list, how much it is, and for how many
 * seconds they have to be left whole to have it themselves. */
export interface Wanted {
  readonly who: number;
  readonly price: number;
  left: number;
}

/** What each has done in a round: what the most was that they brought home at one go, or had off
 * somebody; how often they had a price, their own or somebody's; and how many they had off each of the
 * others. */
export interface Tale {
  haul: number;
  hit: number;
  prices: number;
  readonly from: number[];
}

/** How many more so many are at home if they come at one go. */
const pays = (n: number): number => HAULS.findLast((h) => n >= h.from)?.pays ?? 0;

/**
 * What there is to be won and lost in a round all the while: more for whoever dares to bring a lot
 * home at once, and a price on the head of whoever robs the others and gets away with it.
 */
export class Stakes {
  wanted: Wanted | null = null;
  readonly tales: readonly Tale[];
  /** How many each has had off others since they were last struck. */
  private readonly took: number[];
  /** The most each had on as they came home, until all of that is there. */
  private readonly brought: number[];
  private rests = 0;
  private look = 0;
  /** Who leads as far as was told, who seems to, how often that was so, and when it was told. */
  private leader = -1;
  private seems = -1;
  private times = 0;
  private told = 0;
  private glint = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    all: number,
  ) {
    const none = (): number[] => Array.from({ length: all }, () => 0);
    this.took = none();
    this.brought = none();
    this.tales = this.took.map(() => ({ haul: 0, hit: 0, prices: 0, from: none() }));
  }

  /** What there is on the head of one. */
  price(who: number): number {
    return this.wanted?.who === who ? this.wanted.price : 0;
  }

  /** How many more one has for so many brought home at one go. As all of them count twice, it is that
   * which makes them worth more. */
  pays(n: number): number {
    return this.bout.times > 1 || this.game.calms ? 0 : pays(n);
  }

  /** What of that somebody nobody drives goes for. */
  draws(who: number): number {
    return this.wanted && this.wanted.left < WANTED.lasts - WANTED.alone ? this.price(who) : 0;
  }

  /** One more that was somebody else's is on a vehicle. */
  has(who: number): void {
    this.took[who]!++;
  }

  step(dt: number): void {
    const { game, bout, wanted } = this;
    if (wanted) {
      const v = game.vehicles[wanted.who]!;
      if (!v.alive) this.ends();
      else if (!bout.housed(v, v.x, v.y)) {
        wanted.left -= dt;
        if (game.time > this.glint) {
          this.glint = game.time + 0.06;
          glints(game.fx, v.x, v.y, v.spec.hull.wide + 8, v.z + v.spec.hull.high + 20);
        }
        if (wanted.left <= 0) this.away(v, wanted);
      }
    }
    if (game.time < this.look) return;
    this.look = game.time + LEADS.every;
    // easy to follow: nobody has a price on them, and that the lead goes over the board shows by itself
    if (!this.wanted && !game.calms) this.finds();
    if (!game.calms) this.leads();
  }

  // ---- a price on somebody's head

  /** Whoever has had the most off others by now, if that is enough. */
  private finds(): void {
    const { game, bout, took } = this;
    const { clock } = game.race;
    if (clock < WANTED.after || clock < this.rests || bout.left < WANTED.before * bout.brief)
      return;
    let who = -1;
    let most = 1;
    for (const [i, v] of game.vehicles.entries()) {
      const much = took[i]! / (WANTED.from[bout.rules] * (v.driven ? WANTED.driven : 1));
      if (v.alive && much >= most) [who, most] = [i, much];
    }
    if (who < 0) return;
    const price = Math.round(Math.min(PRICE.most, PRICE.least + took[who]! * PRICE.part) / 10) * 10;
    this.wanted = { who, price, left: WANTED.lasts };
    const v = game.vehicles[who]!;
    if (v === game.me) {
      game.news.push({ text: `YOU ARE WANTED! GET AWAY: +${price}`, big: true, tone: 'good' });
      game.noise('alarm', v.x, v.y, 0.8);
      return;
    }
    if (!bout.foes(game.me, v)) return;
    const text = `${game.called(v)} IS WANTED! SMASH THEM: +${price}`;
    game.news.push({ text, tone: 'good' });
    game.noise('prize', game.me.x, game.me.y, 0.6);
  }

  private ends(): void {
    this.wanted = null;
    this.rests = this.game.race.clock + WANTED.rests;
  }

  /** Nobody got them: it is theirs, if somebody drives them. If not it is gone: it would only make
   * whoever leads harder to catch. */
  private away(v: Vehicle, { who, price }: Wanted): void {
    const { game } = this;
    this.ends();
    this.took[who] = 0;
    if (!v.driven) return;
    this.tales[who]!.prices++;
    this.gives(v, who, price);
    const mine = v === game.me;
    if (!mine) return;
    game.news.push({ text: `YOU GOT AWAY! +${price}`, tone: 'good', big: true });
    game.noise('jackpot', v.x, v.y);
  }

  /** Somebody struck one hard enough for `n` of the `had` it carried to come off, or for it to go to
   * pieces: it has to begin anew, and if there was a price on it, that is had now. */
  struck(v: Vehicle, by: Vehicle, n: number, had: number, gone = false): void {
    const { game, wanted } = this;
    const part = gone ? 1 : n / Math.max(had, STRUCK.room);
    if (part < STRUCK.part) return;
    const [who, whose] = [game.who(v), game.who(by)];
    const mine = by === game.me;
    if (wanted?.who === who && !by.driven && part < STRUCK.hard) return;
    this.took[who] = 0;
    if (wanted?.who !== who || whose < 0 || !this.bout.foes(v, by)) return;
    this.ends();
    this.tales[whose]!.prices++;
    this.gives(v, whose, wanted.price);
    // what others have of one another the price that is gone tells by itself
    if (mine) {
      game.news.push({ text: `BOUNTY! +${wanted.price}`, big: true, tone: 'good' });
      game.noise('jackpot', by.x, by.y);
    } else if (v === game.me)
      game.news.push({ text: `${game.called(by)} GOT YOUR ${wanted.price}`, tone: 'bad' });
  }

  /** A price is had: it bursts out over a vehicle in gold, and flies to whoever it is for. */
  private gives({ x, y, z, vx, vy, spec }: Vehicle, to: number, n: number): void {
    const { game, bout } = this;
    const { scrap } = bout;
    const roll = (): number => game.roll();
    for (let k = 0; k < n; k++) {
      const a = roll() * Math.PI * 2;
      const out = 60 + roll() * 190;
      scrap.throws(
        [x, y, z + spec.hull.high + roll() * 24],
        [vx * 0.6 + Math.cos(a) * out, vy * 0.6 + Math.sin(a) * out, 120 + roll() * 170],
        k % 4 ? M.gold : M.goldLight,
        undefined,
        scrap.shies(),
        -1,
        to,
      );
    }
  }

  // ---- much at one go

  /** One is at home with so many on, before the next of them come off. */
  brings(who: number, n: number): void {
    this.brought[who] = Math.max(this.brought[who]!, n);
  }

  /** All of it is there: how many more it is for that. */
  hauled(who: number): number {
    const n = this.brought[who]!;
    this.brought[who] = 0;
    const tale = this.tales[who]!;
    tale.haul = Math.max(tale.haul, n);
    return this.pays(n);
  }

  // ---- how it stands

  /** So many of those that came off one are for somebody. */
  robs(v: Vehicle, by: Vehicle, n: number): void {
    const tale = this.tales[this.game.who(by)];
    const who = this.game.who(v);
    if (!tale || who < 0) return;
    tale.from[who]! += n;
    tale.hit = Math.max(tale.hit, n);
  }

  /** Who leads is told as it changes: of two sides always, else if it is about the one here. */
  private leads(): void {
    const { game, bout } = this;
    const [a, b] = bout.order;
    const [p, q] = [bout.score(a!), bout.score(b!)];
    if (p - q < Math.max(LEADS.least, q * LEADS.part) || a === this.leader) {
      this.times = 0;
      return;
    }
    this.times = a === this.seems ? this.times + 1 : 1;
    this.seems = a!;
    const { left } = bout;
    const quiet = (left < QUIET.from && left > QUIET.to) || left < QUIET.end;
    if (this.times < LEADS.times || quiet || game.time < this.told) return;
    const was = this.leader;
    this.leader = a!;
    const { team } = game.me;
    // that somebody is the first to have anything is no news
    if (was < 0 || (!bout.teams && a !== team && was !== team)) return;
    this.told = game.time + LEADS.rests;
    const ours = a === team;
    const them = bout.teams ? 'THEY TAKE' : `${game.called(game.vehicles[a!]!)} TAKES`;
    const us = bout.teams ? 'WE TAKE' : 'YOU TAKE';
    game.news.push({ text: `${ours ? us : them} THE LEAD!`, tone: ours ? 'good' : 'bad' });
    if (ours) game.noise('prize', game.me.x, game.me.y, 0.5);
  }

  *print(): Generator<number> {
    const { wanted } = this;
    yield wanted ? wanted.who + wanted.price + wanted.left : -1;
    yield* this.took;
  }
}
