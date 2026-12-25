import type { Renderer } from '../engine/renderer';
import { Lamps, LAMPS, SHOWS } from '../engine/lamps';
import type { Bout } from '../game/bout';
import type { Game } from '../game/game';
import { GARAGE } from '../game/garage';
import type { Vehicle } from '../game/vehicle';
import { DOGS } from '../models/dog';
import { worldOf } from '../world/worlds';
import { broad, coloursOf, FACE, face, INK, ink, Paper, type Mood } from './paper';

/** How often a second what is on the screens is made anew, and from where on one sees it. */
const RATE = 15;
const REACH = Math.hypot(LAMPS.wide, LAMPS.high) * (LAMPS.big / 2);
/** What comes or goes at one go is told from so many blocks on, and for so many seconds after the
 * last of them; how fast the number of them all goes up to what it is. */
const RUNS = { least: 15, over: 1.1, big: 200, up: 9 } as const;
/** Seconds a word is there for, and one after another on the long sides: the time, and what each has. */
const WORDS = 1.7;
const TURNS = { time: 5, counts: 4 } as const;
/** The last seconds are counted down. */
const LAST = 10;

/** The two colours of the bands that go across a picture. */
type Bands = readonly [number, number];
/** What a side has its picture in: as a rule, and as something is brought home; and its helmet. */
interface Paint {
  readonly bands: Bands;
  readonly glad: Bands;
  readonly helmet: string;
}
const PAINTS: readonly Paint[] = [
  {
    bands: [ink('#0b2c8f'), ink('#1240b8')],
    glad: [ink('#1f7bff'), ink('#0f55e0')],
    helmet: '#2f7fe0',
  },
  {
    bands: [ink('#9c3a00'), ink('#bd4c00')],
    glad: [ink('#e85a00'), ink('#c94700')],
    helmet: '#f07a12',
  },
];
/** The same where nobody has a side. */
const ALONE: Paint = {
  bands: [ink('#3a1f86'), ink('#4a2aa6')],
  glad: [ink('#8a5bff'), ink('#6d3df0')],
  helmet: '#8a4bd0',
};
/** While somebody helps themselves to what lies there, and before the end. */
const ALARM: Bands = [ink('#a80f1a'), ink('#d8202a')];
const NIGHT: Bands = [ink('#0c1430'), ink('#131d44')];
const DAWN: Bands = [ink('#ffb400'), ink('#ffd21f')];

/** What a side has: as it is, as it is told, and what came or went at one go, and until when. */
interface Tally {
  n: number;
  told: number;
  run: number;
  till: number;
  /** Whose dog is seen there: whoever last brought something home, by their place in the list. */
  who: number;
}

/**
 * What is on the big screens round an arena. Each home has one with a dog of its side on it and how
 * many blocks it has: it is beside itself when some are brought home, and when they are taken, and the
 * side that leads has a crown. On the long sides there are the time, both sides, and who was blown up.
 * Where all are for themselves it is about whoever leads. All of it is read off the round: nothing
 * here is ever asked for by it.
 */
export class Showing {
  private readonly papers: readonly Paper[];
  private readonly tallies: Tally[];
  private readonly brought: number[] = [];
  /** Who is blown up just now, and what is told of it. */
  private readonly gone = new Set<Vehicle>();
  private word = { says: '', till: 0 };
  private last = -1;
  /** Which of the pictures are to be seen. */
  private readonly seen: boolean[] = [];

  constructor(
    private readonly game: Game,
    private readonly bout: Bout,
    private readonly screens: Lamps,
  ) {
    this.papers = Array.from({ length: SHOWS }, (_, k) => new Paper(screens.sheet, Lamps.row(k)));
    this.tallies = Array.from({ length: bout.teams ? 2 : bout.brings.length }, (_, k) => ({
      n: 0,
      told: 0,
      run: 0,
      till: 0,
      who: bout.teams ? -1 : k,
    }));
  }

  /** Make them anew, if any is to be seen and it is time. */
  draw(r: Pick<Renderer, 'sees'>): void {
    const { screens, game, bout } = this;
    const { time } = game;
    const z = (LAMPS.high * LAMPS.big) / 2;
    const { seen } = this;
    let any = false;
    // whether one comes into the picture just now whose lamps are as they were when it was last there
    let late = false;
    for (let k = 0; k < SHOWS; k++) {
      const was = seen[k];
      const is = screens.all.some((s) => s.shows === k && r.sees(s.x, s.y, s.z + z, REACH));
      seen[k] = is;
      any ||= is;
      late ||= is && !was;
    }
    if (!any) return;
    if (!late && this.last >= 0 && time >= this.last && time - this.last < 1 / RATE) return;
    this.counts(this.last < 0 ? 1 : Math.max(0, time - this.last));
    this.last = time;
    screens.fresh = true;
    for (const [k, p] of this.papers.entries()) {
      // nobody sees what is on the others
      if (!seen[k]) continue;
      if (game.waiting && !game.podium) {
        if (k < 2) this.greets(p, k);
        else this.names(p);
      } else if (bout.over) this.ends(p);
      else if (bout.left < LAST) this.nearly(p);
      else if (k < 2) this.side(p, bout.teams ? k : bout.order[0]!);
      else this.long(p);
    }
  }

