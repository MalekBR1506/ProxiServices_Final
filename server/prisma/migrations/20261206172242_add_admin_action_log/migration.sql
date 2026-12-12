-- CreateTable
CREATE TABLE `admin_actions` (
    `id` VARCHAR(191) NOT NULL,
    `adminId` VARCHAR(191) NOT NULL,
    `action` ENUM('PROVIDER_APPROVED', 'PROVIDER_SUSPENDED', 'REPORT_STATUS_CHANGED', 'CHAT_FLAG_REVIEWED') NOT NULL,
    `targetType` ENUM('PROVIDER', 'REPORT', 'CHAT_MESSAGE') NOT NULL,
    `targetId` VARCHAR(191) NOT NULL,
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `admin_actions_createdAt_idx`(`createdAt`),
    INDEX `admin_actions_targetType_targetId_idx`(`targetType`, `targetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `admin_actions` ADD CONSTRAINT `admin_actions_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
