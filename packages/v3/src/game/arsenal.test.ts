import { describe, expect, it, vi } from 'vitest';
import type { Arm } from '../models/pickups';
import { HOLDS } from './arms';
import { alone, aside, foeOf, type Stage } from './testing';
import { idle, type Controls, type Vehicle } from './vehicle';

/** A bomb out of the plane: where it comes down, and for how long it has fallen. */
interface Bomb {
  readonly to: readonly [x: number, y: number, z: number];
  readonly t: number;
}

/** What is let go in an arena, by the driver at somebody who carries 600 and stands so far ahead of
 * them; everybody else is far off. */
class Range {
  readonly stage: Stage;
  readonly foe: Vehicle;
  /** Where they stand who do not fly. */
  private readonly spots = new Map<Vehicle, readonly [x: number, y: number, a: number]>();

  constructor(
    kind: Arm | null,
    readonly far: number,
    world: 'arena' | 'moon' | 'solo' = 'arena',
    y = 700,
  ) {
    this.stage = alone('bruiser', world);
    const { me, game } = this.stage;
    // the button is for what is out of a crate here, and not for what one can do besides
    game.tricks = false;
    this.foe = game.vehicles.find((v) => game.foes(me, v))!;
    this.spots.set(me, [0, y, 0]);
    this.spots.set(this.foe, [far, y, 0]);
    this.stage.loads(this.foe, 600);
    me.special = null;
    if (kind) game.arms.give(me, kind);
    this.steps(30, {});
  }

  get left(): number {
    return this.foe.load!.n;
  }

  /** So many steps on. Both are held where they stand, and whoever it is for stays on the ground
   * unless `theirs` is what they do. */
  steps(n: number, hands: Partial<Controls>, theirs?: () => void): void {
    const { game, me } = this.stage;
    for (let i = 0; i < n; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== this.foe) aside(v, k);
      for (const [v, [x, y, a]] of this.spots) {
        const { z, vz } = v;
        this.stage.put(v, x, y, a);
        Object.assign(v, v === this.foe && !theirs ? { z: 0, vz: 0 } : { z, vz });
      }
      theirs?.();
      game.step({ ...idle(), ...hands });
    }
  }

  /** The button is pressed once, and so many seconds go by: what they still carry then. */
  uses(seconds: number, theirs?: () => void): number {
    this.steps(4, { big: true }, theirs);
    this.steps(Math.round(seconds * 104), {}, theirs);
    return this.left;
  }
}

describe('what is let go at somebody in an arena', () => {
  it.each([
    ['missile', 420, 1.4],
    ['hook', 240, 0.8],
    ['wave', 180, 0.8],
    ['laser', 320, 2.4],
    ['ball', 88, 1.4],
    ['glove', 190, 0.8],
    ['salvo', 420, 1.5],
  ] as const)('a %s has a good part of what they carry, and not all', (kind, far, seconds) => {
    const range = new Range(kind, far);
    const left = range.uses(seconds);
    expect(left).toBeGreaterThan(120);
    expect(left).toBeLessThan(420);
    expect(range.foe.alive).toBe(true);
    // most of that is on whoever let it go before long
    range.steps(200, {});
    expect(range.stage.me.load!.n).toBeGreaterThan((600 - left) * 0.5);
  });

  it('is gone after so many, or so many seconds', () => {
    const range = new Range('missile', 1500);
    const { me } = range.stage;
    expect(me.special!.left).toBe(HOLDS.missile);
    for (let i = HOLDS.missile - 1; i > 0; i--) {
      range.uses(0.8);
      expect(me.special!.left).toBe(i);
    }
    range.uses(0.8);
    expect(me.special).toBeNull();
    // a second crate of the same adds to it, up to what one holds
    const { arms } = range.stage.game;
    arms.give(me, 'missile', 1);
    arms.give(me, 'missile', 1);
    expect(me.special!.left).toBe(2);
    arms.give(me, 'missile');
    expect(me.special!.left).toBe(HOLDS.missile);
    arms.give(me, 'laser');
    range.steps(30, {});
    range.uses(HOLDS.laser + 0.2);
    expect(me.special).toBeNull();
  });

  it('does nothing to somebody at home, nor to those of the same side', () => {
    for (const kind of ['missile', 'hook', 'laser', 'ball', 'wave'] as const) {
      const range = new Range(kind, 200);
      const { me, game } = range.stage;
      range.foe.team = me.team;
      range.uses(1.6);
      expect(range.left, kind).toBe(600);
      expect(range.foe.strain, kind).toBe(0);
      expect(game.vehicles.every((v) => v.alive)).toBe(true);
    }
  });
});

