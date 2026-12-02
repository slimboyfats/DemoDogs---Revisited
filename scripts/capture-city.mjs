// A drive down a city street, to see the buildings' windows: the player is set down `--at` of
// the way round, hugging the kerb on one side, with a few rivals beside it, and filmed as it goes,
// so the sky, the clouds and the glare slide across the glass and the cars show in the shop
// windows as they pass. Stills by day, at dusk and at night.
// `pnpm city [out-dir] [venue] [--at=0.3] [--side=-1] [--seconds=6] [--skies=day,dusk,night]
// [--dpr=2] [--still]` (default captures/city/, mirror-mile): frames <sky>/f0000.png ... for ffmpeg, and
// a still for each sky.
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
const flag = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const plain = args.filter((a) => !a.startsWith('--'));
const out = plain[0] ?? 'captures/city';
const venue = plain[1] ?? 'mirror-mile';
const at = Number(flag('at', '0.3'));
const side = Number(flag('side', '-1'));
const seconds = Number(flag('seconds', '6'));
const skies = flag('skies', 'day,dusk,night').split(',');
const dpr = Number(flag('dpr', '2'));
// (--still: no frames, only the still of each sky)
const still = args.includes('--still');

const browser = await chromium.launch();
const errors = [];
for (const sky of skies) {
  const dir = `${out}/${sky}`;
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: dpr,
  });
  page.on('pageerror', (e) => errors.push(`${sky}: ${e}`));
  await page.goto(`${base}?start=${venue}&car=mutt&seed=7`);
  const t0 = Date.now();
  await page.waitForFunction(() => window.__dd?.session?.world.phase === 'race', null, {
    timeout: 900000,
  });
  console.log(`${sky}: race up in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await page.evaluate(
    ({ sky, at, side }) => {
      const dd = window.__dd;
      const s = dd.session;
      const w = s.world;
      const T = w.track;
      s.rate = 0;
      Object.defineProperty(s.fx, 'quality', { get: () => 1, set() {} });
      for (const e of document.querySelectorAll('#overlay, #controls, #pauseBtn, #pauseKey'))
        e.style.visibility = 'hidden';
      if (sky !== 'day') {
        dd.sky.set(sky, true);
        dd.sky.state.snap();
      }
      // set the player and three rivals down on the street, rolling
      const k0 = Math.floor(at * T.n);
      const put = (c, k, lane, v) => {
        const a = T.a[k];
        const off = lane * w.road * 0.5;
        c.x = T.x[k] - Math.sin(a) * off;
        c.y = T.y[k] + Math.cos(a) * off;
        c.h = a;
        c.vx = Math.cos(a) * v;
        c.vy = Math.sin(a) * v;
      };
      const rivals = w.cars.filter((c) => c !== w.player);
      put(w.player, k0, side * 0.62, 90);
      rivals.slice(0, 3).forEach((c, i) => put(c, k0 + 6 + i * 5, side * (0.15 - i * 0.3), 110));
      // the player keeps to its lane, flat out
      s.o.input.read = () => {
        const c = w.player;
        const k = (c.idx + 8) % T.n;
        const a = T.a[k];
        const off = side * 0.62 * w.road * 0.5;
        const want =
          Math.atan2(T.y[k] + Math.cos(a) * off - c.y, T.x[k] - Math.sin(a) * off - c.x) - c.h;
        return {
          steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(want), Math.cos(want)) * 2.5)),
          throttle: 1,
          brake: false,
          boost: false,
          fire: false,
        };
      };
    },
    { sky, at, side },
  );
  let n = 0;
  const ticks = Math.round(seconds * 60);
  for (let i = 0; i < ticks; i += 2) {
    await page.evaluate(() => {
      const s = window.__dd.session;
      s.step();
      s.step();
    });
    if (still ? i + 2 >= ticks : i === Math.round(ticks / 2 / 2) * 2) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/${venue}-${sky}.png`, timeout: 300000 });
    }
    if (still) continue;
    await page.waitForTimeout(40);
    await page.screenshot({
      path: `${dir}/f${String(n++).padStart(4, '0')}.png`,
      scale: 'css',
      timeout: 300000,
    });
  }
  await page.close();
  console.log(`${dir}: ${n} frames`);
}
await browser.close();
server.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
