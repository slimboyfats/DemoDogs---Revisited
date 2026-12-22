import { M } from '../engine/materials';
import { chain, rotation, translation, type Mat4, type Vec3 } from '../engine/math';
import type { Camera, Renderer } from '../engine/renderer';
import { Cubes } from '../fx/cubes';
import { car } from '../models/car';
import { mech } from '../models/mech';
import { Built } from '../models/place';
import { tank } from '../models/tank';
import { stride } from '../stage';
import { BEND, BendWorld, HALF, racing } from './bend';

/**
 * Five vehicles going round the first bend by themselves, to look at the world in motion. Where
 * they are comes from the clock; how they lean and what flies up from their wheels from how they
 * go. The real driving comes after this.
 */
interface Driver {
  readonly kind: 'car' | 'tank' | 'mech';
  readonly model: Built;
  /** Where it is on the road at the start, and how fast it goes on the straight, in the bend. */
  readonly s0: number;
  readonly speed: number;
  readonly bend: number;
  /** How far off the racing line it keeps. */
  readonly side: number;
  s: number;
  x: number;
  y: number;
  a: number;
  slide: number;
  roll: number;
  pitch: number;
  ran: number;
  v: number;
}

const DT = 1 / 120;
const START = BEND.from - 760;
/** Seconds before it all starts over. */
export const LAP = 8;

