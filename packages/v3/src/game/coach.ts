import { turn } from '../world/course';
import type { Rules } from '../world/pitch';
import { COMES } from './bone';
import { TEAMS, type Bout } from './bout';
import type { Game } from './game';
import { STARTS } from './starts';
import type { New, Unpacked } from './unpacks';
import type { Wonder } from './wonder';

/** Seconds one of the things there are to know stands there at the most, and at the least, so that it
 * can be read by one who has done it by then; and seconds in between with nothing said. */
const STANDS = { most: 5, least: 1.8, rests: 5.5 } as const;
/** Where rounds are easy to follow (`Game.calms`) there are no more than so many of them in a round, so
 * that it takes a few rounds to hear all there is, and so long in between; and these come right after the
 * first few, as that is what it is all about. */
const CALM = { most: 6, rests: 9, soon: ['ram', 'raid'] } as const;
/** One that was told so many times and never done is let be. */
const TIMES = 2;
/** Of how many cubes there is enough to bring home, and how many it takes to have got the knack. */
const LOADED = 150;
const SOME = 25;
/** How far off somebody is worth being told about, and how many cubes they have at the least. */
const NEAR = { far: 460, side: 0.7, has: 80 } as const;
/** From how much is left in the tank on one is told where there is more. */
const EMPTY = 0.12;
/** With so few seconds left nothing is told any more: the line at the top is for the count. */
const LATE = 13;
/** What the great things of an arena are there for is told as one has them before one's nose: from so
 * many seconds after the start on, so near, and so far to the side of it at the most. As one is soon
 * past them that waits for no more than so many seconds after what was told before. `after` so many
 * seconds it is told from further off, and what else there is to know of them, one thing after another. */
const GREAT = {
  ...{ from: 8, near: 700, side: 0.7, rests: 1 },
  ...{ after: 40, far: 1500, next: 24 },
} as const;
/** From how many seconds after the start on one is told how to throw, whoever is there to be hit; and what
 * one's own vehicle can do: that far before the start as well, with nothing to do yet but to read. */
const THROWS = 24;
/** And on the road of one's own blocks: as soon as there are cans up in the air right ahead, or else from so
 * many seconds on. */
const PAVES = 45;
const OWN = { before: 1.5, after: 8 } as const;

/** What hands press for it, if that is more than to drive: JUMP two times, JUMP and then BOOST for as long as
 * one likes (once up there `on`, that alone), or the ring for what is out of a crate and for one's own trick.
 * One sees it done on the buttons themselves meanwhile (ui/ghost.ts). */
export type Press = 'twice' | 'holds' | 'on' | 'ring';

/** One thing there is to know. */
interface Lesson {
  readonly id: string;
  readonly says: string;
  /** In which of the ways to play it is told, if not in both. */
  readonly only?: Rules;
  /** Whether there is a use for it now. */
  readonly when: (game: Game, bout: Bout) => boolean;
  /** What goes up once they do it, by so much. */
  readonly counts?: (game: Game, bout: Bout) => number;
  readonly by?: number;
  /** From when on there is no more use for it, however long it has stood there. */
  readonly until?: (game: Game) => boolean;
  /** It cannot wait, whatever was told right before it. */
  readonly now?: true;
  readonly press?: Press;
}

/** Who is right ahead, near by, and has something. */
const ahead = (game: Game, bout: Bout, has: number): boolean => {
  const { me, vehicles } = game;
  return vehicles.some((o) => {
    if (!o.alive || o.safe > 0 || !bout.foes(me, o) || o.load!.n < has) return false;
    const [dx, dy] = [o.x - me.x, o.y - me.y];
    if (Math.hypot(dx, dy) > NEAR.far || bout.housed(o, o.x, o.y)) return false;
    return Math.abs(turn(me.a, Math.atan2(dy, dx))) < NEAR.side;
  });
};
const mine = ({ vehicles, me }: Game): number => vehicles.indexOf(me);
const loaded = ({ me }: Game): number => me.load?.n ?? 0;

/** Whether there is a golden bone to be had, and for long enough yet to read of it. */
const bone = ({ bone: b }: Bout): boolean =>
  b?.free === true && (b.state !== 'comes' || b.t < COMES.takes - STANDS.least);

/** What one cannot do without, in the order in which it is told: of two there is a use for the first
 * is. How one drives is told by the thumb or by the keys. */
