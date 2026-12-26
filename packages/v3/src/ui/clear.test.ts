import { beforeEach, expect, test, vi } from 'vitest';
import { Clear } from './clear';

interface Part {
  left: number;
  top: number;
  wide: number;
  high: number;
  textContent: string;
}
/** What is on the page by now; whoever wants to know that one has another size; and how often it was asked
 * where something is. */
const parts = new Map<string, Part>();
let tells = (): void => undefined;
let asked = 0;

beforeEach(() => {
  parts.clear();
  asked = 0;
  vi.stubGlobal('document', {
    querySelector: (q: string) => ({
      getBoundingClientRect: () => {
        asked++;
        const { left, top, wide, high } = parts.get(q) ?? { left: 0, top: 0, wide: 0, high: 0 };
        return { left, top, right: left + wide, bottom: top + high, width: wide };
      },
      get textContent() {
        return parts.get(q)?.textContent ?? '';
      },
    }),
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(sees: () => void) {
        tells = sees;
      }
      observe(): void {
        // the page is laid out when a test says so
      }
    },
  );
  vi.stubGlobal('addEventListener', () => undefined);
});
const part = (left: number, top: number, wide: number, high: number, textContent = ''): Part => ({
  ...{ left, top, wide, high, textContent },
});

test('where all of it is is asked once, and again when one of them has another size', () => {
  parts.set('#map', part(600, 6, 110, 78));
  const tops = new Clear();
  for (let i = 0; i < 5; i++) tops.looks();
  const once = asked;
  expect(tops.of('#map')).toEqual({ left: 600, right: 710, top: 6, bottom: 84 });
  expect(tops.of('#haul')).toBeNull();
  parts.set('#tells', part(315, 40, 120, 22, 'REX TOOK 90'));
  parts.set('#map', part(500, 6, 110, 78));
  tells();
  tops.looks();
  expect(asked).toBe(once * 2 + 1);
  expect([tops.low, tops.wide, tops.of('#map')!.left]).toEqual([62, 60, 500]);
  // and there may be a tip as well
  parts.set('#tip', part(220, 40, 310, 24, 'Your mate is on a LEASH: catch things with it'));
  tells();
  expect([tops.low, tops.wide]).toEqual([64, 155]);
});

test('names keep off what is drawn at the top, and that need not be as wide as its place', () => {
  parts.set('#score', part(0, 0, 750, 32));
  parts.set('#haul', part(14, 10, 96, 40));
  const tops = new Clear();
  tops.looks();
  expect(tops.over(400, 30, 20, 20)?.right).toBe(750);
  tops.spans('#score', 264, 486);
  expect(tops.over(200, 30, 20, 20)).toBeNull();
  expect(tops.over(250, 30, 20, 20)?.bottom).toBe(32);
  expect(tops.over(250, 60, 20, 20)).toBeNull();
  // and more than its place, as long as that goes on
  tops.spans('#haul', 14, 230);
  expect(tops.over(200, 45, 20, 20)?.bottom).toBe(50);
  // they are not all over the page again only because words have come somewhere else
  tells();
  expect(tops.over(200, 5, 20, 4)).toBeNull();
  // nothing is over what is not on the page
  parts.delete('#haul');
  tells();
  expect(tops.over(100, 45, 20, 20)).toBeNull();
});

test('the way home keeps off the sign that says what something great is worth', () => {
  const tops = new Clear();
  expect(tops.signed(300, 60, 18, 36)).toBe(false);
  Object.assign(tops.sign, { told: true, x: 310, y: 90, wide: 56, high: 30 });
  expect(tops.signed(300, 90, 18, 36)).toBe(true);
  expect(tops.signed(380, 90, 18, 36)).toBe(true);
  // beside it, over it and under it there is room
  expect(tops.signed(390, 90, 18, 36)).toBe(false);
  expect(tops.signed(300, 58, 18, 36)).toBe(false);
  expect(tops.signed(300, 128, 18, 36)).toBe(false);
  tops.sign.told = false;
  expect(tops.signed(300, 90, 18, 36)).toBe(false);
});

test('the arrow stands over the mark of whoever is there, and over the next one if that is in the way', () => {
  const tops = new Clear();
  expect(tops.lifts(300, 120, 18, 36)).toBe(120);
  // each is its middle and its foot, how wide it is to both sides, and how high
  tops.marks.push(310, 124, 26, 24);
  expect(tops.lifts(300, 120, 18, 36)).toBe(100);
  expect(tops.lifts(350, 120, 18, 36)).toBe(100);
  // beside it, over it and under it there is room
  expect(tops.lifts(354, 120, 18, 36)).toBe(120);
  expect(tops.lifts(300, 99, 18, 36)).toBe(99);
  expect(tops.lifts(300, 160, 18, 36)).toBe(160);
  tops.marks.unshift(290, 80, 10, 20);
  expect(tops.lifts(300, 120, 18, 36)).toBe(60);
});
