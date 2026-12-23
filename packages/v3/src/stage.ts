import { chain, rotation, translation, type Vec3 } from './engine/math';
import { M } from './engine/materials';
import { meshVolume } from './engine/mesher';
import type { Renderer } from './engine/renderer';
import { type Camera, type Handle } from './engine/renderer';
import { Volume } from './engine/volume';
import { GARAGE, MAKES, type Make } from './game/garage';
import { cloud, dice } from './models/kit';
import { stride } from './models/stride';
import { Built, type Pose } from './models/place';
import { sizeOf, THINGS } from './models/things';
import { thing } from './work/shelf';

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

/** Things side by side on their piece of road, by name: `?show=house0,tree1`. */
function showThings(r: Renderer, names: readonly string[], cam: Camera, turn: number): () => void {
  const ground: Handle = r.upload(meshVolume(stageGround()));
  const all = names.map((name) => {
    const { mesh } = thing(name);
    return { h: r.upload(mesh), scale: sizeOf(name), wide: mesh.size[0] * sizeOf(name) + 14 };
  });
  const long = all.reduce((a, { wide }) => a + wide, 0);
  return () => {
    for (let i = -1; i < 2; i++) r.draw(ground, translation(-320 + i * 640, -300, -6));
    let x = -long / 2;
    for (const { h, scale, wide } of all) {
      const at = chain(translation(x + wide / 2, 0, 0), rotation(2, turn));
      for (let i = 0; i < 12; i++) at[i]! *= scale;
      r.draw(h, chain(at, translation(-h.middle[0], -h.middle[1], 0)));
      x += wide;
    }
    r.frame(cam);
  };
}

/** The vehicles on their piece of road: `show` picks one, `spin` turns them on the spot. */
export function showModels(r: Renderer, query: URLSearchParams): (t: number) => void {
  const n = (k: string, d: number): number => Number(query.get(k) ?? d);
  const which = query.get('show') || 'all';
  const names = which.split(',').filter((name) => name in THINGS);
  const all = !MAKES.includes(which as Make);
  const shown = MAKES.filter((name) => all || name === which).map((name, i) => ({
    name,
    built: new Built(r, GARAGE[name].model()),
    // four in a row, two rows deep, all alike askew
    at: all
      ? ([(i % 4) * 105 - 160, 52 - Math.floor(i / 4) * 108, 0] as Vec3)
      : ([0, 0, 0] as Vec3),
  }));
  const cam: Camera = {
    at: [n('x', 0), n('y', 0), n('z', all ? 14 : 14)],
    away: n('away', all ? 660 : 230),
    tilt: (n('tilt', 46) * Math.PI) / 180,
    lens: (n('lens', 26) * Math.PI) / 180,
    heading: (n('look', 0) * Math.PI) / 180,
  };
  if (names.length) return showThings(r, names, cam, (n('turn', 0) * Math.PI) / 180);
  const ground: Handle = r.upload(meshVolume(stageGround()));
  const spin = n('spin', 0);
  return (t) => {
    r.draw(ground, translation(-320, -300, -6));
    for (const { name, built, at } of shown) {
      const turn = ((n('turn', -24) + t * spin) * Math.PI) / 180;
      const look = Math.sin(t * 0.9 + at[0]) * 0.35;
      const roll: Vec3 = [0, t * 5 * Math.sign(spin), 0];
      const pose: Pose =
        name === 'tank'
          ? { turret: [0, 0, look + 0.2], barrel: [0, -0.05, 0], dog: [0, 0, look] }
          : name === 'mech'
            ? {
                ...stride(spin ? t * 0.55 : 0.12),
                torso: [0, 0.04, look * 0.6],
                dog: [0, 0, look],
                'arm-r': [0, -0.08, 0],
              }
            : {
                gun: [0, 0, look + 0.15],
                dog: [0, 0, -look],
                fan: [t * 12, 0, 0],
                'wheel-rr': roll,
                'wheel-rl': roll,
                'wheel-fr': roll,
                'wheel-fl': roll,
              };
      built.draw(r, chain(translation(...at), rotation(2, turn)), pose);
    }
    r.frame(cam);
  };
}
