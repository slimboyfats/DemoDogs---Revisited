import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  friendCodeOfKey,
  sha256,
  type PushSub,
  type ServerMessage,
} from '@demodogs/shared';
import { createHash } from 'node:crypto';
import { Lobby, type LobbyOptions } from './lobby';
import { codeOfKey } from './friends';
import { keysFromSeed, pushHostOk } from './push';

const SUB: PushSub = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: 'p', auth: 'a' },
};

function setup(opts: Partial<LobbyOptions> = {}) {
  let now = 1_000;
  const lobby = new Lobby({ now: () => now, ...opts });
  const player = (key: string, name: string) => {
    const inbox: ServerMessage[] = [];
    const h = lobby.connect(
      (m) => inbox.push(m),
      () => {},
    );
    const send = (m: unknown) => h.message(JSON.stringify(m));
    send({ type: 'hello', protocolVersion: PROTOCOL_VERSION });
    const code = codeOfKey(key);
    let friends: string[] = [];
    let room: string | null = null;
    const me = (push: PushSub | null = null) =>
      send({ type: 'me', key, name, friends, push, room });
    return {
      code,
      inbox,
      send,
      me,
      befriend(...codes: string[]) {
        friends = [...friends, ...codes];
        me();
      },
      setFriends(codes: string[]) {
        friends = codes;
        me();
      },
      inRoom(r: string | null) {
        room = r;
        me();
      },
      drop: () => h.close(),
      of: <T extends ServerMessage['type']>(t: T) =>
        inbox.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === t),
    };
  };
  return { lobby, player, advance: (ms: number) => (now += ms) };
}

const KEY_A = 'a'.repeat(40);
const KEY_B = 'b'.repeat(40);

