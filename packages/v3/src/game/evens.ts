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
/** How many a side that people are on may be ahead before the others mind: before they stop easing off,
 * before they are after whoever drives more than they are after anybody, and before they wait less with
 * what they let go. None of the three does much by itself. But before a blow costs whoever drives as much
 * as anybody, and the golden bone comes down in the middle, does: that is what to turn when they have
 * become better or worse at something. With 900 people won two rounds of three, with none two of five. */
const GIVES = { pace: 200, minds: 900, arms: 0, robs: 650 } as const;
/** And on one's own: with so many less than the best of those who drive have, the others go as fast as
 * they can go anyway. The best of five has a lot more than most of them, so there is somebody to
 * catch up with however well one does. */
const ALONE = 500;
/** Of friends on one side each one more takes the place of one that nobody drives, and that makes up for
 * what goes wrong for them: so all of it is so much sharper for each one more. */
const FRIENDS = 0.5;
/** How much slower those go then that nobody drives, or faster if they are as far behind; how much
 * less, or more, they want what lies in the dome of the others; and how much more, or less, they are
 * after somebody who drives: with half of it whoever drives was struck four times a minute, and with
 * a third more they were alone too much. */
const PACE = { teams: 0.2, solo: 0.2 } as const;
const RAIDS = 0.8;
const HUNTS = { teams: 0.75, solo: 0.75 } as const;
/** How much longer those that are ahead wait until they let something go at somebody, and for the next
 * missile once they have nothing; or how much less, if they are behind. */
const WAITS = 0.6;
/** What those that nobody drives have off somebody who does goes by that as well: so much more, or less,
 * and `least` of it is left at the least. On one's own everybody is after whoever leads as it is, so all
 * that costs them is `leads` more: with `solo` more, whoever drove well had the most until the last half
 * minute and lost it then. */
const SPARES = { teams: 1.1, solo: 0.7, least: 0.35, leads: 0.08 } as const;
/** How many times as many cubes there are for those who are against people in what they smash: `as` for all of
 * them, and so much `more`, or less, the further their side is behind, or ahead, but `least` of it always. Nobody sees
 * that, and it is what to turn when people win too often or too seldom, as nothing else here does much. With a tenth
 * more of `as` people win some four rounds of a hundred fewer; with more of `more` those who drive well win less, and
 * somebody new does not. */
const FINDS = { teams: { as: 1.15, more: 1 }, solo: { as: 1, more: 0 }, least: 0.4 } as const;
/** How far from the middle of the pitch, towards whoever is behind, the golden bone comes down. */
const BONE = 600;
/** It is a wide pitch, and nobody can be shot at or run into where there is nobody: what those
 * who drive have before them is worth so much more to those that nobody does, against them or with
 * them, less and less up to so far off a place so far ahead of them. So more happens where one looks.
 * And so much more whoever drives is worth themselves: less, or all of it happens to them. */
const DRAWS = { foes: 2.8, mates: 4.6, solo: 3, ahead: 500, on: 0, far: 2600 } as const;
const THEM = { foes: 1.3, solo: 0.25 } as const;
/** Whoever drives sees what comes from before them, and can do something about that: to one who is
 * there they are worth so much more, and to one right behind them so much less (`Stage.may` has the same
 * for what is let go at them). */
const COMES = 0.7;
/** Where that is: so far ahead, so many seconds of their way further on, and how far it reaches. */
interface Before {
  readonly ahead: number;
  readonly on: number;
  readonly far: number;
}
/** What is worth looking at is to happen where somebody looks: so far ahead of whoever drives, and so
 * many seconds of their way further on. Two that nobody drives have it out there rather than anywhere
 * else: they are worth so much more to one another, less and less up to so far off that. */
const STAGE = { ahead: 380, on: 0.6, shows: 4, far: 700 } as const;
/** Where rounds are easy to follow it is the other way round (`Game.calms`): what goes on between two of
 * them has nothing to do with whoever drives, and it was two thirds of all there was to be seen. They are
 * worth nothing to one another right before those eyes, so they have it out elsewhere, or gather, and have
 * the more on them for whoever drives; and mates are not drawn there. More of any of it: more goes on. */
const CALM = { shows: -1, mates: 0, foes: 3.5 } as const;
/** Every so many seconds it looks how things stand. */
const LOOKS = 0.5;

const held = (v: number): number => Math.max(-1, Math.min(1, v));

