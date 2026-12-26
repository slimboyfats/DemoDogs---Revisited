import { describe, expect, it } from 'vitest';
import type { Make } from './garage';
import { JOBS, shares } from './jobs';
import { alone, blankGame, party, run } from './testing';
import type { Vehicle } from './vehicle';

describe('what each of three rivals is there for', () => {
  const three: readonly (readonly Make[])[] = [
    ['wasp', 'puffer', 'bigpaw'],
    ['streak', 'tank', 'mule'],
    ['mech', 'skitter', 'hauler'],
  ];

  it('is another thing for each, and it is the hunter who has it in for whoever plays', () => {
    for (const makes of three)
      for (const foe of makes) {
        const jobs = shares(makes, foe);
        expect([...jobs.values()].sort()).toEqual([...JOBS].sort());
        expect(jobs.get(foe)).toBe('hunter');
      }
  });

  it('goes by what they are like, in whatever order they are asked', () => {
    for (const makes of three) {
      const jobs = shares(makes, null);
      const back = shares([...makes].reverse(), null);
      for (const m of makes) expect(back.get(m)).toBe(jobs.get(m));
    }
  });

  it('is to come after whoever plays for a fourth one, and for one that is alone against them', () => {
    const four = shares(['wasp', 'puffer', 'bigpaw', 'mule'], 'mule');
    expect([...four.values()].filter((j) => j === 'hunter')).toHaveLength(2);
    expect([...shares(['wasp'], null).values()]).toEqual(['hunter']);
  });

  it('makes a thief want what others have at home, and a guard nothing far from its own', () => {
    const { game } = alone();
    const { jobs, homes } = Object.assign(game.bout!, { homes: game.bout!.arena.homes });
    const foes = game.vehicles.filter((v) => v.team !== game.me.team);
    const who = (job: string): number => game.who(foes.find((v) => jobs.of(v) === job)!);
    expect(foes.map((v) => jobs.of(v)).sort()).toEqual([...JOBS].sort());
    const [hunter, thief, guard] = JOBS.map(who) as [number, number, number];
    const { x, y } = homes[1 - game.me.team]!;
    expect(jobs.likes(thief, 'planet', 0, 0)).toBeGreaterThan(jobs.likes(hunter, 'planet', 0, 0));
    expect(jobs.likes(guard, 'thing', -x, y)).toBeLessThan(jobs.likes(guard, 'thing', x, y) / 4);
    // it is the hunter who comes at people, but whoever has the golden bone is everybody's
    const { me } = game;
    expect(jobs.wants(hunter, me, false)).toBeGreaterThan(jobs.wants(thief, me, false) * 10);
    expect(jobs.wants(thief, me, true)).toBe(1);
    // and each of them is to be told from the others by what it has on its head
    expect(new Set(foes.map((v) => jobs.wears(v))).size).toBe(3);
    expect(jobs.wears(me)).toBeNull();
  });

  it('has the thief stay away for a while after a raid, the longer the further its side is ahead', () => {
    const stage = alone();
    const { game } = stage;
    const { jobs } = game.bout!;
    const rests = (job: string): number | null =>
      jobs.rests(game.vehicles.findIndex((v) => jobs.of(v) === job));
    expect(rests('hunter')).toBeNull();
    const even = rests('thief')!;
    expect(even).toBeGreaterThan(20);
    stage.has(1 - game.me.team, 5000);
    run(game, 0.7);
    expect(rests('thief')).toBeGreaterThan(even * 1.5);
    stage.has(game.me.team, 9000);
    run(game, 0.7);
    expect(rests('thief')).toBeLessThan(even * 0.8);
  });

  it('has the thief wait while something great is on for all of them, but not while the domes are down', () => {
    const { game } = alone();
    const { jobs, twists } = game.bout!;
    const thief = game.vehicles.findIndex((v) => jobs.of(v) === 'thief');
    const keen = (): number => jobs.likes(thief, 'planet', 0, 0);
    const free = keen();
    twists.on = 'boost';
    expect(keen()).toBeLessThan(free / 5);
    twists.on = 'raid';
    expect(keen()).toBe(free);
    twists.on = null;
    expect(keen()).toBe(free);
  });

  it('leaves one of two mates with whoever drives, and the other one at home', () => {
    const { game } = alone();
    const { me } = game;
    const { jobs, wings } = game.bout!;
    run(game, 0.2);
    const mates = game.vehicles.filter((v) => v.team === me.team && v !== me);
    const [by, at] = [0, 1].map((k) => mates.find((v) => !wings.of(game.who(v)) === !!k)!);
    const { x, y } = game.bout!.home(me)!;
    const [near, far] = [by, at].map((v) => [
      jobs.likes(game.who(v!), 'thing', x, y),
      jobs.likes(game.who(v!), 'thing', -x, y),
    ]) as [number[], number[]];
    expect(near[0]).toBe(near[1]);
    expect(far[1]).toBeLessThan(far[0]! / 4);
    // whoever of the others comes there is what it is there for
    const foe = game.vehicles.find((v) => v.team !== me.team)!;
    [foe.x, foe.y] = [x + 200, y];
    expect(jobs.wants(game.who(at!), foe, false)).toBeGreaterThan(
      jobs.wants(game.who(by!), foe, false),
    );
    // it wears no sign for it: that is for those one is to look out for
    expect(jobs.wears(at!)).toBeNull();
  });

  it('is there for nobody who is for themselves, nor with `?jobs=none`, nor where people are on both sides', () => {
    const none = (game: ReturnType<typeof blankGame>['game']): boolean =>
      game.vehicles.every((v) => game.bout!.jobs.of(v) === null);
    expect(none(alone('bruiser', 'solo').game)).toBe(true);
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.jobs = false;
    game.lineUp('bruiser');
    expect(none(game)).toBe(true);
    // friends have them whatever the page says
    game.lineUp(party(['bruiser', 'wasp']));
    expect(none(game)).toBe(false);
    game.lineUp(party(['bruiser', 'wasp', 'tank', 'mule', 'mech', 'streak']));
    if (new Set(game.people.map((v) => v.team)).size === 2) expect(none(game)).toBe(true);
  });
});

