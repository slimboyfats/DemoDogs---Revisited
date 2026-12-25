import { describe, expect, it } from 'vitest';
import { ARENA_NAMES } from '../world/worlds';
import { Locker, stash, stashOf } from './locker';
import {
  DEEDS,
  Deeds,
  NOTHING,
  ofSort,
  PRIZES,
  prizeOf,
  SORTS,
  wearOf,
  whereOf,
  wornAs,
} from './prizes';

describe('what there is to win', () => {
  it('is had by what is counted, each thing by something else', () => {
    const asks = PRIZES.map((p) => {
      const { where, deed, much, by } = prizeOf(p);
      return `${where} ${deed} ${much} ${by}`;
    });
    expect(new Set(asks).size).toBe(PRIZES.length);
    expect(DEEDS.filter((d) => !PRIZES.some((p) => prizeOf(p).deed === d))).toEqual([]);
  });

  it('is one thing of each sort in every arena, however that is played', () => {
    for (const name of ARENA_NAMES) {
      const at = PRIZES.filter((p) => prizeOf(p).where === whereOf(name));
      expect(at.map((p) => prizeOf(p).sort)).toEqual([...SORTS]);
    }
  });

  it('is told to others in four letters, and what makes no sense is nothing', () => {
    for (const sort of SORTS)
      for (const p of ofSort(sort)) {
        const wear = { ...NOTHING, [sort]: p };
        expect(wearOf(wornAs(wear))).toEqual(wear);
      }
    expect(wornAs(NOTHING)).toBe('0000');
    for (const odd of ['8000', '12', '12345', 'abcd', '', 1234, null, undefined])
      expect(wearOf(odd)).toEqual(NOTHING);
  });
});

