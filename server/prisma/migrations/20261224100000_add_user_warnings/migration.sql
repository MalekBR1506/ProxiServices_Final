-- AlterTable
ALTER TABLE `admin_actions` MODIFY `action` ENUM('PROVIDER_APPROVED', 'PROVIDER_SUSPENDED', 'REPORT_STATUS_CHANGED', 'CHAT_FLAG_REVIEWED', 'USER_WARNED', 'USER_SUSPENDED', 'USER_SUSPENSION_LIFTED') NOT NULL,
    MODIFY `targetType` ENUM('PROVIDER', 'REPORT', 'CHAT_MESSAGE', 'USER') NOT NULL;

-- AlterTable
ALTER TABLE `provider_profiles` ADD COLUMN `rankingPenaltyUntil` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `confirmEachBooking` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `suspendedIndefinitely` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `suspendedUntil` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `user_warnings` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NOT NULL,
    `reason` ENUM('NO_SHOW', 'QUALITY', 'PRICE', 'BEHAVIOUR', 'OTHER') NOT NULL,
    `severity` ENUM('NORMAL', 'SERIOUS') NOT NULL DEFAULT 'NORMAL',
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `user_warnings_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `user_warnings_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_warnings` ADD CONSTRAINT `user_warnings_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_warnings` ADD CONSTRAINT `user_warnings_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_warnings` ADD CONSTRAINT `user_warnings_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

