import type { Bout } from './bout';
import type { Game } from './game';
import type { Vehicle } from './vehicle';

/**
 * What keeps a round in an arena close, so that whoever drives in it is in it to the end. Those that
 * nobody drives ease off while they are far ahead, and hurry and dare more while they are behind;
 * whoever drives is left alone more while they are behind, and hunted once they lead. That has its
 * limits: whoever plays well wins more often than not. Where people are on both sides it is left to
 * them. All of it goes by how the round stands, so it is the same on every phone.
 */

/** By how many cubes one has to be ahead for all of it: a side, and one who is on its own. */
const FAR = { teams: 2000, solo: 700 } as const;
/** How many a side of four that people are on may be ahead before the others mind: before they stop
 * easing off, and before they are after whoever drives more than they are after anybody. With what
 * they let go they make up for it before that: hands have more off others with it than they do. */
const GIVES = { pace: 300, minds: 300, arms: -1500 } as const;
/** And on one's own: with so many less than the best of those who drive have, the others go as fast as
 * they can go anyway. The best of seven has a lot more than most of them, so there is somebody to
 * catch up with however well one does. */
const ALONE = 500;
/** How much slower those go then that nobody drives, or faster if they are as far behind; how much
 * less, or more, they want what lies in the dome of the others; and how much more, or less, they are
 * after somebody who drives. */
const PACE = 0.2;
const RAIDS = 0.8;
const HUNTS = 0.5;
/** How much longer those that are ahead wait until they let something go at somebody, and for the next
 * missile once they have nothing; or how much less, if they are behind. */
const WAITS = 0.6;
/** What those that nobody drives have off somebody who does goes by that as well, and `least` of it is
 * left at the least. On one's own everybody is after whoever leads as it is, so all that costs them
 * is `leads` more: with `much` more, whoever drove well had the most until the last half minute and
 * lost it then. */
const SPARES = { much: 0.7, least: 0.35, leads: 0.25 } as const;
/** How far from the middle of the pitch, towards whoever is behind, the golden bone comes down. */
const BONE = 420;
/** It is a wide pitch, and nobody can be shot at or run into where there is nobody: whatever is near
 * somebody who drives is worth so much more to those that nobody does, against them or with them, less
 * and less up to so far off. */
const DRAWS = { foes: 1.1, mates: 0.7, solo: 0.35, far: 1700 } as const;
/** Every so many seconds it looks how things stand. */
const LOOKS = 0.5;

const held = (v: number): number => Math.max(-1, Math.min(1, v));

export class Evens {
  /** How many cubes each side is ahead, or behind if that is under 0. */
  private readonly ahead: number[] = [];
  /** Whether it is people against those that nobody drives, and which sides the people are on. */
  private on = false;
  private theirs: ReadonlySet<number> = new Set();
  private next = 0;

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  step(): void {
    const { game, bout, ahead } = this;
    if (game.time < this.next) return;
    this.next = game.time + LOOKS;
    const theirs = (this.theirs = new Set(game.people.map((v) => v.team)));
    if (bout.teams) {
      this.on = theirs.size === 1;
      ahead[0] = bout.score(0) - bout.score(1);
      ahead[1] = -ahead[0];
      return;
    }
    this.on = theirs.size > 0;
    const all = game.vehicles.map((v) => v.team);
    const best = (some: readonly number[]): number =>
      Math.max(0, ...some.map((k) => bout.score(k)));
    const [people, others] = [[...theirs], all.filter((k) => !theirs.has(k))].map(best);
    for (const k of all) ahead[k] = bout.score(k) - (theirs.has(k) ? others! : people!);
  }

  /** How far the side of one is ahead, up to 1, or behind, down to -1, once people have been given
   * so many of theirs. */
  private lead({ team }: Pick<Vehicle, 'team'>, gives: number): number {
    if (!this.on) return 0;
    const { rules, teams } = this.bout;
    const people = this.theirs.has(team);
    const less = teams ? (people ? -gives : gives) : people ? 0 : ALONE;
    return held(((this.ahead[team] ?? 0) + less) / FAR[rules]);
  }

  /** What part of its speed one goes at: those who are against people as good as they are set to be. */
  pace(v: Vehicle): number {
    if (v.driven) return 1;
    const skill = this.on && !this.theirs.has(v.team) ? this.game.skill : 1;
    return skill * (1 - PACE * this.lead(v, GIVES.pace));
  }

  /** How much one wants what is in the dome of the others, 1 being as it is. */
  raids(v: Vehicle): number {
    return v.driven ? 1 : 1 - RAIDS * this.lead(v, GIVES.pace);
  }

  /** How much the others are after one. On one's own that goes for all of them: whoever has a lot has
   * everybody after them. */
  hunts(v: Vehicle): number {
    if (this.bout.teams && !v.driven) return 1;
    return 1 + HUNTS * this.lead(v, GIVES.minds);
  }

  /** How long one waits until it lets go of what it has, and for what it gets next, 1 being as it is. */
  waits(v: Vehicle): number {
    return v.driven ? 1 : 1 + WAITS * this.lead(v, GIVES.arms);
  }

  /** How far behind the side of one is, 0 to 1, with nothing given to anybody. Only for those on the
   * side of people: the others make up for it by how long they wait. */
  behind({ team }: Vehicle): number {
    return this.on && this.theirs.has(team)
      ? Math.max(0, -held((this.ahead[team] ?? 0) / FAR[this.bout.rules]))
      : 0;
  }

  /** How much more a place is worth to one because somebody who drives is there. */
  draws(v: Vehicle, x: number, y: number): number {
    const { game, bout, theirs } = this;
    let near = 0;
    for (const o of game.people)
      if (o.alive) near = Math.max(near, 1 - Math.hypot(o.x - x, o.y - y) / DRAWS.far);
    return 1 + near * DRAWS[bout.teams ? (theirs.has(v.team) ? 'mates' : 'foes') : 'solo'];
  }

  /** How much of what `by` would knock or pull off one it does: whoever is behind is robbed less, and
   * whoever leads more. */
  robs(v: Vehicle, by: Vehicle): number {
    if (!v.driven || by.driven) return 1;
    const lead = this.lead(v, GIVES.minds);
    const much = lead > 0 && !this.bout.teams ? SPARES.leads : SPARES.much;
    return Math.max(SPARES.least, 1 + much * lead);
  }

  /** How far along the pitch from its middle the golden bone comes down. */
  get bone(): number {
    const { teams, arena } = this.bout;
    return teams ? -Math.sign(arena.homes[0]!.x) * BONE * this.lead({ team: 0 }, GIVES.minds) : 0;
  }
}
