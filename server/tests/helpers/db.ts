import { randomUUID } from 'node:crypto';

import type { Role } from '@/app/generated/prisma/client';
import { hashPassword } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

import { assertTestDatabase } from './test-database';

// Helpers of the integration tests (tests/integration/, run by `npm run test:integration`).

export const TEST_PASSWORD = 'Test1234';

// Empties the whole database. Children go before their parents, so no foreign key refuses it.
// Call it in beforeEach, so each test starts from nothing and does not depend on the others.
export async function resetDb(): Promise<void> {
  assertTestDatabase(process.env.DATABASE_URL);
  await prisma.$transaction([
    prisma.chatMessage.deleteMany(),
    prisma.chatConversation.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.review.deleteMany(),
    // A warning keeps its user, its admin and its report (foreign key RESTRICT): it goes first.
    prisma.userWarning.deleteMany(),
    // The version of the reported person keeps its report and its author (RESTRICT): it goes first.
    prisma.reportResponse.deleteMany(),
    // A report keeps its booking and its author (foreign key RESTRICT): it goes before both.
    prisma.report.deleteMany(),
    prisma.booking.deleteMany(),
    prisma.service.deleteMany(),
    prisma.providerProfile.deleteMany(),
    prisma.category.deleteMany(),
    // The admin log keeps its admin (foreign key RESTRICT): its rows go before the users.
    prisma.adminAction.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export type CreateUserOptions = Readonly<{
  role?: Role;
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
}>;

// Creates a user with a real bcrypt hash, so the login route accepts `password`. The email is
// unique at each call unless you give one. Returns the stored user and the clear password.
export async function createUser(options: CreateUserOptions = {}) {
  const role = options.role ?? 'CLIENT';
  const password = options.password ?? TEST_PASSWORD;
  const user = await prisma.user.create({
    data: {
      name: options.name ?? `Test ${role.toLowerCase()}`,
      email: options.email ?? `${role.toLowerCase()}-${randomUUID()}@test.tn`,
      phone: options.phone ?? '+21622123456',
      passwordHash: await hashPassword(password),
      role,
    },
  });
  return { user, password };
}

// Closes the connection: call it in afterAll of a test file.
export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}
