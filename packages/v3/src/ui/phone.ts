import { $ } from './dom';
import { copies } from './invite';

const quiet = (): undefined => undefined;

/** What was said of all of the screen: nothing yet, that it is to be had, or that it is not. */
export const WANTS = { unsaid: 0, all: 1, less: 2 } as const;

/** Why there is no more of the screen to be had, and what to do about it. */
function why(): string {
  if (self !== top)
    return 'This app keeps its own bars round the game. Copy the link and open it in Chrome: there it can have the full screen.';
  if (/iP(hone|od)/.test(navigator.userAgent))
    return 'On an iPhone tap Share, then Add to Home Screen. From there the game has the full screen.';
  return 'This browser does not give a page the full screen.';
}

/** The game on all of the screen, without the bars of the browser or of the app it is shown in. That
 * takes a finger on the page each time, so what was once asked for is asked for again with the next
 * one there is; and there are apps that never let a page have it. */
export class Full {
  constructor(
    private wants: number,
    /** Told what is wanted from now on. */
    private readonly keeps: (wants: number) => void,
  ) {
    for (const b of document.querySelectorAll<HTMLElement>('[data-full]')) {
      b.addEventListener('click', () => void this.turns());
      b.hidden = false;
    }
    document.addEventListener('fullscreenchange', () => {
      document.body.classList.toggle('full', this.on);
      // sent off with a swipe it is not to come back by itself
      if (!this.on && !document.hidden) this.says(WANTS.less);
    });
    $('#so-be-it').addEventListener('click', () => ($('#refused').hidden = true));
    $('#copies').addEventListener('click', () => {
      const { href } = document.querySelector<HTMLLinkElement>('link[rel=canonical]') ?? location;
      // where a page may copy nothing there is the link to be read
      void copies(href).then((done) => {
        if (done) $('#copies').textContent = 'LINK COPIED';
        else $('#refused p').textContent = href;
      });
    });
  }

  private get on(): boolean {
    return Boolean(document.fullscreenElement);
  }

  private says(wants: number): void {
    if (wants !== this.wants) this.keeps((this.wants = wants));
  }

  /** There is a finger on the page. On a phone a page of its own has all of the screen unless they
   * said otherwise; one that is a part of another only once they asked for it. */
  goes(): void {
    const own = self === top && matchMedia('(pointer: coarse)').matches;
    if (this.on || this.wants === WANTS.less || (this.wants === WANTS.unsaid && !own)) return;
    void this.fills();
  }

  /** Whether it was let to. */
  private async fills(): Promise<boolean> {
    const page = document.documentElement as Partial<HTMLElement>;
    try {
      await page.requestFullscreen!.call(document.documentElement, { navigationUI: 'hide' });
      return true;
    } catch {
      return false;
    }
  }

  private async turns(): Promise<void> {
    if (this.on) {
      this.says(WANTS.less);
      await document.exitFullscreen().catch(quiet);
    } else if (await this.fills()) this.says(WANTS.all);
    else {
      $('#refused p').textContent = why();
      $('#copies').textContent = 'COPY THE LINK';
      $('#copies').hidden = self === top;
      $('#refused').hidden = false;
    }
  }
}

/** Keeps the phone from putting itself to sleep while somebody only waits for others. */
export class Watch {
  private lock: WakeLockSentinel | null = null;
  private wanted = false;

  constructor() {
    // it is lost each time the page is put away
    document.addEventListener('visibilitychange', () => void this.takes());
  }

  wants(on: boolean): void {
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

/** Lost so soon, in ms, after somebody came back it was gone while they were away. */
const JUST = 4000;

/** A phone takes the picture away from a page that was left for a while, and all that was ever drawn is
 * gone with it. So the page is loaded anew, which is as quick as any later visit: by itself for whoever
 * comes back to it, and once they tap for whoever was looking, or one that is lost again and again would
 * never come to rest. */
export function minds(picture: EventTarget, sorry: (what: string) => void): void {
  let back = -Infinity;
  let gone = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (gone) location.reload();
    back = performance.now();
  });
  picture.addEventListener('webglcontextlost', () => {
    gone = true;
    if (document.hidden) return;
    if (performance.now() - back < JUST) return location.reload();
    sorry('The picture is gone. Tap to start again');
    addEventListener('pointerup', () => location.reload(), { once: true });
  });
}
