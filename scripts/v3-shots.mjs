// The pictures on the cards of V3's arenas, taken by the game itself in the middle of a fight: the
// vehicles are set down at a place of each, driven and blown up for a moment, and shot from nearer
// than one plays. A new place for an arena needs a scene here, by the name of the world that has two
// teams in it: the same picture stands for both ways to play there. The upper half of it is what a
// card shows, the words lie over the rest. `link` is the picture that comes with a link to the
// game (public/link.jpg). The tracks and the missions have no cards now, but their scenes are here,
// each taken if it is asked for by its name; a mission's is of the big one it ends with.
// `pnpm v3:shots [out-dir] [--only=arena,town] [--big]` (default packages/v3/src/ui/shots/):
// <world>.webp, 560x400; `--big` leaves them as large as they were drawn.
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../packages/v3/dist/', import.meta.url).pathname;
const args = process.argv.slice(2);
const flag = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const own = (path) => new URL(`../packages/v3/${path}/`, import.meta.url).pathname;
const asked = args.find((a) => !a.startsWith('--'));
const big = args.includes('--big');
const SIZE = { width: 560, height: 400 };
/** What an app that shows a link asks for. */
const LINK = { width: 1200, height: 630 };

/**
 * Where it is: so far along the lap (`s`), or a place and a way (`from`: x, y, a). How far off and
 * how far from there the eye looks (`eye`: east, north). Who is there, how far ahead of it, how far
 * to the left and how fast. The big one of a mission: where, how fast, how high up, and which way it
 * looks if not along the road. What goes up: when, how far ahead, to the left and up, how big. How
 * long it all goes on for. And the track, where that is not the scene's own name.
 */
const SCENES = {
  forest: {
    s: 1090,
    away: 500,
    eye: [70, 12],
    ride: 'bruiser',
    cars: { bruiser: [-60, 6, 250], wasp: [30, -22, 236], bigpaw: [-170, 20, 262] },
    blasts: [[0.44, 60, 44, 4, 18]],
    at: 0.6,
  },
  canyon: {
    s: 3200,
    away: 640,
    eye: [0, 0],
    ride: 'streak',
    cars: { streak: [0, 8, 280], bruiser: [-90, -20, 262], puffer: [-190, 14, 280] },
    blasts: [[0.3, 30, 96, 6, 17]],
    at: 0.66,
  },
  town: {
    from: [583.5, -2015, -2.4017],
    away: 570,
    eye: [-66, -110],
    ride: 'tank',
    cars: { skitter: [46, 14, 280], bruiser: [-26, -12, 280], tank: [-200, 0, 262] },
    blasts: [],
    at: 0.66,
  },
  milk: {
    from: [-1420, 60, 0.35],
    away: 610,
    eye: [-14, 68],
    ride: 'bruiser',
    cars: { bruiser: [40, -20, 240], mule: [-90, 0, 230], skitter: [120, -70, 230] },
    big: { ahead: 20, d: 120, fast: 0, looks: -Math.PI / 2 },
    blasts: [],
    at: 0.44,
  },
  convoy: {
    s: 9880,
    away: 700,
    eye: [70, 46],
    ride: 'bruiser',
    cars: { bruiser: [50, -40, 250], skitter: [-110, -44, 250], mule: [150, -34, 262] },
    big: { ahead: 100, d: 26, fast: 250 },
    blasts: [[0.2, -50, 20, 50, 20]],
    at: 0.34,
  },
  catnap: {
    s: 1010,
    away: 700,
    eye: [0, 50],
    ride: 'bruiser',
    cars: { bruiser: [-70, -44, 230], mule: [-190, -20, 230], skitter: [130, -52, 240] },
    big: { ahead: 0, d: 30, fast: 0, up: 130, looks: -Math.PI / 2 },
    blasts: [],
    at: 1.34,
  },
};

