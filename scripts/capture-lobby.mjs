// The online lobby at Joel's phone sizes: before a room, as host with a guest in, and as the guest.
// Run after `pnpm build`: `node scripts/capture-lobby.mjs [out-dir]` (a local lobby server is started).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'captures/lobby';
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
const PORT = 8798;
const signal = spawn('pnpm', ['--filter', '@demodogs/signal', 'start'], {
  env: { ...process.env, PORT: String(PORT) },
  detached: true,
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((r) =>
  signal.stdout.on('data', (d) => String(d).includes('lobby server') && r()),
);
await mkdir(out, { recursive: true });
const q = `signal=http://127.0.0.1:${PORT}&ice=none&renderer=canvas&relay=1`;
const browser = await chromium.launch();
const errors = [];
const phone = async (width, height) => {
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  return p;
};
const sizes = [
  [771, 306, 'side'],
  [394, 712, 'upright'],
];
try {
  for (const [w, h, tag] of sizes) {
    const host = await phone(w, h);
    await host.goto(`${base}?${q}`);
    await host.waitForTimeout(1500);
    await host.click('#toOnline');
    await host.waitForTimeout(1200);
    await host.screenshot({ path: `${out}/${tag}-1-online.png` });
    await host.getByText('HOST A RACE').click();
    const code = (await host.locator('.roomCode b').textContent({ timeout: 15000 })).trim();
    const guest = await phone(w, h);
    await guest.goto(`${base}?${q}&room=${code}`);
    await host.locator('.seats li').nth(1).waitFor({ timeout: 20000 });
    await guest.waitForTimeout(1500);
    // the guest picks another car on the stand: the host sees it on the seat
    const next = guest.locator('#nextCar');
    if (await next.isVisible()) {
      await next.click();
      await next.click();
    }
    await host.waitForTimeout(1500);
    await host.screenshot({ path: `${out}/${tag}-2-host.png` });
    await guest.screenshot({ path: `${out}/${tag}-3-guest.png` });
    console.log(`  ${tag}: room ${code}`);
    // and home again: the stand goes back where it came from, with the car picked online
    await host.getByText('LEAVE ROOM').click();
    await host.locator('#onlinePanel button', { hasText: /^BACK$/ }).click();
    await host.waitForTimeout(1200);
    await host.screenshot({ path: `${out}/${tag}-4-home.png` });
    await host.context().close();
    await guest.context().close();
  }
} finally {
  await browser.close();
  server.close();
  process.kill(-signal.pid);
}
if (errors.length) console.log('page errors:', errors);
