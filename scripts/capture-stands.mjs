// The menu screens that show the car on its stand, at Joel's phone sizes (771×306 on its side, 394×712
// upright): home, the tracks, a random track's code, a tournament's setup and its pit, and the career's
// three tabs. Run after `pnpm build`: `node scripts/capture-stands.mjs [out-dir]` (`pnpm stands`).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'captures/stands';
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
const base = `http://localhost:${server.address().port}/?renderer=canvas`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const sizes = [
  [771, 306, 'side'],
  [394, 712, 'upright'],
];
const settle = (p) => p.waitForTimeout(1400);
try {
  for (const [width, height, tag] of sizes) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
    const shot = async (name) => {
      await settle(p);
      await p.screenshot({ path: `${out}/${tag}-${name}.png` });
      console.log(`  ${tag}-${name}`);
    };
    await p.goto(base);
    await shot('1-home');
    await p.locator('#toQuick').tap();
    await shot('2-tracks');
    await p.locator('[data-venue="tour"]').tap();
    await shot('3-tournament');
    // the first race of the tournament, run to its flag at once, and into the pit
    await p.locator('#tourGo').tap();
    await p.waitForFunction(() => window.__dd.screen === 'game', null, { timeout: 120000 });
    await p.evaluate(() => {
      const dd = window.__dd;
      const s = dd.session;
      for (let i = 0; i < 60 * 600 && s.world.phase !== 'over'; i++) s.step();
      dd.finish();
    });
    await p.locator('#again').tap();
    await p.waitForFunction(() => window.__dd.screen === 'pit');
    await p.locator('#pitPanel .list button.item', { hasText: 'ENGINE' }).first().tap();
    await shot('4-pit');
    await p.goto(`${base}&career`);
    await shot('5-career');
    await p.locator('#careerPanel .tabs button', { hasText: 'GARAGE' }).tap();
    await shot('6-career-garage');
    await p.locator('#careerPanel .tabs button', { hasText: 'CARS' }).tap();
    await shot('7-career-cars');
    // the stand's arrows in the career put the dealer's next car on it, ready to buy
    await p.locator('#careerPanel .tabs button', { hasText: 'EVENTS' }).tap();
    await p.locator('#nextCar').tap();
    await shot('8-career-next-car');
    await p.goto(base);
    await p.locator('#toQuick').tap();
    const code = p.locator('[data-venue="code"]');
    if (await code.count()) {
      await code.first().tap();
      await shot('9-track-code');
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (errors.length) console.log('page errors:', errors);
