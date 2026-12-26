import { afterEach, expect, test, vi } from 'vitest';
import { Full, minds, WANTS } from './phone';

/** A page in a frame or by itself, in an app that lets it have all of the screen or does not. */
class Page {
  /** What there is on it, by how it is asked for. */
  private readonly all = new Map<string, { clicked?: () => void; [k: string]: unknown }>();
  private changed = (): void => undefined;
  private full: object | null = null;
  readonly kept: number[] = [];
  readonly body: Full;

  constructor({ wants = 0, framed = true, lets = true, coarse = true } = {}) {
    const root = {
      requestFullscreen: (): Promise<void> =>
        lets ? Promise.resolve(this.turn(root)) : Promise.reject(new TypeError('no')),
    };
    const page = { ...root, classList: { toggle: () => undefined } };
    vi.stubGlobal('self', framed ? {} : globalThis);
    vi.stubGlobal('top', framed ? {} : globalThis);
    vi.stubGlobal('location', { href: 'https://here/' });
    vi.stubGlobal('navigator', { userAgent: 'Android' });
    vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
    vi.stubGlobal('document', {
      hidden: false,
      body: page,
      documentElement: root,
      querySelector: (q: string) => this.at(q),
      querySelectorAll: (q: string) => [this.at(q)],
      addEventListener: (_: string, f: () => void) => (this.changed = f),
      exitFullscreen: () => Promise.resolve(this.turn(null)),
    });
    Object.defineProperty(document, 'fullscreenElement', { get: () => this.full });
    this.at('#refused').hidden = true;
    this.body = new Full(wants, (w) => this.kept.push(w));
  }

  turn(to: object | null): void {
    this.full = to;
    this.changed();
  }

  get on(): boolean {
    return this.full !== null;
  }

  at(q: string): { clicked?: () => void; [k: string]: unknown } {
    let e = this.all.get(q);
    if (!e) {
      const made: { clicked?: () => void; [k: string]: unknown } = {
        addEventListener: (_: string, f: () => void) => (made.clicked = f),
      };
      this.all.set(q, (e = made));
    }
    return e;
  }

  /** A finger on the button, and until all of it is done. */
  async taps(): Promise<void> {
    this.at('[data-full]').clicked!();
    await new Promise((done) => setTimeout(done, 0));
  }
}
afterEach(() => vi.unstubAllGlobals());

test('the button has all of the screen and lets go of it, and that is kept', async () => {
  const p = new Page();
  p.body.goes();
  expect(p.on).toBe(false);
  await p.taps();
  expect(p.on).toBe(true);
  await p.taps();
  expect(p.on).toBe(false);
  expect(p.kept).toEqual([WANTS.all, WANTS.less]);
});

test('what was asked for once comes with the first finger on the page', () => {
  const p = new Page({ wants: WANTS.all });
  p.body.goes();
  expect(p.on).toBe(true);
  // and one who swiped it off is left in peace
  p.turn(null);
  p.body.goes();
  expect(p.on).toBe(false);
  expect(p.kept).toEqual([WANTS.less]);
});

test('a page of its own on a phone has all of the screen without being asked', () => {
  const p = new Page({ framed: false });
  p.body.goes();
  expect(p.on).toBe(true);
  const mouse = new Page({ framed: false, coarse: false });
  mouse.body.goes();
  expect(mouse.on).toBe(false);
});

test('an app that does not let it says so', async () => {
  const p = new Page({ lets: false });
  await p.taps();
  expect(p.on).toBe(false);
  expect(p.at('#refused').hidden).toBe(false);
  expect(String(p.at('#refused p').textContent)).toContain('Chrome');
  expect(p.kept).toEqual([]);
  p.at('#so-be-it').clicked!();
  expect(p.at('#refused').hidden).toBe(true);
});

/** A page whose picture can be taken away: what it said, how often it was loaded anew, and a tap. */
function shown(): {
  hides: (hidden: boolean) => void;
  loses: () => void;
  taps: () => void;
  said: string[];
  loaded: () => number;
} {
  const [page, picture, said] = [new EventTarget(), new EventTarget(), [] as string[]];
  let [hidden, loaded] = [false, 0];
  const taps = new EventTarget();
  vi.stubGlobal('document', page);
  Object.defineProperty(page, 'hidden', { get: () => hidden });
  vi.stubGlobal('location', { reload: () => loaded++ });
  vi.stubGlobal('addEventListener', taps.addEventListener.bind(taps));
  minds(picture, (what) => said.push(what));
  return {
    hides: (to) => {
      hidden = to;
      page.dispatchEvent(new Event('visibilitychange'));
    },
    loses: () => picture.dispatchEvent(new Event('webglcontextlost')),
    taps: () => taps.dispatchEvent(new Event('pointerup')),
    said,
    loaded: () => loaded,
  };
}

test('a page that lost its picture while nobody looked is there again as they come back', () => {
  const p = shown();
  p.hides(true);
  p.loses();
  // not while it is still put away: a phone may take that one as well
  expect(p.loaded()).toBe(0);
  p.hides(false);
  expect(p.loaded()).toBe(1);
  expect(p.said).toEqual([]);
});

test('some phones only tell of it once one is back', () => {
  const p = shown();
  p.hides(true);
  p.hides(false);
  expect(p.loaded()).toBe(0);
  p.loses();
  expect(p.loaded()).toBe(1);
});

test('one that is lost before their eyes waits for a tap', () => {
  const p = shown();
  p.loses();
  expect(p.loaded()).toBe(0);
  expect(p.said.length).toBe(1);
  p.taps();
  expect(p.loaded()).toBe(1);
});
