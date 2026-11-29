import type { SimEvent } from '@demodogs/shared';
import {
  PUNCH,
  ballAt,
  gloveAt,
  gloveOut,
  swingsOf,
  type Bubble,
  type Shot,
  type World,
} from '@demodogs/sim';
import type { Art } from './art';
import { roll } from './dice';
import type { Effects } from './effects';
import { HAZE } from './pixel/particles';
import type { StackSink } from './stacks';
import type { Sound } from '../audio/sound';

/**
 * How the guns that fire by themselves, the swinging balls and the newest arms look and sound, all of it made
 * to be read at a glance from a moving car: a cannon goes off in a gout of flame and white
 * smoke, its ball climbs trailing smoke over a ringed, darkening spot on the road and lands in a
 * ring of thrown earth; the fan of shot is a spray of bright streaks; the saw blade trails
 * sparks along the ground; the glove comes out on a silver zigzag and lands with a POW; the
 * sprung trap goes off as a coil thrown up under the car.
 */

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + roll() * (b - a);
const pick = <T>(l: readonly T[]): T => l[(roll() * l.length) | 0]!;

const HOT = [0xffffff, 0xfff1a8, 0xffd24a, 0xff9a3a] as const;
const STEEL = [0xf0f3f7, 0xc4c7cd, 0x8d9097, 0x4a4d55] as const;
const MUCK = [0x3d2e1e, 0x54402a, 0x6b5236, 0x2a1f14] as const;
const GUNSMOKE = 0xe6e2da;

type Mine = Extract<
  SimEvent,
  { t: 'cannon' | 'scatter' | 'saw' | 'punch' | 'spring' | 'swing' | 'bubble' | 'hammer' }
>;

const SOAP = [0xb8ecff, 0xf0bcff, 0xffffff, 0x7fd2f0] as const;

/** Three tones of a colour: darker, itself, lighter. */
function shades(hex: string): readonly [number, number, number] {
  const c = tone(hex);
  const k = (f: number) => {
    const r = Math.min(255, ((c >> 16) & 255) * f) | 0;
    const g = Math.min(255, ((c >> 8) & 255) * f) | 0;
    const b = Math.min(255, (c & 255) * f) | 0;
    return (r << 16) | (g << 8) | b;
  };
  return [k(0.7), c, k(1.25)];
}

/** What a gun that spills throws about, in its spill's colours (mud, snow and ice, lava). */
function wetTones(w: World, spill: string | undefined): readonly number[] {
  const m = spill ? w.content.material.get(spill) : undefined;
  if (!m || m.id === 'material.mud') return MUCK;
  if (m.look === 'ice') return [0xffffff, 0xe6f2fa, 0xbcd9e6, 0x8fb4d8];
  return m.colour ? shades(m.colour) : MUCK;
}

/** What is said where a gun's spill lands, and in what colour. */
function wetWord(w: World, spill: string | undefined): [string, string] {
  const m = spill ? w.content.material.get(spill) : undefined;
  if (m?.look === 'ice') return ['ICED!', '#bfe6ff'];
  if (m?.look === 'molten' || m?.scalds) return ['HOT LAVA!', '#ff7a18'];
  return ['SPLAT!', '#c9a56a'];
}

/** Where a bubble is drawn: its middle and how high it is. */
function bubbleAt(w: World, b: Bubble): [number, number, number] {
  if (b.car >= 0) {
    const c = w.cars[b.car]!;
    return [c.x, c.y, c.z - 3];
  }
  return [b.x, b.y, 2 + Math.sin(b.age * 5) * 1.5];
}

/** How high a hammer is over what it is coming down on, `t` seconds after it was raised. */
function hammerHigh(t: number, fuse: number): number {
  const u = Math.min(1, t / fuse);
  // up it goes, a beat at the top, then down fast
  return u < 0.35 ? 46 * (u / 0.35) : 46 * (1 - ((u - 0.35) / 0.65) ** 2.2);
}

const tone = (hex: string) => parseInt(hex.slice(1), 16);

