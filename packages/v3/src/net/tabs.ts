import type { Peer, Wire } from './wire';

/** Milliseconds without a word until a window is taken for shut. */
const SHUT = 5000;

/** How bad a connection is to be made out to be: milliseconds a word takes, how many more it may
 * take, and how many of all words never come. */
export interface Lag {
  readonly delay: number;
  readonly jitter: number;
  readonly loses: number;
}

type Post =
  | { from: string; kind: 'told'; n: number; what: object }
  | { from: string; kind: 'said'; to: string; what: object }
  | { from: string; kind: 'gone' };

/** Windows of one browser that hear of each other: for trying out what several phones do. */
export class Tabs implements Wire {
  readonly every = 33;
  hears: Wire['hears'] = null;
  private readonly me = crypto.randomUUID();
  private readonly channel = new BroadcastChannel('demodogs.v3');
  private readonly heard = new Map<string, Peer & { n: number; at: number }>();
  private n = 0;
  private left = false;

  constructor(
    private readonly lag: Lag,
    readonly how = 'Nobody else yet. Open this in another window and press ONLINE there too.',
  ) {
    this.channel.onmessage = ({ data }: MessageEvent<Post>) => {
      if (data.kind === 'gone') this.heard.delete(data.from);
      else if (data.kind === 'said') {
        if (data.to === this.me) this.hears?.(data.from, data.what);
      } else if (data.n > (this.heard.get(data.from)?.n ?? 0)) {
        const { from: id, what: told, n } = data;
        this.heard.set(id, { id, told, n, at: performance.now() });
      }
    };
  }

  get up(): boolean {
    return navigator.onLine;
  }

  get peers(): readonly Peer[] {
    const now = performance.now();
    for (const [id, { at }] of this.heard) if (now - at > SHUT) this.heard.delete(id);
    return [...this.heard.values()];
  }

  private post(what: Post): void {
    const { delay, jitter, loses } = this.lag;
    if (Math.random() < loses || !this.up) return;
    setTimeout(
      () => {
        // a word may still be on its way when one leaves
        if (!this.left) this.channel.postMessage(what);
      },
      delay + Math.random() * jitter,
    );
  }

  tell(what: object): void {
    this.post({ from: this.me, kind: 'told', n: ++this.n, what });
  }

  say(to: string, what: object): void {
    this.post({ from: this.me, kind: 'said', to, what });
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    this.channel.postMessage({ from: this.me, kind: 'gone' });
    this.channel.close();
  }
}
