import { expect, test } from 'vitest';
import { tint } from './ink';
import { Tank } from './tank';
import { hex, inkOf, placesOf } from './testing';

const BUTTON = { left: 640, right: 736, top: 180, bottom: 276 };
const [FULL, FILLS, REST] = [tint('#ffb21f'), tint('#ffe45c'), tint('#ffffff', 0.22)].map(hex) as [
  string,
  string,
  string,
];

test('the ring round BOOST is as full as the tank, and lies on the middle of the button', () => {
  const { ink, said } = inkOf();
  const { tops } = placesOf({ '#boost': BUTTON });
  let held = false;
  const tank = new Tank(ink, tops, {
    classList: { contains: () => held },
  } as unknown as HTMLElement);
  tank.stands(0.634);
  tank.draw(0.634, false);
  const [at, glass, ring, n] = said();
  expect(at).toBe('at 688 228 1');
  expect(glass!.startsWith('box -48 -48 96 96 ')).toBe(true);
  expect(ring).toBe(`ring 0 0 46 8.5 0.63 ${FULL} ${REST}`);
  expect(n!.startsWith('63 -10 ')).toBe(true);
  // brighter as it fills faster, and smaller with a thumb on it
  held = true;
  tank.draw(0.5, true);
  const [small, , fills] = said();
  expect(small).toBe('at 688 228 0.94');
  expect(fills).toBe(`ring 0 0 46 8.5 0.5 ${FILLS} ${REST}`);
});

test('there is none where the button is not', () => {
  const { ink, said } = inkOf();
  const tank = new Tank(ink, placesOf({}).tops, {} as HTMLElement);
  tank.draw(1, false);
  expect(said()).toEqual([]);
});
