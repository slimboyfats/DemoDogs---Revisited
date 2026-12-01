import { z } from 'zod';
import type { Controls } from './controls';
import { sha256 } from './sha256';
import { TrackFileSchema } from './track-file';

/**
 * Online play, after mudders: a small lobby server (packages/signal, on Render) hands out rooms
 * and relays WebRTC set-up; the players then talk directly (or through the server's relay when a
 * direct path fails). The host runs the race and stamps everyone's controls with a tick; every
 * peer runs the same deterministic world from the same seed and the same stamped controls, so only
 * controls cross the wire, never a pixel of the destruction.
 *
 * Bump PROTOCOL_VERSION on any breaking change to a message: the server and the host refuse a
 * mismatched peer with "update your game".
 */
export const PROTOCOL_VERSION = 1;

/** Most drivers in one online race (the rest of the field is AI). */
export const MAX_HUMANS = 6;

/** Room codes: 6 characters without look-alikes (0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const RoomCodeSchema = z.string().regex(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/);

const IdSchema = z.string().min(4).max(40);
const SdpSchema = z.string().max(20_000);
/** Largest relayed payload; bigger peer messages are split by the link layer. */
export const RELAY_MAX = 32_000;

export const LinkPathSchema = z.enum(['p2p', 'relay', 'local']);
export type LinkPath = z.infer<typeof LinkPathSchema>;

// ── lobby server: client → server ───────────────────────────────────────────────────────────

export const HelloSchema = z.object({
  type: z.literal('hello'),
  protocolVersion: z.number().int().nonnegative(),
  /** id + secret reclaim an identity after a dropped socket (a phone changing cells). */
  id: IdSchema.optional(),
  secret: IdSchema.optional(),
});
export const CreateRoomSchema = z.object({
  type: z.literal('createRoom'),
  name: z.string().min(1).max(32),
  public: z.boolean(),
  maxPlayers: z.number().int().min(2).max(MAX_HUMANS),
  /** One line for the public list ("Kennel Loop · race"). */
  summary: z.string().max(80),
  /** Rough region from the host's time zone ("Europe"). */
  region: z.string().max(24),
});
export const RoomSettingsSchema = z.object({
  type: z.literal('roomSettings'),
  name: z.string().min(1).max(32),
  public: z.boolean(),
  maxPlayers: z.number().int().min(1).max(MAX_HUMANS),
  summary: z.string().max(80),
});
export const JoinRoomSchema = z.object({
  type: z.literal('joinRoom'),
  code: RoomCodeSchema,
  /** Coming back to a seat in a race already running (the server forgot us); the host checks. */
  rejoin: z.boolean().optional(),
});
export const LeaveRoomSchema = z.object({ type: z.literal('leaveRoom') });
export const ListRoomsSchema = z.object({ type: z.literal('listRooms') });
/** Host only: the race started (the room leaves the public list), or is back in the lobby. */
export const StartMatchSchema = z.object({ type: z.literal('startMatch'), started: z.boolean() });
const ToOffer = z.object({ type: z.literal('offer'), to: IdSchema, sdp: SdpSchema });
const ToAnswer = z.object({ type: z.literal('answer'), to: IdSchema, sdp: SdpSchema });
const ToIce = z.object({
  type: z.literal('ice'),
  to: IdSchema,
  candidate: z.string().max(2_000).nullable(),
});
const ToRelay = z.object({
  type: z.literal('relay'),
  to: IdSchema,
  data: z.string().max(RELAY_MAX),
});
/** Which path a link took and how long it took to open, for the server's /stats. */
export const PathReportSchema = z.object({
  type: z.literal('path'),
  path: LinkPathSchema,
  ms: z.number().int().min(0).max(600_000),
});

// ── friends: a player is a key kept on the phone; its friend code is worked out from it ─────────

