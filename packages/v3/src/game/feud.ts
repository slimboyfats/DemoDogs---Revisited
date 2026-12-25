import type { Sign } from '../models/signs';
import type { Bout } from './bout';
import type { Game } from './game';
import { MAKES, type Make } from './garage';
import type { Vehicle } from './vehicle';

/** How many points it takes to have won. */
export const POINTS = 3;
/** How much more the rival goes for whoever drives than it would, and the others that much less, so
 * that nobody is struck more often than without one, nor wins less often. More of the first and one
 * meets the rival more often; less of the others and one is robbed by nobody else. */
const WANTS = { rival: 1.8, teams: 0.6, solo: 0.45 } as const;
/** How far behind the rival is taken to be of what it is (`Evens`), a whole one being as far as counts:
 * it is faster then, lets go of what it has sooner, and is hunted less by the others. Each for
 * themselves the others ease off once they have more than whoever drives, and one that has it in for
 * them must not. And so much more of that for each match that was won before, less those that were
 * lost, and up to how many of them: whoever wins has a harder one next, so that it is about even for
 * everybody. */
const HARD = { teams: 0, solo: 0.9, each: 0.15, most: 6 } as const;

/** Points, those of whoever drives first. */
export type Points = readonly [mine: number, theirs: number];

/** What there is between whoever plays here and all the dogs, as it is kept on the phone. */
export interface Feuds {
  /** Who has it in for them now, and how it stands between them and each who ever had. */
  rival: Make | null;
  stands: Partial<Record<Make, Points>>;
  /** Whom they have beaten, until that is all of them; and how hard the next one is. */
  beaten: Make[];
  hard: number;
  /** Whether they lost the last match, and have not had a point since. */
  cone: boolean;
}

export const feuds = (): Feuds => ({ rival: null, stands: {}, beaten: [], hard: 0, cone: false });

const isMake = (m: unknown): m is Make => MAKES.includes(m as Make);
const isPoint = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < POINTS;

/** What was kept of it, put right where it makes no sense. */
export function feudsOf(what: unknown): Feuds {
  const s = feuds();
  if (typeof what !== 'object' || what === null) return s;
  const was = what as Partial<Record<keyof Feuds, unknown>>;
  if (isMake(was.rival)) s.rival = was.rival;
  for (const [m, p] of Object.entries(was.stands ?? {}))
    if (isMake(m) && Array.isArray(p) && p.length === 2 && p.every(isPoint))
      s.stands[m] = [p[0]!, p[1]!];
  if (Array.isArray(was.beaten)) s.beaten = [...new Set(was.beaten.filter(isMake))];
  if (typeof was.hard === 'number' && was.hard >= 0) s.hard = Math.min(HARD.most, was.hard | 0);
  s.cone = was.cone === true;
  return s;
}

/** How a round came out, for the two of them. */
export interface Round {
  /** What the one here drove, and who had it in for them, if anybody did. */
  readonly own: Make;
  readonly rival: Make | null;
  /** All who were against them. */
  readonly foes: readonly Make[];
  /** Whether it is the same ones again in the next one: it is a round of a cup. */
  readonly same: boolean;
  /** How many blocks one of them had in the end, and how many it had off the one here. */
  readonly had: (m: Make) => number;
  readonly robbed: (m: Make) => number;
}

/** What that came to between them. */
export interface Turn {
  readonly rival: Make;
  readonly was: Points;
  readonly now: Points;
  /** Whether this is the first round of it: nobody had it in for them before. */
  readonly begins: boolean;
  /** Who has won, once it is over: 1 the one here, -1 the dog; and who is the next then. */
  readonly over: 0 | 1 | -1;
  readonly next: Make | null;
  /** Whom they have beaten by now, whether that is all there are, and out of how many. */
  readonly beaten: readonly Make[];
  readonly all: boolean;
  readonly of: number;
  /** How many blocks the rival had off them. */
  readonly robbed: number;
  /** Whether they have to wear a cone from now on, or need not any more. */
  readonly cone: 'on' | 'off' | null;
}

/**
 * One of the dogs has it in for whoever plays here alone. It is in every round they are in, wherever
 * that is, against them, and goes for them rather than for others. Whoever of the two has more blocks
 * in the end has a point, and whoever has three points first has won; the next is whoever had the
 * most off them. What is kept of it is only told and shown, but for who that is and how hard.
 */
export class Grudges {
  constructor(private readonly s: Feuds) {}

  get cone(): boolean {
    return this.s.cone;
  }

  get beaten(): readonly Make[] {
    return this.s.beaten;
  }

  get hard(): number {
    return this.s.hard;
  }

  /** How it stands with one of them. */
  stands(m: Make): Points {
    return this.s.stands[m] ?? [0, 0];
  }

  /** Who has it in for whoever drives that, among those there are, if they are the same ones as before
   * (`field`): whoever had it before, or if they are not there or are driven by the one here, somebody
   * with whom it is not settled either. */
  against(own: Make, field: readonly Make[] = []): Make | null {
    const { rival, stands } = this.s;
    const played = (m: Make): number => {
      const [a, b] = stands[m] ?? [0, 0];
      return a + b;
    };
    const there = (m: Make): boolean => m !== own && (!field.length || field.includes(m));
    if (rival && there(rival)) return rival;
    const open = MAKES.filter((m) => there(m) && played(m) > 0);
    return open.sort((a, b) => played(b) - played(a))[0] ?? null;
  }

