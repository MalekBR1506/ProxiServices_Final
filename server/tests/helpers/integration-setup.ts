import { config } from 'dotenv';
import { vi } from 'vitest';

import { assertTestDatabase } from './test-database';

// The routes that send an email (register, forgot password...) do it with `after()`, which only works
// inside a real request of Next.js, and with sendCode, which would send a real email or print the code.
// In the tests, `after` runs its callback at once, and sendCode is a spy: a test reads the code that
// "was sent" from sendCode.mock.calls (import { sendCode } from '@/lib/mail').
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (callback: () => unknown) => {
    void callback();
  },
}));
vi.mock('@/lib/mail', () => ({
  CODE_VALID_MINUTES: 15,
  sendCode: vi.fn().mockResolvedValue(undefined),
  sendPasswordChanged: vi.fn().mockResolvedValue(undefined),
}));

// Runs before every integration test file. Locally the settings come from server/.env.test (never
// committed); in CI they come from the environment of the job, which wins over the file.
config({ path: '.env.test', quiet: true });

assertTestDatabase(process.env.DATABASE_URL);
