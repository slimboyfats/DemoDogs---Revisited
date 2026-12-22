/**
 * How fast this phone draws the scene: three laps by itself, each at its own sharpness, then what
 * came out, to read off or to photograph. After that a slider sets the sharpness by hand.
 */
export interface Lap {
  readonly name: string;
  /** Points of the picture to one of the page's, times the phone's own. */
  readonly scale: number;
}

export const LAPS: readonly Lap[] = [
  { name: 'Sharp', scale: 1 },
  { name: 'Middle', scale: 0.75 },
  { name: 'Soft', scale: 0.55 },
];

/** What the frames of one lap came to: how many a second, and how long the slow ones took. */
export function summary(ms: readonly number[]): { fps: number; slow: number } {
  if (!ms.length) return { fps: 0, slow: 0 };
  const sorted = [...ms].sort((a, b) => a - b);
  const all = ms.reduce((a, b) => a + b, 0);
  return {
    fps: Math.round((ms.length * 1000) / all),
    slow: Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!),
  };
}

export class SpeedTest {
  private readonly out: string[] = [];
  private frames: number[] = [];
  private lap = 0;
  private last = 0;
  private from = 0;
  private readonly box: HTMLElement;
  private readonly now: HTMLElement;

  constructor(
    private readonly seconds: number,
    /** What draws the picture, to say beside the numbers. */
    private readonly chip: string,
    private readonly sharpen: (scale: number) => { w: number; h: number },
  ) {
    this.box = document.querySelector<HTMLElement>('#speed')!;
    this.now = document.querySelector<HTMLElement>('#now')!;
    const slider = document.querySelector<HTMLInputElement>('#sharp')!;
    slider.addEventListener('input', () => {
      this.sharpen(Number(slider.value) / 100);
      this.lap = LAPS.length;
    });
    this.size = this.sharpen(LAPS[0]!.scale);
  }

  private size: { w: number; h: number };

  /** Called with every frame's time. */
  frame(t: number): void {
    const ms = t - this.last;
    this.last = t;
    if (!this.from) this.from = t;
    // the first frames after a change of sharpness are the phone settling, not its speed
    if (t - this.from < 600) return;
    if (ms < 400) this.frames.push(ms);
    if (this.frames.length % 30 === 0) {
      const { fps } = summary(this.frames.slice(-30));
      this.now.textContent = `${fps} frames a second`;
    }
    if (this.lap >= LAPS.length) {
      if (this.frames.length > 600) this.frames = this.frames.slice(-60);
      return;
    }
    if (t - this.from < this.seconds * 1000) return;
    const { fps, slow } = summary(this.frames);
    const { name } = LAPS[this.lap]!;
    this.out.push(
      `${name} (${this.size.w} × ${this.size.h}): ${fps} a second, slow ones ${slow} ms`,
    );
    this.frames = [];
    this.from = t;
    this.lap++;
    this.box.replaceChildren(
      ...[...this.out, ...(this.lap === LAPS.length ? [this.chip] : [])].map((l) => {
        const p = document.createElement('p');
        p.textContent = l;
        return p;
      }),
    );
    const next = LAPS[this.lap];
    // when all laps are done it goes back to the sharpest one
    this.size = this.sharpen(next?.scale ?? LAPS[0]!.scale);
    if (!next) this.box.classList.add('done');
  }
}
