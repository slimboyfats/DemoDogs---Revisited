import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'v3',
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // the same sums as on the page
    setupFiles: './src/engine/exact.ts',
    // every other sheet is empty to a test
    css: { include: /land\.css/ },
  },
});