  // ---- what is told

  /** See what each has now, `dt` seconds after the last time. */
  private counts(dt: number): void {
    const { bout, game, tallies, brought, gone } = this;
    const { time, vehicles } = game;
    for (const [i, v] of vehicles.entries()) {
      if (bout.teams && (bout.brings[i] ?? 0) > (brought[i] ?? 0)) tallies[v.team]!.who = i;
      brought[i] = bout.brings[i] ?? 0;
      if (v.alive) gone.delete(v);
      else if (!gone.has(v)) {
        gone.add(v);
        this.word = { says: 'SMASH!', till: time + WORDS };
      }
    }
    for (const [k, s] of tallies.entries()) {
      const n = bout.score(k);
      const more = n - s.n;
      // what goes on for longer is one run, until it turns
      if (more) {
        if (time > s.till || Math.sign(more) !== Math.sign(s.run)) s.run = 0;
        const was = s.run;
        s.run += more;
        s.till = time + RUNS.over;
        if (was < RUNS.big && s.run >= RUNS.big && bout.teams)
          this.word = { says: 'JACKPOT!', till: time + WORDS };
      }
      s.n = n;
      s.told += (n - s.told) * Math.min(1, dt * RUNS.up);
      if (Math.abs(n - s.told) < 1) s.told = n;
    }
  }

  /** How many have come (or gone, less than nothing) at the go that is on just now. */
  private run({ run, till }: Tally): number {
    return this.game.time < till && Math.abs(run) >= RUNS.least ? run : 0;
  }

  private paint(k: number): Paint {
    return (this.bout.teams && PAINTS[k]) || ALONE;
  }

  // ---- what they show

  private bands(p: Paper, [a, b]: Bands, speed = 9): void {
    const on = Math.floor(this.game.time * speed);
    p.fill((x, y) => ((((x + y - on) % 24) + 24) % 24 < 12 ? a : b));
  }

  /** The dog of one of them, its left edge there. */
  private dog(p: Paper, x: number, who: number, helmet: string, mood: Mood, first = false): void {
    const { me, vehicles, time } = this.game;
    const { name } = vehicles[who] ?? me;
    const look = DOGS[GARAGE[name].dog] ?? DOGS.REX;
    // each of them looks about at a time of its own
    face(p, x, 0, coloursOf(look, helmet), mood, time + who * 1.7, first);
  }

  /** Whose dog is seen for a side: whoever brought the last blocks home, or the one here, or any. */
  private star(k: number): number {
    const { game, tallies, bout } = this;
    const { who } = tallies[k]!;
    if (who >= 0 || !bout.teams) return who;
    const { me, vehicles } = game;
    return vehicles.findIndex((v) => (me.team === k ? v === me : v.team === k));
  }

  /** One side's own: its dog and what it has, or what comes or goes just now. */
  private side(p: Paper, k: number): void {
    const { bout, tallies } = this;
    const s = tallies[k]!;
    const run = this.run(s);
    const { bands, glad, helmet } = this.paint(k);
    this.bands(p, run > 0 ? glad : run ? ALARM : bands, run ? 40 : 9);
    const first = !bout.even && bout.order[0] === k && s.n > 0;
    this.dog(p, 3, this.star(k), helmet, run > 0 ? 'cheers' : run ? 'gasps' : 'looks', first);
    const says = run ? `${run > 0 ? '+' : '-'}${Math.abs(run)}` : String(Math.round(s.told));
    const big = broad(says, 3) <= LAMPS.wide - FACE - 8 ? 3 : 2;
    const flashes = run > 0 && Math.floor(this.game.time * 6) & 1;
    p.word(says, (FACE + 4 + LAMPS.wide) / 2, 14, big, flashes ? INK.gold : INK.white);
  }

