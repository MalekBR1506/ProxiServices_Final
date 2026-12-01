import { PrismaMariaDb } from "@prisma/adapter-mariadb";

import { PrismaClient } from "@/app/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set (see server/.env.example)");
  }
  return new PrismaClient({ adapter: new PrismaMariaDb(url) });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Keep one client across hot reloads in development to avoid "too many connections".
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
