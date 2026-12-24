import { Hall } from './hall';
import { pageRoom, shut } from './page-room';
import { Tabs } from './tabs';
import type { Wire } from './wire';

/** The server that knows who is in which room: the one the live game has (packages/signal). */
const SERVER = 'wss://demodogs-signal.onrender.com/hall';
/** What the name of a room is made of: nothing that looks like something else (0/O, 1/I/L). */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LONG = 6;
const ROOM = new RegExp(`^[${LETTERS}]{${LONG}}$`);

/** Where a page is. */
export interface Place {
  readonly origin: string;
  readonly hostname: string;
  readonly pathname: string;
  readonly search: string;
}

export const isRoom = (name: string): boolean => ROOM.test(name);
/** A room nobody has been in. */
export const newRoom = (roll: () => number = Math.random): string =>
  Array.from({ length: LONG }, () => LETTERS[Math.floor(roll() * LETTERS.length)]!).join('');

/** The room a page was opened for by a link to it. */
export function roomOf({ search }: Pick<Place, 'search'>): string | null {
  const room = new URLSearchParams(search).get('room')?.toUpperCase() ?? '';
  return isRoom(room) ? room : null;
}

/** The address of the page with that room in it, or with none. */
export function placeOf({ pathname, search }: Place, room: string | null): string {
  const query = new URLSearchParams(search);
  if (room) query.set('room', room);
  else query.delete('room');
  const q = query.toString();
  return q ? `${pathname}?${q}` : pathname;
}

/** The server a page on the web meets others by. There is none for a page that claude.ai shows, as
 * it is not let to any, nor for one that is being worked on at home: that one has the other windows,
 * or with `?hall` a server at home (`pnpm signal`). */
export function serverOf({ origin, hostname, search }: Place): string | null {
  const own = new URLSearchParams(search).get('hall');
  if (own === '') return `${origin.replace(/^http/, 'ws')}/hall`;
  if (own && /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/hall$/.test(own)) return own;
  const home = /^(localhost$|\[::1\]$|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/;
  return 'claude' in globalThis || home.test(hostname) ? null : SERVER;
}

/** A server that nobody needed for a while is asleep: let it wake up while the world is built. */
export function wakes(server: string): void {
  const health = server.replace(/^ws/, 'http').replace(/hall$/, 'health');
  fetch(health, { mode: 'no-cors' }).catch(() => undefined);
}

/** The way from this page to others who play. */
export async function wayOut(place: Place, server: string | null, room: string): Promise<Wire> {
  const wire = await pageRoom();
  if (wire) return wire;
  if (server) return new Hall(server, room, place.origin + placeOf(place, room));
  // where the page itself knows of nobody there are the other windows of this browser
  const lag = new URLSearchParams(place.search).get('lag') ?? '40,20,0';
  const [delay = 0, jitter = 0, loses = 0] = lag.split(',').map(Number);
  return new Tabs({ delay, jitter, loses }, shut());
}
