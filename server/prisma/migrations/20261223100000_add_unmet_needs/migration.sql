-- CreateTable
CREATE TABLE `unmet_needs` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `text` VARCHAR(200) NOT NULL,
    `normalizedWord` VARCHAR(200) NOT NULL,
    `governorate` VARCHAR(60) NULL,
    `status` ENUM('OPEN', 'COVERED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `unmet_needs_status_normalizedWord_idx`(`status`, `normalizedWord`),
    INDEX `unmet_needs_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `unmet_needs` ADD CONSTRAINT `unmet_needs_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
