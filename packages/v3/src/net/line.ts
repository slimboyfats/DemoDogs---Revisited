/** Who tells a phone where it can be reached from outside. */
const STUN = ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'];
/** Milliseconds two phones may take to find each other. */
const FINDS = 15_000;
/** Bytes that may be waiting to go out: anything after that would only come too late. */
const FULL = 32_000;

/** What two phones say to find each other: which of their lines it is about, as there may have been
 * others before; what one of them can do; and one more place where it can be reached. */
export interface Signal {
  readonly line: number;
  readonly sdp?: RTCSessionDescriptionInit;
  readonly ice?: RTCIceCandidateInit;
}

/** Whom a line tells of what happens on it. */
export interface Ends {
  /** Something for the other phone, by somebody both can hear. */
  signals(what: Signal): void;
  hears(text: string): void;
  /** It is of no use any more, or it never was. */
  ended(): void;
}

const quiet = (): undefined => undefined;

/**
 * A straight way between two phones (WebRTC). They find each other with the help of somebody both
 * can hear, and once they have they need nobody. What is said may get lost: whoever talks says the
 * latest again and again, so nothing ever waits for an older word.
 */
export class Line {
  private readonly pc = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  private readonly channel: RTCDataChannel;
  /** What it is busy with: one thing after another, in the order it was asked to. */
  private busy: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(
    readonly no: number,
    private readonly ends: Ends,
  ) {
    const { pc } = this;
    this.channel = pc.createDataChannel('race', {
      negotiated: true,
      id: 0,
      ordered: false,
      maxRetransmits: 0,
    });
    this.channel.onmessage = ({ data }) => ends.hears(String(data));
    this.channel.onclose = () => this.over();
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) ends.signals({ line: no, ice: candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.over();
    };
    setTimeout(() => {
      if (!this.open) this.over();
    }, FINDS);
  }

  get open(): boolean {
    return !this.closed && this.channel.readyState === 'open';
  }

  /** The one here speaks first. */
  calls(): void {
    this.then(() => this.offers());
  }

  /** What the other phone signals. */
  takes({ sdp, ice }: Signal): void {
    this.then(async () => {
      if (ice) await this.pc.addIceCandidate(ice);
      if (!sdp) return;
      await this.pc.setRemoteDescription(sdp);
      if (sdp.type === 'offer') await this.offers();
    });
  }

  /** What the one here can do, as the first word or as the answer to one. */
  private async offers(): Promise<void> {
    await this.pc.setLocalDescription();
    const sdp = this.pc.localDescription?.toJSON();
    if (sdp) this.ends.signals({ line: this.no, sdp });
  }

  private then(does: () => Promise<void>): void {
    this.busy = this.busy.then(does).catch(quiet);
  }

  /** Whether it went out. */
  send(text: string): boolean {
    if (!this.open || this.channel.bufferedAmount > FULL) return false;
    this.channel.send(text);
    return true;
  }

  private over(): void {
    if (this.closed) return;
    this.close();
    this.ends.ended();
  }

  close(): void {
    this.closed = true;
    this.channel.close();
    this.pc.close();
  }
}
