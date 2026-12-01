// The menus' moves (ui/transitions.ts): home → RACE → back, CAREER and its tabs → back, ONLINE → back,
// filmed at Joel's phone size on its side, at full speed and slowed down, plus a check that each change
// really went through a view transition. Run after `pnpm build`:
// `node scripts/capture-moves.mjs [out-dir] [--slow=0.35] [--portrait]`
import { createServer } from 'node:http';
import { readFile, mkdir, rename, readdir, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith('--')) ?? 'captures/moves';
const slow = Number(args.find((a) => a.startsWith('--slow='))?.slice(7) ?? 0.35);
const upright = args.includes('--portrait');
const [W, H] = upright ? [394, 712] : [771, 306];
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
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];

async function film(rate, name) {
  const dir = join(out, `.video-${name}`);
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir, size: { width: W * 2, height: H * 2 } },
    deviceScaleFactor: 2,
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  // count the moves the page makes, to prove the changes were view transitions
  await p.addInitScript(() => {
    const start = Document.prototype.startViewTransition;
    window.__moves = 0;
    if (start)
      Document.prototype.startViewTransition = function (...a) {
        window.__moves++;
        return start.apply(this, a);
      };
  });
  await p.goto(base);
  await p.waitForTimeout(2500);
  // the slow film: every timing of a move stretched (the band's clock in ui/transitions.ts too)
  await p.evaluate(
    (r) => document.documentElement.style.setProperty('--vt-pace', String(1 / r)),
    rate,
  );
  const pause = (ms) => p.waitForTimeout(ms / rate);
  const tap = async (sel) => {
    await p.locator(sel).first().click();
    await pause(900);
  };
  await pause(500);
  await tap('#toQuick');
  await tap('#quickBack');
  await tap('#toCareer');
  await tap('#career .tabs button:nth-child(2)');
  await tap('#career .tabs button:nth-child(3)');
  await tap('#career .tabs button:nth-child(1)');
  await tap('#career .careerHead button');
  await tap('#toOnline');
  await tap('#online button:text-is("BACK")');
  await tap('#toHelp');
  await tap('#helpBack');
  const moves = await p.evaluate(() => window.__moves);
  await ctx.close();
  const [webm] = (await readdir(dir)).filter((f) => f.endsWith('.webm'));
  await rename(join(dir, webm), join(out, `${name}.webm`));
  await rm(dir, { recursive: true, force: true });
  console.log(`  ${name}: ${moves} view transitions`);
}

try {
  const tag = upright ? 'upright' : 'side';
  await film(1, `moves-${tag}`);
  await film(slow, `moves-${tag}-slow`);
} finally {
  await browser.close();
  server.close();
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
