import { defineConfig } from 'vite';
import { atHome, builders, inOne, onTheWeb } from './builders';
import { numbers } from './numbers';
import { unlists } from './unlisted';

// With `/?hall` a page at home meets others by the server at home (`pnpm signal`), through its own
// address, so that a phone in the same network needs only the one.
const proxy = {
  '/hall': { target: process.env.SIGNAL_TARGET ?? 'http://127.0.0.1:8787', ws: true },
};

export default defineConfig(async ({ command, mode }) => {
  // (at home all changes all the time, so nothing is put away there)
  const made = command === 'build' ? await builders() : null;
  const crew = !made ? atHome() : mode === 'one' ? inOne(made.script, made.made) : onTheWeb();
  return {
    base: './',
    build: { target: 'es2022', assetsInlineLimit: 0 },
    plugins: [crew, unlists(), numbers()],
    define: made ? { MADE: JSON.stringify(made.made) } : {},
    server: { host: true, proxy },
    preview: { host: true, proxy },
  };
});
