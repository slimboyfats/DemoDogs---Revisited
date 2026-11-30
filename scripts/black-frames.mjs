// Black frame probe: a race on a phone-sized screen in headless Chromium with the resolution on
// AUTO, so the quality watch steps the pixels down (and back up) as a slow device's would. After
// every frame the game draws, the probe reads what the game canvas holds, the frame the screen is
// about to show, and counts the frames that are black. A canvas sized after it was drawn is one.
// Run with `pnpm build && node scripts/black-frames.mjs [out-dir] [venue] [--seconds=20]`.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const root = new URL(process.env.DIST ?? '../packages/client/dist/', import.meta.url).pathname;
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
const out = args[0] ?? 'captures/black-frames';
const venue = args[1] ?? 'kennel-loop';
const seconds = Number(flag('seconds', 20));
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// every frame callback the page asks for is followed by a look at the game canvas
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const probe = { on: false, frames: 0, black: [], sizes: [] };
  window.__probe = probe;
  const look = document.createElement('canvas');
  look.width = look.height = 8;
  const lctx = look.getContext('2d', { willReadFrequently: true });
  let size = '';
  window.requestAnimationFrame = (cb) =>
    raf((t) => {
      cb(t);
      if (!probe.on) return;
      const c = document.getElementById('game');
      if (!c) return;
      probe.frames++;
      const now = `${c.width}x${c.height}`;
      // the frame the screen shows as the size changes, kept as a picture
      if (now !== size)
        probe.sizes.push({
          frame: probe.frames,
          size: (size = now),
          shot: probe.frames > 1 ? c.toDataURL('image/jpeg', 0.7) : null,
        });
      lctx.clearRect(0, 0, 8, 8);
      lctx.drawImage(c, 0, 0, 8, 8);
      const px = lctx.getImageData(0, 0, 8, 8).data;
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) lit += px[i] + px[i + 1] + px[i + 2];
      if (lit < 64 * 6) probe.black.push({ frame: probe.frames, size: now });
    });
});
await page.goto(`${base}?start=${venue}&car=mutt&autoplay&seed=7&res=auto&bloom=0`);
await page.waitForFunction(() => window.__dd?.session?.world, null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.evaluate(() => (window.__probe.on = true));
const t0 = Date.now();
let shot = 0;
while (Date.now() - t0 < seconds * 1000) {
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${venue}-${String(shot++).padStart(2, '0')}.png` });
}
const got = await page.evaluate(() => window.__probe);
await browser.close();
server.close();
for (const s of got.sizes) {
  if (!s.shot) continue;
  await writeFile(
    `${out}/${venue}-frame-${s.frame}-${s.size}.jpg`,
    Buffer.from(s.shot.split(',')[1], 'base64'),
  );
  delete s.shot;
}
const report = {
  venue,
  seconds,
  frames: got.frames,
  black: got.black.length,
  sizes: got.sizes,
  blackFrames: got.black,
  errors,
};
await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(
  `${venue}: ${got.frames} frames, ${got.sizes.length - 1} resolution changes, ${got.black.length} black`,
);
for (const s of got.sizes) console.log(`  frame ${s.frame}: ${s.size}`);
for (const b of got.black) console.log(`  BLACK frame ${b.frame} at ${b.size}`);
if (errors.length) console.log(errors.join('\n'));
