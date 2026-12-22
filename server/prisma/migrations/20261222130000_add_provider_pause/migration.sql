-- Written by hand, not generated or run by Prisma. Additive only: one new nullable column, no data change.
-- AlterTable
ALTER TABLE `provider_profiles` ADD COLUMN `pausedUntil` DATETIME(3) NULL;
