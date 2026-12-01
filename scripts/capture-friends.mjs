// Friends and invites by touch on two phones: A shares a code, B adds it, A says yes, B invites A
// to a race and A joins from the notice. Run after `pnpm build`: `node scripts/capture-friends.mjs [out-dir]`.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'captures/friends';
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
const PORT = 8799;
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
const named = async (p, name) => {
  await p.addInitScript((n) => localStorage.setItem('dd-online-name', n), name);
  return p;
};
const W = 771;
const H = 306;
const shot = (p, name) => p.screenshot({ path: `${out}/${name}.png` });
try {
  const a = await named(await phone(W, H), 'REX');
  await a.goto(`${base}?${q}`);
  await a.waitForTimeout(1500);
  await shot(a, '1-home-friends-button');
  await a.click('#toFriends');
  await a.locator('#friendsPanel .myCode b').waitFor();
  await a.waitForTimeout(1500);
  await shot(a, '2-friends-empty');
  const code = (await a.locator('#friendsPanel .myCode b').textContent()).trim();
  console.log(`  REX's code: ${code}`);
  await a.locator('#friendsPanel button', { hasText: /^BACK$/ }).click();
  await a.waitForTimeout(800);

  // B opens REX's friend link: the request is sent at once
  const b = await named(await phone(W, H), 'FIDO');
  await b.goto(`${base}?${q}&friend=${code}`);
  await a.locator('.toast', { hasText: 'wants to be friends' }).waitFor({ timeout: 20000 });
  await a.waitForTimeout(500);
  await shot(a, '3-request-on-home');
  await shot(b, '4-asked');
  await a.locator('.toast button', { hasText: 'YES' }).click();
  await b.locator('.toast', { hasText: 'is your friend now' }).waitFor({ timeout: 10000 });
  await b.locator('.friendList li.on').waitFor({ timeout: 10000 });
  await b.waitForTimeout(400);
  await shot(b, '5-friend-online');

  // B invites REX: a room opens for B and REX hears of it on the home screen
  await b.locator('.friendList button', { hasText: 'INVITE' }).click();
  await a.locator('.toast', { hasText: 'invites you to race' }).waitFor({ timeout: 20000 });
  await b.waitForTimeout(800);
  await shot(b, '6-room-invite-sent');
  await a.waitForTimeout(400);
  await shot(a, '7-invite-on-home');
  await a.locator('.toast button', { hasText: 'JOIN' }).click();
  await b.locator('#onlinePanel .seats li').nth(1).waitFor({ timeout: 20000 });
  await a.waitForTimeout(1500);
  await b.waitForTimeout(500);
  await shot(b, '8-host-friend-joined');
  await shot(a, '9-joined');

  // upright: REX's friends screen with FIDO on it
  await a.setViewportSize({ width: 394, height: 712 });
  await a.locator('#onlinePanel button', { hasText: 'LEAVE ROOM' }).click();
  await a.locator('#onlinePanel button', { hasText: /^BACK$/ }).click();
  await a.waitForTimeout(800);
  await a.click('#toFriends');
  await a.waitForTimeout(1200);
  await shot(a, '10-friends-upright');
  await a.setViewportSize({ width: W, height: H });
  await a.waitForTimeout(800);
  await shot(a, '11-friends-side');
} finally {
  await browser.close();
  server.close();
  process.kill(-signal.pid);
}
if (errors.length) console.log('page errors:', errors);
