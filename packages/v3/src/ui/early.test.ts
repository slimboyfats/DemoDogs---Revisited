import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Early } from './early';

/** A button of a page, told by its id. */
class Button {
  readonly is = new Set<string>();
  readonly classList = {
    add: (name: string) => this.is.add(name),
    remove: (name: string) => this.is.delete(name),
  };
  readonly said = new Map<string, string>();
  readonly style = { setProperty: (name: string, to: string) => this.said.set(name, to) };
  clicked = 0;

  constructor(readonly id: string) {}

  closest(): this {
    return this;
  }

  matches(at: string): boolean {
    return at.split(', ').includes(this.id);
  }

  click(): void {
    this.clicked++;
  }

  /** How far it is filled, 0 to 1. */
  get filled(): number {
    return Number(this.said.get('--done'));
  }
}

let play: Button;
/** Whoever hears of a tap before the button does. */
let hears: ((e: unknown) => void) | null;
/** A finger on a button; whether nobody but whoever hears of it first gets to know. */
function taps(target: Button): boolean {
  let held = false;
  hears?.({ target, stopImmediatePropagation: () => (held = true) });
  return held;
}
const as = (b: Button): HTMLElement => b as unknown as HTMLElement;

beforeEach(() => {
  play = new Button('#play');
  hears = null;
  vi.stubGlobal('document', {
    querySelector: () => play,
    addEventListener: (_: string, f: typeof hears) => (hears = f),
    removeEventListener: () => (hears = null),
  });
});
afterEach(() => vi.unstubAllGlobals());

const asked = async (early: Early): Promise<boolean> =>
  Promise.race([early.asked.then(() => true), Promise.resolve().then(() => false)]);

test('PLAY fills up evenly, however what it stands for comes in', () => {
  const early = new Early('#prev, #next');
  expect(play.is).toContain('fills');
  expect(play.filled).toBe(0);
  early.told(0.6);
  let last = 0;
  for (let i = 0; i < 60; i++) {
    early.step(1 / 60);
    expect(play.filled).toBeGreaterThanOrEqual(last);
    expect(play.filled - last).toBeLessThan(0.1);
    last = play.filled;
  }
  expect(last).toBeCloseTo(0.6, 2);
  early.full();
  expect(play.is).not.toContain('fills');
});

test('what comes after the first picture goes on from where that got to', () => {
  const early = new Early('#prev, #next');
  const on = (): void => {
    for (let i = 0; i < 90; i++) early.step(1 / 60);
  };
  early.told(0.3);
  on();
  early.goes();
  early.told(0);
  on();
  expect(play.filled).toBeCloseTo(0.3, 2);
  early.told(1);
  on();
  expect(play.filled).toBeCloseTo(1, 2);
});

test('what is tapped before there is a game is done once there is one, and the last of it only', async () => {
  const early = new Early('#prev, #next');
  const [next, cup] = [new Button('#next'), new Button('#cup')];
  // another vehicle is there at once: that is none of its business
  expect(taps(next)).toBe(false);
  expect(await asked(early)).toBe(false);
  expect(taps(play)).toBe(true);
  expect(await asked(early)).toBe(true);
  expect(taps(cup)).toBe(true);
  expect([play.is.has('held'), cup.is.has('held')]).toEqual([false, true]);
  early.ends();
  expect([play.clicked, cup.clicked, next.clicked]).toEqual([0, 1, 0]);
  expect(cup.is.size).toBe(0);
  // and from then on every button hears for itself
  expect(taps(play)).toBe(false);
});

test('nothing is done by itself if nothing was tapped', () => {
  const early = new Early('#prev');
  early.ends();
  expect(play.clicked).toBe(0);
  expect(play.is.size).toBe(0);
});

test('whoever comes by a friend’s link goes to them, whatever they tap meanwhile', async () => {
  const online = new Button('#online');
  const early = new Early('#prev', as(online));
  expect(online.is).toContain('held');
  expect(await asked(early)).toBe(true);
  expect(taps(play)).toBe(true);
  expect(play.is.has('held')).toBe(false);
  early.ends();
  expect([online.clicked, play.clicked]).toEqual([1, 0]);
});
