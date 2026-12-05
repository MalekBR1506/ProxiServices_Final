-- AlterTable
ALTER TABLE `provider_profiles` ADD COLUMN `status` ENUM('PENDING', 'APPROVED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING';

-- Providers that exist before this migration were never asked to be validated: they must not
-- disappear from the search. Only the profiles created after this migration start PENDING.
-- (Edited by hand: Prisma only generates the ALTER above. Keep this line in the file.)
UPDATE `provider_profiles` SET `status` = 'APPROVED';

-- AlterTable
ALTER TABLE `users` MODIFY `role` ENUM('CLIENT', 'PROVIDER', 'ADMIN') NOT NULL;

-- CreateIndex
CREATE INDEX `provider_profiles_status_idx` ON `provider_profiles`(`status`);
