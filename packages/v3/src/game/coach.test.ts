import { beforeAll, describe, expect, it } from 'vitest';
import { Coach, known } from './coach';
import { aside, blankGame } from './testing';
import type { Game } from './game';
import type { Mind } from './minds';
import type { Sight } from './rival';
import { NEWS, unpacked } from './unpacks';
import { idle } from './vehicle';

/** What was told in a round, each with how long it stood there. */
interface Told {
  readonly says: string;
  secs: number;
}

function begins(game: Game): void {
  game.lineUp('bruiser');
  game.begin(1);
  while (!game.race.running) game.step(idle());
}

/** What they are told while they drive as one of the others would, but by their own hands. */
function listens(game: Game, coach: Coach, seconds: number, keys = false): Told[] {
  const i = game.vehicles.indexOf(game.me);
  const mind: Mind = game.bout!.mind(i);
  const { sight } = game as unknown as { sight: (this: Game, i: number) => Sight };
  const told: Told[] = [];
  let was = '';
  for (let n = 0; n < seconds * 30; n++) {
    const says = coach.says(keys);
    if (says && says !== was) told.push({ says, secs: 0 });
    if (says) told.at(-1)!.secs += 1 / 30;
    was = says;
    const hands = mind.drive(game.me, sight.call(game, i));
    for (let k = 0; k < 4; k++) game.step(hands);
    game.news.length = game.noises.length = 0;
  }
  return told;
}

describe('who has never played', () => {
  let game: Game;
  const knows = new Set<string>();
  let told: Told[];
  let learnt = 0;
  beforeAll(() => {
    ({ game } = blankGame('bruiser', undefined, 'arena'));
    // what is on for all of them would cut short what is told here, and so would the cannon
    game.twist = ['none'];
    game.changes = false;
    // (nor does anybody get the golden bone in the moment it is told of)
    game.bones = false;
    // (a mate on a leash gets them their first blocks before anybody can tell them how)
    game.leash = false;
    begins(game);
    told = listens(game, new Coach(game, knows, () => learnt++), 60);
    game.bones = true;
  });

  it('is told one thing after another, each once and long enough to be read', () => {
    const says = told.map((t) => t.says);
    expect(says.slice(0, 2)).toEqual([
      'Left thumb: point where you want to go',
      'Smash things: the blocks fly to you',
    ]);
    expect(new Set(says).size).toBe(says.length);
    for (const { secs } of told) expect(secs).toBeLessThan(6.5);
    // the last one may just have begun as we stop listening
    for (const { secs } of told.slice(0, -1)) expect(secs).toBeGreaterThan(1);
  });

  it('has nothing to read for a good part of the first minute', () => {
    expect(told.length).toBeGreaterThan(3);
    expect(told.reduce((n, t) => n + t.secs, 0)).toBeLessThan(36);
  });

  it('is never told again what they have done', () => {
    expect([...knows]).toEqual(expect.arrayContaining(['drive', 'smash']));
    expect(learnt).toBe(knows.size);
    begins(game);
    const again = listens(game, new Coach(game, knows), 12).map((t) => t.says);
    expect(again).not.toContain('Left thumb: point where you want to go');
    expect(again).not.toContain('Smash things: the blocks fly to you');
  });

  it('has one thing to read at a time: a tip makes room for big news', () => {
    begins(game);
    const coach = new Coach(game, new Set(['drive', 'home', 'pile']));
    const goes = (seconds: number): void => {
      for (let n = 0; n < seconds * 120; n++) game.step(idle());
    };
    const tip = 'Smash things: the blocks fly to you';
    expect(coach.says(false)).toBe(tip);
    goes(0.5);
    // there was no time to read it: it comes again
    expect(coach.says(false, true)).toBe('');
    expect(coach.says(false)).toBe(tip);
    goes(3);
    // and now there was
    expect(coach.says(false, true)).toBe('');
    expect(coach.says(false)).toBe('');
  });

  it('hears no more than a few things in a round, and what it is all about first', () => {
    const most = (calm: boolean): string[] => {
      game.calm = calm;
      begins(game);
      // (what there was no time to read is told once more, and does not count until then)
      const heard = listens(game, new Coach(game, new Set()), 95);
      return heard.filter((t) => t.secs > 1.5).map((t) => t.says);
    };
    const [few, many] = [most(true), most(false)];
    game.calm = true;
    expect(new Set(few).size).toBeLessThanOrEqual(6);
    expect(few).toContain('Bring your blocks home: into the BLUE dome');
    expect(new Set(many).size).toBeGreaterThan(new Set(few).size + 2);
  });

  it('reads what is on for all of them once, and not for as long as that lasts', () => {
    game.twist = ['boost'];
    begins(game);
    game.bout!.twists.on = 'boost';
    const told = listens(game, new Coach(game, new Set(known(3))), 9);
    game.twist = ['none'];
    expect(told[0]!.says).toBe('Hold BOOST and hit them flat out');
    expect(told[0]!.secs).toBeLessThan(6);
  });

  it('is told of their own dome, and of none where everyone is for themselves', () => {
    // whoever plays with friends may be on either side
    const crew = ['bruiser', 'wasp', 'streak', 'tank', 'mule', 'puffer'] as const;
    for (const [mine, name] of [
      [0, 'BLUE'],
      [5, 'ORANGE'],
    ] as const) {
      game.lineUp({ crew, mine, seed: 5, rivals: 1 });
      game.begin(1);
      while (!game.race.running) game.step(idle());
      while (game.me.load!.n < 200) {
        const { load, x, y, z } = game.me;
        load!.takes(game.me, 3, load!.n, x, y, z + 20);
      }
      const says = new Coach(game, new Set(['drive', 'smash'])).says(false);
      expect(says).toBe(`Bring your blocks home: into the ${name} dome`);
    }
    // (there everybody is a side of their own, and whoever drives here is the last of them)
    const { game: alone } = blankGame('bruiser', undefined, 'solo');
    alone.twist = ['none'];
    begins(alone);
    const says = listens(alone, new Coach(alone, new Set()), 40).map((t) => t.says);
    expect(says).toContain('The biggest pile at the end wins');
    expect(says.some((s) => /dome|planet/i.test(s))).toBe(false);
  });

  it('is told of the keys if those are what they have', () => {
    begins(game);
    const [first] = listens(game, new Coach(game, new Set()), 1, true);
    expect(first!.says).toBe('Drive with the arrows or W A S D');
  });
});

