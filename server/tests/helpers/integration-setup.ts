import { config } from 'dotenv';

import { assertTestDatabase } from './test-database';

// Runs before every integration test file. Locally the settings come from server/.env.test (never
// committed); in CI they come from the environment of the job, which wins over the file.
config({ path: '.env.test', quiet: true });

assertTestDatabase(process.env.DATABASE_URL);
