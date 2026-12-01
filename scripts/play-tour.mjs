// Tournaments with upgrades between races, by touch, in headless Chromium at 844×390:
// offline from RACE → TOURNAMENT (buy in the pit, race, results, back to the pit, to the end),
// then online (`net`): a local lobby server and two phones, the host turns TOURNAMENT on, both
// buy upgrades, race, go to the pit with their winnings, and race again; the guest's world must
// stay in step with the host's with every car upgraded. Run after `pnpm build`:
// `node scripts/play-tour.mjs [out-dir] [net]`. Pictures go to captures/tour/.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const net = args.includes('net');
const out = args.find((a) => a !== 'net') ?? 'captures/tour';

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

const fail = (msg) => {
  console.error(`play-tour: ${msg}`);
  process.exitCode = 1;
};
const browser = await chromium.launch();
const phone = async (name) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  page.on('pageerror', (e) => !/width or height of 0/.test(String(e)) && fail(`${name}: ${e}`));
  page.on('console', (m) => {
    // (the turntable's canvas is drawn before it has a size in a headless page)
    if (m.type() === 'error' && !/width or height of 0/.test(m.text()))
      fail(`${name}: ${m.text()}`);
  });
  return page;
};
let n = net ? 20 : 0;
const shot = async (page, name) => {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` });
};
const tour = (page) =>
  page.evaluate(() => {
    const t = window.__dd.tour;
    return t && JSON.parse(JSON.stringify(t));
  });
const buy = (page, name) =>
  page.locator('#pitPanel .list button.item', { hasText: name }).first().tap();

/** Run the race on screen to its flag at full speed, and show the results. */
async function runOut(page, cap = 60 * 600) {
  await page.waitForFunction(() => window.__dd.screen === 'game', null, { timeout: 120000 });
  return page.evaluate((cap) => {
    const dd = window.__dd;
    const s = dd.session;
    for (let i = 0; i < cap && s.world.phase !== 'over'; i++) s.step();
    dd.finish();
    return { phase: s.world.phase, screen: dd.screen };
  }, cap);
}

try {
  if (!net) {
    const page = await phone('solo');
    await page.goto(`${base}?autoplay`);
    await page.locator('#toQuick').tap();
    await shot(page, 'race-tracks');
    await page.locator('[data-venue="tour"]').tap();
    await page.locator('#tourRaces button', { hasText: '3 RACES' }).tap();
    await shot(page, 'tour-setup');
    // a tournament starts at nothing: stock cars, no cash, straight into the first race
    await page.locator('#tourGo').tap();
    let t = await tour(page);
    const me0 = t.drivers.find((d) => d.seat === 0);
    if (t.drivers.some((d) => d.earned !== 0 || d.kit.engine || d.kit.addons.length))
      fail(`a tournament did not start at nothing: ${JSON.stringify(t.drivers)}`);
    for (let race = 1; race <= 3; race++) {
      if (race > 1) await page.locator('#pitPanel button.item.go').tap();
      if (race === 2) {
        await page.waitForFunction(() => window.__dd.screen === 'game', null, { timeout: 120000 });
        const tuned = await page.evaluate(() => {
          const P = window.__dd.session.world.player;
          return JSON.stringify(P.stats) !== JSON.stringify(P.def.stats);
        });
        if (!tuned) fail('the car raced without its upgrades');
      }
      if (race === 1) {
        await page.waitForFunction(() => window.__dd.screen === 'game', null, { timeout: 120000 });
        await page.evaluate(() => {
          const s = window.__dd.session;
          for (let i = 0; i < 60 * 12; i++) s.step();
        });
        await page.waitForTimeout(1200);
        await shot(page, 'race-1');
      }
      const end = await runOut(page);
      if (end.screen !== 'results') fail(`race ${race}: ${JSON.stringify(end)}`);
      await shot(page, `results-${race}`);
      t = await tour(page);
      if (t.round !== race) fail(`after race ${race} the tournament is at ${t.round}`);
      if (race < 3) {
        await page.locator('#again').tap();
        await page.waitForFunction(() => window.__dd.screen === 'pit');
        const me = t.drivers.find((d) => d.seat === 0);
        if (me.earned <= me0.earned) fail(`race ${race} paid nothing`);
        // spend what was won
        if (race === 1) await buy(page, 'ENGINE');
        await buy(page, 'TYRES');
        await buy(page, 'ARMOUR');
        await page.locator('#pitPanel .tabs button', { hasText: 'STANDINGS' }).tap();
        await shot(page, `pit-standings-${race}`);
        await page.locator('#pitPanel .tabs button', { hasText: 'UPGRADES' }).tap();
        await shot(page, `pit-after-race-${race}`);
      }
    }
    const left = await page.evaluate(() => localStorage.getItem('dd-tour-v1'));
    if (left) fail('a finished tournament is still saved');
    await page.locator('#again').tap();
    await page.waitForFunction(() => window.__dd.screen === 'tourSetup');
    console.log('play-tour: offline ok');
  } else {
    const PORT = 8798;
    const signal = spawn('pnpm', ['--filter', '@demodogs/signal', 'start'], {
      env: { ...process.env, PORT: String(PORT) },
      detached: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    try {
      await new Promise((r) =>
        signal.stdout.on('data', (d) => String(d).includes('lobby server') && r()),
      );
      const q = `signal=http://127.0.0.1:${PORT}&ice=none&renderer=canvas&relay=1`;
      const host = await phone('host');
      await host.goto(`${base}?${q}`);
      await host.click('#toOnline');
      await host.getByText('HOST A RACE').click();
      const code = (await host.locator('.roomCode b').textContent({ timeout: 15000 })).trim();
      const guest = await phone('guest');
      await guest.goto(`${base}?${q}&room=${code}`);
      await host.locator('.seats li').nth(1).waitFor({ timeout: 20000 });
      await host.locator('.tourPick button', { hasText: '3 RACES' }).click();
      await guest
        .locator('#onlinePanel')
        .getByText('EVERYONE STARTS STOCK WITH NO CASH')
        .waitFor({ timeout: 10000 });
      await shot(host, 'net-lobby-host');
      await shot(guest, 'net-lobby-guest');
      if (await guest.locator('#onlinePanel button.pitBtn').count())
        fail('a pit is offered before the first race, with nothing to spend');
      const okBtn = (p) => p.locator('#pitPanel button.item.go');
      const race = async (label, how, last = false) => {
        const first = how === 'first';
        if (first) await host.getByText('START RACE 1 OF 3').click();
        else if (how === 'ready') {
          // the race waits for every driver's OK
          await okBtn(guest).click();
          await host.waitForFunction(() => window.__dd.online.room.ready.has(1), null, {
            timeout: 10000,
          });
          await shot(guest, `net-${label}-guest-ready`);
          if ((await host.evaluate(() => window.__dd.screen)) !== 'pit')
            fail(`${label}: the race started before the host said OK`);
          await okBtn(host).click();
        } else {
          // only the host says OK: the pit's clock readies the guest when it runs out
          await okBtn(host).click();
          await host.waitForTimeout(3000);
          if ((await guest.evaluate(() => window.__dd.screen)) !== 'pit')
            fail(`${label}: the race started without the guest's OK`);
          await shot(guest, `net-${label}-guest-clock`);
        }
        for (const p of [host, guest])
          await p.waitForFunction(() => window.__dd.screen === 'game', null, { timeout: 90000 });
        await host.keyboard.down('ArrowUp');
        await guest.keyboard.down('ArrowUp');
        await host.waitForTimeout(12000);
        const read = (p) =>
          p.evaluate(() => {
            const w = window.__dd.session.world;
            const r = window.__dd.online.room.race;
            return {
              t: r.t,
              desyncs: r.desyncs ?? 0,
              cars: w.cars.length,
              tunes: w.cars.map((c) => c.stats),
              fuel: w.humans.map((c) => c.fuel),
            };
          });
        const [h, g] = [await read(host), await read(guest)];
        console.log(`play-tour: ${label} host`, JSON.stringify(h));
        console.log(`play-tour: ${label} guest`, JSON.stringify(g));
        if (h.cars !== 8 || g.cars !== 8)
          fail(`${label}: ${h.cars} and ${g.cars} cars on the grid`);
        if (h.desyncs > 0) fail(`${label}: ${h.desyncs} resyncs, the worlds drifted apart`);
        if (JSON.stringify(h.tunes) !== JSON.stringify(g.tunes))
          fail(`${label}: the cars were built differently`);
        if (!first && !(h.fuel[1] > 1)) fail(`${label}: the guest's nitro is not on its car`);
        await shot(guest, `net-${label}-guest`);
        // the host calls the race where it stands; everyone goes to the pit with their money
        await host.evaluate(() => window.__dd.finish());
        await shot(host, `net-${label}-results`);
        await host.locator('#again').click();
        if (last) return;
        for (const p of [host, guest])
          await p.waitForFunction(() => window.__dd.screen === 'pit', null, { timeout: 20000 });
      };
      await race('race-1', 'first');
      const t = await tour(guest);
      if (t.round !== 1) fail(`the guest's tournament is at round ${t.round}`);
      if (t.drivers.find((d) => d.seat === 1).earned <= 0) fail('the guest was paid nothing');
      // each spends their own winnings in the pit
      await buy(guest, 'NITRO');
      // another driver buying draws nothing on this screen
      await guest.evaluate(() => (document.querySelector('#pitPanel .list').dataset.kept = '1'));
      await buy(host, 'ENGINE');
      await host.waitForFunction(
        () => window.__dd.online.room.tour.drivers.find((d) => d.seat === 0).kit.engine === 1,
      );
      await guest.waitForFunction(
        () => window.__dd.online.room.tour.drivers.find((d) => d.seat === 0).kit.engine === 1,
        null,
        { timeout: 10000 },
      );
      if (!(await guest.locator('#pitPanel .list[data-kept="1"]').count()))
        fail("the host's buy drew the guest's pit again");
      await host.waitForFunction(
        () => window.__dd.online.room.tour.drivers.find((d) => d.seat === 1).kit.nitro === 1,
        null,
        { timeout: 10000 },
      );
      await shot(host, 'net-pit-host');
      await shot(guest, 'net-pit-guest-after-race-1');
      await race('race-2', 'ready');
      await race('race-3', 'clock', true);
      console.log('play-tour: online ok');
    } finally {
      process.kill(-signal.pid);
    }
  }
} finally {
  await browser.close();
  server.close();
}