describe('a locker', () => {
  /** Another round, in which this was done. */
  const does = (deeds: Deeds, ...did: Parameters<Deeds['did']>[]): Deeds => {
    deeds.begins(null);
    for (const d of did) deeds.did(...d);
    return deeds;
  };

  it('counts what was done in a round once, however often it is asked', () => {
    const locker = new Locker(stash());
    const deeds = does(new Deeds(), ['shot'], ['wreck']);
    for (let i = 0; i < 5; i++) expect(locker.counts(deeds, 'arena')).toEqual([]);
    expect([locker.far('confetti'), locker.far('smoke')]).toEqual([1, 1]);
    // what is won in one place only does not get on in another
    expect(locker.counts(does(deeds, ['shot'], ['wreck']), 'moon')).toEqual([]);
    expect([locker.far('confetti'), locker.far('smoke')]).toEqual([1, 2]);
    expect(locker.counts(does(deeds, ['shot', 2], ['wreck', 2]), 'arena')).toEqual(['confetti']);
    expect(locker.counts(deeds, 'arena')).toEqual([]);
    expect([locker.far('confetti'), locker.far('smoke')]).toEqual([3, 4]);
  });

  it('asks for some of it in one round, and for some in one go', () => {
    const locker = new Locker(stash());
    const deeds = new Deeds();
    locker.counts(does(deeds, ['got', 4000]), 'arena');
    expect(locker.counts(does(deeds, ['got', 5000]), 'arena')).toEqual([]);
    expect([locker.far('tophat'), locker.far('tiger')]).toEqual([5000, 9000]);
    expect(locker.counts(does(deeds, ['got', 6000]), 'arena')).toEqual(['tophat']);

    expect(locker.counts(does(deeds, ['row', 9], ['row', 14], ['row', 3]), 'gulch')).toEqual([]);
    expect(locker.far('dust')).toBe(14);
    deeds.did('row', 15);
    expect(locker.counts(deeds, 'gulch')).toEqual(['dust']);
  });

  it('does not count twice what those who play together work out anew', () => {
    const locker = new Locker(stash());
    const deeds = new Deeds();
    const sails = (seed: number, n: number): string[] => {
      deeds.begins(seed);
      return Array.from({ length: n }, () => {
        deeds.did('sail');
        return locker.counts(deeds, 'lake');
      }).flat();
    };
    expect(sails(77, 2)).toEqual([]);
    expect(sails(77, 2)).toEqual([]);
    expect(locker.far('snow')).toBe(2);
    expect(sails(78, 1)).toEqual(['snow']);
  });

  it('has on what was won at once, until one picks what to wear', () => {
    const locker = new Locker(stash());
    const deeds = new Deeds();
    locker.counts(does(deeds, ['strike']), 'fair');
    expect(locker.wear.hat).toBe('propeller');
    locker.counts(does(deeds, ['squash']), 'gulch');
    expect(locker.wear.hat).toBe('cowboy');
    expect(locker.fresh).toEqual(['propeller', 'cowboy']);
    locker.sees('cowboy');
    expect(locker.fresh).toEqual(['propeller']);

    locker.puts('hat', 'propeller');
    locker.puts('hat', 'crown');
    locker.counts(does(deeds, ['swallow'], ['win']), 'lake');
    expect(locker.wear).toEqual({ hat: 'propeller', paint: 'ice', trail: null, horn: null });
    locker.puts('hat', null);
    locker.counts(does(deeds, ['slam', 3]), 'moon');
    expect(locker.wear.hat).toBeNull();
    expect(locker.many('hat')).toBe(4);
  });

  it('has a cup once for each time it was won', () => {
    const locker = new Locker(stash());
    expect(locker.did(['cup'])).toEqual(['fanfare']);
    expect(locker.did(['cup', 'podium', 'champion'])).toEqual(['crown', 'fireworks']);
    expect(locker.did(['cup', 'podium', 'champion'])).toEqual([]);
    expect(locker.did(['cup', 'podium', 'champion'])).toEqual(['gold']);
  });

  it('is read as it was kept, but for what makes no sense', () => {
    expect(stashOf(null)).toEqual(stash());
    expect(stashOf('spoilt')).toEqual(stash());
    const kept = stashOf({
      has: ['crown', 'crown', 'hovercraft', 'duck'],
      fresh: ['tiger', 'duck'],
      far: { tiger: 31000, crown: 1, smoke: -3, snow: 'two', nose: 4, stars: 64.5 },
      wears: '6607',
      chose: '1000',
    });
    // nobody wears what is not theirs
    expect(kept).toEqual({
      has: ['crown', 'duck'],
      fresh: ['duck'],
      far: { tiger: 31000 },
      wears: '6007',
      chose: '1000',
    });
    expect(stashOf(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    // the stars were for so many seconds in the air once: nobody has them for that now
    expect(new Locker(kept).counts(new Deeds(), 'moon')).toEqual([]);
  });

  it('knows what is nearest to being won by what was done in a round', () => {
    const locker = new Locker(stash());
    // nothing was done that counts, or not here
    expect(locker.nearest(does(new Deeds()), 'arena')).toBeNull();
    const deeds = does(new Deeds(), ['round'], ['got', 2000], ['shot']);
    locker.counts(deeds, 'arena');
    // two more shots out of the cannon are sooner had than most of a heap of blocks
    expect(prizeOf(locker.nearest(deeds, 'arena')!)).toMatchObject({
      deed: 'shot',
      where: 'arena',
    });
    // where that is not won it is the rounds themselves
    expect(prizeOf(locker.nearest(deeds, 'moon')!)).toMatchObject({ deed: 'round', where: 'any' });
    // nor is what would take a whole week like that
    const slow = does(new Deeds(), ['got', 40]);
    locker.counts(slow, 'moon');
    expect(locker.nearest(slow, 'moon')).toBeNull();
    // what is won already is not told of
    const all = new Locker({ ...stash(), has: [...PRIZES] });
    expect(all.nearest(deeds, 'arena')).toBeNull();
  });
});
