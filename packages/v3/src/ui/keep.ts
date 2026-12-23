/** What the driver set, kept on the phone for next time where the page is let to. */
export interface Kept {
  make: string;
  world: string;
  /** What the driver is called by others, nothing: as their dog. */
  name: string;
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
  /** Which bones there are from each mission: 1 for the first, 2 for the second, 4 for the third. */
  bones: Record<string, number>;
}

const NAME = 'demodogs.v3';
const FIRST: Kept = {
  make: 'bruiser',
  world: 'forest',
  name: '',
  laps: 3,
  loud: 70,
  rivals: 100,
  zoom: 100,
  sharp: 0,
  fine: 0,
  pace: 1,
  raced: 0,
  bones: {},
};

const NUMBERS = ['laps', 'loud', 'rivals', 'zoom', 'sharp', 'fine', 'pace', 'raced'] as const;

/** What was kept, put right where it makes no sense. */
export function read(text: string | null): Kept {
  const kept: Kept = { ...FIRST, bones: {} };
  try {
    const was = JSON.parse(text ?? '{}') as Partial<Record<keyof Kept, unknown>>;
    for (const k of ['make', 'world', 'name'] as const)
      if (typeof was[k] === 'string') kept[k] = was[k];
    for (const k of NUMBERS) {
      const v = was[k];
      if (typeof v === 'number' && Number.isFinite(v)) kept[k] = v;
    }
    for (const [k, v] of Object.entries(was.bones ?? {}))
      if (typeof v === 'number') kept.bones[k] = v & 7;
  } catch {
    // not ours, or spoilt: begin again
  }
  return kept;
}

export function kept(): Kept {
  try {
    return read(localStorage.getItem(NAME));
  } catch {
    return read(null);
  }
}

/** A name for this window that no other has, the same after it was loaded anew. */
export function whoami(): string {
  const { random } = Math;
  const made = (): string =>
    Array.from({ length: 3 }, () => random().toString(36).slice(2, 8)).join('');
  try {
    const was = sessionStorage.getItem(NAME) ?? made();
    sessionStorage.setItem(NAME, was);
    return was;
  } catch {
    return made();
  }
}

/** The bones a number stands for, and those there are now with a few more. */
export const bonesOf = (n = 0): boolean[] => [1, 2, 4].map((bit) => (n & bit) > 0);
export const withBones = (n = 0, more: readonly boolean[]): number =>
  more.reduce((all, has, i) => (has ? all | (1 << i) : all), n);

export function keep(what: Kept): void {
  try {
    localStorage.setItem(NAME, JSON.stringify(what));
  } catch {
    // a page that may keep nothing plays all the same
  }
}