describe('who has just begun to unpack it', () => {
  const { game } = blankGame('bruiser', undefined, 'arena');
  const knows = new Set<string>();
  /** What comes before all else, once they know it. */
  const basics = ['drive', 'bark', 'smash', 'home', 'bone', 'pile', 'prey'];
  /** What is said in the next round of theirs. */
  const round = (rounds: number, seconds: number): string[] => {
    game.unpacks = () => unpacked(rounds);
    begins(game);
    return listens(game, new Coach(game, knows), seconds).map((t) => t.says);
  };

  it('is told in the first round what all of it is about and nothing else', () => {
    const says = round(0, 60);
    expect(says.length).toBeGreaterThan(2);
    // (and what it means that the dog barks, if somebody comes right at them)
    for (const s of says)
      expect(s).toMatch(/^(Left thumb|Smash |Bring your|Most blocks|Your dog barks)/);
  });

  it('knows what they did a while after they were told, and is not told of it again', () => {
    // (whoever drives here brings something home and robs somebody in a minute)
    expect([...knows]).toEqual(expect.arrayContaining(['drive', 'smash', 'home', 'prey']));
    const says = round(1, 30);
    for (const s of says) expect(s).not.toMatch(/^(Left thumb|Smash |Bring your)/);
  });

  it('is told what was in a present once it is open, and no sooner', () => {
    game.unpacks = () => unpacked(NEWS.indexOf('arms') + 1);
    begins(game);
    const coach = new Coach(game, knows);
    const { present } = game.bout!;
    expect(present!.is).toBe('arms');
    expect(coach.says(false)).not.toMatch(/MISSILE/);
    while (present!.shut) game.step({ ...idle(), gas: 1 });
    expect(coach.says(false)).toBe('A MISSILE! Point at somebody, press the yellow ring');
  });

  it('sees what hands press for it as long as that is told', () => {
    const press = { trick: 'ring', arms: 'ring', throw: 'twice', road: 'holds' } as const;
    for (const [bit, how] of Object.entries(press)) {
      game.unpacks = () => unpacked(NEWS.findIndex((one) => one === bit) + 1);
      begins(game);
      const coach = new Coach(game, new Set(basics));
      let says = '';
      for (let n = 0; !coach.press && n < 40 * 120; n++) {
        says = coach.says(false);
        game.step({ ...idle(), gas: 1 });
      }
      expect(says).toMatch(/^JUMP|ring/);
      expect(coach.press).toBe(how);
      if (how === 'holds') {
        // up there it is BOOST alone: JUMP would be another thing by then
        const { roads } = game.bout!;
        for (let n = 0; !roads.may(game.me) && n < 240; n++)
          game.step({ ...idle(), gas: 1, jump: n === 0 });
        expect(coach.says(false)).toBe(says);
        expect(coach.press).toBe('on');
      }
      // (big news has that place to itself, and nothing to be pressed)
      expect(coach.says(false, true)).toBe('');
      expect(coach.press).toBeNull();
    }
  });

  it('is told of the arena they are in with the last of them, and of all the rest a round later', () => {
    game.twist = ['none'];
    for (const id of ['drive', 'smash', 'home', 'bone', 'bark']) knows.add(id);
    const rest = /BOOST|crates|cans|HARD|planet|twice|corners|flat out|Yellow ring/;
    const last = NEWS.indexOf('change') + 1;
    const says = round(last, 60);
    const { tips } = game.bout!.great!;
    // (the present itself has boost without end for all of them in it, and out of the cannon one aims)
    const asks = [...tips, 'Hold BOOST and hit them flat out', 'Point at what you want to hit'];
    for (const s of says) expect(asks).toContain(s);
    expect(round(last + 1, 60).some((s) => rest.test(s))).toBe(true);
  });

  it('is told whose mark is pink, but for whoever has had their blocks back', () => {
    game.unpacks = () => unpacked(NEWS.indexOf('leash') + 1);
    begins(game);
    const bout = game.bout!;
    const { me, vehicles } = game;
    const thief = vehicles.find((v) => bout.jobs.of(v) === 'thief')!;
    while (bout.present!.shut) game.step({ ...idle(), gas: 1 });
    const says = (more: readonly string[] = []): string =>
      new Coach(game, new Set([...basics, 'leash', ...more])).says(false);
    expect(says()).not.toMatch(/thief/);
    for (let i = thief.load!.n; i < 200; i++) thief.load!.takes(thief, 3, i, 0, 0, 40);
    bout.jobs.took(game.who(thief), 200);
    Object.assign(thief, { x: me.x + 300, y: me.y });
    expect(bout.robber).toBe(thief);
    expect(says()).toMatch(/thief/);
    expect(says(['thief'])).not.toMatch(/thief/);
  });

  it('is told of no more than that with friends, though all of it is there', () => {
    // (what is on for all of them is told to all of them)
    game.twist = ['none'];
    game.changes = false;
    game.unpacks = () => unpacked(0);
    game.lineUp({ crew: ['bruiser', 'tank'], mine: 0, seed: 5, rivals: 1 });
    game.begin(1);
    while (!game.race.running) game.step(idle());
    expect(game.box.lacks.size).toBe(0);
    const coach = new Coach(game, new Set());
    coach.far = () => unpacked(0);
    const says = listens(game, coach, 60).map((t) => t.says);
    expect(says.length).toBeGreaterThan(2);
    for (const s of says) expect(s).not.toMatch(/\bring\b|twice|BOOST|crates|planet/);
  });
});

