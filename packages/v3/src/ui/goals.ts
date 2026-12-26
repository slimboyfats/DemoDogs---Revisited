import type { Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import type { Spot } from '../game/view';
import type { Clear } from './clear';
import type { Arrow, Ink } from './ink';

/** How many of them are shown at once at the most. */
const MOST = 5;
/** How far from the edges of the page the one that points the way keeps, for a phone on its side and
 * for one held upright: clear of the buttons, the map and the count. */
const ASIDE = { left: 52, right: 262, top: 106, bottom: 52 } as const;
const UPRIGHT = { left: 44, right: 44, top: 210, bottom: 330 } as const;
/** Where the picture is from behind the vehicle it goes round that instead, flat on the ground: how
 * far off its end is, by the lesser side of the page, and how much of that up and down it; how long it
 * is itself, as it must not lie over the vehicle; how near its tip may come to the lower edge; and how
 * far under the vehicle's foot it is at the least, by the lesser side of the page: what is counted
 * beside it stands over that. */
const ROUND = { far: 0.17, flat: 0.55, long: 40, low: 14, under: 0.07 } as const;
/** How far down the page the tip of one that stands over something is at the least, in an arena under the words
 * that are told there; and how much of the way to there and back it goes in each picture. */
const DOWN = { least: 62, goes: 0.25 } as const;
/** What is far off is high up the page, right under those words, and an arrow over it would hide the very thing it
 * is about. So while that has its foot no further down than so under where they begin, the arrow stands under it,
 * so far, and points up; and a bit longer once it does, or it goes to and fro. */
const UP = { from: 76, keeps: 10, under: 6 } as const;
/** How much room it takes itself, to both sides and up. */
const TAKES = { wide: 18, high: 36 } as const;
/** A place an arrow stands over, and how high up. */
interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly high: number;
  /** There is a sign over it that says it all: there is an arrow only while it is not in the picture. */
  readonly told?: boolean;
  /** Home of that side: the arrow has its colour, and is golden for all else. */
  readonly side?: 0 | 1;
}
/** How many cubes on one's vehicle it takes for the way home to be shown. */
const LOADED = 150;
/** Once it has let go of somebody who makes off with the golden bone, as nobody gets to them any more
 * (`Bone.calls`), it leaves them alone for so many seconds, or it goes to and fro between them and home. */
const LETS = 3;
/** Something great that comes rolling at one is told of so many seconds before it is there, and what
 * somebody has let go at one as many; and the sign for that blinks so many times a second. */
const COMES = { from: 2.6, arms: 1.9, blinks: 5 } as const;
/** Where the dog at the wheel hears it (`Ears`) that sign is there all the while, and the bigger the nearer
 * it is: from so big, so much more as it is there, and so much on top of that while there is a bark. */
const GROWS = { from: 0.6, by: 0.5, barks: 0.35 } as const;

/**
 * Shows the one thing there is to go for now in an arena, or on a mission all the things that have to go:
 * an arrow over each that is in the picture, and while none is, one near its edge that points the way
 * there.
 */
export class Goals {
  /** How far down out of the way of words it is. */
  private down = 0;
  /** Whether the one there is stands under what it points at. */
  private under = false;
  /** Whoever has the golden bone and has been let go of, and until when that holds. */
  private lost: Vehicle | null = null;
  private till = 0;

  constructor(
    private readonly game: Game,
    private readonly tops: Clear,
    private readonly ink: Ink,
  ) {}

  /** Home, for one that carries enough to go there, or the golden bone. */
  private get home(): Place | null {
    const { bout, me } = this.game;
    const home = bout?.home(me);
    if (!home || bout!.over || !me.alive || bout!.domed(me, me.x, me.y, 0)) return null;
    if ((me.load?.n ?? 0) < LOADED && bout!.bone?.holder !== me) return null;
    return { x: home.x, y: home.y, z: 0, high: home.r + 6, side: me.team ? 1 : 0 };
  }

  /** What everybody goes for now: the golden bone or whoever of the others has it, or where there is a lot
   * to be had. */
  private get prize(): Place | null {
    const { bout, me } = this.game;
    const p = bout?.gold;
    if (!p || !me.alive || bout!.over) return null;
    return { x: p.x, y: p.y, z: 0, high: p.top, told: p.told ?? false };
  }

  /** Whoever nobody gets to any more with the golden bone is let go of, for a while at the least. */
  private lets(): void {
    const { bout, time } = this.game;
    const { calls = false, holder = null } = bout?.bone ?? {};
    if (holder !== this.lost || time > this.till) this.lost = null;
    if (!holder || calls) return;
    this.lost = holder;
    this.till = time + LETS;
  }

  /** The one thing there is to go for now, as more than one arrow say nothing: the golden bone while it is
   * to be had, then home with all one has, then anything else. */
  private get aim(): Place | null {
    const { bout, me } = this.game;
    const { calls = false, holder = null } = bout?.bone ?? {};
    if (holder === me || (calls && this.lost)) return this.home;
    return calls ? this.prize : (this.home ?? this.prize);
  }

  /** What there is to go for now. */
  private get places(): Iterable<Place> {
    const { mission, bout } = this.game;
    if (bout) return this.aim ? [this.aim] : [];
    return mission?.task && !mission.over ? mission.targets(mission.task.tag) : [];
  }

  /** Where the one that points the way points to. */
  private get lead(): Pick<Place, 'x' | 'y' | 'side'> | null {
    const { mission, bout, me } = this.game;
    if (bout) return this.aim;
    return mission?.task && !mission.over && me.alive ? mission.lead(me) : null;
  }