/**
 * A friend code: 8 characters from the room alphabet, shown as `ABCD-EFGH`. It is the first bytes
 * of a SHA-256 of the player's key (`friendCodeOf`), so the lobby server, which keeps nothing on
 * disk, can tell that whoever says they are a code holds the key behind it.
 */
export const FRIEND_CODE_LENGTH = 8;
export const FriendCodeSchema = z.string().regex(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
/** The secret a phone keeps for its player (never shown, never shared). */
export const PlayerKeySchema = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/);
/** Most friends a player keeps. */
export const MAX_FRIENDS = 100;

/**
 * A browser's Web Push subscription, as `PushSubscription.toJSON()` gives it. A player hands theirs
 * to their friends (through the server, kept on the friends' phones), so a friend can wake them
 * with an invite while the game is closed without the server having to remember anyone.
 */
export const PushSubSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(1_000)
    .refine((u) => u.startsWith('https://')),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
export type PushSub = z.infer<typeof PushSubSchema>;

const FriendName = z.string().min(1).max(12);

/** Who this socket is: the key (the code is worked out from it), a name, and who they call friends. */
export const MeSchema = z.object({
  type: z.literal('me'),
  key: PlayerKeySchema,
  name: FriendName,
  friends: z.array(FriendCodeSchema).max(MAX_FRIENDS),
  /** This phone's push subscription, for friends to keep (none: notifications are off). */
  push: PushSubSchema.nullable(),
  /** The room this player waits in, for friends to see and join (said again when it changes). */
  room: RoomCodeSchema.nullable().optional(),
});
/** Ask to be friends (sent again on every connect until answered, as the server forgets). */
export const FriendAskSchema = z.object({ type: z.literal('friendAsk'), to: FriendCodeSchema });
export const FriendAnswerSchema = z.object({
  type: z.literal('friendAnswer'),
  to: FriendCodeSchema,
  accept: z.boolean(),
});
/**
 * Ask a friend into a room. `push` is the friend's own subscription, kept on this phone: if they
 * are not online the server wakes them with it.
 */
export const InviteSchema = z.object({
  type: z.literal('invite'),
  to: FriendCodeSchema,
  room: RoomCodeSchema,
  /** One line about the race ("Kennel Loop · race"). */
  summary: z.string().max(80),
  push: PushSubSchema.nullable(),
});
/** The answer to an invite: no thanks (a yes is joining the room). */
export const InviteNoSchema = z.object({
  type: z.literal('inviteNo'),
  to: FriendCodeSchema,
  room: RoomCodeSchema,
});

