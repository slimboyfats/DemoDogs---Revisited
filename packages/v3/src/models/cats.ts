import { M } from '../engine/materials';
import { buggy } from './buggy';
import { ears, eyesUp, GINGER, SCRATCH, SOOT, theirs, whiskers } from './cat';
import { DUKE } from './dog';
import type { Vehicle } from './kit';
import { mech } from './mech';
import { tank } from './tank';

/** What the cats took from others and painted: a tank, a walker and a buggy. */

export const catTank = (): Vehicle => ({
  ...theirs(
    tank(),
    {
      [M.olive]: M.cat,
      [M.oliveBrown]: M.cat,
      [M.oliveDark]: M.catDark,
      [M.oliveLight]: M.catLight,
      [M.mud]: M.catDark,
    },
    SCRATCH,
    {
      turret: (v) => {
        ears(v, 1, 9.5, 9, 15, 10);
        eyesUp(v, 34, 6.5, 4.4);
      },
    },
  ),
  name: 'cat-tank',
});

export const catMech = (): Vehicle => ({
  ...theirs(
    mech(),
    {
      [M.plate]: M.cat,
      [M.plateDark]: M.catDark,
      [M.red]: M.catPink,
      [M.redDark]: M.catDark,
      [M.glass]: M.catEye,
      [M.glassHi]: M.catEye,
      [M.lamp]: M.catPink,
    },
    SOOT,
    {
      torso: (v) => {
        ears(v, 12, 7.5, 24, 10, 8);
        whiskers(v, 34, 7, 9, 11);
      },
    },
  ),
  name: 'cat-mech',
});

export const catBuggy = (): Vehicle => ({
  ...theirs(
    buggy({ paint: M.cat, dark: M.catLight, number: 9, driver: DUKE }),
    { [M.white]: M.catEye, [M.yellow]: M.catPink, [M.kerbRed]: M.catPink },
    GINGER,
    {
      body: (v) => {
        ears(v, 24, 5.5, 26, 8, 8);
        eyesUp(v, 46, 3, 2.6);
      },
    },
  ),
  name: 'cat-buggy',
});
