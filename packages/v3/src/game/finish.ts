import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/**
 * How a round in an arena comes to its end. It is the same from its first quarter to its last if
 * nobody does anything about that: as many blows, as much on everybody, and as open who wins. So from
 * a minute before the end on it gets hotter: tanks are full again sooner, there is something to let
 * go at somebody more often, and those that nobody drives dare more. And it is not cut off in the
 * middle of the best of it: while whoever drives is behind, and on the way home with enough to turn it, it
 * goes on for a last run. All of it goes by how the round stands, so it is the same on every phone.
 */

/** From how many seconds before the end on it gets hotter, and when it is as hot as it gets. */
const HEATS = { from: 50, full: 20 } as const;
/** What that does, the last two of them only where there are sides: on one's own everybody is after
 * whoever has the most as it is, and more of that made a dice of the end. How much sooner a tank is full, how much less one waits for a missile, and how much
 * more those that nobody drives want what others have on them and at home. */
const HOTTER = { tank: 1.4, loads: 0.5, dares: 0.7 } as const;
/** In the very last seconds whoever has blocks on is on the way home with them, and there is so much
 * more in stopping them. */
const STOPS = { from: 14, more: 2.2 } as const;
/** A drum is struck in the last seconds, so far apart at first and at the end. */
const DRUM = { from: 20, slow: 1.2, fast: 0.42, loud: 0.45 } as const;
/** Those who are against people, and whom nobody drives, are home with the last of what they have so many
 * seconds sooner than they would have to be. All came in at the last moment, three of theirs against two of
 * ours and whoever drives: so one was ahead with five seconds to go, lost in the last one, and had no time to
 * do anything about it. More: the last seconds are the more for whoever drives, and they win a little more. */
const EARLY = 4;
/** The last run: how many seconds it goes on at the most, how fast one gets home, about, and how many
 * seconds one needs there to have all of it off. */
const RUN = { most: 8, fast: 330, off: 0.6 } as const;

export class Finish {
  /** For how many seconds the last run goes on already, or -1 as long as there is none. */
  run = -1;
  /** When the drum is struck next: that is only there to be heard. */
  private beat = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** Whether whoever drives has their very first round (unpacks.ts): that stays as it is until it is over. */
  private get calm(): boolean {
    return this.game.box.first;
  }

  /** How hot it is, 0 to 1. */
  get heat(): number {
    if (this.calm) return 0;
    const { from, full } = HEATS;
    return Math.max(0, Math.min(1, (from - this.bout.left) / (from - full)));
  }

  /** In what part of the time a tank is full again. */
  get tank(): number {
    return 1 / (1 + HOTTER.tank * this.heat);
  }

  /** What part of the time one waits for something to let go. */
  get loads(): number {
    return this.bout.teams ? 1 - HOTTER.loads * this.heat : 1;
  }

  /** How much more those dare that nobody drives. */
  get dares(): number {
    return this.bout.teams ? 1 + HOTTER.dares * this.heat : 1;
  }

  /** And how much more they are after somebody. */
  get hunts(): number {
    const stops = this.bout.teams && !this.calm && this.bout.left < STOPS.from;
    return this.dares * (stops ? STOPS.more : 1);
  }

  /** How many seconds sooner than it has to one is home for the last time. */
  early({ team, driven }: Vehicle): number {
    if (!this.bout.teams || driven || this.game.people.some((p) => p.team === team)) return 0;
    return EARLY;
  }

  step(dt: number): void {
    if (this.run >= 0) this.run += dt;
    const { game, bout } = this;
    if (bout.left > DRUM.from || game.time < this.beat) return;
    const part = bout.left / DRUM.from;
    this.beat = game.time + DRUM.fast + (DRUM.slow - DRUM.fast) * part;
    game.noise('drum', game.me.x, game.me.y, DRUM.loud * (1.4 - 0.4 * part));
  }

  /** Whether one can still bring home what it has before the last run is over. */
  private makes(v: Vehicle): boolean {
    if (!v.alive || !this.bout.carries(v)) return false;
    const h = this.bout.home(v)!;
    const off = Math.max(0, Math.hypot(v.x - h.x, v.y - h.y) - h.r);
    return off / RUN.fast + RUN.off < RUN.most - Math.max(0, this.run);
  }

  /** What a side has if it ends now: what lies at home, and what is on those who are there. */
  private stands(team: number): number {
    const { game, bout } = this;
    let n = bout.score(team);
    for (const v of game.vehicles)
      if (v.team === team && v.alive && v.load && bout.housed(v, v.x, v.y)) n += bout.carries(v);
    return n;
  }

  /** The time is up: whether it goes on all the same. It does as long as whoever is behind may still
   * turn it with what they have on them, and not a moment longer; and only for a side on which somebody
   * drives. Those whom nobody drives turned two of three that way: whoever was ahead at 0:00 had won, and
   * then had not, and could do nothing about it. */
  holds(): boolean {
    const { game, bout } = this;
    if (!bout.teams || this.run >= RUN.most) return false;
    const [a, b] = [this.stands(0), this.stands(1)];
    const [first, behind] = [Math.max(a, b), a < b ? 0 : 1];
    if (!game.people.some((p) => p.team === behind)) return false;
    // whoever was behind has done it, or it is a draw
    if (this.run >= 0 && (behind !== this.behind || a === b)) return false;
    let more = Math.min(a, b);
    for (const v of game.vehicles)
      if (v.team === behind && !bout.housed(v, v.x, v.y) && this.makes(v)) more += bout.carries(v);
    if (more <= first) return false;
    if (this.run < 0) this.begins(behind);
    return true;
  }
  private behind = 0;

  private begins(behind: number): void {
    const { game } = this;
    this.run = 0;
    this.behind = behind;
    const ours = game.me.team === behind;
    game.news.push({
      text: ours ? 'LAST RUN! BRING IT HOME' : 'LAST RUN! STOP THEM',
      big: true,
      tone: ours ? 'good' : 'bad',
    });
    game.noise('alarm', game.me.x, game.me.y);
  }
}
