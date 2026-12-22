/** What the driver set, kept on the phone for next time where the page is let to. */
export interface Kept {
  make: string;
  laps: number;
  /** Per cent: how loud, how good the others are, how far off the picture is taken from. */
  loud: number;
  rivals: number;
  zoom: number;
}

const NAME = 'demodogs.v3';
const FIRST: Kept = { make: 'bruiser', laps: 3, loud: 70, rivals: 100, zoom: 100 };

/** What was kept, put right where it makes no sense. */
export function read(text: string | null): Kept {
  const kept = { ...FIRST };
  try {
    const was = JSON.parse(text ?? '{}') as Partial<Record<keyof Kept, unknown>>;
    if (typeof was.make === 'string') kept.make = was.make;
    for (const k of ['laps', 'loud', 'rivals', 'zoom'] as const) {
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