export class Evens {
  /** How many cubes each side is ahead, or behind if that is under 0. */
  private readonly ahead: number[] = [];
  /** Whether it is people against those that nobody drives, and which sides the people are on. */
  private on = false;
  /** By how much sharper it is for how many of them there are. */
  private sharp = 1;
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
    game.feud?.looks(bout);
    const theirs = (this.theirs = new Set(game.people.map((v) => v.team)));
    if (bout.teams) {
      this.on = theirs.size === 1;
      this.sharp = 1 + FRIENDS * (game.people.length - 1);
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

  /** Whether one is on a side no people are on, against one they are on. */
  private against(v: Pick<Vehicle, 'team'>): boolean {
    return this.on && !this.theirs.has(v.team);
  }

  /** How far the side of one is ahead, up to 1, or behind, down to -1, once people have been given
   * so many of theirs. */
  private lead(v: Pick<Vehicle, 'team'>, gives: number): number {
    if (!this.on) return 0;
    const { rules, teams } = this.bout;
    const people = this.theirs.has(v.team);
    const more = gives + this.game.box.gives;
    const less = teams ? (people ? -more : more) : people ? 0 : ALONE;
    const own = this.game.feud?.lead(v);
    return held(own ?? (((this.ahead[v.team] ?? 0) + less) / FAR[rules]) * this.sharp);
  }

  /** What part of its speed one goes at: those who are against people as good as they are set to be. */
  pace(v: Vehicle): number {
    if (v.driven) return 1;
    const { skill, world } = this.game;
    const good = this.against(v) ? skill * (world.rivals.pace ?? 1) : 1;
    return good * (1 - PACE[this.bout.rules] * this.lead(v, GIVES.pace));
  }

  /** How much one wants what is in the dome of the others, 1 being as it is. */
  raids(v: Vehicle): number {
    return v.driven ? 1 : 1 - RAIDS * this.lead(v, GIVES.pace);
  }

  /** How much the others are after one. On one's own that goes for all of them: whoever has a lot has
   * everybody after them. */
  hunts(v: Vehicle): number {
    if (this.bout.teams && !v.driven) return 1;
    return 1 + HUNTS[this.bout.rules] * this.lead(v, GIVES.minds);
  }

  /** How long one waits until it lets go of what it has, and for what it gets next, 1 being as it is.
   * `gives`: how many ahead a side of people may be of it. */
  waits(v: Vehicle, gives: number = GIVES.arms): number {
    return v.driven ? 1 : 1 + WAITS * this.lead(v, gives);
  }

  /** How far behind the side of one is, 0 to 1, with nothing given to anybody. Only for those on the
   * side of people: the others make up for it by how long they wait. */
  behind({ team }: Vehicle): number {
    return this.on && this.theirs.has(team)
      ? Math.max(0, -held(((this.ahead[team] ?? 0) / FAR[this.bout.rules]) * this.sharp))
      : 0;
  }

  /** How near a place is to what whoever drives has before them, 0 to 1. */
  private seen(x: number, y: number, { ahead, on, far }: Before): number {
    let near = 0;
    for (const o of this.game.people) {
      if (!o.alive) continue;
      const dx = o.x + Math.cos(o.a) * ahead + o.vx * on - x;
      const dy = o.y + Math.sin(o.a) * ahead + o.vy * on - y;
      near = Math.max(near, 1 - Math.hypot(dx, dy) / far);
    }
    return near;
  }

  /** How much more a place is worth to one because somebody who drives has it before them. */
  draws(v: Vehicle, x: number, y: number): number {
    const side = !this.bout.teams ? 'solo' : this.theirs.has(v.team) ? 'mates' : 'foes';
    const much = this.game.calms && side !== 'solo' ? CALM[side] : DRAWS[side];
    return 1 + this.seen(x, y, DRAWS) * much;
  }

  /** And that at the most. */
  readonly most = 1 + Math.max(DRAWS.foes, DRAWS.mates, DRAWS.solo, CALM.foes);

  /** And how much more somebody is worth to one who drives. */
  wants(v: Vehicle, o: Vehicle): number {
    const [dx, dy] = [v.x - o.x, v.y - o.y];
    // 1 right before them, -1 right behind
    const before = (dx * Math.cos(o.a) + dy * Math.sin(o.a)) / (Math.hypot(dx, dy) || 1);
    return (1 + (this.bout.teams ? THEM.foes : THEM.solo)) * (1 + COMES * before);
  }

  /** How much more one that nobody drives is worth to another one because somebody would see that. */
  shows(o: Vehicle): number {
    if (o.driven) return 1;
    return 1 + this.seen(o.x, o.y, STAGE) * (this.game.calms ? CALM : STAGE).shows;
  }

  /** How much of what `by` would knock or pull off one it does: whoever is behind is robbed less, and
   * whoever leads more. */
  robs(v: Vehicle, by: Vehicle): number {
    if (!v.driven || by.driven) return 1;
    const lead = this.lead(v, GIVES.robs);
    const { teams, solo, leads, least } = SPARES;
    const much = this.bout.teams ? teams : lead > 0 ? leads : solo;
    return Math.max(least, 1 + much * lead);
  }

  /** How many times as much there is in what one smashes as there would be for anybody else. */
  finds(v: Vehicle): number {
    if (v.driven || !this.against(v)) return 1;
    const { as, more } = FINDS[this.bout.rules];
    const much = Math.max(FINDS.least, 1 - more * this.lead(v, 0));
    return as * (this.game.world.rivals.finds ?? 1) * much;
  }

  /** How far along the pitch from its middle the golden bone comes down. */
  get bone(): number {
    const { teams, arena } = this.bout;
    return teams ? -Math.sign(arena.homes[0]!.x) * BONE * this.lead({ team: 0 }, GIVES.robs) : 0;
  }
}
