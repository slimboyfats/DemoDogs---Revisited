/**
 * A row of cards that scrolls sideways (the tracks on a phone on its side) also follows a finger slid up or
 * down it, and a mouse dragged or its wheel turned over it. The browser pans the row itself for a sideways
 * swipe (`touch-action: pan-x`) and leaves a swipe that starts up or down to the page, which has nothing
 * to scroll there, so a thumb's arc did nothing at all. This takes those: the row follows the finger's main
 * way and, let go, glides on to the next card that way (further for a flick), and the card under the
 * finger is not pressed by the swipe. Where the row does not scroll sideways (upright it is a grid the
 * screen scrolls) it does nothing.
 */
const SLOP = 10;
/** How far a let-go swipe is thrown on: its speed (px/ms) times this many ms. */
const THROW = 220;
/** A swipe shorter than this falls back to the card it started on. */
const NUDGE = 24;

/**
 * Where a let-go swipe comes to rest: the card stop nearest to where its speed throws it (`speed` is the
 * finger's, px/ms, so the row goes the other way), but never back to the card it started on once it has
 * gone `NUDGE` px, and never past the ends.
 */
export function landing(
  from: number,
  now: number,
  speed: number,
  stops: readonly number[],
): number {
  const way = Math.sign(now - from);
  const thrown = now - speed * THROW;
  let to = stops.reduce((a, b) => (Math.abs(b - thrown) < Math.abs(a - thrown) ? b : a), from);
  if (Math.abs(now - from) >= NUDGE && (to - from) * way < 1) {
    // at least one card on the way it went
    const on = stops.filter((s) => (way > 0 ? s > from + 1 : s < from - 1));
    to = on.length ? (way > 0 ? Math.min(...on) : Math.max(...on)) : now;
  }
  return to;
}

export function swipeRow(row: HTMLElement): void {
  let id: number | null = null;
  let sx = 0;
  let sy = 0;
  let from = 0;
  let last = 0;
  let at = 0;
  let speed = 0;
  let held = false;
  let swiped = -1e9;
  let settle = 0;
  const sideways = () =>
    row.scrollWidth > row.clientWidth + 1 && getComputedStyle(row).overflowX !== 'visible';
  // what a drag moves the row by: the bigger of the two ways the finger went
  const along = (e: PointerEvent) => {
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    return Math.abs(dx) >= Math.abs(dy) ? dx : dy;
  };
  // the row's snap would pull every step back to the card it left, so it is off from the first step of a
  // drag until the glide after it has come to rest on a card (a swipe ended early leaves it where it
  // stopped: the snap then takes it to the nearest card)
  const snapOn = () => {
    clearTimeout(settle);
    settle = 0;
    row.style.scrollSnapType = '';
  };
  row.addEventListener('scrollend', () => {
    if (settle) snapOn();
  });
  /** Where the row stands with each card at its start, as the snap would put it. */
  const stops = () => {
    const pad = parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0;
    const left = row.getBoundingClientRect().left - row.scrollLeft + pad;
    const most = row.scrollWidth - row.clientWidth;
    return [...row.children].map((c) =>
      Math.min(most, Math.max(0, c.getBoundingClientRect().left - left)),
    );
  };
  row.addEventListener('pointerdown', (e) => {
    if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    id = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    speed = 0;
    held = false;
  });
  row.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const d = along(e);
    if (!held) {
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < SLOP || !sideways()) return;
      // a finger going sideways is the browser's to pan (it says so with pointercancel)
      if (e.pointerType !== 'mouse' && Math.abs(e.clientX - sx) > Math.abs(e.clientY - sy)) {
        id = null;
        return;
      }
      held = true;
      clearTimeout(settle);
      settle = 0;
      row.style.scrollSnapType = 'none';
      from = row.scrollLeft;
      last = d;
      at = e.timeStamp;
      try {
        row.setPointerCapture(e.pointerId);
      } catch {
        /* gone already */
      }
      return;
    }
    const step = d - last;
    row.scrollLeft -= step;
    const dt = Math.max(1, e.timeStamp - at);
    speed = speed * 0.4 + (step / dt) * 0.6;
    last = d;
    at = e.timeStamp;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    if (!held) return;
    // the swipe was not a press: the card it ends on is not picked
    swiped = e.timeStamp;
    const to = landing(from, row.scrollLeft, speed, stops());
    row.scrollTo({ left: to, behavior: 'smooth' });
    // (where there is no scrollend: the snap comes back once the glide is there)
    const there = () => {
      if (Math.abs(row.scrollLeft - to) < 2) snapOn();
      else settle = window.setTimeout(there, 250);
    };
    settle = window.setTimeout(there, 250);
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
  row.addEventListener(
    'click',
    (c) => {
      if (c.timeStamp - swiped > 400) return;
      c.stopPropagation();
      c.preventDefault();
    },
    true,
  );
  // a mouse wheel turned up or down slides the row
  row.addEventListener(
    'wheel',
    (e) => {
      if (e.deltaX || !e.deltaY || e.ctrlKey || !sideways()) return;
      e.preventDefault();
      row.scrollBy({ left: e.deltaY * (e.deltaMode === 1 ? 40 : 1) });
    },
    { passive: false },
  );
}