describe('friends', () => {
  it('a code is the key behind it, the same every time', () => {
    expect(codeOfKey(KEY_A)).toMatch(/^[A-Z2-9]{8}$/);
    expect(codeOfKey(KEY_A)).toBe(codeOfKey(KEY_A));
    expect(codeOfKey(KEY_A)).not.toBe(codeOfKey(KEY_B));
  });

  it('the phone works out the same code as the server', () => {
    for (const k of [KEY_A, KEY_B, 'x'.repeat(55), 'Zz09_-'.repeat(9), '']) {
      expect(friendCodeOfKey(k)).toBe(codeOfKey(k));
      const bytes = new TextEncoder().encode(k);
      expect(Buffer.from(sha256(bytes)).toString('hex')).toBe(
        createHash('sha256').update(bytes).digest('hex'),
      );
    }
  });

  it('a socket says who it is and hears its code back', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.me();
    expect(a.of('you')).toEqual([{ type: 'you', code: a.code }]);
  });

  it('refuses friend messages before `me`', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.send({ type: 'friendAsk', to: 'ABCDEFGH' });
    expect(a.of('error')[0]?.code).toBe('notMe');
  });

  it('a friend request reaches an online player, and an answer comes back', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    const b = player(KEY_B, 'FIDO');
    a.me();
    b.me();
    a.befriend(b.code);
    a.send({ type: 'friendAsk', to: b.code });
    expect(b.of('friendAsked')).toEqual([{ type: 'friendAsked', from: a.code, name: 'REX' }]);
    b.befriend(a.code);
    b.send({ type: 'friendAnswer', to: a.code, accept: true });
    expect(a.of('friendAnswered')[0]).toMatchObject({ from: b.code, accept: true });
    // now each lists the other: both see each other online
    expect(a.of('presence').at(-1)).toMatchObject({ code: b.code, name: 'FIDO', online: true });
    expect(b.of('presence').at(-1)).toMatchObject({ code: a.code, name: 'REX', online: true });
  });

  it('a request to someone offline waits until they come', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.me();
    const bCode = codeOfKey(KEY_B);
    a.send({ type: 'friendAsk', to: bCode });
    const b = player(KEY_B, 'FIDO');
    b.me();
    expect(b.of('friendAsked')).toEqual([{ type: 'friendAsked', from: a.code, name: 'REX' }]);
  });

  it('presence is only between players who name each other, and says when one leaves', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    const b = player(KEY_B, 'FIDO');
    a.me();
    b.me();
    a.befriend(b.code);
    expect(a.of('presence')).toHaveLength(0);
    b.befriend(a.code);
    expect(a.of('presence')).toHaveLength(1);
    b.drop();
    expect(a.of('presence').at(-1)).toMatchObject({ code: b.code, online: false });
    // unfriending goes quiet too
    const b2 = player(KEY_B, 'FIDO');
    b2.befriend(a.code);
    expect(a.of('presence').at(-1)).toMatchObject({ online: true });
    b2.setFriends([]);
    expect(a.of('presence').at(-1)).toMatchObject({ code: b.code, online: false });
  });

  it('shows the room a friend waits in, and passes on their push subscription', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.me();
    const b = player(KEY_B, 'FIDO');
    b.befriend(a.code);
    a.befriend(b.code);
    b.me(SUB);
    expect(a.of('presence').at(-1)).toMatchObject({ push: SUB, room: null });
  });

  it('an invite reaches an online friend at once', () => {
    const { lobby, player } = setup();
    const a = player(KEY_A, 'REX');
    const b = player(KEY_B, 'FIDO');
    a.befriend(b.code);
    b.befriend(a.code);
    // A hosts a room on its own socket
    a.send({
      type: 'createRoom',
      name: 'R',
      public: false,
      maxPlayers: 4,
      summary: '',
      region: '',
    });
    const room = a.of('roomUpdate')[0]!.code;
    expect(lobby.roomCount).toBe(1);
    a.inRoom(room);
    expect(b.of('presence').at(-1)).toMatchObject({ room });
    a.send({ type: 'invite', to: b.code, room, summary: 'Kennel Loop', push: null });
    expect(b.of('invited')[0]).toMatchObject({ from: a.code, name: 'REX', room, ago: 0 });
    expect(a.of('inviteSent')[0]).toMatchObject({ to: b.code, how: 'live' });
    b.send({ type: 'inviteNo', to: a.code, room });
    expect(a.of('inviteNo')[0]).toMatchObject({ from: b.code, room });
  });

  it('will not pass an invite to someone who has not added you back', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    const b = player(KEY_B, 'FIDO');
    a.befriend(b.code);
    b.me();
    a.send({
      type: 'createRoom',
      name: 'R',
      public: false,
      maxPlayers: 4,
      summary: '',
      region: '',
    });
    const room = a.of('roomUpdate')[0]!.code;
    a.send({ type: 'invite', to: b.code, room, summary: '', push: null });
    expect(b.of('invited')).toHaveLength(0);
    expect(a.of('error')[0]?.code).toBe('notFriend');
  });

  it('refuses an invite to a room that is not open', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.me();
    a.send({ type: 'invite', to: codeOfKey(KEY_B), room: 'ABCDEF', summary: '', push: null });
    expect(a.of('error')[0]?.code).toBe('notFound');
  });

  it('an invite to someone offline wakes their phone and waits for them', async () => {
    const sent: { sub: PushSub; payload: string }[] = [];
    const { player, advance } = setup({
      push: async (sub, payload) => {
        sent.push({ sub, payload });
        return true;
      },
    });
    const a = player(KEY_A, 'REX');
    const bCode = codeOfKey(KEY_B);
    a.befriend(bCode);
    a.send({
      type: 'createRoom',
      name: 'R',
      public: false,
      maxPlayers: 4,
      summary: '',
      region: '',
    });
    const room = a.of('roomUpdate')[0]!.code;
    a.send({ type: 'invite', to: bCode, room, summary: 'Kennel Loop', push: SUB });
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]!.payload)).toEqual({
      kind: 'invite',
      from: 'REX',
      room,
      summary: 'Kennel Loop',
    });
    expect(a.of('inviteSent')[0]).toMatchObject({ how: 'push' });
    advance(60_000);
    const b = player(KEY_B, 'FIDO');
    b.befriend(a.code);
    expect(b.of('invited')[0]).toMatchObject({ from: a.code, room, ago: 60_000 });
  });

  it('a held invite is dropped once its room is gone or after a while', () => {
    const { lobby, player, advance } = setup();
    const a = player(KEY_A, 'REX');
    const bCode = codeOfKey(KEY_B);
    a.befriend(bCode);
    a.send({
      type: 'createRoom',
      name: 'R',
      public: false,
      maxPlayers: 4,
      summary: '',
      region: '',
    });
    const room = a.of('roomUpdate')[0]!.code;
    a.send({ type: 'invite', to: bCode, room, summary: '', push: null });
    expect(a.of('inviteSent')[0]).toMatchObject({ how: 'held' });
    advance(16 * 60_000);
    lobby.sweep();
    const b = player(KEY_B, 'FIDO');
    b.befriend(a.code);
    expect(b.of('invited')).toHaveLength(0);
  });

  it('limits how many requests one player sends', () => {
    const { player } = setup();
    const a = player(KEY_A, 'REX');
    a.me();
    for (let i = 0; i < 40; i++) a.send({ type: 'friendAsk', to: codeOfKey(`k${i}`.repeat(20)) });
    expect(a.of('error').filter((e) => e.code === 'rateLimited').length).toBe(10);
  });
});

describe('push', () => {
  it('sends only to the browsers’ push services', () => {
    expect(pushHostOk('https://fcm.googleapis.com/fcm/send/x')).toBe(true);
    expect(pushHostOk('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(pushHostOk('https://web.push.apple.com/x')).toBe(true);
    expect(pushHostOk('http://fcm.googleapis.com/x')).toBe(false);
    expect(pushHostOk('https://evil.example.com/fcm.googleapis.com')).toBe(false);
    expect(pushHostOk('https://169.254.169.254/')).toBe(false);
  });

  it('works out the same key pair from the same seed', () => {
    const a = keysFromSeed('seed');
    expect(a).toEqual(keysFromSeed('seed'));
    expect(a.publicKey).not.toBe(keysFromSeed('other').publicKey);
    // an uncompressed P-256 point: 65 bytes
    expect(Buffer.from(a.publicKey, 'base64url')).toHaveLength(65);
  });
});