/**
 * The same in an arena, where the picture is from low down: who is there (`cars`: x, y, which way,
 * how fast, how many blocks it carries; and in the air how high up, and how fast it climbs), whether
 * the others have nothing to shoot with (`calm`: a missile spoils a picture) and no cloud is before
 * the sun (`clear`), how many blocks each
 * side has brought home (`planets`), what goes up, for how long the rocket of the moon
 * burns already, who is fired out of the cannon of the stadium (`fires`: at what is at x, y), where the
 * giant wheel of the fair rolls (`rolls`: x, y, which way, how fast, who pushed it), which tower of the
 * canyon goes over (`topples`: the one nearest to x, y, which way, who did that) and which of its two
 * trains is robbed (`robs`: and how far its engine is along the line, which wagon bursts, by whom),
 * where the catfish of the lake comes up (`leaps`: x, y, which way, and who has the golden bone), and the
 * camera. Or it is over, and those stand on the podium (`best`).
 */
const ARENAS = {
  // out of the great cannon, over the heads of the others
  arena: {
    ride: 'bruiser',
    cars: {
      bruiser: [-100, 0, 0, 300, 90],
      skitter: [230, 40, 2.7, 300, 40],
      wasp: [285, -84, 2.6, 300, 60],
    },
    calm: true,
    clear: true,
    blasts: [],
    fires: ['bruiser', 2130, 60],
    at: 0.23,
    camera: { at: [170, 20, 152], away: 380, tilt: 0.03, heading: -0.19, lens: 0.9 },
  },
  // over the moon, and somebody down there who had better look up
  moon: {
    ride: 'bruiser',
    cars: {
      bruiser: [-111, -103, -1.5, 260, 130, 48, 20],
      wasp: [-112, -200, -1.2, 60, 60],
    },
    blasts: [],
    burns: 0.9,
    at: 0.2,
    camera: { at: [-165, -208, 34], away: 90, tilt: 0.02, heading: Math.PI / 2 - 0.488, lens: 0.8 },
  },
  // the wheel at the skittles at the end of the lane, and somebody who is off just in time
  fair: {
    ride: 'bruiser',
    cars: {
      bruiser: [-1478, -78, 3.45, 420, 120, 60, 60],
      wasp: [-1420, -190, 3.6, 430, 40],
    },
    clear: true,
    blasts: [],
    rolls: [-1250, 0, Math.PI, 560, 'skitter'],
    at: 0.3,
    camera: { at: [-1466, -24, 15], away: 440, tilt: 0.04, heading: 0.6, lens: 1 },
  },
  // off with the gold, from under a tower that comes down on the train
  gulch: {
    ride: 'bruiser',
    cars: {
      bruiser: [-570, -590, -1.2, 360, 90],
      wasp: [-500, -370, -1.4, 330, 40],
    },
    blasts: [],
    topples: [-997, -558, 0.13, 'skitter'],
    robs: [1, 2870, 2, 'bruiser'],
    at: 0.5,
    camera: { at: [-640, -606, -8], away: 380, tilt: 0.06, heading: -0.6, lens: 0.86 },
  },
  // out of the ice it comes, right behind whoever has the golden bone
  lake: {
    ride: 'bruiser',
    cars: { bruiser: [-373, -173, 3.36, 430, 70] },
    blasts: [],
    leaps: [-470, -168, 3.3, 'bruiser'],
    at: 0.49,
    camera: { at: [-532, -178, -8], away: 345, tilt: 0.1, heading: -0.66, lens: 0.95 },
  },
  // the end of a cup, as it comes down to whoever has won it: for the card that leads through all
  podium: {
    world: 'solo',
    ride: 'bruiser',
    best: ['bruiser', 'skitter', 'wasp'],
    at: 7.4,
    camera: { at: [719, 355, 57], away: 270, tilt: 0.08, heading: 1, lens: 0.8 },
  },
  link: {
    world: 'arena',
    ride: 'bruiser',
    // one of ours after one of theirs, right before their dome
    cars: {
      bruiser: [1655, 250, 5.69, 430, 110],
      wasp: [1988, 198, 4.34, 160, 60],
    },
    calm: true,
    clear: true,
    planets: [400, 6000],
    blasts: [[0.14, 2000, 215, 8, 21]],
    at: 0.24,
    camera: { at: [1984, 178, 24], away: 340, tilt: 0.05, heading: 1.75, lens: 0.8 },
  },
};

