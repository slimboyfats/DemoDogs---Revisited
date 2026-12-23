const quiet = (): undefined => undefined;

/** A phone's browser has its bars in the way: with a finger on the page they may be sent off. Not
 * where the page is only a part of another. */
export function fills(): void {
  if (self !== top || !matchMedia('(pointer: coarse)').matches || document.fullscreenElement)
    return;
  const { requestFullscreen } = document.documentElement as Partial<HTMLElement>;
  void requestFullscreen?.call(document.documentElement).catch(quiet);
}

/** Keeps the phone from putting itself to sleep while somebody only waits for others. */
export class Watch {
  private lock: WakeLockSentinel | null = null;
  private wanted = false;

  constructor() {
    // it is lost each time the page is put away
    document.addEventListener('visibilitychange', () => void this.takes());
  }

  set on(on: boolean) {
    this.wanted = on;
    void this.takes();
  }

  private async takes(): Promise<void> {
    if (this.wanted && !document.hidden && (this.lock?.released ?? true)) {
      const { wakeLock } = navigator as Partial<Navigator>;
      this.lock = (await wakeLock?.request('screen').catch(quiet)) ?? null;
    }
    if (!this.wanted) {
      await this.lock?.release().catch(quiet);
      this.lock = null;
    }
  }
}