const FIRST: readonly Lesson[] = [
  {
    id: 'drive',
    says: '',
    when: () => true,
    counts: ({ me, race }) => Number(race.clock > 1 && me.speed > 90),
  },
  {
    // (of what is let go at them the news tell, while that is there)
    id: 'bark',
    says: 'Your dog barks ONCE: JUMP!',
    now: true,
    when: ({ ears }) => ears.barks,
    counts: ({ ears }) => ears.ducked,
  },
  {
    id: 'smash',
    says: 'Smash things: the blocks fly to you',
    // (whoever has done it already knows)
    when: ({ race, deeds }) => race.clock > 0 && deeds.of('got') < SOME,
    counts: ({ deeds }) => deeds.of('got'),
    by: SOME,
  },
  {
    id: 'home',
    says: `Bring your blocks home: into the ${TEAMS[0].name} dome`,
    only: 'teams',
    now: true,
    when: (game) => loaded(game) >= LOADED,
    counts: (game, { brings }) => brings[mine(game)] ?? 0,
    by: SOME,
  },
  {
    id: 'bone',
    says: 'The golden bone is worth 2,000 at home: grab it',
    only: 'teams',
    when: (_, bout) => bone(bout),
    counts: (_, { bone }) => bone?.mine ?? 0,
    until: ({ bout }) => !bout?.bone?.free,
  },
  {
    id: 'bone alone',
    says: 'The golden bone drops blocks while you hold it',
    only: 'solo',
    when: (_, bout) => bone(bout),
    counts: (_, { bone }) => bone?.mine ?? 0,
    until: ({ bout }) => !bout?.bone?.free,
  },
  {
    id: 'pile',
    says: 'The biggest pile at the end wins',
    only: 'solo',
    when: (game) => loaded(game) >= LOADED / 2,
  },
];
/** And what somebody is told besides in the very first round of theirs: whose blocks can be had as well,
 * and what for. */
