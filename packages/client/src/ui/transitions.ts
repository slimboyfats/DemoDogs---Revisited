/**
 * Menu changes as one move (the View Transitions API): the screen going away is pushed out to the
 * side it came from, the new one slides in after a yellow band sweeps across, and the car stand
 * glides between home and the online room. The hall behind every menu stays live and never moves.
 *
 * Where the API is missing, the page is hidden or the device asks for less motion, the change is
 * made at once, exactly as before. The look is all in theme.css (`html[data-vt=...]`).
 */

/** Which way a change goes: deeper into the menus, back out, or a step along a row of tabs. */
export type Way = 'forward' | 'back' | 'next' | 'prev';

/** How deep each menu screen is: a move to a deeper one is forward, to a shallower one back. */
const DEPTH: Readonly<Record<string, number>> = {
  menu: 0,
  quick: 1,
  help: 1,
  career: 1,
  online: 1,
  tracks: 1,
  tutAsk: 1,
  seed: 2,
  tourSetup: 2,
  pit: 2,
  results: 2,
  tutEnd: 2,
  pauseMenu: 2,
  loader: 3,
};

/** The way a change of screen goes, from its depth (equal depths go forward). */
export function wayBetween(from: string, to: string): Way {
  return (DEPTH[to] ?? 1) < (DEPTH[from] ?? 1) ? 'back' : 'forward';
}

/** Long enough for the band to sweep past; theme.css's timings fit inside it. */
const BAND_MS = 520;

let running: ViewTransition | null = null;
let held: readonly string[] = [];
let bandTimer = 0;

function reduced(): boolean {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Can this page animate a change at all? */
export function canMorph(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    document.visibilityState === 'visible' &&
    !reduced()
  );
}

/** End a move at once (the race is about to be shown: it never waits behind a picture). */
export function settle(): void {
  running?.skipTransition();
}

/**
 * Make a change to the page as one animated move. `update` changes the DOM; with the API it runs a
 * frame later (once the old picture is taken), so the caller must not read the new layout straight
 * after. `tags` are classes put on <html> for the length of the move (`vt-stage`: the stand glides).
 */
export function morph(update: () => void, way: Way, tags: readonly string[] = []): void {
  if (!canMorph()) {
    update();
    return;
  }
  const html = document.documentElement;
  // one at a time: a newer move finishes the older one at once (its update still runs first)
  running?.skipTransition();
  clearTimeout(bandTimer);
  html.classList.remove('vt-in', ...held);
  html.dataset.vt = way;
  held = tags;
  for (const t of tags) html.classList.add(t);
  let t: ViewTransition;
  try {
    t = document.startViewTransition(() => {
      update();
      // the band is drawn only in the new picture, so it sweeps over the old one
      if (way === 'forward' || way === 'back') html.classList.add('vt-in');
    });
  } catch {
    delete html.dataset.vt;
    html.classList.remove(...tags);
    held = [];
    update();
    return;
  }
  running = t;
  t.ready.catch(() => undefined);
  t.updateCallbackDone.catch(() => undefined);
  const pace = parseFloat(getComputedStyle(html).getPropertyValue('--vt-pace')) || 1;
  bandTimer = window.setTimeout(() => html.classList.remove('vt-in'), BAND_MS * pace);
  void t.finished
    .catch(() => undefined)
    .then(() => {
      if (running !== t) return;
      running = null;
      delete html.dataset.vt;
      html.classList.remove(...held);
      held = [];
    });
}
