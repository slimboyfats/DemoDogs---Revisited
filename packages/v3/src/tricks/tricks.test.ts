import { describe, expect, it, test } from 'vitest';
import { M } from '../engine/materials';
import type { Renderer } from '../engine/renderer';
import { MAKES, type Make } from '../game/garage';
import { alone, aside, blankGame, foeOf, phones, type Stage } from '../game/testing';
import { idle, type Controls, type Vehicle } from '../game/vehicle';
import type { ArenaName } from '../world/worlds';
import { TRICKS, type Kind } from './table';

/** One with its trick ready and somebody with 600 on, that far ahead of it and to the side, who goes
 * nowhere unless they are told to; everybody else is far off. */
class Pair {
  readonly stage: Stage;
  readonly me: Vehicle;
  readonly foe: Vehicle;
  /** What the hands of the other one do. */
  theirs: () => Partial<Controls> = () => ({});
  /** Where all the others are kept meanwhile, if not far off. */
  around: (() => void) | null = null;
  /** In how many seconds what comes is there, as the other one is told of it: the most of all. */
  told = 0;

  constructor(make: Make, far: number, side = 0, speed = 0, world: ArenaName = 'arena') {
    this.stage = alone(make, world);
    const { game, me } = this.stage;
    this.me = me;
    this.foe = foeOf(game);
    me.special = null;
    // nobody drives any of them
    const does = (v: Vehicle) => ({
      drive: () => ({ ...idle(), ...(v === this.foe ? this.theirs() : {}) }),
      reset: () => undefined,
    });
    Object.assign(game, { drivers: game.vehicles.map((v) => (v === me ? null : does(v))) });
    this.stage.loads(this.foe, 600);
    this.stage.put(me, 0, 700, 0, speed);
    this.stage.put(this.foe, far, 700 + side, 0);
    this.steps(1, {});
  }

  get left(): number {
    return this.foe.load!.n;
  }

  get tricks(): NonNullable<Stage['game']['bout']>['tricks'] {
    return this.stage.game.bout!.tricks;
  }

  /** So many steps on, the thumb pointing ahead unless these hands say something else. */
  steps(n: number, hands: Partial<Controls>): void {
    const { game } = this.stage;
    for (let i = 0; i < n; i++) {
      if (this.around) this.around();
      else
        for (const [k, v] of game.vehicles.entries())
          if (v !== this.me && v !== this.foe) aside(v, k);
      game.step({ ...idle(), want: 0, ...hands });
      const c = this.tricks.comes(this.foe);
      if (c && c.in < 5) this.told = Math.max(this.told, c.in);
    }
  }

  /** The button is pressed once, and so many seconds go by: what the other one still carries then. */
  uses(seconds: number, hands: Partial<Controls> = {}): number {
    this.steps(4, { ...hands, big: true });
    this.steps(Math.round(seconds * 104), hands);
    return this.left;
  }
}

/** Where somebody has to be for each of them, how fast one is on the way, and what it takes. */
const STAGED: readonly [Kind, Make, number, number, number, number][] = [
  ['rush', 'bruiser', 260, 40, 200, 2.4],
  ['spring', 'skitter', 300, 60, 200, 1.7],
  ['darts', 'wasp', 220, 50, 200, 1.8],
  ['kick', 'mule', -75, 10, 0, 0.8],
  ['trail', 'streak', -110, 0, 250, 1.6],
  ['plough', 'hauler', 220, 20, 200, 2],
  ['gun', 'tank', 420, 60, 0, 1.6],
  ['throw', 'mech', 170, 50, 100, 1.8],
  ['roll', 'bigpaw', 220, 20, 200, 2],
  ['bubble', 'puffer', 130, 0, 250, 1.4],
];

