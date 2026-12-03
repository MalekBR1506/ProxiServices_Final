import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// The same "@/" alias as tsconfig.json ("@/*" points to server/), so a test can import a route
// handler or a helper that uses "@/lib/...", and vi.mock('@/lib/prisma') works.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
});