describe('a missile', () => {
  it('comes round after one who drives off to the side', () => {
    const range = new Range('missile', 380);
    const { stage, foe } = range;
    let t = 0;
    range.steps(4, { big: true });
    range.steps(180, {}, () => {
      t += 1 / 104;
      stage.put(foe, 380 + t * 150, 700 + t * 280, 1.1, 320);
    });
    expect(range.left).toBeLessThan(400);
  });

  it.each([
    ['is jumped over by one who does so as it gets there', 0.25, true],
    ['and by one who does so as soon as they are told', 0.95, true],
    ['but not by one who does so far too late', 0.04, false],
  ])('%s', (_, before, dodges) => {
    const range = new Range('missile', 700);
    const { foe, stage } = range;
    const { arms } = stage.game;
    let up = false;
    range.uses(2, () => {
      const comes = arms.comes(foe);
      if (up) return;
      // they do not jump before that by themselves
      up = !!comes && comes.in < before;
      Object.assign(foe, { z: 0, vz: up ? 205 : 0 });
    });
    expect(up).toBe(true);
    if (dodges) expect(range.left).toBe(600);
    else expect(range.left).toBeLessThan(420);
  });

  it('goes up in the air if there is a blast beside it', () => {
    const range = new Range('missile', 900);
    const { game, me } = range.stage;
    range.steps(4, { big: true });
    range.steps(40, {});
    expect(game.arms.comes(range.foe)).not.toBeNull();
    const at = game.arms.comes(range.foe)!;
    game.blast(at.x, at.y + 20, 20, 17, me);
    expect(game.arms.comes(range.foe)).toBeNull();
    range.steps(150, {});
    expect(range.left).toBe(600);
  });

  it('has a piece out of what others have brought home', () => {
    const range = new Range('missile', 1500);
    const { me, game } = range.stage;
    const planet = range.stage.has(1 - me.team, 3000);
    const a = planet.x > 0 ? 0 : Math.PI;
    range.stage.put(me, planet.x - Math.cos(a) * 480, planet.y, a);
    for (let i = 0; i < 260; i++) {
      range.stage.put(me, planet.x - Math.cos(a) * 480, planet.y, a);
      range.stage.put(range.foe, 0, 2100, 0);
      game.step({ ...idle(), big: i > 30 && i < 34 });
    }
    expect(3000 - planet.n).toBeGreaterThan(40);
    expect(3000 - planet.n).toBeLessThan(260);
  });
});

describe('six rockets', () => {
  it('are all jumped over at once by one who does so in time', () => {
    const range = new Range('salvo', 700);
    const { foe, stage } = range;
    let up = false;
    range.uses(2.4, () => {
      const comes = stage.game.arms.comes(foe);
      if (up) return;
      up = !!comes && comes.in < 0.3;
      Object.assign(foe, { z: 0, vz: up ? 205 : 0 });
    });
    expect(up).toBe(true);
    expect(range.left).toBeGreaterThan(430);
  });
});

describe('a wrecking ball', () => {
  it('is let fly at somebody further off as the button is pressed once more', () => {
    const range = new Range('ball', 420);
    const { me, game } = range.stage;
    // as long as it swings it does not get there
    expect(range.uses(1.2)).toBe(600);
    expect(me.special!.on).toBe(true);
    range.steps(3, { big: true });
    expect(me.special).toBeNull();
    expect(game.arms.comes(range.foe)).not.toBeNull();
    range.steps(100, {});
    expect(range.left).toBeLessThan(480);
    expect(range.left).toBeGreaterThan(120);
    expect(game.arms.comes(range.foe)).toBeNull();
  });

  it('is let fly by itself at the end of its time, and not if the button only stays down', () => {
    const range = new Range('ball', 420);
    range.steps(Math.round(HOLDS.ball * 104) - 40, { big: true });
    expect(range.left).toBe(600);
    range.steps(200, {});
    expect(range.left).toBeLessThan(480);
  });

  it('goes by under one who jumps', () => {
    const range = new Range('ball', 420);
    range.uses(1.2);
    range.steps(3, { big: true });
    let up = false;
    range.steps(100, {}, () => {
      const comes = range.stage.game.arms.comes(range.foe);
      if (up) return;
      up = !!comes && comes.in < 0.3;
      Object.assign(range.foe, { z: 0, vz: up ? 205 : 0 });
    });
    expect(up).toBe(true);
    expect(range.left).toBe(600);
  });
});

describe('a shockwave', () => {
  it('has what lies about come to whoever struck the drum, and nothing out of a dome', () => {
    const range = new Range('wave', 1500);
    const { me, game } = range.stage;
    const { scrap } = game.bout!;
    const had = me.load!.n;
    // beyond the reach of a magnet
    for (let i = 0; i < 60; i++) scrap.add(280 + (i % 8) * 6, 660 + i, 4, 0, 0, 0, 4);
    range.steps(120, {});
    expect(me.load!.n).toBe(had);
    range.uses(2.5);
    expect(me.load!.n).toBeGreaterThan(had + 40);
  });
});