function pip(
  fx: Effects,
  x: number,
  y: number,
  z: number,
  rgb: number,
  size = 0.8,
  life = 0.03,
): void {
  fx.emit('pip', x, y, z, 0, 0, 0, life, size, rgb);
}

/** How high over the ground a shot is, `u` of the way through its flight (0 to 1). */
function shotHeight(w: World, k: Shot, u: number): number {
  const C = w.statics[k.prop]!.def.cannon!;
  return C.muzzle[1] * (1 - u) + (24 + k.from * 10) * 4 * u * (1 - u);
}

/** Where a shot is now: x, y and height. */
function shotAt(w: World, k: Shot): [number, number, number] {
  const u = 1 - Math.max(0, k.t) / k.from;
  return [k.x0 + (k.x - k.x0) * u, k.y0 + (k.y - k.y0) * u, shotHeight(w, k, u)];
}

export function gagEvent(fx: Effects, w: World, e: Mine, S: Sound): void {
  const P = w.player;
  const near = (x: number, y: number, d: number) => Math.hypot(x - P.x, y - P.y) < d;
  switch (e.t) {
    case 'cannon': {
      const s = w.statics[e.prop]!;
      const C = s.def.cannon!;
      const wet = !!C.spill;
      if (e.what === 'fire') {
        // the gun goes off: flame out of the muzzle, a rolling bank of white smoke, the carriage
        // kicking back in a puff of dust
        const cs = Math.cos(s.rot);
        const sn = Math.sin(s.rot);
        const mx = s.x + cs * C.muzzle[0];
        const my = s.y + sn * C.muzzle[0];
        const mz = C.muzzle[1];
        const v = fx.vol(s.x, s.y);
        if (wet) {
          const tones = wetTones(w, C.spill);
          for (let i = 0; i < 40 * Math.max(0.5, fx.quality); i++)
            fx.emit(
              'pip',
              mx,
              my,
              mz,
              cs * rand(20, 110) + rand(-30, 30),
              sn * rand(20, 110) + rand(-30, 30),
              rand(60, 190),
              rand(0.4, 0.9),
              roll() < 0.4 ? 2 : 1.2,
              pick(tones),
            );
          if (v > 0) {
            S.plop(v);
            S.thud(v * 0.7);
          }
        } else {
          for (let i = 0; i < 10; i++)
            fx.flame(
              mx + cs * i * 0.8,
              my + sn * i * 0.8,
              mz + i * 0.3,
              5,
              cs * 70,
              sn * 70,
              rand(20, 60),
            );
          for (let i = 0; i < 26 * Math.max(0.5, fx.quality); i++) {
            const a = s.rot + rand(-0.5, 0.5);
            const sp = rand(40, 190);
            fx.emit(
              'spark',
              mx,
              my,
              mz,
              Math.cos(a) * sp,
              Math.sin(a) * sp,
              rand(10, 90),
              rand(0.2, 0.5),
              1,
              pick(HOT),
            );
          }
          for (let i = 0; i < 9; i++)
            fx.plume(
              mx + cs * rand(2, 16) + rand(-3, 3),
              my + sn * rand(2, 16) + rand(-3, 3),
              mz + rand(-2, 4),
              rand(5, 8),
              GUNSMOKE,
              rand(14, 40),
            );
          fx.flashes.push({ x: mx, y: my, r: 44, life: 0.22, max: 0.22, rgb: 0xffc060 });
          if (v > 0) {
            S.boom(v * 0.8);
            S.whistle(e.in * 0.9, v * 0.5);
          }
          if (near(s.x, s.y, 150)) fx.shake = Math.max(fx.shake, 4);
        }
        for (let i = 0; i < 4; i++)
          fx.puff(
            s.x - cs * 6 + rand(-4, 4),
            s.y - sn * 6 + rand(-4, 4),
            1,
            'dust',
            -cs * 20,
            -sn * 20,
          );
        return;
      }
      // it lands
      const v = fx.vol(e.x, e.y);
      const earth = [tone(w.venue.colors.dirt), tone(w.venue.colors.ground2), 0x2a1c12] as const;
      const n = 80 * Math.max(0.5, fx.quality);
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        const sp = rand(30, 150);
        fx.emit(
          'pip',
          e.x + Math.cos(a) * rand(0, 5),
          e.y + Math.sin(a) * rand(0, 5),
          1,
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          rand(60, 230),
          rand(0.4, 1),
          roll() < 0.35 ? 2 : 1.2,
          wet ? pick(wetTones(w, C.spill)) : pick(earth),
        );
      }
      if (wet) {
        if (v > 0) S.plop(v);
        const [word, ink] = wetWord(w, C.spill);
        if (wetWord(w, C.spill)[0] === 'HOT LAVA!') {
          for (let i = 0; i < 8; i++)
            fx.flame(e.x + rand(-6, 6), e.y + rand(-6, 6), 1, 4, 0, 0, rand(20, 50));
          fx.flashes.push({ x: e.x, y: e.y, r: 34, life: 0.3, max: 0.3, rgb: 0xff7020 });
          if (v > 0) S.hiss(v * 0.7);
        }
        if (near(e.x, e.y, C.radius + 14)) fx.text(e.x, e.y - 6, word, ink, true);
      } else {
        for (let i = 0; i < 10; i++)
          fx.puff(
            e.x + rand(-C.radius, C.radius) * 0.7,
            e.y + rand(-C.radius, C.radius) * 0.7,
            1,
            'dust',
          );
        fx.plume(e.x, e.y, 3, 8, HAZE, 60);
        for (let i = 0; i < 18; i++) fx.spark(e.x, e.y, 2, 120);
        fx.scorch(e.x, e.y, C.radius * 0.45);
        if (v > 0) {
          S.thud(v);
          S.boom(v * 0.55);
        }
        if (near(e.x, e.y, 170))
          fx.shake = Math.max(fx.shake, near(e.x, e.y, C.radius + 14) ? 9 : 5);
        if (near(e.x, e.y, C.radius + 14) && !P.wrecked)
          fx.text(e.x, e.y - 6, 'CANNONBALL!', '#ff6a3d', true);
      }
      return;
    }
    case 'scatter': {
      // a fan of bright streaks out of the nose that anyone can see the width and reach of, a
      // flat bank of smoke, and the kick
      const rays = 13;
      for (let r = 0; r < rays; r++) {
        const a = e.h + (r / (rays - 1) - 0.5) * 2 * e.spread + rand(-0.02, 0.02);
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const far = e.range * rand(0.86, 1);
        // (the streak itself: solid cells that stay a moment, white at the gun, red at the end)
        for (let d = 5; d < far; d += 1.6) {
          const u = d / far;
          pip(
            fx,
            e.x + cs * d,
            e.y + sn * d,
            4,
            u < 0.3 ? 0xffffff : u < 0.6 ? 0xfff1a8 : u < 0.85 ? 0xffd24a : 0xff8a2a,
            r % 2 ? 1.3 : 1.8,
            0.06 + u * 0.12,
          );
        }
        for (let i = 0; i < 4; i++) {
          const sp = rand(380, 620);
          fx.emit(
            'spark',
            e.x + cs * i * 2.2,
            e.y + sn * i * 2.2,
            rand(3, 5),
            cs * sp,
            sn * sp,
            rand(-6, 14),
            e.range / sp,
            1.3,
            pick(HOT),
          );
        }
        // (and each one ends in a kick of dust where it runs out)
        fx.puff(e.x + cs * far, e.y + sn * far, 1, 'dust');
      }
      for (let i = 0; i < 7; i++) {
        const a = e.h + rand(-e.spread, e.spread);
        fx.plume(
          e.x + Math.cos(a) * rand(3, 16),
          e.y + Math.sin(a) * rand(3, 16),
          rand(3, 6),
          rand(4, 7),
          GUNSMOKE,
          rand(10, 30),
        );
      }
      for (let i = 0; i < 6; i++)
        fx.flame(
          e.x + Math.cos(e.h) * i,
          e.y + Math.sin(e.h) * i,
          4,
          4,
          Math.cos(e.h) * 90,
          Math.sin(e.h) * 90,
          rand(10, 30),
        );
      fx.flashes.push({ x: e.x, y: e.y, r: 40, life: 0.16, max: 0.16, rgb: 0xffd070 });
      const v = fx.vol(e.x, e.y);
      if (v > 0) {
        S.boom(v * 0.6);
        S.gun(v, 0.55);
      }
      if (near(e.x, e.y, 110)) fx.shake = Math.max(fx.shake, e.car === P.index ? 5 : 3);
      return;
    }
    case 'saw': {
      const v = fx.vol(e.x, e.y);
      if (e.what === 'bounce') {
        for (let i = 0; i < 22; i++) fx.spark(e.x, e.y, 3, 150);
        if (v > 0) S.clang(v);
      } else if (e.what === 'cut') {
        for (let i = 0; i < 34; i++) {
          const a = rand(0, TAU);
          const sp = rand(60, 220);
          fx.emit(
            'spark',
            e.x,
            e.y,
            rand(2, 6),
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            rand(30, 160),
            rand(0.25, 0.6),
            1.2,
            pick(HOT),
          );
        }
        if (v > 0) S.grind(v);
        if (near(e.x, e.y, 16)) {
          fx.text(e.x, e.y - 6, 'SLICED!', '#ff6a3d', true);
          fx.shake = Math.max(fx.shake, 6);
        }
      } else {
        // it breaks up: a clatter of bright bits
        for (let i = 0; i < 16; i++) {
          const a = rand(0, TAU);
          fx.emit(
            'pip',
            e.x,
            e.y,
            2,
            Math.cos(a) * rand(20, 90),
            Math.sin(a) * rand(20, 90),
            rand(40, 130),
            rand(0.4, 0.8),
            1.4,
            pick(STEEL),
          );
        }
        fx.puff(e.x, e.y, 1, 'dust');
        if (v > 0) S.clank(v);
      }
      return;
    }
    case 'punch': {
      const v = fx.vol(e.x, e.y);
      if (e.on < 0) {
        if (v > 0) S.boing(v);
        return;
      }
      // POW: a star of white and yellow where it lands
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const far = i % 2 ? 150 : 260;
        for (let k = 0; k < 5; k++)
          fx.emit(
            'spark',
            e.x,
            e.y,
            6,
            Math.cos(a) * far * (0.5 + k * 0.12),
            Math.sin(a) * far * (0.5 + k * 0.12),
            rand(-10, 30),
            0.22,
            1.6,
            i % 2 ? 0xffd24a : 0xffffff,
          );
      }
      for (let i = 0; i < 5; i++) fx.puff(e.x + rand(-5, 5), e.y + rand(-5, 5), 3, 'dust');
      fx.flashes.push({ x: e.x, y: e.y, r: 36, life: 0.18, max: 0.18, rgb: 0xffffff });
      fx.text(e.x, e.y - 8, 'POW!', '#ffd24a', true);
      if (v > 0) {
        S.thud(v);
        S.pop(v);
      }
      if (e.on === P.index || e.car === P.index) fx.shake = Math.max(fx.shake, 9);
      return;
    }
    case 'spring': {
      const v = fx.vol(e.x, e.y);
      if (e.what === 'set') {
        for (let i = 0; i < 3; i++) fx.puff(e.x, e.y, 0.5, 'dust');
        if (v > 0) S.clank(v * 0.7);
        return;
      }
      if (e.what === 'gone') {
        for (let i = 0; i < 4; i++) fx.puff(e.x, e.y, 1, 'dust');
        return;
      }
      // sprung: the coil stands up under the car for a moment, and a ring of dust is blown out
      for (let i = 0; i < 90; i++) {
        const u = i / 90;
        const a = u * TAU * 5;
        pip(
          fx,
          e.x + Math.cos(a) * 5.5,
          e.y + Math.sin(a) * 3,
          1 + u * 34,
          i % 6 < 3 ? 0xf0f3f7 : 0x6b6e74,
          1.5,
          0.3 + u * 0.15,
        );
      }
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        fx.emit(
          'spark',
          e.x,
          e.y,
          1,
          Math.cos(a) * rand(60, 110),
          Math.sin(a) * rand(60, 110),
          rand(10, 50),
          rand(0.3, 0.5),
          1.2,
          i % 2 ? 0xffd24a : 0xff5a3a,
        );
      }
      fx.flashes.push({ x: e.x, y: e.y, r: 40, life: 0.2, max: 0.2, rgb: 0xffd870 });
      if (v > 0) S.boing(v);
      if (e.car === P.index) {
        fx.text(e.x, e.y - 8, 'SPRUNG!', '#ff6a3d', true);
        fx.shake = Math.max(fx.shake, 8);
      } else if (near(e.x, e.y, 200)) fx.text(e.x, e.y - 8, 'BOING!', '#ffd24a', true);
      return;
    }
    case 'swing': {
      // iron on steel: a burst of sparks off the ball and a ring of dust, the car flung
      const v = fx.vol(e.x, e.y);
      for (let i = 0; i < 40 * Math.max(0.5, fx.quality); i++) {
        const a = rand(0, TAU);
        const sp = rand(60, 220);
        fx.emit(
          'spark',
          e.x,
          e.y,
          6,
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          rand(20, 120),
          rand(0.2, 0.5),
          1,
          pick(HOT),
        );
      }
      for (let i = 0; i < 6; i++) fx.puff(e.x + rand(-6, 6), e.y + rand(-6, 6), 1, 'dust');
      fx.flashes.push({ x: e.x, y: e.y, r: 36, life: 0.18, max: 0.18, rgb: 0xffe0a0 });
      if (v > 0) {
        S.clang(v);
        S.thud(v * 0.8);
      }
      if (e.car === P.index) {
        fx.text(e.x, e.y - 10, 'WRECKING BALL!', '#ff6a3d', true);
        fx.shake = Math.max(fx.shake, 9);
      } else if (near(e.x, e.y, 200)) fx.text(e.x, e.y - 10, 'CLANG!', '#ffd24a', true);
      return;
    }
    case 'bubble': {
      const v = fx.vol(e.x, e.y);
      if (e.what === 'blow') {
        for (let i = 0; i < 14; i++)
          pip(fx, e.x + rand(-6, 6), e.y + rand(-6, 6), rand(2, 8), pick(SOAP), 1, rand(0.2, 0.5));
        if (v > 0) S.whistle(0.25, v * 0.4);
        return;
      }
      if (e.what === 'catch') {
        if (v > 0) S.boing(v * 0.7);
        if (e.car === P.index) fx.text(e.x, e.y - 12, 'BUBBLED!', '#9fe4ff', true);
        else if (near(e.x, e.y, 220)) fx.text(e.x, e.y - 12, 'BUBBLED!', '#f0bcff', true);
        return;
      }
      // it pops: a ring of droplets flung out and falling
      const z = e.car >= 0 ? w.cars[e.car]!.z : 3;
      for (let i = 0; i < 46 * Math.max(0.5, fx.quality); i++) {
        const a = rand(0, TAU);
        const sp = rand(50, 130);
        fx.emit(
          'pip',
          e.x + Math.cos(a) * 9,
          e.y + Math.sin(a) * 9,
          z + rand(-4, 8),
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          rand(10, 80),
          rand(0.25, 0.55),
          1.2,
          pick(SOAP),
        );
      }
      if (v > 0) S.pop(v);
      if (near(e.x, e.y, 200)) fx.text(e.x, e.y - 12, 'POP!', '#ffffff', true);
      return;
    }
    case 'hammer': {
      const v = fx.vol(e.x, e.y);
      if (e.what === 'up') {
        if (v > 0) S.whoosh(v * 0.4);
        if (e.on === P.index) fx.text(P.x, P.y - 18, 'LOOK UP!', '#ff3a3a', true);
        return;
      }
      // BONK: stars thrown round where it came down, a squeak and a thump
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        for (let k = 0; k < 4; k++)
          fx.emit(
            'pip',
            e.x,
            e.y,
            8,
            Math.cos(a) * (70 + k * 12),
            Math.sin(a) * (70 + k * 12),
            40,
            0.4,
            1.6,
            k % 2 ? 0xffd24a : 0xffffff,
          );
      }
      for (let i = 0; i < 8; i++) fx.puff(e.x + rand(-8, 8), e.y + rand(-8, 8), 1, 'dust');
      if (v > 0) {
        S.squeak(v);
        S.thud(v);
      }
      if (e.on === P.index) {
        fx.text(e.x, e.y - 12, 'BONK!', '#ff3a3a', true);
        fx.shake = Math.max(fx.shake, 8);
      } else if (near(e.x, e.y, 240)) fx.text(e.x, e.y - 12, 'BONK!', '#ffd24a', true);
      return;
    }
  }
}

