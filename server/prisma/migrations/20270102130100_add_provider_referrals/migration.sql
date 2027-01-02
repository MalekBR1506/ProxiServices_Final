-- R34: the clients who came to a provider through their share link ("Mon lien"). One row per client
-- and provider (the first visit); the count of rows is the number shown on the card. No text is kept.
-- The rows of a client are deleted with the account (lib/account/delete.ts). Nothing is removed here.

-- CreateTable
CREATE TABLE `provider_referrals` (
    `id` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `provider_referrals_clientId_idx`(`clientId`),
    UNIQUE INDEX `provider_referrals_providerId_clientId_key`(`providerId`, `clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `provider_referrals` ADD CONSTRAINT `provider_referrals_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `provider_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `provider_referrals` ADD CONSTRAINT `provider_referrals_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