describe('a trick of their own', () => {
  it('is another one for every make that drives', () => {
    const rows = MAKES.map((m) => TRICKS[m]);
    expect(new Set(rows.map((r) => r.kind)).size).toBe(MAKES.length);
    expect(new Set(rows.map((r) => r.called)).size).toBe(MAKES.length);
    for (const { called, sign, tip, says } of rows) {
      expect(sign.length, called).toBe(12);
      for (const row of sign) expect(row, called).toMatch(/^[#.]{12}$/);
      // one line each on a phone
      expect(`Yellow ring: ${called} ${tip}`.length, called).toBeLessThan(62);
      expect(`${called} ${says}`.length, called).toBeLessThan(35);
    }
  });

  it.each(STAGED)(
    'a %s has a good part of what somebody carries, and not all',
    (kind, make, far, side, speed, seconds) => {
      const pair = new Pair(make, far, side, speed);
      const { me, foe, tricks } = pair;
      // whoever is after a trail of fire, or drives at a bubble
      if (kind === 'trail' || kind === 'bubble')
        pair.theirs = () => ({ gas: 1, want: Math.atan2(me.y - foe.y, me.x - foe.x) });
      expect(tricks.row(me)!.kind).toBe(kind);
      expect(tricks.ready(me)).toBe(true);
      const left = pair.uses(seconds, { gas: 1 });
      expect(left).toBeGreaterThan(150);
      expect(left).toBeLessThan(520);
      expect(foe.alive).toBe(true);
      expect(me.alive).toBe(true);
      expect(tricks.ready(me)).toBe(false);
      // most of that is on whoever did it before long
      pair.steps(260, { gas: 1 });
      expect(me.load!.n).toBeGreaterThan((600 - left) * 0.5);
    },
  );

  // whoever is under a bounce has a ring about them, and of the others one keeps off
  const TOLD: ReadonlySet<Kind> = new Set(['rush', 'darts', 'plough', 'gun', 'throw', 'roll']);
  it.each(STAGED.filter(([kind]) => TOLD.has(kind)))(
    'whoever a %s is for is told, in time to do something about it',
    (_, make, far, side, speed, seconds) => {
      const pair = new Pair(make, far, side, speed);
      pair.uses(seconds, { gas: 1 });
      expect(pair.told).toBeGreaterThan(0.25);
    },
  );

  it.each(STAGED)(
    'a %s does nothing to those of its own side, nor to anybody at home',
    (_, make, far, side, speed, seconds) => {
      for (const home of [false, true]) {
        const pair = new Pair(make, far, side, speed);
        const { foe, me, stage } = pair;
        if (home) stage.game.bout!.housed = (v) => v === foe;
        else foe.team = me.team;
        expect(pair.uses(seconds, { gas: 1 }), home ? 'at home' : 'a mate').toBe(600);
        // they may well touch
        if (!home) expect(foe.strain).toBeLessThan(0.02);
      }
    },
  );

  it('bounces from one to the next, three times at the most', () => {
    const pair = new Pair('skitter', 300, 60, 200);
    const { stage, me, foe } = pair;
    const { game } = stage;
    // four of them in a row, and they stay there
    const foes = game.vehicles.filter((v) => v !== me).slice(0, 4);
    const place = (): void => {
      for (const [i, v] of foes.entries()) {
        if (v.load!.n < 600 && v !== foe) continue;
        stage.put(v, 300 + i * 190, 700 + (i % 2) * 90, 0);
      }
    };
    for (const v of foes) {
      v.team = 1 - me.team;
      if (v !== foe) stage.loads(v, 600);
    }
    const hits: Vehicle[] = [];
    const real = game.bout!.hits.bind(game.bout);
    game.bout!.hits = (v, ...rest) => {
      hits.push(v);
      real(v, ...rest);
    };
    pair.around = place;
    pair.uses(5, { gas: 1 });
    expect(hits.length).toBe(3);
    expect(new Set(hits).size).toBe(3);
    expect(foes.every((v) => v.alive)).toBe(true);
    expect(pair.tricks.on(me)).toBe(false);
  });

  it('bounces three times where there is nobody as well, and that way one points', () => {
    const pair = new Pair('skitter', 3000, 0, 200);
    const { me, tricks, stage } = pair;
    const { game } = stage;
    const [x, y] = [me.x, me.y];
    let ups = 0;
    const real = game.noise.bind(game);
    game.noise = (what, ...rest) => {
      if (what === 'spring') ups++;
      real(what, ...rest);
    };
    pair.around = () => {
      for (const [k, v] of game.vehicles.entries()) if (v !== me) aside(v, k);
    };
    pair.uses(5, { gas: 1, want: 1 });
    expect(ups).toBe(3);
    expect(tricks.on(me)).toBe(false);
    expect(Math.atan2(me.y - y, me.x - x)).toBeCloseTo(1, 0);
  });

  it('goes straight down on JUMP in the middle of a bounce, and throws nothing', () => {
    const pair = new Pair('skitter', 3000, 0, 200);
    const { me, stage } = pair;
    const { throws } = stage.game.bout!;
    stage.loads(me, 300);
    expect(throws.may(me)).toBe(true);
    pair.uses(0.3);
    expect([me.flying, throws.may(me)]).toEqual([true, false]);
    pair.steps(6, { jump: true });
    expect(me.slams).toBeGreaterThan(0);
    expect([me.load!.on, throws.all.length]).toEqual([300, 0]);
  });

  it('has nothing knocked off in a bubble by a pile that is thrown at it', () => {
    const left = (bubble: boolean): number => {
      const pair = new Pair('puffer', 420);
      const { me, foe, stage } = pair;
      const { game } = stage;
      stage.loads(me, 300);
      stage.put(foe, 420, 700, Math.PI, 200);
      if (bubble) pair.steps(4, { big: true });
      const since = game.time;
      pair.theirs = () => {
        const t = game.time - since;
        return { gas: 1, want: Math.PI, jump: t < 0.05 || (t > 0.17 && t < 0.3) };
      };
      pair.steps(110, {});
      return me.load!.n;
    };
    expect(left(false)).toBeLessThan(250);
    expect(left(true)).toBe(300);
  });

  it('is there again after a while, sooner for whoever drives, above all if they are behind', () => {
    const waits = (world: ArenaName, { behind = 0, driven = true } = {}): number => {
      const pair = new Pair('mule', 900, 0, 0, world);
      const { tricks, me, stage } = pair;
      stage.game.bout!.evens.behind = () => behind;
      pair.uses(0.6);
      me.driven = driven;
      expect(tricks.on(me)).toBe(false);
      let secs = 0;
      while (!tricks.ready(me) && secs < 40) {
        pair.steps(26, {});
        secs += 0.25;
      }
      return secs;
    };
    const { fills } = TRICKS.mule;
    const [teams, theirs] = [waits('arena'), waits('arena', { driven: false })];
    expect(teams).toBeGreaterThan(fills * 0.7);
    expect(teams).toBeLessThan(theirs * 0.95);
    expect(waits('arena', { behind: 1 })).toBeLessThan(teams * 0.7);
    // where there are seven others who have one, each of those has it less often
    const solo = waits('solo', { driven: false });
    expect(solo).toBeGreaterThan(theirs * 1.3);
    expect(waits('solo')).toBeLessThan(solo * 0.7);
  });

  it('lies under whatever is out of a crate, and fills up meanwhile', () => {
    const pair = new Pair('mule', 900);
    const { tricks, me, stage } = pair;
    const { arms } = stage.game;
    pair.uses(0.6);
    arms.give(me, 'missile', 1);
    const had = tricks.full(me);
    pair.steps(208, {});
    expect(tricks.full(me)).toBeGreaterThan(had + 0.15);
    pair.uses(0.5);
    // that was the missile
    expect(me.special).toBeNull();
    expect(tricks.on(me)).toBe(false);
  });

  it('has the button before a weapon out of a crate as soon as somebody is right there', () => {
    const pair = new Pair('bruiser', 1500);
    const { stage, me, foe, tricks } = pair;
    stage.game.arms.give(me, 'missile', 2);
    pair.steps(40, { gas: 1 });
    // far off: that is for the missile
    expect(tricks.first(me)).toBe(false);
    pair.steps(6, { gas: 1, big: true });
    expect(me.special?.left).toBe(1);
    expect(tricks.ready(me)).toBe(true);
    // right there: that is for the horns, and one press is for one thing, however long it takes
    stage.put(foe, me.x + 230, me.y + 20, 0);
    pair.steps(20, { gas: 1 });
    expect(tricks.first(me)).toBe(true);
    // two phones compare that: a hole in a list is no number, and not every browser makes the same of it
    expect(
      [...stage.game.bout!.print()].filter((n) => typeof n !== 'number' || Number.isNaN(n)),
    ).toEqual([]);
    pair.steps(60, { gas: 1, big: true });
    expect(tricks.on(me)).toBe(true);
    expect(me.special?.left).toBe(1);
    // and then the missile has the button again
    pair.steps(4, { gas: 1 });
    expect(tricks.first(me)).toBe(false);
    pair.steps(4, { gas: 1, big: true });
    expect(me.special).toBe(null);
  });

  it('can be switched off, and then there are missiles as before', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    // what hung in crates before there were fewer sorts of it
    game.calm = false;
    const starts = (): void => {
      game.lineUp('bruiser');
      game.begin(1);
      while (!game.race.running) game.step(idle());
    };
    const missiles = (): number => game.crates.all.filter((c) => c.what === 'missile').length;
    game.calm = false;
    starts();
    const more = missiles();
    expect(game.vehicles.every((v) => v.special === null)).toBe(true);
    expect(game.vehicles.every((v) => game.bout!.tricks.ready(v))).toBe(true);
    game.tricks = false;
    starts();
    expect(game.vehicles.every((v) => v.special?.kind === 'missile')).toBe(true);
    // they come out of crates more often where there is none for nothing
    expect(missiles()).toBeLessThan(more);
    expect(game.vehicles.some((v) => game.bout!.tricks.ready(v))).toBe(false);
    expect(game.bout!.tricks.press(game.me, idle())).toBe(false);
  });
});

describe('there is something to be done about', () => {
  /** One who is told, and jumps: what is left on them, beside what is if they do not. */
  const jumps = (
    make: Make,
    far: number,
    speed: number,
    before: number,
    seconds = 2,
  ): readonly [does: number, not: number] => {
    const left = [true, false].map((does) => {
      const pair = new Pair(make, far, 0, speed);
      let n = 0;
      pair.theirs = () => {
        const comes = pair.tricks.comes(pair.foe);
        // again and again, as anybody would
        const now = n++ % 4 < 2;
        return { jump: now && does && comes !== null && comes.in < before };
      };
      return pair.uses(seconds, { gas: 1 });
    });
    return [left[0]!, left[1]!];
  };

  it('the shell of the big gun: one jumps over it', () => {
    const [over, not] = jumps('tank', 600, 0, 0.3);
    expect(over).toBe(600);
    expect(not).toBeLessThan(400);
  });

  it('the horns of a bull, and the claws of a mech: a jump gets one off them', () => {
    const [off, not] = jumps('bruiser', 260, 200, 0.12, 2.4);
    expect(off).toBeGreaterThan(not + 100);
    const [free, thrown] = jumps('mech', 180, 100, 0.31);
    expect(free).toBeGreaterThan(thrown + 200);
  });

  it('a mech that has hold of one: JUMP is of use to them, and to nobody who is at such a trick', () => {
    const pair = new Pair('mech', 160);
    const { tricks, me, foe } = pair;
    const can: [boolean, boolean, boolean][] = [];
    pair.steps(4, { big: true });
    for (let t = 0; t < 240; t++) {
      pair.steps(1, {});
      can.push([tricks.on(me), tricks.jumps(me), tricks.jumps(foe)]);
    }
    expect(can.some(([at]) => at)).toBe(true);
    expect(can.every(([at, mine, theirs]) => mine === !at && theirs)).toBe(true);
    // up on a spring it brings one down
    const bounce = new Pair('skitter', 3000);
    bounce.uses(0.2);
    expect([bounce.tricks.on(bounce.me), bounce.tricks.jumps(bounce.me)]).toEqual([true, true]);
  });

  it('a trail of fire: one jumps over it', () => {
    // from the side, right over where it burns
    const [over, not] = [true, false].map((does) => {
      const pair = new Pair('streak', 60, -200, 250);
      let n = 0;
      pair.theirs = () => {
        const comes = pair.tricks.comes(pair.foe);
        const jump = does && comes !== null && comes.in < 0.25 && n++ < 2;
        return { gas: 1, want: Math.PI / 2, jump };
      };
      return pair.uses(2, { gas: 1 });
    });
    expect(over).toBe(600);
    expect(not).toBeLessThan(520);
  });

  it('a trail of fire is of the colour of whoever laid it, as it does nothing to their side', () => {
    const [ours, theirs] = [0, 1].map((team) => {
      const pair = new Pair('streak', 3000);
      const { game } = pair.stage;
      pair.me.team = team;
      pair.uses(1, { gas: 1 });
      const seen = new Set<number>();
      const add = (...cube: number[]): void => void seen.add(cube[6]!);
      const cubes = { add, takes: () => undefined };
      // nothing of the others is in the picture
      game.fx.seen = (x, y) => Math.hypot(x - pair.me.x, y - pair.me.y) < 600;
      pair.tricks.draw({ cubes, draw: () => undefined } as unknown as Renderer);
      return seen;
    });
    expect(ours).toContain(M.sideBlue);
    expect(theirs).toContain(M.sideOrange);
    for (const m of theirs!) expect(ours).not.toContain(m);
  });

  it('all of them: whoever sits in a bubble has none of it', () => {
    for (const [kind, make, far, side, speed, seconds] of STAGED) {
      const pair = new Pair(make, far, side, speed);
      pair.foe.team = 1 - pair.me.team;
      pair.tricks.shields = (v) => v === pair.foe;
      expect(pair.uses(seconds, { gas: 1 }), kind).toBe(600);
      expect(pair.foe.alive, kind).toBe(true);
    }
  });
});

test.each([
  ['arena', ['puffer', 'tank', 'streak']],
  ['solo', ['bigpaw', 'skitter', 'mech']],
  ['moon', ['bruiser', 'wasp', 'hauler']],
] as const)('a party gets the same tricks on every phone: %s, %j', (world, crew) => {
  const uses = new Set<Kind>();
  const [one, two, three] = phones(world, crew, 5, (game) => {
    // they stand near enough to one another for it to matter
    for (const [i, v] of game.vehicles.entries())
      Object.assign(v, { x: (i % 4) * 90 - 130, y: 640 + (i >> 2) * 110, safe: 0 });
    const { tricks } = game.bout!;
    const press = tricks.press.bind(tricks);
    tricks.press = (v, c) => {
      const is = press(v, c);
      if (is) uses.add(tricks.row(v)!.kind);
      return is;
    };
  });
  // one of them may be on somebody's horns just then
  expect(crew.filter((m) => uses.has(TRICKS[m].kind)).length).toBeGreaterThan(1);
  expect(new Set(one).size).toBe(one!.length);
  expect(two).toEqual(one);
  expect(three).toEqual(one);
});
