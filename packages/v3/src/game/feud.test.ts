import { describe, expect, it } from 'vitest';
import { Feud, feuds, feudsOf, Grudges, opposed, POINTS, type Round, type Turn } from './feud';
import { MAKES, type Make } from './garage';
import { alone } from './testing';

const FOES: readonly Make[] = ['wasp', 'tank', 'mule', 'streak'];

/** A round of one in a car against these four: how many blocks each had, and who had some off them. */
function round(
  g: Grudges,
  had: Partial<Record<Make, number>>,
  robbed: Partial<Record<Make, number>> = {},
  more: Partial<Round> = {},
): Turn {
  const own = 'bruiser';
  const rival = g.against(own);
  const of = (m: Make): number => had[m] ?? 0;
  const some = { own, rival, foes: FOES, same: false, had: of } as const;
  return g.ends({ ...some, robbed: (m) => robbed[m] ?? 0, ...more })!;
}
const wins = (g: Grudges): Turn => round(g, { bruiser: 900 });
const loses = (g: Grudges): Turn => round(g, Object.fromEntries(FOES.map((m) => [m, 900])));

describe('a dog that has it in for whoever plays here', () => {
  it('is whoever had the most off them, or else came in right before them', () => {
    const had = { bruiser: 500, wasp: 900, tank: 300, mule: 620, streak: 1500 };
    const robbed = new Grudges(feuds());
    expect(round(robbed, had, { wasp: 40, tank: 210 })).toMatchObject({
      rival: 'tank',
      begins: true,
    });
    expect(robbed.against('bruiser')).toBe('tank');
    const none = new Grudges(feuds());
    expect(round(none, had).rival).toBe('mule');
  });

  it('stays the same until one of them has three points', () => {
    const g = new Grudges(feuds());
    const rival = wins(g).rival;
    expect(g.stands(rival)).toEqual([1, 0]);
    // whoever robs them meanwhile does not change that
    expect(round(g, { bruiser: 5, [rival]: 9 }, { streak: 900 })).toMatchObject({
      rival,
      was: [1, 0],
      now: [1, 1],
      begins: false,
      over: 0,
    });
    expect(round(g, { bruiser: 7, [rival]: 7 }).now).toEqual([1, 1]);
    wins(g);
    const end = wins(g);
    expect(end).toMatchObject({ rival, now: [POINTS, 1], over: 1, beaten: [rival], all: false });
    expect(end.next).not.toBe(rival);
    expect(g.against('bruiser')).toBe(end.next);
    expect(g.stands(end.next!)).toEqual([0, 0]);
  });

  it('wants to be beaten before anybody else comes, and whoever lost wears a cone', () => {
    const g = new Grudges(feuds());
    const { rival } = loses(g);
    loses(g);
    expect(g.wears).toBeNull();
    expect(loses(g)).toMatchObject({ over: -1, next: null, wears: 'cone', beaten: [] });
    expect(g.against('bruiser')).toBe(rival);
    expect([...g.signs('bruiser', rival)]).toEqual([
      [rival, 'horns'],
      ['bruiser', 'cone'],
    ]);
    expect(loses(g).wears).toBe('cone');
    expect(wins(g).wears).toBeNull();
    expect(g.signs('bruiser', rival).has('bruiser')).toBe(false);
  });

  it('tries harder after each match it lost and the nearer it is to that, and less the other way', () => {
    const g = new Grudges(feuds());
    const hard = (): number => g.hard(g.against('bruiser')!);
    const [one, two] = [wins(g), wins(g)].map(({ now }) => now[0]);
    expect([one, two, hard()]).toEqual([1, 2, 2]);
    // the next one has not lost any round yet, but the one before it has lost a match
    wins(g);
    expect(hard()).toBe(1);
    loses(g);
    loses(g);
    expect(hard()).toBe(-1);
    loses(g);
    expect(hard()).toBe(0);
    for (let i = 0; i < 9 * POINTS; i++) loses(g);
    expect(hard()).toBe(-3);
  });

  it('is another one until all nine of them wear a cone, and then it begins anew', () => {
    const g = new Grudges(feuds());
    const beaten: Make[] = [];
    for (let i = 0; i < MAKES.length - 1; i++) {
      let turn = wins(g);
      while (!turn.over) turn = wins(g);
      beaten.push(turn.rival);
      expect(turn.beaten).toEqual(beaten);
      expect(turn.all).toBe(i === MAKES.length - 2);
    }
    expect(new Set(beaten).size).toBe(MAKES.length - 1);
    expect(g.beaten).toEqual([]);
    // a crown for that, until one of them wins again
    const next = g.against('bruiser');
    expect([...g.signs('bruiser', next)]).toEqual([
      [next, 'horns'],
      ['bruiser', 'crown'],
    ]);
    for (let i = 0; i < POINTS; i++) loses(g);
    expect(g.wears).toBe('cone');
  });

  it('is somebody else for as long as they drive what it does, and is not forgotten', () => {
    const g = new Grudges(feuds());
    const { rival } = loses(g);
    const other = g.against(rival);
    expect(other).not.toBe(rival);
    const turn = g.ends({
      own: rival,
      rival: other,
      foes: FOES.filter((m) => m !== rival),
      same: false,
      had: () => 0,
      robbed: () => 0,
    })!;
    expect(turn.rival).not.toBe(rival);
    expect(g.stands(rival)).toEqual([0, 1]);
  });

  it('is one of those who are in the cup there is', () => {
    const g = new Grudges({ ...feuds(), rival: 'wasp', stands: { wasp: [1, 1], tank: [0, 2] } });
    expect(g.against('bruiser', ['tank', 'mule', 'bruiser'])).toBe('tank');
    expect(g.against('bruiser', ['mule', 'bruiser'])).toBeNull();
    expect(round(g, { bruiser: 9 }, {}, { rival: null, foes: ['mule'], same: true }).rival).toBe(
      'mule',
    );
  });

  it('is on the other side, and nobody else moves but one', () => {
    const side = (i: number): number => i % 2;
    const others: readonly Make[] = [
      'wasp',
      'tank',
      'mule',
      'streak',
      'skitter',
      'puffer',
      'bigpaw',
    ];
    for (const foe of others) {
      const all = opposed(others, foe, side);
      expect([...all].sort()).toEqual([...others].sort());
      expect(side(all.indexOf(foe))).not.toBe(side(others.length));
      expect(all.filter((m, i) => m !== others[i]).length).toBeLessThanOrEqual(2);
    }
  });

  it('is put right where what was kept makes no sense', () => {
    const real = {
      rival: 'wasp',
      stands: { wasp: [2, 1] },
      beaten: ['tank'],
      hard: 2,
      wears: 'cone',
    };
    expect(feudsOf(real)).toEqual(real);
    for (const odd of [null, 'spoilt', 7, []]) expect(feudsOf(odd)).toEqual(feuds());
    expect(
      feudsOf({
        ...{ rival: 'horse', stands: { wasp: [9, 1], horse: [1, 1], tank: 'two' } },
        ...{ beaten: ['tank', 'tank', 'horse'], hard: 900, wears: 'socks' },
      }),
    ).toEqual({ ...feuds(), beaten: ['tank'], hard: 6 });
  });
});