  /** The long sides': the time and what both have, one after the other, and what there is to shout. */
  private long(p: Paper): void {
    const { bout, game, word, tallies } = this;
    const { time } = game;
    if (time < word.till) {
      this.bands(p, DAWN, 40);
      p.word(word.says, LAMPS.wide / 2, 14 + (Math.floor(time * 8) & 1), 2, INK.white);
      return;
    }
    const shows = time % (TURNS.time + TURNS.counts);
    if (shows < TURNS.time || !bout.teams) {
      this.bands(p, NIGHT);
      this.halves(p, 32);
      const left = Math.ceil(bout.left);
      const says = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      p.word(says, LAMPS.wide / 2, 14, 3, bout.late ? INK.gold : INK.white);
      return;
    }
    this.halves(p, 0);
    for (const [k, s] of tallies.entries()) {
      const first = bout.order[0] === k && !bout.even;
      p.word(String(s.told | 0), 33 + k * 66, 14, 2, first ? INK.gold : INK.white);
    }
  }

  /** A dog of each side at each end, with the ground of theirs behind them, `mid` lamps left free in
   * the middle; or no dogs, and all of it those two. */
  private halves(p: Paper, mid: number): void {
    const { bout } = this;
    const ends = bout.teams ? [0, 1] : [bout.order[0]!, bout.order[0]!];
    for (const [i, k] of ends.entries()) {
      const { bands, helmet } = this.paint(k);
      const half = LAMPS.wide / 2;
      for (let y = 0; y < LAMPS.high; y++) {
        // the border leans
        const to = mid ? half - mid - (y >> 2) : half + 4 - (y >> 2);
        for (let x = 0; x < (i ? LAMPS.wide - to : to); x++)
          p.dot(i ? LAMPS.wide - 1 - x : x, y, bands[(x >> 3) & 1]!);
      }
      if (!mid) continue;
      const run = this.run(this.tallies[k]!);
      const mood = run > 0 ? 'cheers' : run ? 'gasps' : 'looks';
      this.dog(p, i ? LAMPS.wide - FACE - 1 : 1, this.star(k), helmet, mood);
    }
  }

  /** Before it begins: a dog that says hello. */
  private greets(p: Paper, k: number): void {
    const { game } = this;
    const { bands, helmet } = this.paint(k);
    this.bands(p, bands);
    const barks = (game.time + k * 1.3) % 2.6 < 0.9;
    this.dog(p, 3, this.star(k), helmet, barks ? 'cheers' : 'looks');
    if (barks) p.word('WOOF', (FACE + 4 + LAMPS.wide) / 2, 14, 3, INK.white);
    else p.word('FETCH', (FACE + 4 + LAMPS.wide) / 2, 14, 3, INK.gold);
  }

  /** The same on the long sides: what this place is called. */
  private names(p: Paper): void {
    const says = worldOf(this.game.world.name).title.toUpperCase();
    this.bands(p, NIGHT);
    p.word(says, LAMPS.wide / 2, 14, broad(says, 2) > LAMPS.wide ? 1 : 2, INK.gold);
  }

  /** The last seconds, as big as there is room for. */
  private nearly(p: Paper): void {
    const { left } = this.bout;
    const full = left % 1 > 0.65;
    this.bands(p, full ? DAWN : ALARM, 40);
    p.word(String(Math.ceil(left)), LAMPS.wide / 2 + 1, 14, 4, full ? INK.black : INK.white);
    for (const [i, x] of [3, LAMPS.wide - FACE - 3].entries()) {
      const k = this.bout.teams ? i : this.bout.order[0]!;
      this.dog(p, x, this.star(k), this.paint(k).helmet, 'gasps');
    }
  }

  /** It is over: whoever has won, on all of them, once that is known. */
  private ends(p: Paper): void {
    const { bout, game } = this;
    if (!game.stacks?.won) {
      this.bands(p, DAWN, 40);
      p.word(game.stacks ? 'WHO?' : 'TIME!', LAMPS.wide / 2, 14, 3, INK.white);
      return;
    }
    const k = bout.order[0]!;
    const { glad, helmet } = this.paint(k);
    const right = (FACE + 4 + LAMPS.wide) / 2;
    if (bout.even) {
      this.bands(p, DAWN, 40);
      p.word('DRAW', LAMPS.wide / 2, 14, 3, INK.white);
      return;
    }
    this.bands(p, glad, 40);
    this.dog(p, 3, this.star(k), helmet, 'cheers', true);
    const who = bout.teams ? ['BLUE', 'ORANGE'][k]! : game.called(game.vehicles[k]!);
    const says = game.time % 1.8 < 1 ? who.toUpperCase().slice(0, 8) : 'WINS!';
    p.word(says, right, 14, broad(says, 3) <= LAMPS.wide - FACE - 6 ? 3 : 2, INK.white);
  }
}
