import type { Mat4 } from '../engine/math';
import { leaves, ring, tailOf } from '../fx/trails';
import { dice } from '../models/kit';
import type { Sign } from '../models/signs';
import { isPainted } from '../work/shelf';
import type { Game } from './game';
import type { Kin, Make } from './garage';
import { Hats } from './hats';
import { HATS, NOTHING, type Hat, type Paint, type Sort, type Wear } from './prizes';
import type { Vehicle } from './vehicle';

/** How many of the others wear a hat. None of them leaves anything behind it but its fire: that is in
 * the colour of its side, and is to be seen. */
const DRESSED = 0.42;

/** What a trail is like is shown where its vehicle stands: for so many seconds it comes out behind it
 * as if that shot off, so many times a second and so fast. */
const SHOWS = { long: 1.1, every: 110, fast: 250 } as const;

/**
 * What everyone in an arena wears that they have won, and the picture of it. It is there to be looked
 * at and does nothing: no rule asks for it.
 */
export class Finery {
  /** What the one here wears, whatever it is they drive, and what those do who drive on other phones,
   * by what that is: the page says so. */
  mine: Wear = NOTHING;
  said: ReadonlyMap<string, Wear> = new Map();
  /** What some have on their heads in place of the hat they wear: it says how it stands between them
   * (`Grudges`; among friends `Tally`). */
  signs: ReadonlyMap<string, Hat | Sign> = new Map();
  /** What the others wear in this round. */
  private readonly dealt = new Map<Kin, Wear>();
  /** The coats of paint of this round: they are on before it begins, and stay on. */
  private readonly coats = new Map<Kin, Paint>();
  readonly hats: Hats;
  private last = 0;
  private dt = 0;
  /** How far one is with showing a trail, in seconds, and how often some of it came out. */
  private shown = Infinity;
  private puffs = 0;

  constructor(private readonly game: Game) {
    this.hats = new Hats(
      game.r,
      () => game.world.air.fall,
      (v, is) => game.noise('hat', is.x, is.y, v === game.me ? 1 : 0.6),
    );
  }

  /** Everyone is lined up anew: some of the others have dressed for it, the same ones on every
   * phone. A coat of paint that the builders have still to make is not waited for. */
  deals(makes: readonly Make[], first: number, races: number): void {
    this.dealt.clear();
    this.coats.clear();
    this.last = 0;
    // whoever leads in a cup has a crown over them: nobody else wears one
    const hats = HATS.filter((h) => h !== 'crown');
    const { mark, pool } = this.game;
    makes.forEach((m, i) => {
      if (i >= first) {
        const { paint } = (m === mark.make ? this.mine : this.said.get(m)) ?? NOTHING;
        if (paint && (!pool.many || isPainted(m, paint))) this.coats.set(m, paint);
        return;
      }
      if (dice(i, races, 3) < DRESSED)
        this.dealt.set(m, { ...NOTHING, hat: hats[(i * 5 + races) % hats.length]! });
    });
  }

  /** What one of them wears. */
  of({ name }: Pick<Vehicle, 'name'>): Wear {
    const { bout, mark } = this.game;
    if (!bout) return NOTHING;
    if (name === mark.make) return this.mine;
    return this.said.get(name) ?? this.dealt.get(name) ?? NOTHING;
  }

  /** What one of them has on its head: a sign, or a hat. */
  head(v: Pick<Vehicle, 'name'>): Hat | Sign | null {
    const { bout } = this.game;
    return (bout && (this.signs.get(v.name) ?? bout.jobs.wears(v))) ?? this.of(v).hat;
  }

  /** The paint one of a make is in, for this round. */
  coat(make: Kin): Paint | null {
    return this.coats.get(make) ?? null;
  }

  /** A picture is begun: so much later than the last one. */
  begins(): void {
    const { time } = this.game;
    this.dt = Math.max(0, Math.min(0.1, time - this.last));
    this.last = time;
    if (this.shown < SHOWS.long) this.trails();
  }

  /** The one here looks at what they have on: the trail and the horn are shown, the rest one sees. */
  shows(sort: Sort): void {
    const { me, fx } = this.game;
    this.shown = Infinity;
    if (sort === 'horn') this.game.honk(me);
    if (sort !== 'trail' || !this.mine.trail) return;
    this.shown = this.puffs = 0;
    ring(fx, this.mine.trail, tailOf(me, 0, this.game.sides.smoke(me)));
    this.game.noise('boost', me.x, me.y, 0.7);
  }

  private trails(): void {
    const { me, fx } = this.game;
    const { trail } = this.mine;
    this.shown += this.dt;
    const [c, s] = [Math.cos(me.a), Math.sin(me.a)];
    for (; trail && this.puffs < this.shown * SHOWS.every; this.puffs++) {
      const tail = tailOf(me, this.puffs, this.game.sides.smoke(me));
      const back = (this.puffs / SHOWS.every) * SHOWS.fast;
      leaves(fx, trail, { ...tail, x: tail.x - c * back, y: tail.y - s * back });
    }
  }

  /** The hat of one of them; `is`: it as the picture has it, `crown`: the top of the head of its dog, if that is one
   * of those (pups.ts). */
  draw(v: Vehicle, is: Vehicle, crown: Mat4 | null = null): void {
    const { me, ears } = this.game;
    this.hats.draw(v, is, this.head(v), this.dt, v === me ? ears.grows : 0, crown);
  }

  /** How high over the ground one of them goes up to, dog, hat and all; or nothing, if there is nothing
   * to be told of that. */
  top(v: Vehicle): number {
    const { pups } = this.game;
    return Math.max(pups.top(v), this.hats.top(v, this.head(v), pups.on));
  }

  /** The hat of somebody who is out of their seat, `m` being where the picture has the dog, and `crown` the top of its
   * head. */
  floating(hat: Hat | Sign, m: Mat4, turn: number, crown: Mat4 | null): void {
    this.hats.floating(hat, m, turn, crown);
  }
}
