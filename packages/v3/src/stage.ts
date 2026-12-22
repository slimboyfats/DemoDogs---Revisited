import { chain, rotation, translation, type Vec3 } from './engine/math';
import { M } from './engine/materials';
import { meshVolume } from './engine/mesher';
import type { Renderer } from './engine/renderer';
import { type Camera, type Handle } from './engine/renderer';
import { Volume } from './engine/volume';
import { car } from './models/car';
import { cloud, dice } from './models/kit';
import { mech } from './models/mech';
import { tank } from './models/tank';
import { Built, type Pose } from './models/place';

/** A piece of road to stand models on and look at them as the game will show them. */
export function stageGround(): Volume {
  const v = new Volume(640, 520, 10);
  v.shape((x, y, z) => {
    const kerb = y >= 380 && y < 390;
    const verge = y >= 390;
    if (verge) {
      const n = dice(x, y);
      const lush = cloud(x / 16, y / 16, 5) * 0.6 + cloud(x / 5, y / 5, 9) * 0.4;
      const h = 7 + (n + lush > 0.95 ? 1 : 0) + (n + lush > 1.3 ? 1 : 0) + (n + lush > 1.5 ? 1 : 0);
      if (z > h) return 0;
      const tone = lush + (dice(x, y, 7) - 0.5) * 0.35;
      return tone > 0.62 ? M.grassLight : tone < 0.38 ? M.grassDark : M.grass;
    }
    if (kerb) {
      if (z > 7) return 0;
      return Math.floor(x / 26) % 2 ? M.kerbRed : M.kerbWhite;
    }
    if (z > 6) return 0;
    if (y >= 372 && y < 377) return M.line;
    if (y >= 226 && y < 230 && x % 80 < 40) return M.line;
    const lane = Math.abs(((y - 130) % 97) - 48);
    const worn = 0.1 + 0.5 * Math.max(0, 1 - Math.abs(lane - 14) / 7);
    return dice(x / 7, y, 1) * 0.6 + dice(x, y, 2) * 0.4 < worn * 0.75 ? M.asphaltDark : M.asphalt;
  });
  return v;
}

/** The legs of a mech as it walks, `t` steps along: one swings forward while the other pushes. */
export function stride(t: number): Pose {
  const pose: Record<string, Vec3> = {};
  for (const [side, off] of [
    ['r', 0],
    ['l', 0.5],
  ] as const) {
    const a = (t + off) * Math.PI * 2;
    const swing = Math.sin(a) * 0.42;
    const lift = Math.max(0, Math.cos(a)) * 0.75;
    pose[`thigh-${side}`] = [0, -swing - lift * 0.5 - 0.1, 0];
    pose[`shin-${side}`] = [0, lift + 0.25, 0];
    pose[`foot-${side}`] = [0, swing - lift * 0.5 - 0.15, 0];
  }
  return pose;
}

const SPOTS = {
  car: { x: -14, y: -66, turn: -20, spin: 1 },
  tank: { x: -108, y: 34, turn: -18, spin: -1 },
  mech: { x: 108, y: 8, turn: 215, spin: 1 },
} as const;

/** The three vehicles on their piece of road: `show` picks one, `spin` turns them on the spot. */
export function showModels(r: Renderer, query: URLSearchParams): (t: number) => void {
  const n = (k: string, d: number): number => Number(query.get(k) ?? d);
  const which = query.get('show') ?? 'all';
  const all = which === 'all';
  const ground: Handle = r.upload(meshVolume(stageGround()));
  const built = {
    car: new Built(r, car({ paint: M.red, dark: M.redDark, stripe: M.black, number: 7 })),
    tank: new Built(r, tank()),
    mech: new Built(r, mech()),
  };
  const cam: Camera = {
    at: [n('x', 0), n('y', 0), n('z', all ? 25 : 14)],
    away: n('away', all ? 520 : 230),
    tilt: (n('tilt', 46) * Math.PI) / 180,
    lens: (n('lens', 26) * Math.PI) / 180,
    heading: (n('look', 0) * Math.PI) / 180,
  };
  const spin = n('spin', 0);
  return (t) => {
    r.draw(ground, translation(-320, -300, -6));
    for (const name of ['car', 'tank', 'mech'] as const) {
      if (!all && which !== name) continue;
      const s = SPOTS[name];
      const turn = ((n('turn', s.turn) + t * spin * s.spin) * Math.PI) / 180;
      const look = Math.sin(t * 0.9 + s.x) * 0.35;
      const roll: Vec3 = [0, t * 5 * Math.sign(spin), 0];
      const step = stride(spin ? t * 0.55 : 0.12);
      const pose: Pose =
        name === 'car'
          ? {
              gun: [0, 0, look + 0.15],
              dog: [0, 0, -look],
              'wheel-rr': roll,
              'wheel-rl': roll,
              'wheel-fr': roll,
              'wheel-fl': roll,
            }
          : name === 'tank'
            ? { turret: [0, 0, look + 0.2], barrel: [0, -0.05, 0], dog: [0, 0, look] }
            : { ...step, torso: [0, 0.04, look * 0.6], dog: [0, 0, look], 'arm-r': [0, -0.08, 0] };
      const at: Vec3 = all ? [s.x, s.y, 0] : [0, 0, 0];
      built[name].draw(r, chain(translation(...at), rotation(2, turn)), pose);
    }
    r.frame(cam);
  };
}
