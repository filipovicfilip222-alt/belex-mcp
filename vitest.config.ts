import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Integration tests live under tests/integration/ and are skipped unless
    // RUN_INTEGRATION=1. Each integration test is responsible for honoring the
    // env via `describe.skipIf`.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts'],
      reporter: ['text', 'html'],
    },
  },
});
