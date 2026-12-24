/**
 * The waves of air that blasts send out. What one does to whatever stands about is worked out from
 * the clock alone at the moment that is drawn: nothing is stepped, and nothing is kept for a thing.
 * The rules of the game do not know: a tree that leans is hit where it stands.
 */
interface Gust {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  /** How far it can be felt, and how hard it is where it begins. */
  readonly reach: number;
  readonly hard: number;
}

/** Blocks a second a wave goes, and seconds until all is at rest where it has passed. */
const SPEED = 620;
const LASTS = 2.6;
/** How far a blast is felt, in times its own size. */
const REACH = 13;
/** The most a thing leans, in blocks for each block it is high. */
const MOST = 0.46;
/** The most waves there are at once. */
const ROOM = 12;
/** Seconds of the first hop of what lies loose. */
const HOP = 0.36;

export class Gusts {
  /** What was found out last: how far a thing leans for each block it is high, and how far off the
   * ground it hops, 0 to 1. */
  x = 0;
  y = 0;
  hop = 0;
  private readonly all: Gust[] = [];

  /** `r`: how big the blast is. */
  add(x: number, y: number, r: number, t: number): void {
    const { all } = this;
    all.push({ x, y, at: t, reach: r * REACH, hard: Math.min(1.3, 0.25 + r / 23) });
    if (all.length > ROOM) all.shift();
  }

  clear(): void {
    this.all.length = 0;
  }

  /** Tell of the last of them, for what a picture has too much of to ask for each: where one began,
   * how long ago and how hard it was, and how far it goes. How many. */
  tell(t: number, waves: Float32Array, far: Float32Array): number {
    const { all } = this;
    const n = Math.min(all.length, far.length);
    for (let i = 0; i < n; i++) {
      const g = all[all.length - n + i]!;
      waves.set([g.x, g.y, t - g.at, g.hard], i * 4);
      far[i] = g.reach;
    }
    return n;
  }

  /** Let go of those that are over. Whether there are any. */
  any(t: number): boolean {
    const { all } = this;
    while (all.length && t - all[0]!.at > LASTS + all[0]!.reach / SPEED) all.shift();
    return all.length > 0;
  }

  /** What is felt at a place, `own` (0 to 1) being the beat of whatever stands there. */
  feel(x: number, y: number, t: number, own: number): void {
    this.x = this.y = this.hop = 0;
    for (const g of this.all) {
      const dx = x - g.x;
      const dy = y - g.y;
      const far2 = dx * dx + dy * dy;
      if (far2 >= g.reach * g.reach) continue;
      const far = Math.sqrt(far2) || 1;
      const since = t - g.at - far / SPEED;
      if (since <= 0 || since > LASTS) continue;
      const near = 1 - far / g.reach;
      const hard = g.hard * near * Math.sqrt(near);
      // away from it at once, back and past where it stood, less each time
      const lean = 0.62 * hard * Math.exp(-2.1 * since) * Math.sin(since * (7.4 + own * 3.4));
      this.x += (dx / far) * lean;
      this.y += (dy / far) * lean;
      const u = since / HOP;
      const v = (u - 1) / 0.55;
      this.hop = Math.max(
        this.hop,
        hard * (u < 1 ? 4 * u * (1 - u) : v < 1 ? 1.1 * v * (1 - v) : 0),
      );
    }
    const l = Math.hypot(this.x, this.y);
    if (l <= 0.2) return;
    // the further over, the harder it is to push
    const k = (0.2 + (MOST - 0.2) * (1 - Math.exp((0.2 - l) / (MOST - 0.2)))) / l;
    this.x *= k;
    this.y *= k;
  }

  /** The wind that always goes: it comes in waves through the wood, from the west. */
  wind(x: number, y: number, t: number, own: number): void {
    const wave = Math.sin(t * 1.15 - x * 0.0085 - y * 0.0045);
    const own_ = Math.sin(t * (2.1 + own) + own * 40);
    this.x += 0.013 * (1 + wave) + 0.006 * own_;
    this.y += 0.007 * wave - 0.004 * own_;
  }
}