/** Each tick: the marks under what is in the air, and what trails from what is moving. */
export function gagTick(fx: Effects, w: World, S: Sound): void {
  const q = Math.max(0.5, fx.quality);
  const now = w.time;
  for (const k of w.shots) {
    const C = w.statics[k.prop]!.def.cannon!;
    const u = 1 - Math.max(0, k.t) / k.from;
    // where it will land: a dark spot that grows as the ball comes down, ringed in running red
    // and white, the ring drawing in on it
    const r = C.radius * (0.45 + 0.55 * u);
    const dots = r * r * 2.2 * q;
    for (let i = 0; i < dots; i++) {
      const a = rand(0, TAU);
      const d = r * Math.sqrt(roll());
      pip(
        fx,
        k.x + Math.cos(a) * d,
        k.y + Math.sin(a) * d * 0.92,
        0.4,
        C.spill ? 0x2a1f14 : 0x0c0a08,
        1,
      );
    }
    // (two rows of it, so it is a band and not a string of dots)
    const R = C.radius * (1.9 - 0.9 * u);
    const n = Math.ceil(R * 4.4 * q);
    const soon = k.t < 0.45;
    const hot = C.spill ? 0xffd24a : 0xff2a2a;
    for (let i = 0; i < n; i++) {
      const a = now * 3 + (i / n) * TAU;
      const rgb = soon || Math.floor((i / n) * 12) % 2 ? hot : 0xffffff;
      pip(fx, k.x + Math.cos(a) * R, k.y + Math.sin(a) * R, 0.6, rgb, 1.5);
      pip(fx, k.x + Math.cos(a) * (R - 1.4), k.y + Math.sin(a) * (R - 1.4), 0.6, rgb, 1.5);
    }
    // crosshairs, so it reads as a target and not a puddle
    for (let i = -3; i <= 3; i++) {
      if (!i) continue;
      pip(fx, k.x + i * 1.6, k.y, 0.6, 0xffffff, 1);
      pip(fx, k.x, k.y + i * 1.6, 0.6, 0xffffff, 1);
    }
    // the ball's tail
    const [x, y, z] = shotAt(w, k);
    if (C.spill) {
      for (let i = 0; i < 2; i++)
        fx.emit(
          'pip',
          x + rand(-2, 2),
          y + rand(-2, 2),
          z + rand(0, 4),
          rand(-10, 10),
          rand(-10, 10),
          rand(-30, 10),
          rand(0.3, 0.6),
          1.2,
          pick(wetTones(w, C.spill)),
        );
    } else if (w.tick % 2 === 0) fx.plume(x, y, z + 2, 3, GUNSMOKE, 6);
  }

  const G = w.gags;
  for (const s of G.saws) {
    // sparks off the ground behind it, and a bright streak where it has just been
    const sp = Math.hypot(s.vx, s.vy) || 1;
    for (let i = 0; i < 4 * q; i++)
      fx.emit(
        'spark',
        s.x + rand(-3, 3),
        s.y + rand(-3, 3),
        s.z + 1,
        (-s.vx / sp) * rand(30, 120) + rand(-40, 40),
        (-s.vy / sp) * rand(30, 120) + rand(-40, 40),
        rand(20, 110),
        rand(0.15, 0.4),
        1.1,
        pick(HOT),
      );
    for (let i = 1; i <= 6; i++)
      pip(
        fx,
        s.x - (s.vx / sp) * i * 2.2,
        s.y - (s.vy / sp) * i * 2.2,
        s.z + 2,
        i < 3 ? 0xffffff : 0xc4c7cd,
        1.2,
        0.03 + (6 - i) * 0.01,
      );
    if (w.tick % 9 === 0) {
      const v = fx.vol(s.x, s.y);
      if (v > 0) S.grind(v * 0.45);
    }
  }
  for (const g of G.gloves) {
    const c = w.cars[g.car]!;
    const [x, y] = gloveAt(w, g);
    const cs = Math.cos(c.h);
    const sn = Math.sin(c.h);
    const nose = (c.def.body.halfLength + 1) * c.size;
    const far = Math.hypot(x - c.x, y - c.y) - nose - 4;
    if (far < 1) continue;
    // the arm: a silver zigzag, a spring pulled out
    const folds = 7;
    const wide = 4.5 * (1.15 - 0.6 * gloveOut(g.t));
    const steps = Math.ceil(far / 0.8);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const tri = Math.abs(((u * folds) % 1) - 0.5) * 4 - 1;
      const d = nose + far * u;
      pip(
        fx,
        c.x + cs * d - sn * tri * wide,
        c.y + sn * d + cs * tri * wide,
        c.z + 5,
        STEEL[(i >> 1) & 3]!,
        1.3,
      );
    }
  }
  for (const s of swingsOf(w)) {
    if (s.down || Math.abs(s.x - w.player.x) > 500 || Math.abs(s.y - w.player.y) > 400) continue;
    const S = s.def.swing!;
    const [x, y, z] = ballAt(w, s);
    // the chain: links from the hook to the ring on the ball
    const top = z + S.radius;
    const n = Math.ceil(Math.hypot(x - s.x, y - s.y, S.high - top) / 1.1);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      pip(
        fx,
        s.x + (x - s.x) * u,
        s.y + (y - s.y) * u,
        S.high + (top - S.high) * u,
        i % 2 ? 0x8d9097 : 0xc4c7cd,
        1.1,
      );
    }
  }
  for (const b of G.bubbles) {
    // a glint that runs round it, so it reads as round and shiny
    const [x, y, z] = bubbleAt(w, b);
    const r = (b.def.radius ?? 10) * (b.car >= 0 ? 1.25 : 1);
    const a = now * 2.5;
    for (let i = 0; i < 4; i++)
      pip(
        fx,
        x + Math.cos(a + i * 0.12) * r * 0.8,
        y + Math.sin(a + i * 0.12) * r * 0.8,
        z + r * 0.9,
        0xffffff,
        1.2,
      );
    if (b.car >= 0 && w.tick % 3 === 0)
      pip(fx, x + rand(-r, r) * 0.7, y + rand(-r, r) * 0.7, z + r, pick(SOAP), 1, 0.3);
  }
  for (const h of G.hammers) {
    // where it will come down: a red ring drawing in
    const u = Math.min(1, h.t / (h.def.fuse ?? 0.55));
    const R = (h.def.radius ?? 12) * (1.8 - 0.8 * u);
    const n = Math.ceil(R * 3.6 * q);
    for (let i = 0; i < n; i++) {
      const a = now * 4 + (i / n) * TAU;
      pip(
        fx,
        h.x + Math.cos(a) * R,
        h.y + Math.sin(a) * R,
        0.6,
        Math.floor((i / n) * 10) % 2 ? 0xff2a2a : 0xffffff,
        1.4,
      );
    }
  }
  for (const t of G.traps) {
    // a ring of light runs round it, so nobody can say they did not see it
    if (t.age < 0.2) continue;
    const r = (t.def.radius ?? 9) + 2.5 + Math.sin(now * 6) * 1.2;
    const n = Math.ceil(16 * q);
    for (let i = 0; i < n; i++) {
      const a = now * 3 + (i / n) * TAU;
      pip(fx, t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, 0.6, i % 2 ? 0xffd24a : 0xff3a2a, 1.2);
    }
  }
}

