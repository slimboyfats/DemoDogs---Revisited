import { describe, expect, it } from 'vitest';
import { PeerMessageSchema, TrackFileSchema, parseTrackFile } from '@demodogs/shared';
import {
  World,
  angDiff,
  codeSeed,
  installTrack,
  offWay,
  randomLooks,
  randomTrack,
  sampleTrack,
  seedCode,
  trackProblems,
} from '@demodogs/sim';
import { loadContent } from './index';

const C = loadContent();
const N = Number(process.env.RANDOM_SEEDS ?? 40);

describe('random tracks', () => {
  it('a seed is a five letter code and back', () => {
    for (const s of [0, 1, 31, 32, 123456, 33554431]) expect(codeSeed(seedCode(s))).toBe(s);
    expect(codeSeed('k7qf2')).toBe(codeSeed('K7QF2'));
    expect(codeSeed('nope')).toBeNull();
  });

  it('the same seed makes the same track', () => {
    expect(randomTrack(C, 4242)).toEqual(randomTrack(C, 4242));
    expect(randomTrack(C, 4242).road.points).not.toEqual(randomTrack(C, 4243).road.points);
  });

  it('every seed makes a track that is whole and fit to race', () => {
    const stats: Record<string, number> = {};
    for (let seed = 0; seed < N; seed++) {
      const t = randomTrack(C, seed * 7919 + 3);
      expect(TrackFileSchema.safeParse(t).success, `seed ${seed}`).toBe(true);
      expect(trackProblems(t), `seed ${seed}`).toEqual([]);
      const made = installTrack(C, t);
      expect(made.dropped, `seed ${seed}`).toEqual([]);
      stats[t.look!] = (stats[t.look!] ?? 0) + 1;
    }
    if (process.env.RANDOM_SEEDS) console.log(stats);
  });

  it('the road is a good ride: round bends, no kink, no wobble', () => {
    let hairpins = 0;
    for (let seed = 0; seed < N; seed++) {
      const t = randomTrack(C, seed * 7919 + 3);
      const pts = t.road.points;
      // (the points it is drawn through never change fast from near together to far apart:
      // that is what makes a curve through them wobble)
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        const c = pts[(i + 2) % pts.length]!;
        const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
        expect(Math.max(ab, bc) / Math.min(ab, bc), `seed ${seed} point ${i}`).toBeLessThan(1.7);
      }
      const T = sampleTrack(pts, 4);
      const k: number[] = [];
      for (let i = 0; i < T.n; i++) {
        const h = (i - 6 + T.n) % T.n;
        const j = (i + 6) % T.n;
        const a0 = Math.atan2(T.y[i]! - T.y[h]!, T.x[i]! - T.x[h]!);
        const a1 = Math.atan2(T.y[j]! - T.y[i]!, T.x[j]! - T.x[i]!);
        k.push(angDiff(a1, a0) / 24);
      }
      // the tightest bend is the round end of a hairpin, never a kink
      const most = Math.max(...k.map(Math.abs));
      expect(1 / most, `seed ${seed}`).toBeGreaterThan(50);
      if (1 / most < 110) hairpins++;
      // and the road does not wag: it turns from one way to the other only a few times a lap
      let flips = 0;
      let way = 0;
      for (const v of k) {
        if (Math.abs(v) < 1 / 500) continue;
        if (way && Math.sign(v) !== way) flips++;
        way = Math.sign(v);
      }
      expect(flips, `seed ${seed}`).toBeLessThanOrEqual(10);
    }
    // (most tracks have a hairpin to brake or drift for)
    expect(hairpins).toBeGreaterThan(N * 0.8);
  });

  it('every look builds a world', () => {
    for (const v of randomLooks(C)) {
      const t = randomTrack(C, 77, { look: v.id });
      const made = installTrack(C, t);
      expect(made.dropped, v.id).toEqual([]);
      const w = new World({ content: made.content, venue: made.venue, car: 'car.mutt', seed: 1 });
      expect(w.track!.len, v.id).toBeGreaterThan(5000);
    }
  });

  it('goes to the guests of an online race whole, as a host\u2019s own track does', () => {
    const t = randomTrack(C, 808);
    const sent = PeerMessageSchema.safeParse(
      JSON.parse(
        JSON.stringify({
          type: 'start',
          seed: 7,
          venue: installTrack(C, t).venue,
          mods: [],
          track: t,
          seats: [{ name: 'HOST', car: 'car.mutt', paint: '#ffd24a', connected: true }],
          you: 0,
          log: [],
          upTo: 0,
        }),
      ),
    );
    expect(sent.success).toBe(true);
    if (sent.success && sent.data.type === 'start') expect(sent.data.track).toEqual(t);
  });

  it('is a track like any other: saved, loaded and raced the same', () => {
    const t = randomTrack(C, 9001);
    const back = parseTrackFile(JSON.stringify(t));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.track).toEqual(t);
    // what goes on round a race in the look goes on round the track
    const made = installTrack(C, randomTrack(C, 5, { look: 'venue.kennel-loop' }));
    expect(made.content.venue.get(made.venue)!.life).toEqual(
      C.venue.get('venue.kennel-loop')!.life,
    );
  });

  it('takes the look’s pieces with it: tiles on the road, a crossing, a raised stretch somewhere', () => {
    let pads = 0;
    let treks = 0;
    let raised = 0;
    for (let seed = 100; seed < 112; seed++) {
      const made = installTrack(C, randomTrack(C, seed));
      const w = new World({ content: made.content, venue: made.venue, car: 'car.mutt', seed: 1 });
      pads += w.pads.length;
      treks += w.treks.length;
      raised += w.venue.track?.raised?.length ?? 0;
      // nothing that stands is in the way of what travels (a tractor does not drive through a wall)
      const found: string[] = [];
      for (const K of w.treks)
        for (const s of w.statics) {
          if (!s.def.solid || s.def.pad || s.def.id === K.rule.ends) continue;
          if (offWay(K, s.x, s.y) < K.size + s.def.radius)
            found.push(`${s.def.id} on the way of ${K.rule.prop}`);
        }
      expect(found, `seed ${seed}`).toEqual([]);
    }
    expect(pads).toBeGreaterThan(24);
    expect(treks).toBeGreaterThan(12);
    expect(raised).toBeGreaterThan(5);
  });

  it('rival drivers race it: a minute in, the field has been round', () => {
    for (const seed of [11, 2024, 31337]) {
      const made = installTrack(C, randomTrack(C, seed));
      const w = new World({
        content: made.content,
        venue: made.venue,
        car: 'car.mutt',
        seed: 3,
        autopilot: true,
        laps: 99,
        playOn: true,
      });
      for (let t = 0; t < 60 * 64; t++) {
        w.step();
        w.takeEvents();
      }
      const gone = w.cars.map((c) => c.progress).sort((a, b) => b - a);
      // (about 200 px a second: the leaders have done 10000 px, and nobody is left at the start)
      expect(gone[0], `seed ${seed}`).toBeGreaterThan(9000);
      expect(gone[Math.floor(gone.length * 0.7)], `seed ${seed}`).toBeGreaterThan(7000);
    }
  });
});
