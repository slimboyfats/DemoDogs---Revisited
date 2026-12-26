import { turn } from '../world/course';
import type { Kind } from '../world/kinds';
import type { Bout } from './bout';
import type { Game } from './game';
import type { Prey, Vehicle } from './vehicle';
import type { Offer, Wonder } from './wonder';

/** What whoever drives has before their eyes, as far as rules can tell, which know nothing of the
 * picture: what is no further off than that and no further to the side of the way that looks, in
 * radians; and all that is right about them. What is meant for them has to be as `close` as this for
 * that: no picture shows more of what is behind. */
const EYES = { far: 1000, side: 1.15, near: 260, close: 130 } as const;
/** The picture comes round after the vehicle and not with it (`TURNS` in chase.ts): so much a second of the
 * way there is to go, and no faster than that. Whoever has just whipped round does not see yet what is before
 * their nose: three in ten missiles that were meant for them were let go there. */
const ROUND = { by: 1.5, most: 1.9 } as const;
/** What is as big as a house is seen from so far off. */
const WIDE = 1500;
/** Those that nobody drives let go what they have one after another where somebody sees it: so many
 * seconds after the last one that was to be seen, and after the last one that was meant for whoever
 * sees it. More: calmer, and less to get out of the way of. And what is meant for them is let go before
 * their eyes: one blow in four came from somebody who was not in the picture. */
const TURNS = { seen: 3, meant: 2.4 } as const;
/** For so many seconds after something great was over nothing great begins: gathering, which one knows by
 * heart, is what it stands out from. */
const RESTS = 6;
/** The golden bone is there again only once what the arena has of its own, the twist and what stands in the
 * middle have had their turn in a round, or so many seconds after the last great thing was over if nobody has
 * set that off (`middle`: for what stands there, that is soon got to); and not if the twist is due in less than
 * `before`. Without it there were four of them, one after the other, and in two rounds of three no gold train
 * was robbed. */
const WAITS = { lasts: 22, middle: 13, before: 14 } as const;
/** As long as one of those was not there yet, those whom nobody drives are so many times as keen on it once it
 * has its turn. */
const DUE = 2.2;

/** What stands in the middle of an arena, by what it is that somebody drives into: all else is its own. */
const MIDDLE: ReadonlySet<Kind['launches']> = new Set(['one', 'row', 'bait']);

/** What is great and for all of them; `great`: what an arena has of its own, once that calls everybody. */
export type Great = 'bone' | 'twist' | 'great';

/**
 * Whoever drives can follow three or four things at a time and no more, and of what went on before
 * their eyes two things in three had nothing to do with them. So here is said what may begin. What is
 * great comes one at a time, with a while in between. And of those whom nobody drives one after another
 * lets go what it has where somebody sees it, and not all at once; out of sight they do as they like.
 */
export class Stage {
  /** When the last great thing was over; and whether a golden bone, what the arena has of its own and what
   * stands in its middle have been there in this round. */
  private over = -Infinity;
  private readonly had = { bone: false, great: false, middle: false };
  /** Whether what the arena has of its own was there since the last golden bone: that is next, then. */
  private spent = false;
  /** When something was last let go before the eyes of each, and at each. */
  private readonly seen: number[] = [];
  private readonly meant: number[] = [];
  /** Which way the picture of each looks. */
  private readonly ways: number[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
  ) {}

  /** What the arena has of its own to be set off or leapt into; and what stands in its middle, if there are
   * both. */
  private get own(): Wonder | null {
    const { great } = this.bout;
    return great?.parts?.[1] ?? great;
  }
  private get middle(): Wonder | null {
    return this.bout.great?.parts?.[0] ?? null;
  }

  /** What is on now for all of them, if anything is. */
  get on(): Great | null {
    const { bone, drops, twists, great } = this.bout;
    if (bone?.out || drops.prize) return 'bone';
    if (twists.on) return 'twist';
    return great?.calls || this.own?.going ? 'great' : null;
  }

  /** Whether something great may begin now: nothing does while somebody has a present to open yet. */
  get free(): boolean {
    if (this.bout.present?.shut) return false;
    return !this.game.calms || (!this.on && this.game.time > this.over + RESTS);
  }

  /** Whether the golden bone may: not again before the others had their turn. */
  get again(): boolean {
    const { game, bout, had, over, own, middle } = this;
    if (!this.free) return false;
    if (!game.calms || !had.bone) return true;
    const since = game.time - over;
    if (since > WAITS.lasts) return !bout.twists.near(WAITS.before);
    if (bout.twists.later || (own && !had.great)) return false;
    return !middle || (had.middle ? !middle.going : since > WAITS.middle);
  }

  /** Whether it is the turn of what the arena has of its own: a golden bone was there, and nothing else is
   * to come now. If nobody sets it off for that long, it is over. */
  private get due(): boolean {
    const { game, bout, had, over } = this;
    if (!game.calms || this.on || game.time > over + WAITS.lasts) return false;
    return had.bone && !had.great && !bout.twists.waits;
  }

