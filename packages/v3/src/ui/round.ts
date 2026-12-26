import { TEAMS, type Bout } from '../game/bout';
import { GARAGE } from '../game/garage';
import type { Game } from '../game/game';
import type { Vehicle } from '../game/vehicle';
import type { Spot } from '../game/view';
import type { Clear } from './clear';
import { $ } from './dom';
import { Haul } from './haul';
import { tint, WHITE, type Ink } from './ink';
import { APART, Room } from './room';
import { Score } from './score';
import { Counts } from './sums';
import { Tag, worth, type Badge, type Has } from './tag';

/** How far off somebody still has a mark. How much a rival has is told of those who are near, and where
 * two sides play from so many cubes on (`rich`) from anywhere: that is what there is to be had. Fewer than
 * `least` never are, and one of whom it is told has to get so much further off first (`keeps`), or it
 * would come and go. Whoever has the golden bone, what was one's own or the most of all is told of from
 * anywhere. */
const SEES = { far: 1300, near: 620, rich: 400, least: 25, keeps: 1.2 } as const;
/** Where everyone is for themselves whoever has the most has a crown: one with so many cubes at the least,
 * and another one only once they have so much more than whoever has it now. There is no home to hear a tune
 * at: whoever plays here hears as much of it as so many blocks are worth when the crown comes to them, and
 * not again within so many seconds. */
const LEADS = { least: 200, more: 1.04, tune: 100, rests: 10 } as const;
/** How big what stands over somebody is, near by and far off, and how far off that is. */
const SIZES = { near: 1, far: 0.72, by: 1300 } as const;
/** The same for what a hoard is worth, how much room that takes and how far from the top of the page it
 * stays; and how far from the middle of that it is before it stands at its other side. */
const HOARD = { near: 1.35, far: 0.9, wide: 56, high: 30, top: 46, turns: 50 } as const;
/** How far it stands over all that is on a vehicle. */
const OVER = 5;
/** What is round whoever a rocket or a glove would go for: four corners, how far out they are and how
 * long and thick, with a light edge about it; how much smaller it gets, and how often a second, or one
 * would not see it over all that goes on. */
const AIM = { out: 31.2, long: 16.8, thick: 6, edge: 2.4, beats: 0.14, every: 0.87 } as const;
const [red, white] = [tint('#ff2f3f'), tint(WHITE)];

/** Who is told of first, and drawn last: whoever has something, then whoever has the most, and then
 * whoever is nearer. */
const FIRST = { bone: 0, mine: 1, none: 2 } as const;
const before = (a: Tagged, b: Tagged): number =>
  FIRST[a.has ?? 'none'] - FIRST[b.has ?? 'none'] ||
  Number(b.leads) - Number(a.leads) ||
  a.far - b.far;

/** Whose it is, by the place in the list, as whoever is back after being blown up is there in another
 * vehicle; and which one that is now, and how far off. */
interface Tagged {
  readonly tag: Tag;
  readonly who: number;
  v: Vehicle;
  far: number;
  has: Has;
  /** Whether they have the most of all, where everyone is for themselves. */
  leads: boolean;
  /** Where on the page it stands. */
  x: number;
  y: number;
}

/** Whoever has the most of so many, by what each has: `was` had it last (-1: nobody), and keeps it until
 * another one has clearly more. */
export function leader(all: number, has: (k: number) => number, was: number): number {
  let [best, most] = [was, was < 0 ? LEADS.least : has(was) * LEADS.more];
  for (let k = 0; k < all; k++) if (has(k) > most) [best, most] = [k, has(k)];
  return best;
}

/** What each of those with a job has in its mark. */
const BADGES = { hunter: 'horns', thief: 'mask', guard: 'shield' } as const;
function badge(game: Game, v: Vehicle): Badge | null {
  if (game.feud?.foe === v) return 'horns';
  const job = game.bout?.jobs.of(v);
  return job ? BADGES[job] : null;
}

/**
 * What lies over the picture of a round in an arena: what both sides have and how long it goes on
 * (score.ts), what one carries oneself (haul.ts), one mark over each of the others (tag.ts), and whom
 * what came out of a crate would go for.
 */
