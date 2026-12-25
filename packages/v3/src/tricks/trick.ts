import type { Renderer } from '../engine/renderer';
import type { Game } from '../game/game';
import type { Controls, Vehicle } from '../game/vehicle';
import type { Coming } from '../game/wonder';

/** What a trick is to those who have it and to all the others. What it needs nothing of it leaves out. */
export interface Trick {
  /** One lets it go, its hands like that. */
  lets(v: Vehicle, c: Controls): void;
  /** How much there is left of it for one who is at it, 0 to 1; 0: it is not at it. */
  left(v: Vehicle): number;
  /** So many seconds on. */
  step(dt: number): void;
  /** What the hands of one who is at it come to. It is asked before a step, and by the picture as
   * well, and changes nothing. */
  hands?(v: Vehicle, c: Controls): Controls;
  /** Whether it has got hold of somebody: what they do with their hands is no use to them, but for a jump. */
  has?(v: Vehicle): boolean;
  /** Two of them meet: whether that has been seen to. */
  meets?(a: Vehicle, b: Vehicle): boolean;
  /** One who is at it has come down on somebody out of the sky: whether that has been seen to. */
  lands?(v: Vehicle, o: Vehicle): boolean;
  /** How much faster than without it one goes. */
  pace?(v: Vehicle): number;
  /** Whether nothing gets at one, and nothing comes off it. */
  shields?(v: Vehicle): boolean;
  /** How much more one weighs to all that stands in its way. */
  weighs?(v: Vehicle): number;
  /** How much more of what the others have at home it gets at one go. */
  digs?(v: Vehicle): number;
  /** What of it is there first for somebody: where from, and in how many seconds. */
  comes?(v: Vehicle): Coming | null;
  /** Whether now is the time for it, whatever its row says about who is near. */
  apt?(v: Vehicle): boolean;
  draw(r: Renderer): void;
  print(): Generator<number>;
}

/** One who is at a trick that goes on for a while: since when, and until when. */
export interface Run {
  readonly v: Vehicle;
  readonly at: number;
  till: number;
}

/** A trick that goes on for a while. */
export abstract class Lasting<R extends Run> implements Trick {
  protected readonly all: R[] = [];
  /** How many steps there have been. */
  protected n = 0;

  constructor(protected readonly game: Game) {}

  abstract lets(v: Vehicle, c: Controls): void;
  abstract draw(r: Renderer): void;
  /** So many seconds on for one who is at it. */
  protected abstract goes(r: R, dt: number): void;

  /** It is over for one, who may have been blown up meanwhile, or be in the hands of something else. */
  protected ends(r: R): void {
    this.all.splice(this.all.indexOf(r), 1);
  }

  protected of(v: Vehicle): R | undefined {
    return this.all.find((r) => r.v === v);
  }

  /** For how many seconds one has been at it. */
  protected age({ at }: Run): number {
    return this.game.time - at;
  }

  left(v: Vehicle): number {
    const r = this.of(v);
    return r ? Math.max(0.001, (r.till - this.game.time) / (r.till - r.at)) : 0;
  }

  step(dt: number): void {
    this.n++;
    for (const r of [...this.all])
      if (r.v.alive && !r.v.taken && this.game.time < r.till) this.goes(r, dt);
      else this.ends(r);
  }

  *print(): Generator<number> {
    for (const { at, till } of this.all) {
      yield at;
      yield till;
    }
  }
}
