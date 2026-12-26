import { expect, test } from 'vitest';
import { chartOf, type Dot } from './map';
import { Radar } from './radar';
import { inkOf, placesOf } from './testing';

const PLACE = { left: 600, right: 710, top: 6, bottom: 84 };
const radar = () => {
  const { ink, said } = inkOf();
  const canvas = { width: 300, height: 150, style: { width: '', height: '' } };
  const chart = chartOf('arena', 110, 78);
  const { tops } = placesOf({ '#map': PLACE });
  const map = new Radar(ink, tops, canvas as unknown as HTMLCanvasElement, chart);
  return { map, canvas, chart, said };
};
const DOT: Dot = { x: 300, y: -120, r: 2, color: '#2f7df0', edge: '#fff' };

test('the page has room for the map and nothing is painted there', () => {
  const { canvas, chart } = radar();
  expect([canvas.width, canvas.height]).toEqual([1, 1]);
  expect(canvas.style).toEqual({ width: `${chart.wide}px`, height: `${chart.high}px` });
});

test('everybody is where they are in the arena, those who come last on top', () => {
  const { map, chart, said } = radar();
  const [x, y] = chart.at(DOT.x, DOT.y);
  map.stands([DOT, { ...DOT, round: true }, { ...DOT, x: 0, y: 0, a: Math.PI / 2, r: 5 }]);
  map.draw();
  const [at, sheet, dot, wheel, hub, goer, about, own] = said();
  expect(at).toBe('at 600 6 1 0 0.86');
  expect(sheet!.startsWith('map 0 0')).toBe(true);
  const near = (l: string, by: number, r: number): void => {
    const [, u, v, w] = l.split(' ');
    expect(Number(u)).toBeCloseTo(x - by, 1);
    expect(Number(v)).toBeCloseTo(y - by, 1);
    expect(Number(w)).toBeCloseTo(r * 2, 1);
  };
  near(dot!, 2, 2);
  near(wheel!, 2, 2);
  near(hub!, 0.72, 0.72);
  // north is up there: it turns the other way round than on the page
  const [mx, my] = chart.at(0, 0);
  const [, u, v, size, turned] = goer!.split(' ').map(Number);
  expect([u, v]).toEqual([+(600 + mx).toFixed(2), +(6 + my).toFixed(2)]);
  expect([size, turned]).toEqual([1, -1.57]);
  expect([about, own].map((l) => l!.split(' ')[0])).toEqual(['about-goer', 'goer']);
  // those of the beat before stay until there are others
  map.draw();
  expect(said()).toHaveLength(9);
  map.stands([]);
  map.draw();
  expect(said()).toHaveLength(2);
});

test('friends are round there, rivals come to a point, and the golden bone is one', () => {
  const { map, said } = radar();
  const drawn = (more: Partial<Dot>): string[] => {
    map.stands([{ ...DOT, ...more }]);
    map.draw();
    return said()
      .slice(2)
      .map((l) => l.split(' ')[0]!)
      .filter((l) => l !== 'at');
  };
  expect(drawn({ friend: true })).toEqual(['box']);
  expect(drawn({ friend: false })).toEqual(['about-fang', 'fang']);
  expect(drawn({ bone: true })).toEqual(['about-bone', 'bone']);
});