describe('a round with one of them in it', () => {
  it('has it there and against them, wherever that is, and it goes for them more than others do', () => {
    for (const world of ['arena', 'solo'] as const) {
      const { game } = alone('bruiser', world);
      game.grudges = new Grudges({ ...feuds(), hard: 2 });
      // nobody has yet: nothing is any different
      game.lineUp('bruiser');
      expect(game.feud).toBeNull();
      for (const rival of MAKES) {
        if (rival === 'bruiser') continue;
        game.grudges = new Grudges({ ...feuds(), rival, hard: 2 });
        game.lineUp('bruiser');
        const { feud, bout, me, vehicles } = game;
        expect(feud!.foe.name).toBe(rival);
        expect(bout!.foes(feud!.foe, me)).toBe(true);
        expect(new Set(vehicles.map((v) => v.name)).size).toBe(8);
        const other = vehicles.find((v) => v !== me && v !== feud!.foe)!;
        expect(feud!.wants(feud!.foe, me)).toBeGreaterThan(1);
        expect(feud!.wants(other, me)).toBeLessThan(1);
        expect(feud!.wants(feud!.foe, other)).toBe(1);
        // it goes all out, but each for themselves not to take a win from whoever drives
        const all = vehicles.map((v) => v.team);
        for (const first of [me, feud!.foe, other]) {
          const order = [first.team, ...all.filter((k) => k !== first.team)];
          feud!.looks({ teams: bout!.teams, order });
          const keen = bout!.teams || first === other;
          expect(feud!.lead(feud!.foe) !== null).toBe(keen);
          expect(feud!.lead(other)).toBeNull();
        }
        expect(game.finery.head(feud!.foe)).toBe('horns');
      }
      // and what it came to is told of all who are against them
      const { rival, foes, had } = Feud.round(game);
      expect(rival).toBe(game.feud!.foe.name);
      expect(foes).toHaveLength(world === 'solo' ? 7 : 4);
      expect(had('bruiser')).toBe(0);
    }
  });

  it('is a near thing: it tries the harder the more whoever drives has, now and in the match', () => {
    const { game } = alone('bruiser', 'arena');
    const lead = (points: [number, number], mine: number, its: number, hard = 0): number => {
      const was = { ...feuds(), rival: 'wasp' as const, stands: { wasp: points }, hard };
      game.grudges = new Grudges(was);
      game.lineUp('bruiser');
      const { bout, feud, vehicles, me } = game;
      bout!.share = (i) => (vehicles[i] === me ? mine : i === feud!.who ? its : 9000);
      feud!.looks(bout!);
      return feud!.lead(feud!.foe)!;
    };
    const even = lead([0, 0], 700, 700);
    expect(even).toBeLessThan(0);
    expect(lead([0, 0], 1900, 700)).toBeLessThan(even);
    expect(lead([0, 0], 700, 1900)).toBeGreaterThan(even);
    expect(lead([2, 0], 700, 700)).toBeLessThan(even);
    expect(lead([0, 2], 700, 700)).toBeGreaterThan(even);
    expect(lead([0, 0], 700, 700, 3)).toBeLessThan(lead([0, 0], 700, 700, 1));
  });

  it('has nobody in it who has it in for those who play together', () => {
    const { game } = alone('bruiser', 'arena');
    game.grudges = new Grudges({ ...feuds(), rival: 'wasp' });
    game.lineUp({ crew: ['bruiser', 'tank'], mine: 0, seed: 3, rivals: 1 });
    expect(game.feud).toBeNull();
  });
});
