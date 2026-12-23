// The pictures on V3's track and mission cards, taken by the game itself in the middle of a fight:
// the vehicles are set down at a place of each, driven and blown up for a moment, and shot from
// nearer than one races. A mission's picture is of the big one it ends with. A new track or mission
// needs a scene here. `link` is the picture that comes with a link to the game (public/link.jpg).
// `pnpm v3:shots [out-dir] [--only=town,canyon] [--big]` (default packages/v3/src/ui/shots/):
// <track>.webp, 560x400; `--big` leaves them as large as they were drawn.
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
  link: {
    world: 'forest',
    s: 1090,
    away: 480,
    eye: [50, 0],
    ride: 'bruiser',
    cars: {
      bruiser: [0, 6, 250],
      wasp: [70, -26, 236],
      bigpaw: [-100, 24, 262],
      tank: [-200, -8, 230],
    },
    blasts: [[0.44, 60, 60, 4, 18]],
    at: 0.54,
  },
};

/** Set the stage in the page and draw the one picture. */
function shoot({ scene, size, big, link }) {
  const { game, draw, logo } = window.v3;
  draw(0.05);
  game.race.clock = 6;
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
  draw(0.05 + scene.at);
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
const only = flag('only', Object.keys(SCENES).join()).split(',');
await Promise.all(
  only.map(async (name) => {
    const scene = SCENES[name];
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
