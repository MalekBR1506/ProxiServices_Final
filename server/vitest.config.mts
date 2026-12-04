import { fileURLToPath } from 'node:url';

import { configDefaults, defineConfig } from 'vitest/config';

// The same "@/" alias as tsconfig.json ("@/*" points to server/), so a test can import a route
// handler or a helper that uses "@/lib/...", and vi.mock('@/lib/prisma') works.
export const alias = { '@': fileURLToPath(new URL('.', import.meta.url)) };

// `npm test`: the unit tests, which use no database. The tests of tests/integration/ need a real
// test database: they run with `npm run test:integration` (vitest.integration.config.mts).
export default defineConfig({
  resolve: { alias },
  test: { exclude: [...configDefaults.exclude, 'tests/integration/**'] },
});
