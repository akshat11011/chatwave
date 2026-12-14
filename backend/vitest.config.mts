import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/globalSetup.ts'], // one in-memory MongoDB for the whole run
    setupFiles: ['tests/setup.ts'], // each test file gets its own database on it
    hookTimeout: 120_000, // the first run downloads a MongoDB binary
    testTimeout: 20_000,
  },
});
