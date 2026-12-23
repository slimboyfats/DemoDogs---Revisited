import { defineConfig } from 'vite';

// With `/?hall` a page at home meets others by the server at home (`pnpm signal`), through its own
// address, so that a phone in the same network needs only the one.
const proxy = {
  '/hall': { target: process.env.SIGNAL_TARGET ?? 'http://127.0.0.1:8787', ws: true },
};

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { host: true, proxy },
  preview: { host: true, proxy },
});