/** Build the bend, telling how far it is (0 to 1) as it goes, and give back what draws it. */
export async function showBend(
  r: Renderer,
  query: URLSearchParams,
  told: (done: number) => Promise<void> = () => Promise.resolve(),
): Promise<(t: number) => void> {
  const num = (k: string, d: number): number => Number(query.get(k) ?? d);
  await told(0.02);
  const world = new BendWorld(r);
  await told(0.2);
  // for one picture the ground it shows is enough
  const way = query.has('still') ? [] : world.way(START, START + 268 * LAP + 80);
  let since = performance.now();
  for (const [i, [a, b]] of way.entries()) {
    world.land.prepare(r, a, b);
    if (performance.now() - since < 60) continue;
    await told(0.2 + (0.8 * i) / way.length);
    since = performance.now();
  }
  const cubes = new Cubes(r);
  const make = (
    kind: Driver['kind'],
    model: Built,
    s0: number,
    speed: number,
    bend: number,
    side: number,
  ): Driver => ({
    kind,
    model,
    s0,
    speed,
    bend,
    side,
    s: s0,
    x: 0,
    y: 0,
    a: 0,
    slide: 0,
    roll: 0,
    pitch: 0,
    ran: 0,
    v: speed,
  });
  const paint = (p: number, dark: number, stripe: number, number: number): Built =>
    new Built(r, car({ paint: p, dark, stripe, number }));
  const drivers: Driver[] = [
    make('car', paint(M.red, M.redDark, M.black, 7), START, 268, 214, 0),
    make('car', paint(M.yellow, M.yellowDark, M.black, 3), START - 112, 268, 214, 6),
    make('car', paint(M.teal, M.tealDark, M.white, 5), START - 232, 268, 214, -6),
    make('tank', new Built(r, tank()), START + 150, 260, 212, 12),
    make('mech', new Built(r, mech()), START + 292, 258, 211, -12),
  ];
  let now = 0;
  let focus: [number, number] | null = null;

  const reset = (): void => {
    now = 0;
    focus = null;
    cubes.clear();
    for (const d of drivers)
      Object.assign(d, { s: d.s0, slide: 0, roll: 0, pitch: 0, ran: 0, v: d.speed });
  };

  const go = (d: Driver, dt: number): void => {
    const t = (d.s - BEND.from) / (BEND.to - BEND.from);
    const slow =
      Math.min(1, Math.max(0, (t + 0.22) / 0.25)) * Math.min(1, Math.max(0, (1.1 - t) / 0.3));
    const want = d.speed + (d.bend - d.speed) * slow;
    const push = Math.max(-260, Math.min(120, (want - d.v) * 5));
    d.v += push * dt;
    const bend = world.course.bend(d.s);
    d.s += (d.v * dt) / Math.max(0.3, 1 - bend * (racing(d.s) + d.side));
    const p = world.course.stand(d.s, racing(d.s) + d.side);
    const ahead = world.course.stand(d.s + 6, racing(d.s + 6) + d.side);
    d.x = p.x;
    d.y = p.y;
    d.a = Math.atan2(ahead.y - p.y, ahead.x - p.x);
    // cars hang their tails out, the heavy ones only lean
    const pull = bend * d.v * d.v;
    const slip = d.kind === 'car' ? Math.max(-0.5, Math.min(0.5, pull * 0.0031)) : 0;
    d.slide += (slip - d.slide) * Math.min(1, dt * 5);
    const shake = Math.sin(d.s * 0.21 + d.s0) * 0.006 + Math.sin(d.s * 0.37) * 0.005;
    d.roll += (pull * (d.kind === 'car' ? 0.0007 : 0.00035) + shake - d.roll) * Math.min(1, dt * 9);
    d.pitch += (-push * 0.0003 + shake * 0.6 - d.pitch) * Math.min(1, dt * 8);
    d.ran += d.v * dt;
  };

  /** What the wheels throw up. */
  const spray = (d: Driver, tick: number): void => {
    const away = Math.abs(d.x - (focus?.[0] ?? d.x)) + Math.abs(d.y - (focus?.[1] ?? d.y));
    if (away > 700) return;
    const slide = Math.abs(d.slide);
    const face = d.a + d.slide;
    const [c, s] = [Math.cos(face), Math.sin(face)];
    const at = (fx: number, fy: number): [number, number] => [
      d.x + c * fx - s * fy,
      d.y + s * fx + c * fy,
    ];
    const roll = (): number => cubes.roll() - 0.5;
    if (d.kind === 'car' && slide > 0.13)
      for (const [fx, fy] of [
        [-20, -13],
        [-20, 13],
        ...(slide > 0.3 ? ([[18, 13]] as const) : []),
      ] as const) {
        if (cubes.roll() > slide * 2.4) continue;
        const [x, y] = at(fx, fy);
        cubes.add({
          x: x + roll() * 8,
          y: y + roll() * 8,
          z: 2 + cubes.roll() * 4,
          vx: Math.cos(d.a) * d.v * 0.28 + roll() * 44,
          vy: Math.sin(d.a) * d.v * 0.28 + roll() * 44,
          vz: 12 + cubes.roll() * 26,
          size: 7 + cubes.roll() * 12,
          life: 0.7 + cubes.roll() * 0.9,
          m: M.puff,
          fall: -12,
          drag: 2.2,
          from: 0.3,
          soft: 0.27,
        });
      }
    if (d.kind === 'car' && tick % 7 === 0 && slide < 0.13) {
      const [x, y] = at(-30, roll() * 24);
      cubes.add({
        x,
        y,
        z: 2,
        vx: roll() * 20,
        vy: roll() * 20,
        vz: 10,
        size: 6 + cubes.roll() * 5,
        life: 0.5,
        m: M.puffDark,
        fall: -8,
        drag: 2,
        from: 0.4,
        soft: 0.14,
      });
    }
    if (d.kind === 'tank' && tick % 3 === 0)
      for (const side of [-17, 17]) {
        const [x, y] = at(-36, side + roll() * 8);
        cubes.add({
          x,
          y,
          z: 2,
          vx: -c * 26 + roll() * 26,
          vy: -s * 26 + roll() * 26,
          vz: 14 + cubes.roll() * 26,
          size: 7 + cubes.roll() * 9,
          life: 0.6 + cubes.roll() * 0.6,
          m: cubes.roll() > 0.5 ? M.sand : M.puffDark,
          fall: -4,
          drag: 2,
          from: 0.35,
          soft: 0.3,
        });
      }
    if (d.kind === 'mech') {
      // a puff where each foot comes down
      const step = d.ran / STRIDE;
      const before = (d.ran - d.v * DT) / STRIDE;
      if (Math.floor(step * 2) !== Math.floor(before * 2))
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const [x, y] = at(8, Math.floor(step * 2) % 2 ? 14 : -14);
          cubes.add({
            x: x + Math.cos(a) * 9,
            y: y + Math.sin(a) * 8,
            z: 1.5,
            vx: Math.cos(a) * 62 + c * 20,
            vy: Math.sin(a) * 62 + s * 20,
            vz: 8 + cubes.roll() * 16,
            size: 6 + cubes.roll() * 6,
            life: 0.5 + cubes.roll() * 0.4,
            m: M.puffDark,
            fall: -4,
            drag: 3.4,
            from: 0.4,
            soft: 0.22,
          });
        }
    }
  };

  /** The yellow car's gun: a flash at its mouth, a burning block down the road, a few bits off the red one. */
  const shoot = (tick: number): void => {
    const [red, yellow] = [drivers[0]!, drivers[1]!];
    if (now < 2.2 || now > 5.4 || now % 1.5 > 0.75 || tick % 10) return;
    const face = Math.atan2(red.y - yellow.y, red.x - yellow.x);
    const [c, s] = [Math.cos(face), Math.sin(face)];
    const x = yellow.x + c * 14 + s * 4;
    const y = yellow.y + s * 14 - c * 4;
    const far = Math.hypot(red.x - x, red.y - y) - 30;
    for (let i = 0; i < 5; i++)
      cubes.add({
        x: x + c * i * 2.4,
        y: y + s * i * 2.4,
        z: 26 + (cubes.roll() - 0.5) * 3,
        vx: c * yellow.v,
        vy: s * yellow.v,
        vz: 0,
        size: 5.5 - i,
        life: 0.06,
        m: i < 2 ? M.fireHot : M.fire,
      });
    const speed = 900;
    for (let i = 0; i < 4; i++)
      cubes.add({
        x: x + c * i * 3.4,
        y: y + s * i * 3.4,
        z: 26 - i * 0.2,
        vx: c * speed,
        vy: s * speed,
        vz: -8 / (far / speed),
        size: 2.6,
        life: far / speed + 0.02,
        m: M.fireHot,
      });
    for (let i = 0; i < 6; i++)
      cubes.add({
        x: red.x - c * 28,
        y: red.y - s * 28,
        z: 13,
        vx: Math.cos(red.a) * red.v * 0.7 + (cubes.roll() - 0.5) * 110,
        vy: Math.sin(red.a) * red.v * 0.7 + (cubes.roll() - 0.5) * 110,
        vz: 40 + cubes.roll() * 80,
        size: 1.6 + cubes.roll() * 1.6,
        life: 0.9 + cubes.roll() * 0.8,
        m: [M.red, M.red, M.redDark, M.fire, M.steel][i % 5]!,
        fall: 260,
      });
  };

  const place = (d: Driver): Mat4 => chain(translation(d.x, d.y, 0), rotation(2, d.a + d.slide));

  const show = (d: Driver): void => {
    if (d.kind === 'car') {
      const roll: Vec3 = [0, d.ran / 6.5, 0];
      const steer = -d.slide * 1.1 + world.course.bend(d.s) * 60;
      const lean: Vec3 = [d.roll, d.pitch, 0];
      const rivals = drivers.filter((o) => o !== d && o.kind === 'car');
      const aim = d === drivers[1] ? rivals[0]! : null;
      const gun = aim ? Math.atan2(aim.y - d.y, aim.x - d.x) - d.a - d.slide : 0;
      d.model.draw(r, place(d), {
        body: lean,
        gun: [0, 0, gun],
        dog: [0, 0, steer * 0.5],
        'wheel-rr': roll,
        'wheel-rl': roll,
        'wheel-fr': [0, roll[1], steer],
        'wheel-fl': [0, roll[1], steer],
      });
    } else if (d.kind === 'tank') {
      const tip = chain(place(d), rotation(1, d.pitch * 0.6), rotation(0, d.roll));
      d.model.draw(
        r,
        tip,
        { turret: [0, 0, Math.sin(now * 0.8) * 0.3], barrel: [0, -0.04, 0] },
        { 'track-r': d.ran, 'track-l': -d.ran },
      );
    } else {
      const t = d.ran / STRIDE;
      const bob = Math.abs(Math.sin(t * Math.PI * 2)) * 3.5 - 4;
      d.model.draw(r, chain(place(d), translation(0, 0, bob), rotation(0, d.roll)), {
        ...stride(t),
        torso: [0, 0.1, Math.sin(t * Math.PI * 2) * 0.12],
        'arm-r': [0, -0.12 + Math.sin(t * Math.PI * 2) * 0.12, 0],
        'arm-l': [0, -0.12 - Math.sin(t * Math.PI * 2) * 0.12, 0],
      });
    }
  };

  const step = (): void => {
    const tick = Math.round(now / DT);
    for (const d of drivers) {
      go(d, DT);
      spray(d, tick);
    }
    shoot(tick);
    cubes.step(DT);
    now += DT;
    // the picture looks ahead of the red car and never turns
    const me = drivers[0]!;
    const lead = 0.34;
    const to: [number, number] = [
      me.x + Math.cos(me.a) * me.v * lead,
      me.y + Math.sin(me.a) * me.v * lead,
    ];
    if (!focus) focus = to;
    const k = Math.min(1, DT * 3.4);
    focus = [focus[0] + (to[0] - focus[0]) * k, focus[1] + (to[1] - focus[1]) * k];
  };

  reset();
  return (t) => {
    const at = t % LAP;
    if (at < now - 0.5) reset();
    for (let i = 0; now < at && i < 120 * LAP; i++) step();
    if (!focus) step();
    for (const d of drivers) show(d);
    cubes.draw(r);
    const [fx, fy] = focus!;
    const cam: Camera = {
      at: [num('x', fx), num('y', fy), 0],
      // a phone held upright stands further back, to see as much of the road to both sides
      away: num('away', 600) * Math.max(1, 1.1 / (r.canvas.width / r.canvas.height)),
      tilt: (num('tilt', 48) * Math.PI) / 180,
      lens: (num('lens', 26) * Math.PI) / 180,
    };
    const near = Math.max(0, 1 - Math.abs(fx + 300) / 700);
    world.draw(t, cam.at[0], cam.at[1], near);
    r.frame(cam);
  };
}

/** How far a mech gets with a step of each foot. */
const STRIDE = 96;
export { HALF };
