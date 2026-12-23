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
const FAR = { teams: 2600, solo: 700 } as const;
/** How many a side of four that people are on may be ahead before the others mind. */
const GIVES = 700;
/** How much slower those go then that nobody drives, or faster if they are as far behind; how much
 * less, or more, they want what lies in the dome of the others; and how much more, or less, they are
 * after somebody who drives. */
const PACE = 0.16;
const RAIDS = 0.8;
const HUNTS = 0.5;
/** What those that nobody drives have off somebody who does goes by that as well, and `least` of it is
 * left at the least. */
const SPARES = { much: 0.7, least: 0.35 } as const;
/** How far from the middle of the pitch, towards whoever is behind, the golden bone comes down. */
const BONE = 420;
/** Every so many seconds it looks how things stand. */
const LOOKS = 0.5;

const held = (v: number): number => Math.max(-1, Math.min(1, v));

export class Evens {
  /** How far each side is ahead, up to 1, or behind, down to -1. */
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
      const gives = this.on ? (theirs.has(0) ? GIVES : -GIVES) : 0;
      ahead[0] = held((bout.score(0) - bout.score(1) - gives) / FAR.teams);
      ahead[1] = -ahead[0];
      return;
    }
    this.on = theirs.size > 0;
    const all = game.vehicles.map((v) => v.team);
    const best = (some: readonly number[]): number =>
      Math.max(0, ...some.map((k) => bout.score(k)));
    const [people, others] = [[...theirs], all.filter((k) => !theirs.has(k))].map(best);
    for (const k of all)
      ahead[k] = held((bout.score(k) - (theirs.has(k) ? others! : people!)) / FAR.solo);
  }

  private lead(v: Vehicle): number {
    return this.on ? (this.ahead[v.team] ?? 0) : 0;
  }

  /** What part of its speed one goes at: those who are against people as good as they are set to be. */
  pace(v: Vehicle): number {
    if (v.driven) return 1;
    const skill = this.on && !this.theirs.has(v.team) ? this.game.skill : 1;
    return skill * (1 - PACE * this.lead(v));
  }

  /** How much one wants what is in the dome of the others, 1 being as it is. */
  raids(v: Vehicle): number {
    return v.driven ? 1 : 1 - RAIDS * this.lead(v);
  }

  /** How much the others are after one. */
  hunts(v: Vehicle): number {
    return v.driven ? 1 + HUNTS * this.lead(v) : 1;
  }

  /** How much of what `by` would knock or pull off one it does: whoever is behind is robbed less, and
   * whoever leads more. */
  robs(v: Vehicle, by: Vehicle): number {
    return v.driven && !by.driven ? Math.max(SPARES.least, 1 + SPARES.much * this.lead(v)) : 1;
  }

  /** How far along the pitch from its middle the golden bone comes down. */
  get bone(): number {
    const { teams, arena } = this.bout;
    return teams ? -Math.sign(arena.homes[0]!.x) * BONE * (this.ahead[0] ?? 0) : 0;
  }
}