const AFTER: readonly Lesson[] = [
  {
    id: 'prey',
    says: `Smash into ${TEAMS[1].name}: their blocks fly to you`,
    now: true,
    when: (game, bout) => bout.teams && ahead(game, bout, NEAR.has),
    counts: ({ deeds }) => deeds.of('stolen'),
    by: SOME,
  },
  {
    id: 'more',
    says: 'Most blocks at home wins: go and get more',
    only: 'teams',
    when: (game, { brings }) => (brings[mine(game)] ?? 0) > LOADED && loaded(game) < LOADED,
  },
];
/** What the make one drives can do and no other: once for each of them, while the button is for that. */
const own = ({ me, race }: Game, { tricks }: Bout): Lesson[] => {
  const row = tricks.first(me) ? tricks.row(me) : null;
  if (!row) return [];
  const says = `Yellow ring: ${row.called} ${row.tip}`;
  const when = (): boolean =>
    tricks.ready(me) && (race.clock < -OWN.before || race.clock > OWN.after || tricks.apt(me));
  const counts = (): number => Number(!tricks.ready(me));
  return [{ id: row.kind, says, press: 'ring', when, counts }];
};
/** Then what one does with one's blocks, and with what is out of a crate. */
const NEXT: readonly Lesson[] = [
  {
    id: 'shoot',
    says: 'Someone in the red corners? Press the yellow ring',
    press: 'ring',
    when: ({ me }) => me.special !== null && me.prey !== null,
    counts: ({ me }) => -(me.special?.left ?? 0),
  },
  {
    id: 'throw',
    says: 'JUMP twice: THROW your blocks, they come back',
    press: 'twice',
    when: (game, bout) =>
      bout.throws.may(game.me) && (game.race.clock > THROWS || ahead(game, bout, NEAR.has)),
    counts: (_, { throws }) => throws.mine,
  },
];
/** And what comes after the great thing of the arena. */
const THEN: readonly Lesson[] = [
  {
    id: 'start',
    says: 'Press BOOST right at GO: you shoot off',
    when: ({ race }) => race.clock < -1.5,
    counts: ({ starts, me }) => Number(starts.has(me)),
    until: ({ race }) => race.clock > STARTS.after,
  },
  {
    id: 'ram',
    says: 'Crash into someone HARD: their blocks fly to you',
    when: (game, bout) => ahead(game, bout, NEAR.has),
    counts: ({ deeds }) => deeds.of('stolen'),
    by: SOME,
  },
  {
    id: 'raid',
    says: 'Crash into THEIR planet: take a chunk of it',
    only: 'teams',
    when: (game, { brings, planets }) =>
      Boolean(brings[mine(game)]) &&
      loaded(game) < LOADED &&
      planets.some((p) => p.k !== game.me.team && p.n > LOADED),
    counts: (_, { sums }) => sums.all.got.raided,
    by: SOME,
  },
  {
    id: 'cans',
    says: 'Yellow cans fill your BOOST',
    when: ({ me }) => me.boost < EMPTY,
    counts: ({ me }) => me.boost,
    by: 0.4,
  },
  {
    id: 'crates',
    says: 'Violet crates hold weapons',
    when: ({ me, race }) => me.special === null && race.clock > 20,
    counts: ({ me }) => Number(me.special !== null),
  },
  {
    id: 'hot',
    says: 'Hit someone at full BOOST: you blow them up',
    when: (game, bout) => game.me.boost > 0.5 && ahead(game, bout, 0),
    counts: ({ deeds }) => deeds.of('wreck'),
  },
  {
    id: 'flip',
    says: 'JUMP twice to FLIP right into them',
    press: 'twice',
    when: (game, bout) =>
      !game.world.air.slams &&
      !bout.throws.may(game.me) &&
      game.race.clock > 45 &&
      ahead(game, bout, 0) &&
      game.me.ahead > 200,
    counts: ({ me }) => Number(me.flips > 0),
  },
  {
    id: 'leash',
    says: 'Your mate is on a LEASH: catch things with it',
    only: 'teams',
    when: ({ me }, { leashes }) => Boolean(leashes?.of(me)),
  },
  {
    // (that mark is over nobody else: round.ts)
    id: 'thief',
    says: 'Pink mark: a thief with YOUR blocks. Hit it!',
    now: true,
    when: (_, { robber }) => robber !== null,
    counts: (_, { sums }) => sums.all.got.back,
    by: SOME,
  },
  {
    id: 'road',
    says: 'JUMP, then hold BOOST: your blocks become a road',
    press: 'holds',
    when: (game, bout) => {
      const { me } = game;
      if (bout.roads.none || loaded(game) < LOADED || me.boost < 0.7) return false;
      if (game.race.clock < PAVES && !bout.cans.ahead(me)) return false;
      return bout.bone?.holder !== me && !bout.domed(me, me.x, me.y);
    },
    counts: ({ me }) => Number(me.road !== null),
  },
  {
    id: 'slam',
    says: 'JUMP, then press again: you SLAM down on them',
    press: 'twice',
    when: ({ world, race }) => world.air.slams && race.clock > 14,
    counts: ({ me }) => Number(me.slams > 0),
  },
];
/** What whoever has done it knows, told or not: each of these counts from nothing in every round. What
 * takes a button nobody knows by having pressed that once. */
const DRIVEN = ['ram', 'raid', 'hot'];
const DONE = [...FIRST, ...AFTER, ...THEN.filter(({ id }) => DRIVEN.includes(id))].filter(
  (l) => l.counts && l.id !== 'drive',
);
/** What was in a present is told as soon as that is open, and in the round that brings it nothing else that
 * is new (unpacks.ts). What says by itself what to do with it needs no words here. */
const UNWRAPPED: Readonly<Record<New, (game: Game, bout: Bout) => readonly Lesson[]>> = {
  bone: () => [],
  trick: (game, bout) =>
    own(game, bout).map((l) => ({ ...l, now: true, when: () => bout.tricks.ready(game.me) })),
  arms: () => [
    {
      id: 'missile',
      says: 'A MISSILE! Point at somebody, press the yellow ring',
      press: 'ring',
      now: true,
      when: ({ me }) => me.special !== null,
      counts: ({ me }) => -(me.special?.left ?? 0),
    },
    ...THEN.filter((l) => l.id === 'crates'),
  ],
  // (and the others have their jobs from then on: jobs.ts)
  leash: () =>
    THEN.filter((l) => l.id === 'leash' || l.id === 'thief').map((l) => ({ ...l, now: true })),
  road: () => THEN.filter((l) => l.id === 'road').map((l) => ({ ...l, now: true })),
  throw: () => NEXT.filter((l) => l.id === 'throw').map((l) => ({ ...l, now: true })),
  change: () => [],
};
/** What is told now: since when, and how much there was of what they are to do. */
interface Told {
  readonly lesson: Lesson;
  readonly at: number;
  readonly from: number;
}

