-- Written by hand, not generated or run by Prisma. Additive only: one new nullable column, no data change.
-- Users without a photo keep NULL and the app shows their initials.
-- AlterTable
ALTER TABLE `users` ADD COLUMN `avatarUrl` VARCHAR(500) NULL;