describe('whoever has robbed what people have at home', () => {
  const stage = alone();
  const { game } = stage;
  /** One with that job on its way with so many of ours and some more, out on the lawn. */
  const robs = (job: string, n: number, anew = true): Vehicle => {
    if (anew) stage.again('bruiser');
    const { jobs } = game.bout!;
    const v = game.vehicles.find((o) => jobs.of(o) === job)!;
    stage.put(v, 0, 700, 0);
    stage.loads(v, n + 250);
    jobs.took(game.who(v), n);
    return v;
  };
  const strikes = (v: Vehicle, by: Vehicle): number => {
    const had = v.load!.n;
    game.bout!.hits(v, by, { part: 0.2, least: 5, hard: 100, spoils: 0.5 }, v.x, v.y, v.z);
    return had - v.load!.n;
  };

  it('gives all of it back at one blow, and it is told as what was ours', () => {
    const thief = robs('thief', 400);
    const { bout, me } = Object.assign(game, { bout: game.bout! });
    stage.put(me, 60, 700, 0);
    expect(bout.robber).toBe(thief);
    expect(strikes(thief, me)).toBe(400);
    expect(bout.robber).toBeNull();
    stage.goes(1.5, () => ({}));
    expect(me.load!.n).toBeGreaterThan(330);
    expect(bout.sums.all.got.back).toBeGreaterThan(330);
    // that was it: the next blow is one like any other
    const { n } = thief.load!;
    expect(strikes(thief, me)).toBeLessThan(n / 2);
  });

  it('gives it back to the mate on the leash as well, but the one at home leaves it to whoever drives', () => {
    for (const leashed of [true, false]) {
      stage.again('bruiser');
      run(game, 0.2);
      const thief = robs('thief', 400, false);
      const { wings, jobs } = game.bout!;
      const mates = game.vehicles.filter((v) => v.team === game.me.team && v !== game.me);
      const by = mates.find((v) => !!wings.of(game.who(v)) === leashed)!;
      stage.put(by, 60, 700, 0);
      const n = strikes(thief, by);
      if (leashed) expect(n).toBe(400);
      else expect(n).toBeLessThan(300);
      expect(jobs.has(game.who(thief))).toBe(leashed ? 0 : 400);
    }
  });

  it('has got away with it once it is home, or if it is one of its own who runs into it', () => {
    const thief = robs('hunter', 300);
    const { jobs, planets } = game.bout!;
    const other = game.vehicles.find((v) => v.team === thief.team && v !== thief)!;
    expect(jobs.caught(thief, other)).toBe(0);
    expect(jobs.has(game.who(thief))).toBe(300);
    const { x, y } = planets[thief.team]!;
    stage.put(thief, x, y, 0);
    for (let i = 0; i < 6; i++) game.bout!.step(1 / 120, i);
    expect(jobs.has(game.who(thief))).toBe(0);
    stage.put(thief, 0, 700, 0);
    stage.loads(thief, 300);
    expect(strikes(thief, game.me)).toBeLessThan(200);
  });
});