export class Round {
  private readonly score: Score;
  private readonly haul: Haul;
  private readonly counts: Counts;
  /** One for each of them but the one here, those who are told of before others first. */
  private tags: Tagged[] = [];
  private side = 1;
  /** Whoever has the most where everyone is for themselves, by the place in the list; -1: nobody yet. */
  private most = -1;
  /** When it was whoever plays here the last time, by the clock of the game. */
  private led = -Infinity;
  private readonly room: Room;
  /** Which round they are of. */
  private of: Bout | null = null;

  constructor(
    private readonly game: Game,
    private readonly tops: Clear,
    private readonly ink: Ink,
  ) {
    this.score = new Score(ink, tops);
    this.haul = new Haul(game, ink, tops);
    this.counts = new Counts(game, ink, tops);
    this.room = new Room(tops);
  }

  /** Another round, or none: nothing of the old one is left. */
  private begins(bout: Bout | null): void {
    this.of = bout;
    this.tags = [];
    [this.most, this.led] = [-1, -Infinity];
    for (const q of ['#score', '#haul']) $(q).hidden = !bout;
    $('#score').classList.toggle('solo', Boolean(bout && !bout.teams));
    if (!bout) return;
    const { game, ink, score, haul } = this;
    score.begins(bout, game.me.team, game.calms);
    haul.begins(bout);
    this.tags = game.vehicles.flatMap((v, who) => {
      if (v === game.me) return [];
      const color = bout.teams ? TEAMS[v.team]!.color : GARAGE[v.name].color;
      const name = v.driven ? game.called(v) : '';
      const tag = new Tag(ink, name, color, v.team === game.me.team, badge(game, v));
      return [{ tag, who, v, far: 0, has: null, leads: false, x: 0, y: 0 }];
    });
    this.counts.knows(game.vehicles.map((v) => game.called(v)));
  }

  /** `all`: also what need not be as new as the picture. */
  draw(w: number, h: number, spot: Spot, all: boolean): void {
    const { bout } = this.game;
    const anew = bout !== this.of;
    if (anew) this.begins(bout);
    if (!bout) return;
    if (all) {
      this.score.stands(bout, this.game.me.team);
      this.haul.stands(bout);
      if (!bout.teams) this.crowns(bout);
    }
    this.names(w, h, spot);
    this.counts.draw(w, h, spot, all);
    this.locks(w, h, spot);
    this.score.draw(bout);
    this.haul.draw();
  }

  /** Who has the most of all; and the first line of the tune for whoever plays here as that is them. */
  private crowns(bout: Bout): void {
    const { game, most, led } = this;
    this.most = leader(game.vehicles.length, (k) => bout.score(k), most);
    if (game.vehicles[this.most] !== game.me) return;
    this.led = game.time;
    if (this.most !== most && game.time > led + LEADS.rests)
      game.noise('home', game.me.x, game.me.y, 1, LEADS.tune);
  }

  private names(w: number, h: number, spot: Spot): void {
    const { game, tags, room } = this;
    const { me } = game;
    const { bone, robber } = game.bout!;
    for (const t of tags) {
      const v = (t.v = game.vehicles[t.who]!);
      t.far = Math.hypot(v.x - me.x, v.y - me.y);
      t.has = v === bone?.holder ? 'bone' : v === robber && me.alive ? 'mine' : null;
      t.leads = t.who === this.most;
    }
    tags.sort(before);
    room.clears(w);
    this.worth(w, h, spot);
    for (const it of tags) {
      const { tag, v, far, has, leads } = it;
      const pile = v.load?.n ?? 0;
      const near = has !== null || leads || far < SEES.near * (tag.tells ? SEES.keeps : 1);
      const told = !tag.friend && has !== 'bone' && (near || game.bout!.teams);
      const n = told && pile >= (near ? SEES.least : SEES.rich) ? pile : 0;
      // where the others are who play is seen from anywhere
      if (!v.alive || (far > SEES.far && !n && !v.driven && !has && !leads)) {
        tag.hide();
        continue;
      }
      const top = Math.max(v.high, v.load?.box[3] ?? 0, game.finery.top(v));
      const golden = has === 'bone' ? bone!.top - v.z : 0;
      const [u, t] = spot(v.x, v.y, v.z + Math.max(top, golden) + OVER);
      const x = u * w;
      const size = SIZES.far + (SIZES.near - SIZES.far) * Math.max(0, 1 - far / SIZES.by);
      const mark = tag.knows(size, n, has, leads);
      const was = n ? tag.tells : tag.seen;
      const first = has === 'bone' || leads;
      let y = room.foot(mark, x, t * h, was ? 1 : APART.again, first);
      let tells = n > 0;
      // whose side they are on says the most: there may be room for that and not for what they have
      if (y < 0 && n) {
        y = room.foot(tag.knows(size, 0, has), x, t * h, tag.seen ? 1 : APART.again);
        tells = false;
      }
      if (u < -0.02 || u > 1.02 || t < -0.1 || t > 1 || y < 0) {
        tag.hide();
        continue;
      }
      tag.seen = true;
      tag.tells = tells;
      [it.x, it.y] = [x, y];
      room.takes(x, y, tag);
    }
    const { marks } = this.tops;
    marks.length = 0;
    for (let i = tags.length - 1; i >= 0; i--) {
      const { tag, x, y } = tags[i]!;
      if (!tag.seen) continue;
      tag.put(x, y);
      marks.push(x, y, tag.wide, tag.high);
    }
  }

