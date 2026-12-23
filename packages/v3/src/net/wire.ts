/** Somebody else who is there, and what they last told of themselves: anything at all. */
export interface Peer {
  readonly id: string;
  readonly told: unknown;
}

/** How phones hear of each other, whatever goes between them. */
export interface Wire {
  /** Everyone else who is there now. */
  readonly peers: readonly Peer[];
  /** Whether one is in touch with the others at all. */
  readonly up: boolean;
  /** What another has to do to come along, in words; and what they have to open for it, if it is a
   * link that can be sent. */
  readonly how: string;
  readonly link?: string;
  /** Milliseconds there should be between two things told. */
  readonly every: number;
  /** Tell everyone of oneself. Only the last word counts: any before it may never be heard. */
  tell(what: object): void;
  /** Say something to one of them. It may get lost. */
  say(to: string, what: object): void;
  /** Whom to tell of what was said to this phone. */
  hears: ((from: string, what: unknown) => void) | null;
  leave(): void;
}