it('an air strike goes along with whoever it is for only for the first part of its fall', () => {
  const range = new Range('strike', 420);
  range.steps(4, { big: true });
  const raids = (range.stage.game.arms as unknown as { raids: { bombs: Bomb[] } }).raids;
  const still = new Map<Bomb, number>();
  let went = 0;
  let t = 0;
  range.steps(420, {}, () => {
    t += 1 / 104;
    // to and fro across its way
    range.stage.put(range.foe, 420, 700 + Math.sin(t * 2) * 160, 0, 0);
    range.foe.vy = Math.cos(t * 2) * 320;
    for (const b of raids.bombs) {
      const was = still.get(b);
      if (was !== undefined && was !== b.to[1]) {
        went++;
        expect(b.t).toBeLessThan(0.5);
      }
      still.set(b, b.to[1]);
    }
  });
  expect(went).toBeGreaterThan(5);
});

describe('whoever is behind', () => {
  it('has one more out of a crate, and those that nobody drives do not', () => {
    const stage = alone('bruiser');
    const { me, game } = stage;
    const foe = game.vehicles.find((v) => game.foes(me, v))!;
    const gets = (v: Vehicle): number => {
      v.special = null;
      game.arms.give(v, 'hook');
      return v.special!['left'];
    };
    expect(gets(me)).toBe(HOLDS.hook);
    stage.has(foe.team, 2500);
    for (let i = 0; i < 80; i++) game.step(idle());
    expect(gets(me)).toBe(HOLDS.hook + 1);
    expect(gets(foe)).toBe(HOLDS.hook);
    stage.has(me.team, 6000);
    for (let i = 0; i < 80; i++) game.step(idle());
    expect(gets(me)).toBe(HOLDS.hook);
    expect(gets(foe)).toBe(HOLDS.hook);
  });
});

describe('a ram', () => {
  /** The driver runs into somebody who stands there with 600 on, that fast: what those lose, and what
   * the driver has of it. */
  const rams = (speed: number): readonly [lost: number, got: number] => {
    const stage = alone('bruiser');
    const { me, game } = stage;
    const foe = foeOf(game);
    stage.loads(foe, 600);
    stage.put(me, 0, 700, 0, speed);
    for (let i = 0; i < 260; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
      // side on in the way, until it has happened
      if (i < 30) stage.put(foe, 75, 700, Math.PI / 2);
      if (i > 60) stage.put(foe, 700, 1500, 0);
      game.step(idle());
    }
    return [600 - foe.load!.n, me.load!.n];
  };

  it('that is hard has a great part of what somebody carries, and one that is not nothing', () => {
    expect(rams(140)).toEqual([0, 0]);
    expect(rams(230)).toEqual([0, 0]);
    const [lost, got] = rams(420);
    expect(lost).toBeGreaterThan(150);
    // into the side of somebody flat out is as much as there is to have
    expect(lost).toBeLessThanOrEqual(420);
    expect(got).toBeGreaterThan(lost * 0.6);
  });

  it('is all it takes: whoever only stays close behind somebody has nothing', () => {
    const stage = alone('bruiser');
    const { me, game } = stage;
    const foe = foeOf(game);
    stage.loads(foe, 500);
    for (let i = 0; i < 240; i++) {
      for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
      // (further out than the cans that hang at the end of the row there)
      stage.put(foe, -600 + i * 2.6, 800, 0, 310);
      stage.put(me, -695 + i * 2.6, 800, 0, 310);
      game.step({ ...idle(), gas: 1, want: 0 });
    }
    expect(foe.load!.n).toBe(500);
    expect(me.load!.n).toBe(0);
  });
});

