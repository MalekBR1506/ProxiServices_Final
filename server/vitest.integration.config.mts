import { defineConfig } from 'vitest/config';

import { alias } from './vitest.config.mjs';

// `npm run test:integration`: the tests of tests/integration/ against a real test database
// (DATABASE_URL of .env.test, see .env.test.example). The setup file refuses to run on a database
// whose name does not end in _test.
export default defineConfig({
  resolve: { alias },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    setupFiles: ['tests/helpers/integration-setup.ts'],
    // All the files share one database: they run one after the other, never at the same time.
    fileParallelism: false,
    // The first query of a run opens the connection and bcrypt hashes on purpose slowly.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