describe('who has played a few rounds', () => {
  it('is not told to do what they have just done, but for what takes a button', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const knows = new Set<string>();
    begins(game);
    for (const deed of ['stolen', 'wreck'] as const) game.did(game.me, deed, 90);
    game.me.flips = 0.3;
    new Coach(game, knows).says(false);
    expect([...knows].sort()).toEqual(['hot', 'prey', 'ram']);
  });

  it('has one thing to read as they set out: who is after them comes before any tip', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    const coach = new Coach(game, new Set(['drive', 'smash', 'home', 'bone']));
    const counted = (dared: boolean): Set<string> => {
      game.lineUp('bruiser');
      coach.dared = dared;
      game.begin(1);
      const said = new Set<string>();
      while (!game.race.running) {
        game.step(idle());
        said.add(coach.says(false));
      }
      return said;
    };
    expect([...counted(false)]).toEqual([expect.stringContaining('BULL RUSH')]);
    expect([...counted(true)]).toEqual(['']);
  });

  it('knows how it goes, and is told what an arena has that is there nowhere else', () => {
    expect(known(2)).toEqual([]);
    const knows = new Set(known(3));
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.twist = ['none'];
    game.changes = false;
    begins(game);
    // nobody had these yet when they played: what their own vehicle can do, and to throw
    const own = 'Yellow ring: BULL RUSH whoever is ahead of you';
    const throws = 'JUMP twice: THROW your blocks, they come back';
    // out on the lawn with a pile on them, and somebody right ahead who has one too
    const { me } = game;
    const foe = game.vehicles.find((v) => game.bout!.foes(me, v))!;
    const coach = new Coach(game, knows);
    const told: string[] = [];
    for (let n = 0; n < 17 * 30; n++) {
      for (const [k, v] of game.vehicles.entries())
        if (v !== me && v !== foe) aside(v, k);
        else {
          Object.assign(v, { x: v === me ? -300 : 0, y: 600, a: 0, vx: 0, vy: 0, safe: 0 });
          for (let i = v.load!.n; i < 200; i++) v.load!.takes(v, 3, i, v.x, v.y, v.z + 20);
        }
      const says = coach.says(false);
      if (says && says !== told.at(-1)) told.push(says);
      for (let k = 0; k < 4; k++) game.step(idle());
    }
    expect(told).toEqual([own, throws]);
    // the first of them there is time to read before the start
    game.lineUp('bruiser');
    game.begin(1);
    expect(new Coach(game, knows).says(false)).toBe(own);
    begins(game);
    // and once they have done them they hear no more of it
    for (const id of ['rush', 'throw', 'road', 'leash', 'thief', 'bark']) {
      expect(known(3)).not.toContain(id);
      knows.add(id);
    }
    expect(listens(game, new Coach(game, knows), 10)).toEqual([]);
    const lake = blankGame('bruiser', undefined, 'lake').game;
    lake.twist = ['none'];
    begins(lake);
    const says = listens(lake, new Coach(lake, knows), 60).map((t) => t.says);
    const { tips } = lake.bout!.great!;
    expect(says.length).toBeGreaterThan(0);
    // (what the bark means everybody hears twice, whatever they know: it is new)
    const others = ['Dodge the red rings on your way home', 'Your dog barks ONCE: JUMP!'];
    for (const s of says) expect([...tips, ...others]).toContain(s);
  });

  it('is told what the great thing is there for with that before their nose', () => {
    const { game } = blankGame('bruiser', undefined, 'arena');
    game.twist = ['none'];
    begins(game);
    const { me } = game;
    const cannon = game.bout!.great!;
    const hears = (far: number, a: number): boolean => {
      const coach = new Coach(game, new Set([...known(3), 'throw']));
      let told = false;
      for (let n = 0; n < 8 * 120; n++) {
        Object.assign(me, { x: far, y: 0, a, vx: 0, vy: 0, safe: 9 });
        game.step(idle());
        told ||= coach.says(false) === cannon.tips[0];
      }
      return told;
    };
    expect(hears(500, 0)).toBe(false);
    expect(hears(1100, Math.PI)).toBe(false);
    expect(hears(500, Math.PI)).toBe(true);
  });
});
