import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'v3', environment: 'node', testTimeout: 60_000 },
});
