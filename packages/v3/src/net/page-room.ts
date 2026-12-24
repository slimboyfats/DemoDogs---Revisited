import type { Peer, Wire } from './wire';

/** The room all go to who play together: the rest who have the page open hear nothing of it. */
const NAME = 'race';
/** The most bytes there may be in all that one tells of oneself, a little less than is let through. */
const MOST = 3900;
/** How many times something said to one alone is sent, in case they miss it. */
const TIMES = 3;

// ---- what a page on claude.ai is given to reach others who have it open: as much as is used here

interface Someone {
  /** One open page of somebody. */
  readonly peer: string;
  readonly sameTab: boolean;
  readonly presence: Readonly<Record<string, unknown>>;
}
interface Room {
  presence(patch: Record<string, unknown>): Promise<void>;
  peers(): readonly Someone[];
  connected(): boolean;
  leave?(): Promise<void>;
}
interface Hall extends Room {
  join(name: string): Promise<Room>;
}
interface Claude {
  use(what: 'room'): Promise<Hall | null>;
}

/** What one of these pages says to another alone, by its number. */
interface Letter {
  readonly no: number;
  readonly to: string;
  readonly what: object;
}

const quiet = (): undefined => undefined;
const bytes = new TextEncoder();
/** How many bytes something takes up on its way: some letters are more than one. */
const long = (what: object): number => bytes.encode(JSON.stringify(what)).length;

/** Phones that hear of each other through the page itself. All that is said goes in what one tells
 * of oneself, as nobody has to be allowed to do that. */
class RoomWire implements Wire {
  readonly every = 33;
  readonly how = 'Nobody else yet. Open this page on another phone and tap ONLINE there too.';
  hears: Wire['hears'] = null;
  /** What there is to be said to somebody alone, and how often it was. */
  private readonly letters = new Map<string, { letter: Letter; sent: number }>();
  /** The last letter that was read from each. */
  private readonly read = new Map<string, number>();
  private no = 0;

  constructor(private readonly room: Room) {}

  get up(): boolean {
    return this.room.connected();
  }

  get peers(): readonly Peer[] {
    const all: Peer[] = [];
    for (const { peer: id, sameTab, presence } of this.room.peers()) {
      if (sameTab || !presence['told']) continue;
      all.push({ id, told: presence['told'] });
      this.opens(id, presence['letter'] as Letter | undefined);
    }
    return all;
  }

  private opens(from: string, letter?: Letter): void {
    if (typeof letter?.no !== 'number' || this.read.get(from) === letter.no) return;
    this.read.set(from, letter.no);
    if (letter.to === this.me) this.hears?.(from, letter.what);
  }

  private get me(): string | undefined {
    return this.room.peers().find((p) => p.sameTab)?.peer;
  }

  tell(what: object): void {
    const room = MOST - long(what);
    let letter: Letter | null = null;
    for (const [to, l] of this.letters) {
      if (long(l.letter) > room) continue;
      letter = l.letter;
      if (++l.sent >= TIMES) this.letters.delete(to);
      break;
    }
    this.room.presence({ told: what, letter }).catch(quiet);
  }

  say(to: string, what: object): void {
    this.letters.set(to, { letter: { no: ++this.no, to, what }, sent: 0 });
  }

  leave(): void {
    this.room.presence({ told: null, letter: null }).catch(quiet);
    this.room.leave?.().catch(quiet);
  }
}

/** What there is to say on such a page when it has no way to others after all: it is not let, or
 * whoever has it open is not. */
export const shut = (): string | undefined =>
  'claude' in globalThis
    ? 'This page finds no way to other phones. Load it anew, signed in to Claude, and try again.'
    : undefined;

/** A way to all who have this page open and want to play together, if it is a page that has one. */
export async function pageRoom(): Promise<Wire | null> {
  const { claude } = globalThis as { claude?: Claude };
  const hall = await claude?.use('room').catch(quiet);
  if (!hall) return null;
  // where there are no rooms in the hall all are in the hall
  return new RoomWire(await hall.join(NAME).catch(() => hall));
}