export const ClientMessageSchema = z.discriminatedUnion('type', [
  MeSchema,
  FriendAskSchema,
  FriendAnswerSchema,
  InviteSchema,
  InviteNoSchema,
  HelloSchema,
  CreateRoomSchema,
  RoomSettingsSchema,
  JoinRoomSchema,
  LeaveRoomSchema,
  ListRoomsSchema,
  StartMatchSchema,
  ToOffer,
  ToAnswer,
  ToIce,
  ToRelay,
  PathReportSchema,
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

// ── lobby server: server → client ───────────────────────────────────────────────────────────

export const WelcomeSchema = z.object({
  type: z.literal('welcome'),
  protocolVersion: z.number().int().nonnegative(),
  ok: z.boolean(),
  reason: z.string().optional(),
  id: IdSchema.optional(),
  secret: IdSchema.optional(),
  resumed: z.boolean().optional(),
});
export const RoomUpdateSchema = z.object({
  type: z.literal('roomUpdate'),
  code: RoomCodeSchema,
  name: z.string(),
  host: IdSchema,
  public: z.boolean(),
  maxPlayers: z.number().int(),
  started: z.boolean(),
  /** In join order; the host is first. */
  members: z.array(z.object({ id: IdSchema, connected: z.boolean() })),
});
export const RoomInfoSchema = z.object({
  code: RoomCodeSchema,
  name: z.string(),
  players: z.number().int(),
  maxPlayers: z.number().int(),
  summary: z.string(),
  region: z.string(),
});
export const RoomsSchema = z.object({ type: z.literal('rooms'), rooms: z.array(RoomInfoSchema) });
export const ServerErrorSchema = z.object({
  type: z.literal('error'),
  code: z.enum([
    'bad',
    'notFound',
    'full',
    'started',
    'rateLimited',
    'notInRoom',
    'notHost',
    'notMe',
    'notFriend',
  ]),
  reason: z.string(),
});
/** The server knows who this socket is now. */
export const YouSchema = z.object({ type: z.literal('you'), code: FriendCodeSchema });
/**
 * A friend came online, went off, or moved in or out of a room. Only friends who name each other
 * hear of one another. `push` is that friend's subscription, for this phone to keep.
 */
export const PresenceSchema = z.object({
  type: z.literal('presence'),
  code: FriendCodeSchema,
  name: FriendName,
  online: z.boolean(),
  /** The room they are in, while it waits for drivers (null: in none, or racing). */
  room: RoomCodeSchema.nullable(),
  push: PushSubSchema.nullable(),
});
export const FriendAskedSchema = z.object({
  type: z.literal('friendAsked'),
  from: FriendCodeSchema,
  name: FriendName,
});
export const FriendAnsweredSchema = z.object({
  type: z.literal('friendAnswered'),
  from: FriendCodeSchema,
  name: FriendName,
  accept: z.boolean(),
});
export const InvitedSchema = z.object({
  type: z.literal('invited'),
  from: FriendCodeSchema,
  name: FriendName,
  room: RoomCodeSchema,
  summary: z.string(),
  /** Ms ago it was sent (it may have waited for this player to come online). */
  ago: z.number().int().min(0),
});
export const InviteNoFromSchema = z.object({
  type: z.literal('inviteNo'),
  from: FriendCodeSchema,
  name: FriendName,
  room: RoomCodeSchema,
});
/** What happened to an invite: `push` (woken through their phone), `held` (kept until they come). */
export const InviteSentSchema = z.object({
  type: z.literal('inviteSent'),
  to: FriendCodeSchema,
  how: z.enum(['live', 'push', 'held']),
});

const FromOffer = z.object({ type: z.literal('offer'), from: IdSchema, sdp: SdpSchema });
const FromAnswer = z.object({ type: z.literal('answer'), from: IdSchema, sdp: SdpSchema });
const FromIce = z.object({
  type: z.literal('ice'),
  from: IdSchema,
  candidate: z.string().nullable(),
});
const FromRelay = z.object({ type: z.literal('relay'), from: IdSchema, data: z.string() });

export const ServerMessageSchema = z.discriminatedUnion('type', [
  WelcomeSchema,
  YouSchema,
  PresenceSchema,
  FriendAskedSchema,
  FriendAnsweredSchema,
  InvitedSchema,
  InviteNoFromSchema,
  InviteSentSchema,
  RoomUpdateSchema,
  RoomsSchema,
  ServerErrorSchema,
  FromOffer,
  FromAnswer,
  FromIce,
  FromRelay,
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export type RoomUpdate = z.infer<typeof RoomUpdateSchema>;
export type RoomInfo = z.infer<typeof RoomInfoSchema>;
export type ServerError = z.infer<typeof ServerErrorSchema>;
export type Presence = z.infer<typeof PresenceSchema>;

/**
 * The friend code behind a key's SHA-256 digest: each of the first 8 bytes picks a letter. (31
 * letters: the pick leans a hair to the first few, which costs nothing here.) The client hashes with
 * `crypto.subtle`, the server with node's crypto; both end here.
 */
export function friendCodeOf(digest: Uint8Array): string {
  let s = '';
  for (let i = 0; i < FRIEND_CODE_LENGTH; i++) {
    s += ROOM_CODE_ALPHABET[digest[i]! % ROOM_CODE_ALPHABET.length];
  }
  return s;
}

/** The friend code a key stands for. */
export function friendCodeOfKey(key: string): string {
  return friendCodeOf(sha256(new TextEncoder().encode(key)));
}

/** `ABCDEFGH` as people read it: `ABCD-EFGH`. */
export function showCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** A friend code out of whatever was typed or pasted: the code, with or without its dash, or a link. */
export function friendCodeFrom(text: string): string {
  const link = /[?&]friend=([A-Za-z0-9-]{8,9})\b/.exec(text);
  return (link ? link[1]! : text)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, FRIEND_CODE_LENGTH);
}

// ── peer messages (host ⇄ guest, over the data channel or the relay) ───────────────────────

const NameSchema = z.string().min(1).max(12);
const ContentId = z.string().min(1).max(64);
const Paint = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const SeatSchema = z.object({
  name: NameSchema,
  car: ContentId,
  paint: Paint,
  connected: z.boolean(),
});
export type Seat = z.infer<typeof SeatSchema>;

/** A car's upgrades in a tournament run from the RACE or ONLINE screens: levels, and add-ons. */
export const TourKitSchema = z.object({
  engine: z.number().int().min(0).max(3),
  tyres: z.number().int().min(0).max(3),
  armor: z.number().int().min(0).max(3),
  nitro: z.number().int().min(0).max(3),
  guns: z.number().int().min(0).max(3),
  ram: z.number().int().min(0).max(3),
  addons: z.array(ContentId).max(16),
});
export type TourKit = z.infer<typeof TourKitSchema>;

export const TourDriverSchema = z.object({
  name: NameSchema,
  paint: Paint,
  car: ContentId,
  /** The online seat (or 0 for the one player offline) driving it; -1 for a rival. */
  seat: z.number().int().min(-1).max(MAX_HUMANS),
  points: z.number().int().min(0),
  /** Everything won so far, the starting money included: what is left is this less the kit. */
  earned: z.number().int().min(0),
  kit: TourKitSchema,
  /** The last race: where it came (0 for not in it) and what it paid. */
  place: z.number().int().min(0).max(32),
  paid: z.number().int().min(0),
});
export type TourDriver = z.infer<typeof TourDriverSchema>;

/**
 * A tournament that is not the career's: a few races, points for every place, and money for
 * every place to spend on the car between them. The upgrades last as long as the tournament.
 */
export const TourSchema = z.object({
  races: z.number().int().min(1).max(12),
  /** Races run so far. */
  round: z.number().int().min(0).max(12),
  seed: z.number().int(),
  /** The tracks in order, when they are drawn up front (offline); online the host picks each. */
  venues: z.array(ContentId).max(12),
  drivers: z.array(TourDriverSchema).max(16),
});
export type Tour = z.infer<typeof TourSchema>;

/**
 * A stamped control change: tick, seat, packed controls (see packControls). Flat triples keep a
 * second of four drivers' steering to a few hundred bytes.
 */
export const LogSchema = z.array(z.number().int()).max(3 * 200_000);

export const PeerMessageSchema = z.discriminatedUnion('type', [
  /** Guest → host, first thing on a new link. */
  z.object({
    type: z.literal('join'),
    protocolVersion: z.number().int(),
    contentHash: z.string().max(32),
    name: NameSchema,
    car: ContentId,
    /** The last tick this guest simulated, or -1 with no race (first join, or a reload). */
    haveTick: z.number().int(),
    /**
     * A secret this guest made up when it first joined: it claims the same seat again after the
     * lobby server has forgotten the guest and given it a new id (a phone locked for a minute).
     */
    token: z.string().min(8).max(40).optional(),
  }),
  /** Guest → host: this driver's upgrades for the next tournament race. */
  z.object({ type: z.literal('kit'), kit: TourKitSchema }),
  /** Guest → host: this driver is ready for the next tournament race (or not, after all). */
  z.object({ type: z.literal('ready'), on: z.boolean() }),
  /** Guest → host: a new car or name in the lobby. */
  z.object({ type: z.literal('pick'), name: NameSchema, car: ContentId }),
  /** Host → guests: the lobby as it stands. */
  z.object({
    type: z.literal('lobby'),
    venue: ContentId,
    /** World modifiers the host has switched on (absent from an older host: none). */
    mods: z.array(ContentId).max(16).optional(),
    /** The name of the host's own track, when the race is to be on one (see `start`). */
    track: z.string().max(40).optional(),
    seats: z.array(SeatSchema).max(MAX_HUMANS),
    you: z.number().int(),
    /** The tournament the room is running, between its races (absent: single races). */
    tour: TourSchema.optional(),
    /** In the pit between tournament races: the seats that are ready for the next one. */
    ready: z.array(z.number().int().min(0)).max(MAX_HUMANS).optional(),
    /** ...and the ms left before the next race starts with everyone in it (absent: no clock). */
    left: z.number().int().min(0).optional(),
  }),
  /** Host → guest: the race, from the start (also a rejoin or a resync). */
  z.object({
    type: z.literal('start'),
    seed: z.number().int(),
    venue: ContentId,
    mods: z.array(ContentId).max(16).optional(),
    /**
     * A track from the host's track creator, whole: every peer builds the same venue from it
     * (`venue` is then that venue's id). Absent for the game's own venues.
     */
    track: TrackFileSchema.optional(),
    seats: z.array(SeatSchema).max(MAX_HUMANS),
    you: z.number().int(),
    /** A tournament race: every peer builds the field and the upgraded cars from it. */
    tour: TourSchema.optional(),
    log: LogSchema,
    upTo: z.number().int(),
  }),
  /** Guest → host: this driver's controls changed. */
  z.object({ type: z.literal('ctl'), c: z.number().int() }),
  /** Host → guests: stamped changes, and leave to simulate every tick before `upTo`. */
  z.object({ type: z.literal('tick'), upTo: z.number().int(), log: LogSchema }),
  /** Guest → host: its world hash after tick `t`, for desync detection. */
  z.object({ type: z.literal('hash'), t: z.number().int(), h: z.string().max(32) }),
  /** Host → guests: back to the lobby (the race is over). */
  z.object({ type: z.literal('lobbyAgain') }),
  z.object({ type: z.literal('ping'), n: z.number().int() }),
  z.object({ type: z.literal('pong'), n: z.number().int() }),
  z.object({ type: z.literal('bye'), reason: z.string().max(200) }),
]);
export type PeerMessage = z.infer<typeof PeerMessageSchema>;

// ── controls on the wire ────────────────────────────────────────────────────────────────────

/**
 * Controls in 15 bits: steer in 127 steps, throttle in 16, then brake, boost, fire, tow. Every peer
 * (the host too, for its own car) drives with the unpacked value, so they all agree to the bit.
 */
export function packControls(c: Controls): number {
  const s = Math.round(Math.max(-1, Math.min(1, c.steer)) * 63) + 63;
  const t = Math.round(Math.max(0, Math.min(1, c.throttle)) * 15);
  return (
    s |
    (t << 7) |
    (c.brake ? 1 << 11 : 0) |
    (c.boost ? 1 << 12 : 0) |
    (c.fire ? 1 << 13 : 0) |
    (c.tow ? 1 << 14 : 0)
  );
}

export function unpackControls(n: number): Controls {
  return {
    steer: ((n & 127) - 63) / 63,
    throttle: ((n >> 7) & 15) / 15,
    brake: (n & (1 << 11)) !== 0,
    boost: (n & (1 << 12)) !== 0,
    fire: (n & (1 << 13)) !== 0,
    ...((n & (1 << 14)) !== 0 ? { tow: true } : {}),
  };
}