/** Set the stage in the page and draw the one picture. */
function shoot({ scene, size, big, link }) {
  const { game, draw, logo, r } = window.v3;
  let now = 0.05;
  if (scene.clear) {
    const drifts = r.afar.drifts.bind(r.afar);
    r.afar.drifts = (...a) => {
      drifts(...a);
      r.afar.drift[3] = 0;
    };
  }
  if (scene.best) {
    // the same eight as the first time
    game.lineUp(scene.ride, { field: game.race.entries.map((e) => e.make), lasts: 60 });
    game.crowns(scene.best);
    game.podium.camera = () => ({ near: 10, far: 16000, ...scene.camera });
    draw(scene.at);
    return taken();
  }
  draw(now);
  scene.planets?.forEach((n, i) => {
    const p = game.bout.planets[i];
    for (let k = 0; k < n; k++) p.takes(p.x, p.y, p.high, stuff(k), (k * 37) & 255);
    // they take their time to get there
    now = 1.6;
  });
  draw(now);
  game.race.clock = 6;
  if (scene.camera) {
    const { bout } = game;
    game.vehicles.forEach((v, i) => {
      const [x, y, a, speed, n, up = 0, vz = 0] = scene.cars[v.name] ?? [
        2300,
        -900 + i * 80,
        ...[0, 0, 0],
      ];
      const go = { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz };
      const z = game.world.height(x, y) + up;
      Object.assign(v, { x, y, z, a, spin: 0, safe: 0, surge: up ? 1 : 0, ...go });
      for (let k = 0; k < n; k++) v.load.takes(v, stuff(k), (k * 37) & 255, x, y, 20);
      if (scene.calm && v.name !== scene.ride) v.special = null;
    });
    for (const [after, x, y, z, r] of scene.blasts)
      game.blasts.push({ at: game.time + after, x, y, z, r, by: null });
    if (scene.burns) {
      bout.wonder.hit(null, null);
      bout.wonder.t = scene.burns;
    }
    if (scene.fires) {
      const [name, x, y] = scene.fires;
      const { wonder } = bout;
      wonder.rammed(game.vehicles.find((v) => v.name === name));
      const goal = {
        is: 'planet',
        x,
        y,
        p: bout.planets.find((o) => Math.sign(o.x) === Math.sign(x)),
      };
      Object.assign(wonder, { goal, a: Math.atan2(y, x), lean: 0.5, open: 1 });
      wonder.fires();
    }
    if (scene.rolls) {
      const [x, y, a, speed, name] = scene.rolls;
      const by = game.vehicles.find((v) => v.name === name);
      bout.wonder.rammed(by, speed, bout.wonder.s);
      Object.assign(bout.wonder, { x, y, a, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
    }
    if (scene.topples) {
      const [x, y, a, name] = scene.topples;
      const far = (w) => Math.hypot(w.x - x, w.y - y);
      const { s } = bout.wonder.all.reduce((w, o) => (far(o) < far(w) ? o : w));
      Object.assign(s, { blowX: Math.cos(a), blowY: Math.sin(a) });
      bout.wonder.hit(
        game.vehicles.find((v) => v.name === name),
        s,
      );
    }
    if (scene.robs) {
      const [k, s, car, name] = scene.robs;
      const heist = bout.great.second;
      const train = heist.all[k];
      const by = game.vehicles.find((v) => v.name === name);
      heist.starts(train, by);
      train.v = 290;
      train.cars[0].s = s;
      heist.lines(train);
      const c = train.cars[car];
      heist.bursts(train, c, by, c.vx, c.vy);
    }
    if (scene.leaps) {
      const [x, y, a, name] = scene.leaps;
      const { wonder, bone } = bout;
      bone.begins();
      const v = game.vehicles.find((o) => o.name === name);
      bone.takes(v);
      // who has just got it blinks for a while
      v.safe = 0;
      wonder.follows(bone);
      // it has come from there, under the ice
      const [dx, dy] = [Math.cos(a) * 300, Math.sin(a) * 300];
      Object.assign(wonder, { x: x - dx, y: y - dy, z: -84, a, speed: 400 });
      wonder.trail.starts([x - dx, y - dy, -84], a);
      wonder.aims(x, y, 0.5, a, 300, 640, null);
    }
    // everybody keeps straight on
    const on = { want: null, steer: 0, gas: 1 };
    const step = game.step.bind(game);
    game.autopilot = null;
    game.step = () => step(on);
    game.view.camera = () => ({ near: 10, far: 16000, ...scene.camera });
    draw(now + scene.at);
    return taken();
  }
  const { course } = game.world;
  /** So far ahead of the place, and so far to its left. */
  const stand = (ahead, d) => {
    if (!scene.from) return course.stand(scene.s + ahead, d);
    const [x, y, a] = scene.from;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return { x: x + c * ahead - s * d, y: y + s * ahead + c * d, a };
  };
  const put = (v, p, speed = 0) => {
    const z = game.world.height(p.x, p.y);
    const go = { vx: Math.cos(p.a) * speed, vy: Math.sin(p.a) * speed, vz: 0 };
    Object.assign(v, { x: p.x, y: p.y, z, a: p.a, spin: 0, ...go });
  };
  game.vehicles.forEach((v, i) => {
    // cats stay where they are
    if (v.cat) return;
    const [ahead, d, speed] = scene.cars[v.name] ?? [];
    const p = speed ? stand(ahead, d) : course.stand(-300 - i * 90, 0);
    put(v, p, speed);
    const { s } = course.near(p.x, p.y) ?? { s: 0 };
    Object.assign(game.entry(v), { s, run: s });
  });
  if (scene.big) {
    const { big } = game.mission;
    const { ahead, d, fast, up = 0, looks } = scene.big;
    big.comes();
    game.lobs.clear();
    // a train is as long as it is
    let back = 0;
    for (const v of [big.v, ...(big.wagons ?? [])]) {
      if (v.hook) back += v.hook.back + v.hook.front;
      const p = stand(ahead - back, d);
      put(v, { ...p, a: looks ?? p.a }, fast);
      v.z += up;
    }
  }
  for (const [after, ahead, d, z, r] of scene.blasts) {
    const p = stand(ahead, d);
    game.blasts.push({ at: game.time + after, x: p.x, y: p.y, z, r, by: null });
  }
  const { x, y } = stand(0, 0);
  const camera = game.view.camera.bind(game.view);
  const at = [x + scene.eye[0], y + scene.eye[1], 0];
  game.view.camera = (...q) => ({ ...camera(...q), at, away: scene.away });
  game.pointed = 0;
  draw(now + scene.at);
  return taken();

  /** What this block is made of: a bit of everything there is in an arena. */
  function stuff(k) {
    return [1, 3, 7, 9, 88, 90, 92, 40][(k * 7) % 8];
  }
  function taken() {
    const from = window.v3.r.gl.canvas;
    const to = document.createElement('canvas');
    [to.width, to.height] = big ? [from.width, from.height] : [size.width, size.height];
    const c = to.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(from, 0, 0, to.width, to.height);
    if (!link) return to.toDataURL('image/webp', 0.86);
    const name = document.createElement('canvas');
    logo(name, (to.width * 0.5) / Math.min(devicePixelRatio, 3));
    c.drawImage(name, to.width * 0.03, to.width * 0.03);
    return to.toDataURL('image/jpeg', 0.86);
  }
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    const file = await readFile(join(root, path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'text/html' }).end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const all = { ...SCENES, ...ARENAS };
const only = flag('only', Object.keys(ARENAS).join()).split(',');
await Promise.all(
  only.map(async (name) => {
    const scene = all[name];
    const link = name === 'link';
    const size = link ? LINK : SIZE;
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
    page.setDefaultTimeout(180000);
    page.on('pageerror', (e) => console.error(name, String(e)));
    await page.goto(`${base}?still&auto&laps=3&world=${scene.world ?? name}&ride=${scene.ride}`);
    await page.waitForFunction(() => window.v3);
    const url = await page.evaluate(shoot, { scene, size, big, link });
    const out = asked ?? own(link ? 'public' : 'src/ui/shots');
    const file = link ? 'link.jpg' : `${name}.webp`;
    await mkdir(out, { recursive: true });
    await writeFile(join(out, file), Buffer.from(url.split(',')[1], 'base64'));
    console.log(file);
    await page.close();
  }),
);
await browser.close();
server.close();
