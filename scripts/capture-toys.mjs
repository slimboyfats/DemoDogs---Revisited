// Toys captures: the guns that fire by themselves (cannon, muck chucker), the cannon a car is
// shot out of, and the four newest arms, each staged on the test range in headless Chromium
// (844x390, dpr 2): stills, and frames for a video when asked.
// `pnpm toys [out-dir] [--frames] [--only=scene]` (default captures/toys/).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../packages/client/dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(
    /^(\.\.[/\\])+/,
    '',
  );
  try {
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    res
      .writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
      .end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const args = process.argv.slice(2);
const frames = args.includes('--frames');
const only = args.find((a) => a.startsWith('--only='))?.slice(7);
const out = args.find((a) => !a.startsWith('--')) ?? 'captures/toys';
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  // (frames for a video are taken at 1: a frame at 2 costs several seconds in software GL)
  deviceScaleFactor: frames ? 1 : 2,
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

/** Open the test range with time stopped and the panel hidden. */
const range = async (query = '') => {
  await page.goto(`${base}?dev&car=mutt${query}`);
  await page.waitForFunction(() => window.__dd?.session?.world, null, { timeout: 180000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    const dd = window.__dd;
    dd.dev.setRate(3);
    // (a slow headless frame must not thin the effects: this is the look at full quality)
    Object.defineProperty(dd.session.fx, 'quality', { get: () => 1, set() {} });
    document.getElementById('devPanel').style.visibility = 'hidden';
    const w = dd.session.world;
    for (const c of w.cars) c.ai = null;
    for (const p of w.props) p.alive = false;
    w.pickups.length = 0;
    dd.home = { x: w.player.x, y: w.player.y };
    // helpers for the scenes below: places are measured from where the player started
    dd.put = (i, dx, dy, h = 0, v = 0) => {
      const c = w.cars[i];
      Object.assign(c, { x: dd.home.x + dx, y: dd.home.y + dy, h, z: 0, vz: 0, spin: 0 });
      c.vx = Math.cos(h) * v;
      c.vy = Math.sin(h) * v;
      c.vf = v;
    };
    /** Everybody whole, bare of tricks and parked far off; the player back at home. */
    dd.clear = () => {
      w.cars.forEach((c, i) => {
        c.hp = 100;
        c.wrecked = false;
        c.has = { front: true, rear: true, top: true };
        c.tricks = {};
        c.weapon = null;
        c.ammo = 0;
        c.rounds = 0;
        c.invuln = 0;
        c.shield = 0;
        c.blind = 0;
        dd.put(i, i ? 700 + i * 40 : 0, i ? 500 : 0);
      });
      w.craters.length = 0;
      dd.strike?.();
    };
    /** Hand car i a weapon, loaded. */
    dd.arm = (i, id) => {
      const def = dd.session.o.content.weapon.get(`weapon.${id}`);
      w.cars[i].weapon = def;
      w.cars[i].ammo = def.ammo;
      w.cars[i].fireCd = 0;
    };
    /** Stand a prop at a place measured from home (it faces along +x, a tile the way `h` says). */
    dd.stand = (id, dx, dy, h = 0) => {
      const P = w.player;
      const was = P.h;
      P.h = h;
      dd.dev.propSel.value = `prop.${id}`;
      dd.dev.use(dd.home.x + dx, dd.home.y + dy, 'prop');
      P.h = was;
    };
    /** Take down everything that was stood for the last scene. */
    dd.strike = () => {
      for (const s of w.statics) if (s.index >= dd.first) s.down = true;
      w.shots.length = 0;
      w.gags.saws.length = w.gags.traps.length = w.gags.gloves.length = 0;
      w.gags.bubbles.length = w.gags.hammers.length = 0;
      for (let i = w.spills.length - 1; i >= 0; i--) if (!w.spills[i].fixed) w.spills.splice(i, 1);
    };
    dd.first = w.statics.length;
    dd.give = (i, id) => {
      dd.dev.pickupSel.value = `pickup.${id}`;
      dd.dev.use(w.cars[i].x, w.cars[i].y, 'give');
    };
    // a caption along the bottom of the picture: which trick this is, and what it does
    const cap = document.createElement('div');
    cap.style.cssText =
      'position:fixed;left:0;right:0;bottom:10px;text-align:center;font:900 17px system-ui,sans-serif;' +
      'color:#fff;text-shadow:0 2px 0 #000,0 0 6px #000;z-index:99;pointer-events:none;letter-spacing:.5px';
    document.body.append(cap);
    dd.caption = (t) => (cap.textContent = t);
  });
};
const step = (n, ctl) =>
  page.evaluate(
    ([n, ctl]) => {
      const dd = window.__dd;
      const s = dd.session;
      if (ctl) s.o.input.read = () => ctl;
      for (let i = 0; i < n; i++) {
        dd.each?.();
        s.step();
      }
    },
    [n, ctl],
  );
const shot = async (name) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png` });
};
let reel = 0;
/** Run n ticks; with --frames, save a frame every third tick for the video (20 a second). */
const roll = async (n, ctl) => {
  if (!frames) return step(n, ctl);
  for (let i = 0; i < n; i += 3) {
    await step(3, ctl);
    await page.waitForTimeout(40);
    await page.screenshot({ path: `${out}/f${String(reel++).padStart(4, '0')}.jpg`, quality: 92 });
  }
};
const GO = { steer: 0, throttle: 1, brake: false, boost: false, fire: false };
const IDLE = { steer: 0, throttle: 0, brake: false, boost: false, fire: false };

/** Step until `test` (run in the page) says so, at most `max` ticks. */
const until = async (test, max = 600, ctl = IDLE) => {
  for (let i = 0; i < max; i += 2) {
    if (await page.evaluate(test)) return;
    await roll(2, ctl);
  }
};
const FIRE = { ...IDLE, fire: true };

/** Each scene: its caption, how it is staged (in the page), and how it is played out. */
const scenes = {
  cannon: {
    caption: 'CANNON: lobs a ball over the road every few seconds. The ring shows where',
    stage: () => {
      const dd = window.__dd;
      dd.stand('cannon', -95, -10);
      dd.put(0, -30, 46, -0.5);
      dd.put(1, 0, -10, 0.4);
    },
    play: async () => {
      await until(() => window.__dd.session.world.shots.length > 0);
      // (the rival is stood where the ball will come down)
      await page.evaluate(() => {
        const dd = window.__dd;
        const k = dd.session.world.shots[0];
        dd.put(1, k.x - dd.home.x + 3, k.y - dd.home.y, 0.4);
      });
      await roll(6, IDLE);
      await shot('cannon-fires');
      await roll(42, IDLE);
      await shot('cannon-ball-in-the-air');
      await until(() => window.__dd.session.world.shots.length === 0);
      await roll(8, IDLE);
      await shot('cannon-lands');
      await roll(70, IDLE);
    },
  },
  'muck-chucker': {
    caption: 'MUCK CHUCKER: flings a ball of muck that bursts into a mud puddle',
    stage: () => {
      const dd = window.__dd;
      dd.stand('muck-chucker', -95, -10);
      dd.put(0, -30, 46, -0.5);
    },
    play: async () => {
      await until(() => window.__dd.session.world.shots.length > 0);
      await roll(50, IDLE);
      await shot('muck-in-the-air');
      await until(() => window.__dd.session.world.shots.length === 0);
      await roll(10, IDLE);
      await shot('muck-lands');
      await roll(60, IDLE);
    },
  },
  'big-shot': {
    caption: 'BIG SHOT: drive in at the back and it fires you down the road',
    stage: () => {
      const dd = window.__dd;
      dd.stand('big-shot', -60, 0);
      dd.put(0, -160, 0, 0, 90);
      dd.put(1, 40, 0, 0);
      dd.put(2, 90, 6, 0.2);
    },
    play: async () => {
      await shot('big-shot-waiting');
      await until(() => window.__dd.session.world.player.z > 2, 200, GO);
      await roll(4, GO);
      await shot('big-shot-fires');
      await roll(18, GO);
      await shot('big-shot-flying');
      await roll(90, GO);
    },
  },
  'scatter-bark': {
    caption: 'SCATTER BARK: a fan of shot. Up close it throws a car aside',
    stage: () => {
      const dd = window.__dd;
      dd.put(0, -60, 0, 0);
      dd.put(1, -18, 4, 0.5);
      dd.put(2, 30, -24, -0.6);
      dd.put(3, 20, 34, 1.2);
      dd.arm(0, 'scatter-bark');
    },
    play: async () => {
      await roll(14, IDLE);
      await roll(3, FIRE);
      await shot('scatter-bark');
      await roll(70, IDLE);
    },
  },
  'buzz-cut': {
    caption: 'BUZZ CUT: a saw blade that bounces off walls and cuts what it crosses',
    stage: () => {
      const dd = window.__dd;
      for (let k = -2; k <= 2; k++) dd.stand('concrete-wall', 110, k * 14 - 20);
      for (let k = -2; k <= 2; k++) dd.stand('concrete-wall', -20 + k * 14, -75);
      dd.put(0, -80, 30, -0.5);
      dd.put(1, 20, -30, 1.2);
      dd.arm(0, 'buzz-cut');
    },
    play: async () => {
      await roll(14, IDLE);
      await roll(2, FIRE);
      await roll(14, IDLE);
      await shot('buzz-cut');
      await roll(16, IDLE);
      await shot('buzz-cut-cuts');
      await roll(150, IDLE);
    },
  },
  'big-paw': {
    caption: 'BIG PAW: a boxing glove on a spring. POW',
    stage: () => {
      const dd = window.__dd;
      dd.put(0, -60, 0, 0);
      dd.put(1, -14, 2, 0);
      dd.arm(0, 'big-paw');
    },
    play: async () => {
      await roll(14, IDLE);
      await roll(7, FIRE);
      await shot('big-paw');
      await roll(8, IDLE);
      await shot('big-paw-lands');
      await roll(80, IDLE);
    },
  },
  'pounce-pad': {
    caption: 'POUNCE PAD: a sprung trap. The next car over it goes sky high',
    stage: () => {
      const dd = window.__dd;
      dd.put(0, 10, 0, 0, 90);
      dd.arm(0, 'pounce-pad');
    },
    play: async () => {
      await roll(2, { ...GO, fire: true });
      await roll(26, GO);
      await page.evaluate(() => {
        const dd = window.__dd;
        dd.put(1, -110, 0, 0, 120);
        const c = dd.session.world.cars[1];
        let n = 0;
        dd.each = () => {
          if (n++ > 34 || c.z > 1) return (dd.each = null);
          c.vx = 120;
          c.vy = 0;
          c.h = 0;
        };
      });
      await roll(20, IDLE);
      await shot('pounce-pad-set');
      await until(() => window.__dd.session.world.cars[1].z > 4, 120);
      await roll(14, IDLE);
      await shot('pounce-pad-sprung');
      await roll(90, IDLE);
    },
  },
  'snow-mortar': {
    caption: 'SNOW MORTAR (cold tracks): lobs a snowball that leaves a sheet of ice',
    stage: () => {
      const dd = window.__dd;
      dd.stand('snow-mortar', -95, -10);
      dd.put(0, -30, 46, -0.5);
    },
    play: async () => {
      await until(() => window.__dd.session.world.shots.length > 0);
      await roll(50, IDLE);
      await shot('snow-in-the-air');
      await until(() => window.__dd.session.world.shots.length === 0);
      await roll(10, IDLE);
      await shot('snow-lands');
      await roll(50, IDLE);
    },
  },
  'lava-lobber': {
    caption: 'LAVA LOBBER (hot tracks): lobs lava. The pool burns whoever drives in',
    stage: () => {
      const dd = window.__dd;
      dd.stand('lava-lobber', -95, -10);
      dd.put(0, -30, 46, -0.5);
    },
    play: async () => {
      await until(() => window.__dd.session.world.shots.length > 0);
      await roll(50, IDLE);
      await shot('lava-in-the-air');
      await until(() => window.__dd.session.world.shots.length === 0);
      await roll(10, IDLE);
      await shot('lava-lands');
      // a rival drives through it
      await page.evaluate(() => {
        const dd = window.__dd;
        const p = dd.session.world.spills.at(-1);
        dd.put(1, p.x - dd.home.x - 60, p.y - dd.home.y, 0, 70);
      });
      await roll(40, IDLE);
      await shot('lava-burns');
      await roll(40, IDLE);
    },
  },
  'wrecking-ball': {
    caption: 'WRECKING BALL: swings across the road on a beat. Time your run under it',
    stage: () => {
      const dd = window.__dd;
      dd.stand('swing-gantry', 0, 0, Math.PI / 2);
      dd.stand('gantry-leg', 0, -67);
      dd.stand('gantry-leg', 0, 67);
      dd.put(0, -40, 40, 0);
    },
    play: async () => {
      await roll(240, IDLE);
      await shot('wrecking-ball-swings');
      // a rival waits under it, in its way
      await page.evaluate(() => window.__dd.put(1, 2, 0, 0));
      await until(() => Math.abs(window.__dd.session.world.cars[1].vy) > 60, 240);
      await roll(3, IDLE);
      await shot('wrecking-ball-hits');
      await roll(60, IDLE);
    },
  },
  'bubble-wand': {
    caption: 'BUBBLE WAND: the car it catches floats off the road until it pops',
    stage: () => {
      const dd = window.__dd;
      dd.put(0, -60, 0, 0);
      dd.put(1, 0, 2, 0, 50);
      dd.arm(0, 'bubble-wand');
    },
    play: async () => {
      await roll(4, IDLE);
      await roll(2, FIRE);
      await roll(14, IDLE);
      await shot('bubble-wand');
      await until(() => window.__dd.session.world.gags.bubbles.some((b) => b.car >= 0), 120);
      await roll(36, IDLE);
      await shot('bubble-wand-caught');
      await roll(80, IDLE);
    },
  },
  squeaker: {
    caption: 'SQUEAKER: a giant squeaky hammer comes down on the car ahead. BONK',
    stage: () => {
      const dd = window.__dd;
      dd.put(0, -60, 0, 0);
      dd.put(1, 0, 2, 0, 60);
      dd.arm(0, 'squeaker');
    },
    play: async () => {
      await roll(4, IDLE);
      await roll(2, FIRE);
      await roll(16, IDLE);
      await shot('squeaker-up');
      await until(() => window.__dd.session.world.gags.hammers.length === 0, 120);
      await roll(2, IDLE);
      await shot('squeaker-bonk');
      await roll(60, IDLE);
    },
  },
};

await range();
await step(60, IDLE);
for (const [name, scene] of Object.entries(scenes)) {
  if (only && only !== name) continue;
  await page.evaluate(
    ([caption]) => {
      const dd = window.__dd;
      dd.each = null;
      dd.clear();
      dd.caption(caption);
    },
    [scene.caption],
  );
  await page.evaluate(scene.stage);
  await step(30, IDLE);
  await scene.play();
  console.log(`${name}: done`);
}

if (errors.length) console.log(`page errors:\n  ${errors.join('\n  ')}`);
await browser.close();
server.close();
if (frames)
  console.log(
    `frames in ${out}: ffmpeg -framerate 20 -i ${out}/f%04d.jpg -pix_fmt yuv420p ${out}/toys.mp4`,
  );