  /** What there is to be seen of it on their heads, by what they drive: horns on whoever has it in for
   * the one here (`foe`), and a cone on whoever has lost such a match. */
  signs(own: Make, foe: Make | null): Map<string, Sign> {
    const all = new Map<string, Sign>();
    for (const m of this.beaten) if (m !== own) all.set(m, 'cone');
    if (foe) all.set(foe, 'horns');
    if (this.cone) all.set(own, 'cone');
    return all;
  }

  /** Who is the next: whoever had the most off them, or else came in right before them, of those that
   * they have not beaten yet. */
  private picks({ own, foes, same, had, robbed }: Round, but: Make | null = null): Make | null {
    const mine = had(own);
    const near = (m: Make): number => (had(m) < mine ? 1e6 : 0) + Math.abs(had(m) - mine);
    const first = (all: readonly Make[]): Make | undefined =>
      [...all].sort((a, b) => robbed(b) - robbed(a) || near(a) - near(b))[0];
    const fresh = (m: Make): boolean => m !== own && m !== but && !this.s.beaten.includes(m);
    // whoever is in a cup meets nobody but those who are in it too
    const more = same ? undefined : MAKES.find(fresh);
    return first(foes.filter(fresh)) ?? more ?? first(foes.filter((m) => m !== but)) ?? null;
  }

  /** A round is over: a point for one of them. */
  ends(round: Round): Turn | null {
    const { s } = this;
    const { own, had } = round;
    const rival = round.rival ?? this.picks(round);
    if (!rival) return null;
    const was = this.stands(rival);
    const by = Math.sign(had(own) - had(rival));
    const now: Points = [was[0] + Number(by > 0), was[1] + Number(by < 0)];
    const over = now[0] >= POINTS ? 1 : now[1] >= POINTS ? -1 : 0;
    const coned = s.cone;
    s.cone = over < 0 || (coned && by <= 0);
    s.rival = rival;
    s.stands[rival] = now;
    const others = MAKES.length - 1;
    let all = false;
    if (over) {
      Reflect.deleteProperty(s.stands, rival);
      s.hard = Math.max(0, Math.min(HARD.most, s.hard + over));
    }
    if (over > 0) {
      s.beaten = [...s.beaten.filter((m) => m !== rival), rival];
      all = s.beaten.filter((m) => m !== own).length >= others;
      s.rival = this.picks(round, rival);
    }
    const { beaten } = s;
    // all of them: it begins anew
    if (all) s.beaten = [];
    return {
      rival,
      was,
      now,
      begins: !round.rival && was[0] + was[1] === 0,
      over,
      next: over > 0 ? s.rival : null,
      beaten: beaten.filter((m) => m !== own),
      all,
      of: others,
      robbed: round.robbed(rival),
      cone: s.cone === coned ? null : s.cone ? 'on' : 'off',
    };
  }
}

/** Those who stand in a list so that one of them is not on the side of whoever drives, who comes after
 * them: if it would be, it changes places with whoever stands next to it. `side`: on which side one is
 * by their place in the list. */
export function opposed(others: readonly Make[], rival: Make, side: (i: number) => number): Make[] {
  const all = [...others];
  const i = all.indexOf(rival);
  if (i < 0 || side(i) !== side(all.length)) return all;
  const k = [i + 1, i - 1].find((n) => all[n] && side(n) !== side(i));
  if (k !== undefined) [all[i], all[k]] = [all[k]!, all[i]!];
  return all;
}

/** In a round: who has it in for whoever drives. */
export class Feud {
  /** Whether it goes all out: each for themselves only for as long as neither of the two has the most of
   * all. It is to stay near whoever drives, and not to take from them what they would have won. */
  private keen = false;

  constructor(
    private readonly game: Game,
    /** Which of them that is, by its place in the list; and how hard it is. */
    readonly who: number,
    private readonly hard: number,
  ) {}

  /** Now and then: how it stands between all of them. */
  looks({ teams, order }: Pick<Bout, 'teams' | 'order'>): void {
    const { foe, game } = this;
    this.keen = teams || (order[0] !== foe.team && order[0] !== game.me.team);
  }

  get foe(): Vehicle {
    return this.game.vehicles[this.who]!;
  }

  /** How much more one that nobody drives goes for another one because of it. */
  wants(v: Vehicle, o: Vehicle): number {
    if (!o.driven) return 1;
    return WANTS[v === this.foe ? 'rival' : this.game.bout!.rules];
  }

  /** How far behind one is taken to be because of it. */
  spurs(v: Pick<Vehicle, 'team'>): number {
    const { rules } = this.game.bout!;
    return v === this.foe && this.keen ? HARD[rules] + HARD.each * this.hard : 0;
  }

  /** How that round came out for them. */
  static round({ bout, vehicles, mark, me, feud, heat }: Game): Round {
    const at = (m: Make): number => vehicles.findIndex((v) => v.name === m);
    const own = vehicles.indexOf(me);
    return {
      own: mark.make,
      rival: feud ? (feud.foe.name as Make) : null,
      foes: vehicles.filter((v) => bout!.foes(me, v)).map((v) => v.name as Make),
      same: heat !== null,
      had: (m) => bout!.share(at(m)),
      robbed: (m) => bout!.stakes.tales[at(m)]!.from[own]!,
    };
  }
}