/**
 * Tells whoever drives here how a round works: one thing at a time, once there is a use for it, and
 * never again after they have done it. So a new one has little to read, and one who has played a few
 * rounds nothing at all. Only to be read: no rule asks for it.
 */
export class Coach {
  /** Whether they have a gamepad in their hands. */
  pad = false;
  /** Whether a word on who is after them stands there as they set out: there is one thing to read at a time. */
  dared = false;
  /** What hands press for what is told right now. */
  press: Press | null = null;
  /** How much of the game they have unpacked. With friends all of it is there from the start, but they are
   * told of one new thing a round all the same. */
  far: () => Unpacked = () => this.game.box;
  private of: Bout | null = null;
  private told: Told | null = null;
  private rests = 0;
  /** Whether what is on for all of them was read by now, and since when it stood there. */
  private read = false;
  private stood = 0;
  /** What was told in this round, and how often what they never did was told in all. */
  private readonly now = new Set<string>();
  private readonly times = new Map<string, number>();

  constructor(
    private readonly game: Game,
    /** What they know, by their ids: it is added to, and `learns` is told. */
    private readonly knows: Set<string>,
    private readonly learns: () => void = () => undefined,
  ) {}

  /** Somebody else drives now: nothing was told to them yet. */
  anew(knows: readonly string[]): void {
    this.knows.clear();
    for (const id of knows) this.knows.add(id);
    this.times.clear();
    this.of = null;
  }

  /** What there is to be read now, or nothing. `hush`: big news stands there and has that place to
   * itself, but for what the great thing of an arena asks for. */
  says(keys: boolean, hush = false): string {
    const { game } = this;
    this.press = null;
    const { bout, race } = game;
    if (bout !== this.of) {
      this.of = bout;
      this.told = null;
      this.now.clear();
      this.rests = -9;
    }
    if (!bout || bout.over) return '';
    this.notes(bout);
    const { clock } = race;
    // what the great thing of an arena asks for now comes before all else, then what is on for all of
    // them: that once, and not for a moment more after they were blown up
    const { me, calms } = game;
    const { alive } = me;
    const all = bout.twists.urges;
    if (!all) this.stood = clock;
    const long = calms && clock > this.stood + STANDS.most;
    this.read = all !== '' && (this.read || !alive || long);
    const great = (alive && bout.great?.urges) || '';
    const now = great || (alive && !this.read ? all : '');
    if (now || !alive) {
      // what was told until then is not told once more after it
      if (this.told) [this.told, this.rests] = [null, clock + this.pause];
      return hush ? (calms ? '' : great) : now;
    }
    // nobody learns anything new in the last seconds
    if (bout.left < LATE) return '';
    if (hush) {
      this.stops(clock);
      return '';
    }
    if (this.told) this.goes(this.told, clock, bout);
    if (!this.told) this.finds(clock, bout);
    if (!this.told) return '';
    const { id, says, press = null } = this.told.lesson;
    // (up there JUMP is another button already, and would throw all of it away)
    this.press = press === 'holds' && bout.roads.may(me) ? 'on' : press;
    // (whoever plays with friends may be on the other side; alone everybody is one of their own)
    if (id !== 'drive')
      return bout.teams ? says.replace(TEAMS[0].name, TEAMS[me.team]!.name) : says;
    if (this.pad) return 'Right trigger drives, left stick steers';
    return keys ? 'Drive with the arrows or W A S D' : 'Left thumb: point where you want to go';
  }

  /** Whoever did it by themselves, or a while after it was told, is not told once more. */
  private notes(bout: Bout): void {
    for (const { id, counts, by = 1 } of DONE) {
      if (!this.knows.has(id) && counts!(this.game, bout) >= by) this.learnt(id);
    }
  }

  private learnt(id: string): void {
    if (this.knows.has(id)) return;
    this.knows.add(id);
    this.learns();
  }

  /** What is told makes room; what did not stand there for long enough to be read comes again. */
  private stops(clock: number): void {
    const { told, now } = this;
    if (!told) return;
    if (clock - Math.max(told.at, 0) >= STANDS.least) return this.ends(told, false, clock);
    now.delete(told.lesson.id);
    this.told = null;
  }