  /** What comes at whoever drives, if they do not see it: where it is, and how big the sign for it is. */
  private danger(
    spot: Spot,
  ): { readonly x: number; readonly y: number; readonly size?: number } | null {
    const { bout, me, time, arms, ears } = this.game;
    if (!bout || !me.alive || bout.over) return null;
    if (ears.on) {
      const { behind } = ears;
      if (!behind) return null;
      const { x, y, near, barks } = behind;
      return { x, y, size: GROWS.from + GROWS.by * near + GROWS.barks * barks };
    }
    if ((time * COMES.blinks) % 1 > 0.7) return null;
    const [shot, rolls] = [arms.comes(me), bout.great?.comes(me)];
    const great = rolls && rolls.in < COMES.from ? rolls : null;
    const it = shot && shot.in < COMES.arms ? shot : (great ?? bout.bone?.comes(me));
    if (!it) return null;
    const [u, v] = spot(it.x, it.y, 60);
    return u > 0.04 && u < 0.96 && v > 0 && v < 1 ? null : it;
  }

  draw(w: number, h: number, spot: Spot): void {
    this.lets();
    const danger = this.danger(spot);
    if (danger) this.points('beware', danger, w, h, spot, danger.size);
    const { time, bout } = this.game;
    const { tops } = this;
    /** One that would be there goes down for what is to be read there. */
    const keeps = (x: number, y: number): number => {
      const low = bout ? tops.read(x, y, TAKES.wide, TAKES.high) : 0;
      this.down += ((low && low + TAKES.high - y) - this.down) * DOWN.goes;
      return y + this.down;
    };
    let n = 0;
    for (const t of this.places) {
      if (n === MOST) break;
      const [u, foot] = spot(t.x, t.y, t.z);
      if (u < 0.02 || u > 0.98 || foot < 0 || foot > 1.04) continue;
      if (t.told) {
        n++;
        continue;
      }
      const beat = Math.sin(time * 6 + n) * 4;
      const x = u * w;
      // (home is so big that one sees it behind the arrow)
      const far = tops.words.top + UP.from + (this.under ? UP.keeps : 0);
      this.under = bout !== null && t.side === undefined && foot * h < far;
      if (this.under) {
        n++;
        const end = keeps(x, foot * h + UP.under + TAKES.high);
        // whoever is right before it is in the way
        const free = tops.lifts(x, end, TAKES.wide, TAKES.high) === end;
        if (free && !tops.signed(x, end, TAKES.wide, TAKES.high))
          this.ink.arrow('over', x, end - TAKES.high + beat, Math.PI);
        continue;
      }
      const [, top] = spot(t.x, t.y, t.z + t.high + 5);
      const down = Math.max(top * h, DOWN.least);
      // under what stands there, and not behind it
      const lies = tops.over(x, down, TAKES.wide, TAKES.high);
      const free = keeps(x, lies ? lies.bottom + TAKES.high : down);
      // over whoever is there already, as what they have is to be read, and so is what there is to be
      // had: if there is no room for it, this one is there again a moment later
      const y = bout ? tops.lifts(x, free, TAKES.wide, TAKES.high) : free;
      n++;
      if (y < free && (y < DOWN.least || tops.read(x, y, TAKES.wide, TAKES.high))) continue;
      if (tops.signed(x, y, TAKES.wide, TAKES.high)) continue;
      const is = bout ? (`over${t.side ?? ''}` as const) : 'goal';
      this.ink.arrow(is, x, y + beat);
    }
    if (n || danger) return;
    const { lead } = this;
    if (lead) this.points(bout ? `way${lead.side ?? ''}` : 'there', lead, w, h, spot);
  }

  /** Show the way to a place that is not in the picture. */
  private points(
    is: Arrow,
    to: { readonly x: number; readonly y: number },
    w: number,
    h: number,
    spot: Spot,
    size = 1,
  ): void {
    const { me, view, time } = this.game;
    // which way it is on the picture, which may have turned
    const [ex, ey] = [to.x - me.x, to.y - me.y];
    const a = view.behind ? view.chase.a : Math.PI / 2;
    // it looks down at a slant: up and down it things are nearer than they are
    const dx = ex * Math.sin(a) - ey * Math.cos(a);
    const dy = -(ex * Math.cos(a) + ey * Math.sin(a)) * 0.74;
    const far = Math.hypot(dx, dy) || 1;
    const [c, s] = [dx / far, dy / far];
    const beat = Math.sin(time * 8) * 5;
    const turned = Math.atan2(s, c) - Math.PI / 2;
    if (view.behind) {
      const [u, v] = spot(me.x, me.y, me.z);
      const r = Math.min(w, h) * ROUND.far;
      const long = ROUND.long * size + beat;
      const down = Math.max(ROUND.under * Math.min(w, h), s * (r * ROUND.flat + long));
      const y = v * h + down;
      this.ink.arrow(is, u * w + c * (r + long), Math.min(y, h - ROUND.low), turned, size);
      return;
    }
    const box = w < h ? UPRIGHT : ASIDE;
    const [x0, x1, y0, y1] = [box.left, w - box.right, box.top, h - box.bottom];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    // from the middle of what is free as far as its edge
    const k = Math.min((x1 - x0) / 2 / Math.abs(c || 1e-6), (y1 - y0) / 2 / Math.abs(s || 1e-6));
    this.ink.arrow(is, mx + c * (k + beat), my + s * (k + beat), turned);
  }
}
