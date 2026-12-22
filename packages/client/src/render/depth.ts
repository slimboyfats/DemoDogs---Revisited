/**
 * The 3D camera (V3; 3D DEPTH on the VIEW tab, `?depth=`): the picture is seen from one eye high over
 * the road, as through a lens, and not from everywhere at once. The ground stays as flat and even
 * as a map (so a bend is the same bend wherever it is on the screen, and nothing swims), but what
 * stands up leans away from the spot the eye is over, the more the higher it is and the nearer the
 * edge of the screen: driving past a tower shows its one side, then its other. That spot lies
 * below the picture's middle, so in the middle things stand up the screen just as they always did.
 *
 * How deep it looks is how low the eye is: at 0 it is infinitely high, which is the plain view (every
 * upright straight up the screen). What is drawn is `UPRIGHT` and `SPOT` in turn.ts.
 */
const DEPTH_SAVE = 'demodogs.depth';

/** The slider's steps: 0 is the plain view, `DEPTH_MOST` the lowest eye. */
export const DEPTH_MOST = 10;
export const DEPTH_DEFAULT = 7;

/** A depth within the slider's range, or the default for nonsense. */
export function clampDepth(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(DEPTH_MOST, Math.round(n))) : DEPTH_DEFAULT;
}

function savedDepth(): number {
  try {
    const q =
      typeof location !== 'undefined' ? new URLSearchParams(location.search).get('depth') : null;
    const s = q ?? (typeof localStorage !== 'undefined' ? localStorage.getItem(DEPTH_SAVE) : null);
    return s === null ? DEPTH_DEFAULT : clampDepth(Number(s));
  } catch {
    return DEPTH_DEFAULT;
  }
}

let DEPTH = savedDepth();

/** The slider's step in use. */
export function viewDepth(): number {
  return DEPTH;
}

/** Set how deep the view looks and keep it on this device. */
export function setViewDepth(n: number): void {
  DEPTH = clampDepth(n);
  try {
    localStorage.setItem(DEPTH_SAVE, String(DEPTH));
  } catch {
    // (a locked store: it holds for this visit)
  }
}

/**
 * How high the eye is over a picture `w` by `h` px, in px of lift, which is also how far below the
 * picture's middle the spot under it lies; 0 for the plain view. Never so low that the spot comes
 * into the picture: there things would lean down the screen.
 */
export function eyeOver(w: number, h: number, depth = DEPTH): number {
  if (depth <= 0) return 0;
  return Math.max(h * 0.62, (Math.hypot(w, h) * 0.46 * DEPTH_MOST) / depth);
}