  /** What is told is over once they have done it, or after a while. */
  private goes(told: Told, clock: number, bout: Bout): void {
    const { lesson, at, from } = told;
    const { counts, by = 1 } = lesson;
    const done = counts !== undefined && counts(this.game, bout) - from >= by;
    // (how one drives is of use once one can)
    const for_ = clock - (lesson.id === 'drive' ? Math.max(at, 0) : at);
    const over = lesson.until?.(this.game) ?? false;
    // (what nobody had the time to read comes again)
    if (over && !done) return this.stops(clock);
    if (over || (for_ >= STANDS.least && (done || for_ >= STANDS.most)))
      this.ends(told, done, clock);
  }

  private ends({ lesson: { id, counts } }: Told, done: boolean, clock: number): void {
    const times = (this.times.get(id) ?? 0) + 1;
    this.times.set(id, times);
    this.told = null;
    this.rests = clock + (id === 'drive' ? 0 : this.pause);
    if (done || !counts || times >= TIMES) this.learnt(id);
  }

  /** Seconds in between with nothing said. */
  private get pause(): number {
    return this.game.calms ? CALM.rests : STANDS.rests;
  }

  private finds(clock: number, bout: Bout): void {
    const { game, knows, now, rests } = this;
    if (clock < rests - this.pause + GREAT.rests || (this.dared && clock < 0)) return;
    if (game.calms && now.size >= CALM.most) return;
    const fits = (l: Lesson): boolean =>
      !knows.has(l.id) &&
      !now.has(l.id) &&
      (!l.only || l.only === bout.rules) &&
      (l.now === true || clock > rests) &&
      l.when(game, bout);
    const lesson = this.all(clock, bout).find(fits);
    if (!lesson) return;
    now.add(lesson.id);
    this.told = { lesson, at: clock, from: lesson.counts?.(game, bout) ?? 0 };
  }

  /** All there is to be told in this round, what comes first before the rest. */
  private all(clock: number, bout: Bout): readonly Lesson[] {
    const { game } = this;
    const { lacks, wraps } = this.far();
    if (wraps && wraps !== 'change')
      return [...FIRST, ...(bout.present?.shut ? [] : UNWRAPPED[wraps](game, bout))];
    if (lacks.size) return [...FIRST, ...AFTER];
    const [what, more] = this.great(clock, bout);
    const great = what.map((l) => ({ ...l, now: true }) as const);
    // (what is there in one arena only came with that round's present; all the rest has time)
    if (wraps) return [...great, ...FIRST];
    const soon = game.calms ? THEN.filter(({ id }) => CALM.soon.some((s) => s === id)) : [];
    return [...great, ...FIRST, ...soon, ...own(game, bout), ...NEXT, ...more, ...THEN];
  }

  /** What there is to know of the great things that are there and nowhere else: what each is for once
   * one sees it, and then the rest. */
  private great(clock: number, { great }: Bout): readonly [what: Lesson[], more: Lesson[]] {
    const { knows, now } = this;
    const [what, more]: [Lesson[], Lesson[]] = [[], []];
    for (const w of great?.parts ?? (great ? [great] : [])) {
      const [first = '', ...others] = w.tips;
      // whoever has done it has seen what comes of it
      if (this.game.deeds.of(w.deed) && !this.told) this.learnt(first);
      what.push({
        id: first,
        says: first,
        when: () =>
          clock > GREAT.from && this.sees(w, clock > GREAT.after ? GREAT.far : GREAT.near),
        counts: ({ deeds }) => deeds.of(w.deed),
      });
      for (const says of others) {
        const from = GREAT.after + GREAT.next * (more.length + 1);
        const when = (): boolean => clock > from && (now.has(first) || knows.has(first));
        more.push({ id: says, says, when });
      }
    }
    return [what, more];
  }

  /** Whether whoever drives has it before them, so near. */
  private sees(w: Wonder, near: number): boolean {
    const { me } = this.game;
    for (const { x, y } of w.marks()) {
      const [dx, dy] = [x - me.x, y - me.y];
      if (Math.hypot(dx, dy) > near) continue;
      if (Math.abs(turn(me.a, Math.atan2(dy, dx))) < GREAT.side) return true;
    }
    return false;
  }
}

/** What is newer than that. */
const LATER = new Set(['throw', 'road', 'bark', 'leash', 'thief']);

/** What somebody knows who has played so many rounds before there was anyone to tell them. */
export const known = (rounds: number): string[] =>
  // but for what was not there then
  rounds < 3 ? [] : [...FIRST, ...NEXT, ...THEN].map((l) => l.id).filter((id) => !LATER.has(id));
