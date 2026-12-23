import { afterEach, describe, expect, it, vi } from 'vitest';
import { newRoom, placeOf, roomOf, serverOf } from './ways';

const at = (href: string) => new URL(href);
const WEB = 'https://slimboyfats.github.io/DemoDogs---Revisited/v3/';

afterEach(() => vi.unstubAllGlobals());

describe('the way from a page to others', () => {
  it('is the room its link names, and the link names the room it is in', () => {
    expect(roomOf(at(`${WEB}?room=abc234`))).toBe('ABC234');
    expect(roomOf(at(WEB))).toBeNull();
    for (const odd of ['ABC', 'ABC1O0', 'ABCDEFG', '../../', ''])
      expect(roomOf(at(`${WEB}?room=${encodeURIComponent(odd)}`))).toBeNull();
    const there = placeOf(at(`${WEB}?world=town&room=OLDONE`), 'ABC234');
    expect(there).toBe('/DemoDogs---Revisited/v3/?world=town&room=ABC234');
    expect(roomOf(at(`https://a.b${there}`))).toBe('ABC234');
    expect(placeOf(at(`${WEB}?room=ABC234`), null)).toBe('/DemoDogs---Revisited/v3/');
  });

  it('leads to a room of its own where no link names one', () => {
    const rooms = new Set(Array.from({ length: 200 }, () => newRoom()));
    expect(rooms.size).toBe(200);
    for (const room of rooms) expect(roomOf(at(`${WEB}?room=${room}`))).toBe(room);
  });

  it('goes by the server on the web alone', () => {
    expect(serverOf(at(WEB))).toMatch(/^wss:.*\/hall$/);
    for (const home of ['http://localhost:5174/', 'http://192.168.1.7:5174/', 'http://127.0.0.1/'])
      expect(serverOf(at(home))).toBeNull();
    expect(serverOf(at('http://192.168.1.7:5174/?hall'))).toBe('ws://192.168.1.7:5174/hall');
    expect(serverOf(at('http://localhost/?hall=ws://127.0.0.1:99/hall'))).toBe(
      'ws://127.0.0.1:99/hall',
    );
    // a link cannot send anybody to a server of somebody else
    expect(serverOf(at(`${WEB}?hall=wss://evil.example/hall`))).toMatch(/onrender/);
    vi.stubGlobal('claude', {});
    expect(serverOf(at('https://a.claudeusercontent.com/'))).toBeNull();
  });
});
