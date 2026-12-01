import { describe, expect, it } from 'vitest';
import { canMorph, morph, wayBetween } from './transitions';

describe('menu moves', () => {
  it('goes forward into the menus and back out of them', () => {
    expect(wayBetween('menu', 'quick')).toBe('forward');
    expect(wayBetween('quick', 'seed')).toBe('forward');
    expect(wayBetween('quick', 'menu')).toBe('back');
    expect(wayBetween('pit', 'career')).toBe('back');
    expect(wayBetween('results', 'menu')).toBe('back');
    expect(wayBetween('menu', 'loader')).toBe('forward');
    // side by side is forward, and a screen it does not know sits one deep
    expect(wayBetween('career', 'online')).toBe('forward');
    expect(wayBetween('somewhere', 'menu')).toBe('back');
  });

  it('makes the change at once where there is no View Transitions API', () => {
    expect(canMorph()).toBe(false);
    let done = 0;
    morph(() => done++, 'forward', ['vt-stage']);
    expect(done).toBe(1);
  });
});
