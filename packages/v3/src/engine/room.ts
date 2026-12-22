/** A row of places handed out in runs and taken back again: what is free is kept as few, long runs. */
export class Room {
  private free: { at: number; n: number }[];

  constructor(readonly size: number) {
    this.free = [{ at: 0, n: size }];
  }

  /** A run of `n` places, or -1 where there is none so long. */
  take(n: number): number {
    // the shortest run that will do, so that long ones stay long
    let best = -1;
    for (let i = 0; i < this.free.length; i++) {
      const f = this.free[i]!;
      if (f.n >= n && (best < 0 || f.n < this.free[best]!.n)) best = i;
    }
    if (best < 0) return -1;
    const f = this.free[best]!;
    const { at } = f;
    if (f.n === n) this.free.splice(best, 1);
    else {
      f.at += n;
      f.n -= n;
    }
    return at;
  }

  give(at: number, n: number): void {
    if (!n) return;
    let i = 0;
    while (i < this.free.length && this.free[i]!.at < at) i++;
    this.free.splice(i, 0, { at, n });
    for (const k of [i, i - 1]) {
      const a = this.free[k];
      const b = this.free[k + 1];
      if (!a || !b || a.at + a.n !== b.at) continue;
      a.n += b.n;
      this.free.splice(k + 1, 1);
    }
  }

  get left(): number {
    return this.free.reduce((n, f) => n + f.n, 0);
  }

  get runs(): number {
    return this.free.length;
  }
}
