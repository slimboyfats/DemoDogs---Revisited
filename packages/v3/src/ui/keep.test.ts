import { expect, test } from 'vitest';
import { clock } from './board';
import { read } from './keep';

test('what was kept is read back, and nonsense in it is left out', () => {
  expect(read(null).laps).toBe(3);
  expect(read('{"make":"tank","laps":5,"loud":0}')).toMatchObject({
    make: 'tank',
    laps: 5,
    loud: 0,
    zoom: 100,
  });
  expect(read('{"laps":"many","zoom":null}')).toMatchObject({ laps: 3, zoom: 100 });
  expect(read('spoilt')).toMatchObject({ make: 'bruiser' });
});

test('a time is said in minutes and tenths', () => {
  expect(clock(73.46)).toBe('1:13.5');
  expect(clock(59.96)).toBe('1:00.0');
  expect(clock(8.04)).toBe('0:08.0');
});
