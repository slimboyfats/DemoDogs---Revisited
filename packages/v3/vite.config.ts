import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// With `/?hall` a page at home meets others by the server at home (`pnpm signal`), through its own
// address, so that a phone in the same network needs only the one.
const proxy = {
  '/hall': { target: process.env.SIGNAL_TARGET ?? 'http://127.0.0.1:8787', ws: true },
};

/** All that the game is made of as one short word: what the builders made and put away on a phone is
 * of use for as long as that is the same (src/work/cellar.ts). */
const made = (): string => {
  const all = createHash('sha1');
  const src = new URL('src/', import.meta.url);
  for (const file of readdirSync(src, { recursive: true }).map(String).sort())
    if (/(?<!\.test)\.ts$/.test(file)) all.update(file).update(readFileSync(new URL(file, src)));
  return all.digest('hex').slice(0, 12);
};

export default defineConfig(({ command }) => ({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0 },
  // (at home it changes all the time, so nothing is put away there)
  define: command === 'build' ? { MADE: JSON.stringify(made()) } : {},
  server: { host: true, proxy },
  preview: { host: true, proxy },
}));