/** The ones drawn as stacks: balls in the air, blades, gloves and traps. */
export function queueGags(R: StackSink, art: Art, w: World): void {
  for (const k of w.shots) {
    const [x, y, z] = shotAt(w, k);
    if (!R.visible(x, y, 10, z + 12)) continue;
    const C = w.statics[k.prop]!.def.cannon!;
    R.group(y + 30);
    R.zoom(1.5);
    R.stack(art.prop(C.shot), x, y, z, w.time * 9);
    R.zoom(1);
  }
  const G = w.gags;
  for (const s of G.saws)
    if (R.visible(s.x, s.y, 10, 8)) {
      R.group(s.y);
      R.zoom(1.7);
      R.stack(art.prop(s.def.id), s.x, s.y, s.z + 2, w.time * 38);
      R.zoom(1);
    }
  for (const g of G.gloves) {
    const c = w.cars[g.car]!;
    const [x, y] = gloveAt(w, g);
    if (!R.visible(x, y, 12, 14)) continue;
    R.group(y + 2);
    R.zoom(1.25);
    R.stack(art.prop(g.def.id), x, y, c.z, c.h);
    R.zoom(1);
  }
  for (const s of swingsOf(w)) {
    if (s.down) continue;
    const S = s.def.swing!;
    const [x, y, z, v] = ballAt(w, s);
    if (!R.visible(x, y, S.radius + 2, z + S.radius)) continue;
    R.group(y + 4);
    R.zoom(S.radius / 7);
    R.stack(art.prop(S.ball), x, y, z - S.radius, s.rot + v * 0.002);
    R.zoom(1);
  }
  for (const b of G.bubbles) {
    const [x, y, z] = bubbleAt(w, b);
    const r = (b.def.radius ?? 10) * (b.car >= 0 ? 1.25 : 1);
    if (!R.visible(x, y, r, z + r * 2)) continue;
    R.group(y + r);
    R.zoom(r / 10.8);
    R.stack(art.prop(b.def.id), x, y, z - r, b.age * 0.7, 0.75);
    R.zoom(1);
  }
  for (const h of G.hammers) {
    const z = hammerHigh(h.t, h.def.fuse ?? 0.55);
    if (!R.visible(h.x, h.y, 24, z + 20)) continue;
    // head over the spot, handle out towards the top of the screen
    R.group(h.y + 20);
    R.zoom(1.3);
    R.stack(art.prop(h.def.id), h.x, h.y + 12 * 1.3, z, -Math.PI / 2);
    R.zoom(1);
  }
  for (const t of G.traps)
    if (R.visible(t.x, t.y, 12, 6)) {
      // under whatever drives over it; it drops flat as it is set
      R.group(t.y - 40);
      R.stack(art.prop(t.def.id), t.x, t.y, 0, t.x * 0.7 + t.y * 0.3);
    }
}

export function gagLights(
  L: { add(x: number, y: number, r: number, k: number, rgb: number): void },
  w: World,
): void {
  for (const k of w.shots)
    if (!w.statics[k.prop]!.def.cannon!.spill)
      L.add(k.x, k.y, 22, 0.35 + 0.5 * (1 - k.t / k.from), 0xff3020);
  for (const s of w.gags.saws) L.add(s.x, s.y, 14, 0.6, 0xffc060);
  for (const t of w.gags.traps) L.add(t.x, t.y, 12, 0.4, 0xffb040);
  for (const k of w.shots) {
    const m = w.statics[k.prop]!.def.cannon!.spill;
    if (m && w.content.material.get(m)?.scalds) {
      const [x, y] = shotAt(w, k);
      L.add(x, y, 16, 0.6, 0xff6a14);
    }
  }
}

/** For whoever shows a gun getting ready (the lesson, a capture): seconds a glove is out. */
export const GLOVE_TIME = PUNCH.out + PUNCH.hold + PUNCH.back;