  /** What there is to be had of something great that is up there: nothing else is told where that is. */
  private worth(w: number, h: number, spot: Spot): void {
    const { me, bout } = this.game;
    const has = bout!.over ? null : bout!.great?.hoard;
    const { sign } = this.tops;
    sign.told = false;
    if (!has) return;
    const [u, t] = spot(has.x, has.y, has.z);
    if (u < 0 || u > 1 || t > 1) return;
    const far = Math.hypot(has.x - me.x, has.y - me.y);
    const size = HOARD.far + (HOARD.near - HOARD.far) * Math.max(0, 1 - far / SIZES.by);
    const [x, top] = [u * w, t * h];
    // under what stands there and what is told now, and not behind it
    const { tops } = this;
    const under = (x: number, y: number): number => {
      const { bottom = 0 } = tops.over(x, y, HOARD.wide, HOARD.high) ?? {};
      const words = Math.abs(x - w / 2) < tops.wide + APART.words + HOARD.wide ? tops.low : 0;
      return Math.max(y, Math.max(bottom, words) + HOARD.high);
    };
    let y = under(x, Math.max(top, HOARD.top));
    // but it does not lie over the thing itself then: it goes to its side
    if (Math.abs(x - w / 2) > HOARD.turns) this.side = x < w / 2 ? -1 : 1;
    const reach = (spot(has.x, has.y, has.z - has.r)[1] - t) * h + HOARD.wide * size;
    const out = x + this.side * reach * Math.min(1, (y - top) / HOARD.high);
    const at = Math.max(HOARD.wide, Math.min(w - HOARD.wide, out));
    y = under(at, y);
    worth(this.ink, at, y, size, has.n);
    sign.told = true;
    [sign.x, sign.y] = [at, y];
    [sign.wide, sign.high] = [HOARD.wide * size, HOARD.high * size];
    this.room.takes(at, y, sign);
  }

  /** Whoever a rocket or a glove would go for has corners round it. */
  private locks(w: number, h: number, spot: Spot): void {
    const { game, ink } = this;
    const { me } = game;
    const to = me.alive && !game.waiting && !game.bout!.over ? me.prey : null;
    if (!to?.alive) return;
    const [u, t] = spot(to.x, to.y, to.z + to.spec.mid);
    if (u <= 0 || u >= 1 || t <= 0 || t >= 1) return;
    const far = Math.hypot(to.x - me.x, to.y - me.y);
    const size = Math.max(0.45, Math.min(1.5, 260 / (far + 90)));
    const { signs, time } = ink;
    const beats = 1 - (AIM.beats / 2) * (1 - Math.cos(time * AIM.every * Math.PI * 2));
    signs.at(u * w, t * h, size * beats);
    const { out, long, thick, edge } = AIM;
    for (const [more, color] of [
      [edge, white],
      [0, red],
    ] as const) {
      const [wide, half] = [long + thick / 2 + more, thick / 2 + more];
      for (const x of [-1, 1])
        for (const y of [-1, 1]) {
          // from its corner inwards, across and down
          const [x0, y0] = [x * (out + half), y * (out + half)];
          const [x1, y1] = [x0 - x * wide, y0 - y * wide];
          const [x2, y2] = [x0 - x * half * 2, y0 - y * half * 2];
          signs.box(Math.min(x0, x1), Math.min(y0, y2), wide, half * 2, 0, color);
          signs.box(Math.min(x0, x2), Math.min(y0, y1), half * 2, wide, 0, color);
        }
    }
  }
}
