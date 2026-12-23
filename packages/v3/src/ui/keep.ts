/** What the driver set, kept on the phone for next time where the page is let to. */
export interface Kept {
  make: string;
  world: string;
  laps: number;
  /** Per cent: how loud, how good the others are, how far off the picture is taken from. */
  loud: number;
  rivals: number;
  zoom: number;
  /** How sharp the picture is, 0: as sharp as the phone can keep up with. */
  sharp: number;
  /** What that came to last time, 0: not known yet. */
  fine: number;
  /** How many pictures a second: 0 sixty, 1 as many as come for nothing, 2 a hundred and twenty. */
  pace: number;
  /** How many races were begun. */
  raced: number;
}

const NAME = 'demodogs.v3';
const FIRST: Kept = {
  make: 'bruiser',
  world: 'forest',
  laps: 3,
  loud: 70,
  rivals: 100,
  zoom: 100,
  sharp: 0,
  fine: 0,
  pace: 1,
  raced: 0,
};

const NUMBERS = ['laps', 'loud', 'rivals', 'zoom', 'sharp', 'fine', 'pace', 'raced'] as const;

/** What was kept, put right where it makes no sense. */
export function read(text: string | null): Kept {
  const kept = { ...FIRST };
  try {
    const was = JSON.parse(text ?? '{}') as Partial<Record<keyof Kept, unknown>>;
    for (const k of ['make', 'world'] as const) if (typeof was[k] === 'string') kept[k] = was[k];
    for (const k of NUMBERS) {
      const v = was[k];
      if (typeof v === 'number' && Number.isFinite(v)) kept[k] = v;
    }
  } catch {
    // not ours, or spoilt: begin again
  }
  return kept;
}

export function kept(): Kept {
  try {
    return read(localStorage.getItem(NAME));
  } catch {
    return { ...FIRST };
  }
}

export function keep(what: Kept): void {
  try {
    localStorage.setItem(NAME, JSON.stringify(what));
  } catch {
    // a page that may keep nothing plays all the same
  }
}
