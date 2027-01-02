-- R36: one conversation per client and provider, instead of one chat per booking.
-- Written by hand, not generated or run locally: CI applies it to MariaDB. Additive only: a new table
-- and a new nullable column. No message, booking or column is removed or changed; every existing
-- message is kept and linked to the conversation of the two people of its booking.

-- CreateTable
CREATE TABLE `direct_conversations` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `blockedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `direct_conversations_providerId_idx`(`providerId`),
    UNIQUE INDEX `direct_conversations_clientId_providerId_key`(`clientId`, `providerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `booking_messages` ADD COLUMN `conversationId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `booking_messages_conversationId_idx` ON `booking_messages`(`conversationId`);

-- Fill: one conversation for each client and provider that already have a booking together, created
-- at the date of their first booking. The id is a random "dc" + 32 hex characters (the app's cuid ids
-- are shorter; both fit VARCHAR(191) and are only compared, never parsed).
INSERT INTO `direct_conversations` (`id`, `clientId`, `providerId`, `createdAt`, `updatedAt`)
SELECT
    CONCAT('dc', LOWER(REPLACE(UUID(), '-', ''))),
    `clientId`,
    `providerId`,
    MIN(`createdAt`),
    CURRENT_TIMESTAMP(3)
FROM `bookings`
GROUP BY `clientId`, `providerId`;

-- Link every existing message to the conversation of its booking's client and provider.
UPDATE `booking_messages` AS m
JOIN `bookings` AS b ON b.`id` = m.`bookingId`
JOIN `direct_conversations` AS c ON c.`clientId` = b.`clientId` AND c.`providerId` = b.`providerId`
SET m.`conversationId` = c.`id`;

-- AddForeignKey
ALTER TABLE `direct_conversations` ADD CONSTRAINT `direct_conversations_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `direct_conversations` ADD CONSTRAINT `direct_conversations_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `provider_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_messages` ADD CONSTRAINT `booking_messages_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `direct_conversations`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
