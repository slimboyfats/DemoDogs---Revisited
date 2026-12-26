import { describe, expect, it } from 'vitest';
import type { Bout } from '../game/bout';
import { feuds, Grudges, type Turn } from '../game/feud';
import type { Make } from '../game/garage';
import { scores, tally } from '../game/tally';
import { alone, party } from '../game/testing';
import { among, between, dare, dareAmong, dares, short } from './feud';

const FOES: readonly Make[] = ['wasp', 'tank', 'mule', 'streak'];

/** A round of one in a car against these four, all of whom have more in the end or none of them. */
function ends(g: Grudges, wins: boolean): Turn {
  const own = 'bruiser';
  const had = (m: Make): number => Number((m === own) === wins);
  return g.ends({
    own,
    rival: g.against(own),
    foes: FOES,
    same: false,
    sides: null,
    had,
    robbed: () => 0,
  })!;
}

describe('what a board says of a match', () => {
  it('has the one here first and asks for one more round in other words when it matters', () => {
    const g = new Grudges(feuds());
    const first = between('bruiser', ends(g, false));
    expect(first.sides.map((s) => [s.name, s.was, s.now])).toEqual([
      ['YOU', 0, 0],
      ['BISCUIT', 0, 1],
    ]);
    expect([first.goes, first.over]).toEqual(['ONCE MORE', false]);
    ends(g, true);
    ends(g, true);
    expect(between('bruiser', ends(g, false)).goes).toBe('SETTLE IT!');
    const lost = between('bruiser', ends(g, false));
    expect([lost.goes, lost.over, lost.sides[0]!.has]).toEqual(['REVENGE!', true, 'cone']);
    expect(lost.beaten).toBeUndefined();
  });

  it('tells each of several friends the same from where they stand', () => {
    const crew = [
      { key: 'anna', name: 'ANNA', make: 'bruiser', had: 9 },
      { key: 'max', name: 'MAX', make: 'wasp', had: 4 },
      { key: 'mia', name: 'MIA', make: 'tank', had: 1 },
    ] as const;
    const was = { ...tally(), has: { anna: 2, max: 1 } };
    const scored = scores(was, crew)!;
    const told = crew.map((_, i) => among(crew, scored, i));
    expect(told.map((t) => t.says)).toEqual([
      'You win! The cone is for MIA.',
      'ANNA wins! The cone is for MIA.',
      'ANNA wins! The cone is for you.',
    ]);
    expect(told.map((t) => t.goes)).toEqual(['ONCE MORE', 'REVENGE!', 'REVENGE!']);
    for (const [i, t] of told.entries()) {
      expect(t.sides[0]).toMatchObject({ name: 'YOU', make: crew[i]!.make });
      expect(t.sides.map((s) => s.now).sort()).toEqual([0, 1, 3]);
      expect(t.sides.find((s) => s.make === 'bruiser')!.has).toBe('crown');
      expect(t.sides.find((s) => s.make === 'tank')!.has).toBe('cone');
    }
  });
});

describe('what is said of a match as a round begins', () => {
  it('is how it stands with the dog that has it in for them, and what is missing', () => {
    const { game } = alone('bruiser', 'arena');
    game.lineUp('bruiser');
    expect([dare(game), dares(game)]).toEqual([null, '']);
    const at = (mine: number, theirs: number): string[] => {
      const stands = { wasp: [mine, theirs] as const };
      game.grudges = new Grudges({ ...feuds(), rival: 'wasp', stands });
      game.lineUp('bruiser');
      const { head, says } = dare(game)!;
      return [head, says];
    };
    expect(at(0, 0)).toEqual(['BISCUIT IS AFTER YOU', 'First to 3 wins!']);
    expect(at(1, 0)).toEqual(['YOU 1 : 0 BISCUIT', 'First to 3 wins!']);
    expect(at(2, 1)[1]).toBe('Beat it once more!');
    expect(at(0, 2)[1]).toBe('It needs one more!');
    expect(at(2, 2)).toEqual(['YOU 2 : 2 BISCUIT', 'This one decides!']);
  });

  it('is between them and whoever of their friends has the most', () => {
    const wears = '0000';
    const crew = [
      { key: 'anna', name: 'ANNA', make: 'bruiser', wears },
      { key: 'max', name: 'MAX', make: 'wasp', wears },
      { key: 'mia', name: 'MIA', make: 'tank', wears },
    ] as const;
    const at = (has: Record<string, number>, own: number, n = 3): string[] => {
      const { head, says } = dareAmong(crew.slice(0, n), { ...tally(), has }, own)!;
      return [head, says];
    };
    expect(at({}, 0)).toEqual(['YOU AGAINST MAX', 'First to 3 wins!']);
    expect(at({ mia: 1 }, 0)).toEqual(['YOU 0 : 1 MIA', 'First to 3 wins!']);
    expect(at({ anna: 2, mia: 1 }, 0)[1]).toBe('One more and you win!');
    expect(at({ anna: 2, mia: 1 }, 1)).toEqual(['YOU 0 : 2 ANNA', 'ANNA needs one more!']);
    expect(at({ anna: 2, mia: 2 }, 0)[1]).toBe('One more wins!');
    expect(at({ anna: 2, max: 2 }, 1, 2)[1]).toBe('This one decides!');
    expect(dareAmong(crew.slice(0, 1), tally(), 0)).toBeNull();
  });
});

describe('what is said of it before a round ends', () => {
  it('is how much they are short of the other, once that is not out of reach', () => {
    const { game } = alone('bruiser', 'solo');
    game.grudges = new Grudges({ ...feuds(), rival: 'wasp' });
    game.lineUp('bruiser');
    const says = (left: number, theirs: number, mine: number): string | undefined => {
      const share = (k: number): number => (game.vehicles[k] === game.me ? mine : theirs);
      return short(game, { left, share, teams: false } as unknown as Bout)?.says;
    };
    expect(says(30, 220, 115)).toBe('106 MORE: BEATS BISCUIT');
    expect(says(60, 220, 115)).toBeUndefined();
    expect(says(30, 115, 220)).toBeUndefined();
    expect(says(30, 2200, 115)).toBeUndefined();
  });

  it('is told of a friend too, and of nobody where there is nobody', () => {
    const { game } = alone('bruiser', 'arena');
    game.lineUp(party(['bruiser', 'tank']));
    const bout = { left: 20, share: (k: number) => (game.vehicles[k] === game.me ? 5 : 9) };
    const at = (on: object): string | undefined =>
      short(game, { ...bout, ...on } as unknown as Bout)?.says;
    const name = game.called(game.vehicles.find((v) => v.driven && v !== game.me)!);
    expect(at({ teams: false })).toBe(`5 MORE: BEATS ${name}`);
    game.me.load!.n = 40;
    expect(at({ teams: true, times: 1 })).toBe(`GO HOME: BEATS ${name}`);
    game.lineUp('bruiser');
    expect(at({ teams: false })).toBeUndefined();
  });
});
