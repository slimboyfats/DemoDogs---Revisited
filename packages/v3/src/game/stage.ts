import { turn } from '../world/course';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Prey, Vehicle } from './vehicle';
import type { Offer, Wonder } from './wonder';

/** What whoever drives has before their eyes, as far as rules can tell, which know nothing of the
 * picture: what is no further off than that and no further to the side of their nose, in radians; and
 * all that is right about them. */
const EYES = { far: 1000, side: 1.15, near: 260 } as const;
/** What is as big as a house is seen from so far off. */
const WIDE = 1500;
/** Those that nobody drives let go what they have one after another where somebody sees it: so many
 * seconds after the last one that was to be seen, and after the last one that was meant for whoever
 * sees it. More: calmer, and less to get out of the way of. */
const TURNS = { seen: 3, meant: 2.4 } as const;
/** For so many seconds after something great was over nothing great begins: gathering, which one knows by
 * heart, is what it stands out from. */
const RESTS = 6;
/** The golden bone is there again only once what the arena has of its own and the twist have had their turn
 * in a round, or so many seconds after the last great thing was over if nobody has set that off; and not if
 * the twist is due in less than `before`. Without it there were four of them, one after the other, and in two
 * rounds of three no gold train was robbed. */
const WAITS = { lasts: 22, before: 14 } as const;
/** While it is the turn of what the arena has of its own, those whom nobody drives are so many times as keen
 * on it. */
const DUE = 2.2;

/** What is great and for all of them; `great`: what an arena has of its own, once that calls everybody. */
export type Great = 'bone' | 'twist' | 'great';

/**
 * Whoever drives can follow three or four things at a time and no more, and of what went on before
 * their eyes two things in three had nothing to do with them. So here is said what may begin. What is
 * great comes one at a time, with a while in between. And of those whom nobody drives one after another
 * lets go what it has where somebody sees it, and not all at once; out of sight they do as they like.
 */
export class Stage {
  /** When the last great thing was over, and which of them have been there in this round. */
  private over = -Infinity;
  private readonly had: Record<Great, boolean> = { bone: false, twist: false, great: false };
  /** Whether what the arena has of its own was there since the last golden bone: that is next, then. */
  private spent = false;
  /** When something was last let go before the eyes of each, and at each. */
  private readonly seen: number[] = [];
  private readonly meant: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** What the arena has of its own to be set off or leapt into, and that has a turn: not what stands in
   * its middle, if there are both, as that goes off all the time. */
  private get own(): Wonder | null {
    const { great } = this.bout;
    return great?.parts?.[1] ?? great;
  }

  /** What is on now for all of them, if anything is. */
  get on(): Great | null {
    const { bone, drops, twists, great } = this.bout;
    if (bone?.out || drops.prize) return 'bone';
    if (twists.on) return 'twist';
    return great?.calls || this.own?.going ? 'great' : null;
  }

  /** Whether something great may begin now. */
  get free(): boolean {
    return !this.game.calms || (!this.on && this.game.time > this.over + RESTS);
  }

  /** Whether the golden bone may: not again before the others had their turn. */
  get again(): boolean {
    const { game, bout, had, over } = this;
    if (!this.free) return false;
    if (!game.calms || !had.bone) return true;
    if (game.time > over + WAITS.lasts) return !bout.twists.near(WAITS.before);
    return (had.great || !this.own) && !bout.twists.later;
  }

  /** Whether it is the turn of what the arena has of its own: a golden bone was there, and nothing else is
   * to come now. */
  private get due(): boolean {
    const { game, bout, had } = this;
    return game.calms && !this.on && had.bone && !had.great && !bout.twists.waits;
  }

  /** Whether what the arena has of its own may come, or be set off by those whom nobody drives: not before
   * the first golden bone, and once for each of them, or they took its turn. They are a while on the way
   * there, so they set out as soon as that is home. */
  get opens(): boolean {
    const { game, bout, had } = this;
    return !game.calms || this.due || (this.free && (!bout.bone || (had.bone && !this.spent)));
  }

  /** What there is in the great things of an arena now for one that nobody drives. What stands in the
   * middle takes no turn: it may be set off as long as there is nothing great. */
  offers(v: Vehicle): Offer | null {
    const { bout, due, own, had } = this;
    const { great } = bout;
    if (!great) return null;
    if (due && !great.going) {
      const is = own!.offers(v);
      if (is) return { ...is, cubes: is.cubes * DUE };
    }
    // what is under way is there to be had
    if (this.opens || great.going) return great.offers(v);
    return this.free && had.bone ? (great.parts?.[0]?.offers(v) ?? null) : null;
  }

  step(): void {
    const { on, had } = this;
    if (this.own?.going) had.great = this.spent = true;
    else if (on === 'bone') this.spent = false;
    if (!on) return;
    this.over = this.game.time;
    if (on !== 'great') had[on] = true;
  }

  /** How much a place is before the eyes of anybody who drives, 0 to 1: all of it in the middle of the
   * picture and near, and less and less to its edges. */
  eyes(x: number, y: number): number {
    let most = 0;
    for (const v of this.game.people) if (v.alive) most = Math.max(most, sight(v, x, y));
    return most;
  }

  /** Whether a place is seen by nobody who drives, even if something big comes down there. */
  hides(x: number, y: number): boolean {
    return this.game.people.every((v) => !v.alive || !sight(v, x, y, WIDE));
  }

  /** Whether one that nobody drives may let something go now, at somebody or at nobody in particular. */
  may(v: Vehicle, at: Prey | null = null): boolean {
    const { game } = this;
    if (!game.calms || v.driven) return true;
    return game.people.every((p) => {
      const who = game.who(p);
      if (!p.alive) return true;
      if (p === at) return game.time > (this.meant[who] ?? -Infinity) + TURNS.meant;
      return !sight(p, v.x, v.y) || game.time > (this.seen[who] ?? -Infinity) + TURNS.seen;
    });
  }

  /** It does. */
  lets(v: Vehicle, at: Prey | null = null): void {
    const { game } = this;
    if (v.driven) return;
    for (const p of game.people) {
      const who = game.who(p);
      if (p === at) this.meant[who] = game.time;
      if (p === at || sight(p, v.x, v.y)) this.seen[who] = game.time;
    }
  }

  *print(): Generator<number> {
    yield Math.max(-1, this.over);
    for (const is of [...Object.values(this.had), this.spent]) yield Number(is);
    for (const t of [...this.seen, ...this.meant]) yield t ?? -1;
  }
}

/** How much of a place one sees, 0 to 1, who sees so far. */
function sight(
  { x: vx, y: vy, a }: Vehicle,
  x: number,
  y: number,
  most: number = EYES.far,
): number {
  const far = Math.hypot(x - vx, y - vy);
  if (far < EYES.near) return 1;
  if (far > most) return 0;
  const side = Math.abs(turn(a, Math.atan2(y - vy, x - vx)));
  if (side > EYES.side) return 0;
  return Math.min(1, (1 - far / most) * 2, (1 - side / EYES.side) * 3);
}