describe('who has just been struck', () => {
  it('is left alone for a while, and may be struck again after that', () => {
    const range = new Range(null, 90);
    const { game, me } = range.stage;
    const { foe } = range;
    const bout = game.bout!;
    const strikes = (): number => {
      const had = range.left;
      bout.hits(foe, me, { part: 0.4, least: 0, hard: 200, spoils: 0 }, foe.x, foe.y, 20);
      return had - range.left;
    };
    // what had begun goes on for a moment
    expect(strikes()).toBeGreaterThan(150);
    range.steps(24, {});
    expect(strikes()).toBeGreaterThan(80);
    range.stage.loads(foe, 400);
    const safe = (): boolean => foe.safe > 0;
    let [from, till] = [0, 0];
    for (let i = 0; i < 360; i++) {
      const held = foe.safe;
      range.steps(1, {}, () => (foe.safe = Math.max(foe.safe, held - 1 / 104)));
      if (safe() && !from) from = i;
      if (safe()) till = i;
    }
    expect(from).toBeGreaterThan(20);
    expect(from).toBeLessThan(110);
    expect(till - from).toBeGreaterThan(100);
    expect(till - from).toBeLessThan(280);
    // two that run into one another while one of them is: that costs them nothing
    const had = range.left;
    foe.safe = 1;
    bout.rammed(me, foe, foe.x - 20, foe.y, 10, 500, [500, 0]);
    expect(range.left).toBe(had);
    foe.safe = 0;
    bout.rammed(me, foe, foe.x - 20, foe.y, 10, 500, [500, 0]);
    expect(range.left).toBeLessThan(had * 0.7);
  });

  it('is so as well who is far behind, and loses less by it', () => {
    const { stage, foe } = new Range(null, 90);
    const { game, me } = stage;
    const bout = game.bout!;
    /** What part of all they carry a blow costs whoever drives, and whether they are left alone in a while. */
    const struck = (robs: number): readonly [part: number, safe: boolean] => {
      vi.spyOn(bout.evens, 'robs').mockReturnValue(robs);
      stage.loads(me, 600);
      me.safe = 0;
      const had = me.load!.n;
      bout.hits(me, foe, { part: 0.5, least: 0, hard: 200, spoils: 0 }, me.x, me.y, 20);
      const part = 1 - me.load!.n / had;
      stage.goes(1, () => ({}));
      return [part, me.safe > 0];
    };
    const [even, behind] = [struck(1), struck(0.35)];
    expect(behind[0]).toBeLessThan(even[0] * 0.5);
    expect([even[1], behind[1]]).toEqual([true, true]);
  });
});

describe('who drives', () => {
  /** What a blow of a rival costs them, and what one of theirs costs a rival, with 1,000 on each. */
  const costs = (world: 'arena' | 'solo', kind: Arm): readonly [mine: number, theirs: number] => {
    const [mine, theirs] = [true, false].map((at) => {
      const stage = alone('bruiser', world);
      const { game, me } = stage;
      const foe = game.vehicles.find((v) => game.foes(me, v))!;
      const [by, on] = at ? [foe, me] : [me, foe];
      stage.loads(me, 1000);
      stage.loads(foe, 1000);
      by.special = null;
      game.arms.give(by, kind);
      const had = on.load!.n;
      for (let i = 0; i < 500; i++) {
        for (const [k, v] of game.vehicles.entries()) if (v !== me && v !== foe) aside(v, k);
        const { z, vz, safe } = on;
        stage.put(by, 0, 700, 0);
        stage.put(on, 150, 700, 0);
        Object.assign(on, { z, vz, safe });
        if (i > 30 && i < 34) game.arms.hold(by);
        else if (i > 34) by.special = null;
        game.step(idle());
      }
      return had - on.load!.n;
    });
    return [mine!, theirs!];
  };

  it.each(['glove', 'twister'] as const)(
    'loses less by a %s than those do whom nobody drives',
    (kind) => {
      const [mine, theirs] = costs('arena', kind);
      expect(theirs).toBeGreaterThan(150);
      expect(mine).toBeGreaterThan(20);
      expect(mine).toBeLessThan(theirs * 0.8);
    },
  );

  it('loses less where everyone is on their own: all they have is what they have on', () => {
    const [teams, solo] = [costs('arena', 'glove'), costs('solo', 'glove')];
    expect(solo[1]).toBeLessThan(teams[1] * 0.75);
    expect(solo[1]).toBeGreaterThan(teams[1] * 0.4);
  });
});

it('stays in the picture with a vehicle that nothing can hurt, which lights up', () => {
  const stage = alone('bruiser');
  const { game, me } = stage;
  for (const v of game.vehicles) v.special = null;
  game.arms.give(me, 'missile');
  const drawn = vi.spyOn(game.r, 'draw');
  const area = game.r.shows(game.view.camera(2));
  const draws = (): number => {
    drawn.mockClear();
    game.arms.draw(game.r, area);
    return drawn.mock.calls.length;
  };
  expect(draws()).toBeGreaterThan(0);
  me.safe = 0.5;
  const { heap } = me.load!;
  for (let i = 0; i < 40; i++) {
    game.step(idle());
    game.draw(game.view.camera(2));
    expect(game.flickers(me)).toBe(false);
    expect(draws()).toBeGreaterThan(0);
    expect(heap.shine).toBeGreaterThan(0.05);
  }
  for (let i = 0; i < 40; i++) game.step(idle());
  game.draw(game.view.camera(2));
  expect(heap.shine).toBe(0);
});