  /** Whether what the arena has of its own may come, or be set off by those whom nobody drives: not before
   * the first golden bone, and once for each of them, or they took its turn. They are a while on the way
   * there, so they set out as soon as that is home. */
  get opens(): boolean {
    const { game, bout, had } = this;
    return !game.calms || this.due || (this.free && (!bout.bone || (had.bone && !this.spent)));
  }

  /** Whether what stands in the middle may be set off by those whom nobody drives: whenever that takes the
   * turn of nothing else. */
  private get idle(): boolean {
    const { game, bout, had } = this;
    if (!game.calms) return true;
    return !this.on && !this.due && !bout.twists.waits && (had.bone || !bout.bone);
  }

  /** Whether something great goes off for somebody who drives into it or blows it up: at any time for whoever
   * drives. To the others it is as good as a rock as long as it is not to begin: they pass by there all the
   * time, and most rockets went up while something else was on, or before there was anything. A row that
   * comes at somebody's planet can be stopped whenever that is. */
  yields(by: Vehicle | null, launches?: Kind['launches']): boolean {
    if (by?.driven || (launches === 'row' && this.middle?.going)) return true;
    return MIDDLE.has(launches) ? this.idle : this.opens;
  }

  /** What there is in the great things of an arena now for one that nobody drives. */
  offers(v: Vehicle): Offer | null {
    const { due, had } = this;
    const { great } = this.bout;
    // what is under way is there to be had
    if (great?.going || (this.opens && !due)) return great?.offers(v) ?? null;
    const is = (due ? this.own : this.idle ? this.middle : null)?.offers(v) ?? null;
    return is && (due || !had.middle) ? { ...is, cubes: is.cubes * DUE } : is;
  }

  step(dt: number): void {
    const { on, had } = this;
    this.looks(dt);
    if (on) this.over = this.game.time;
    if (on === 'bone') {
      had.bone = true;
      this.spent = false;
    }
    if (this.own?.going) had.great = this.spent = true;
    if (this.middle?.going) had.middle = true;
  }

  /** The picture of each comes round after their vehicle. */
  private looks(dt: number): void {
    const { game, ways } = this;
    for (const p of game.people) {
      const who = game.who(p);
      const a = p.alive ? (ways[who] ?? p.a) : p.a;
      const by = Math.max(-ROUND.most, Math.min(ROUND.most, turn(a, p.a) * ROUND.by));
      ways[who] = a + by * dt;
    }
  }

  /** How much of a place one of those who drive sees, 0 to 1, who sees so far, and all that is so near. */
  private sight(
    p: Vehicle,
    x: number,
    y: number,
    most: number = EYES.far,
    near: number = EYES.near,
  ): number {
    const far = Math.hypot(x - p.x, y - p.y);
    if (far < near) return 1;
    if (far > most) return 0;
    const way = this.ways[this.game.who(p)] ?? p.a;
    const side = Math.abs(turn(way, Math.atan2(y - p.y, x - p.x)));
    if (side > EYES.side) return 0;
    return Math.min(1, (1 - far / most) * 2, (1 - side / EYES.side) * 3);
  }

  /** How much a place is before the eyes of anybody who drives, 0 to 1: all of it in the middle of the
   * picture and near, and less and less to its edges. */
  eyes(x: number, y: number): number {
    let most = 0;
    for (const v of this.game.people) if (v.alive) most = Math.max(most, this.sight(v, x, y));
    return most;
  }

  /** Whether a place is seen by nobody who drives, even if something big comes down there. */
  hides(x: number, y: number): boolean {
    return this.game.people.every((v) => !v.alive || !this.sight(v, x, y, WIDE));
  }

  /** Whether one that nobody drives may let something go now, at somebody or at nobody in particular. */
  may(v: Vehicle, at: Prey | null = null): boolean {
    const { game } = this;
    if (!game.calms || v.driven) return true;
    return game.people.every((p) => {
      const who = game.who(p);
      if (!p.alive) return true;
      const near = p === at ? EYES.close : EYES.near;
      const sees = this.sight(p, v.x, v.y, EYES.far, near) > 0;
      if (p === at) return sees && game.time > (this.meant[who] ?? -Infinity) + TURNS.meant;
      return !sees || game.time > (this.seen[who] ?? -Infinity) + TURNS.seen;
    });
  }

  /** It does. */
  lets(v: Vehicle, at: Prey | null = null): void {
    const { game } = this;
    if (v.driven) return;
    for (const p of game.people) {
      const who = game.who(p);
      if (p === at) this.meant[who] = game.time;
      if (p === at || this.sight(p, v.x, v.y)) this.seen[who] = game.time;
    }
  }

  *print(): Generator<number> {
    yield Math.max(-1, this.over);
    for (const is of [...Object.values(this.had), this.spent]) yield Number(is);
    for (const t of [...this.seen, ...this.meant, ...this.ways]) yield t ?? -1;
  }
}
