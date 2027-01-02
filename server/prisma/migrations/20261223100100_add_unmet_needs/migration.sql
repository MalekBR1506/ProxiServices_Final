-- CreateTable
CREATE TABLE `unmet_needs` (
    `id` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `text` VARCHAR(200) NOT NULL,
    `keyword` VARCHAR(100) NOT NULL,
    `governorate` VARCHAR(20) NULL,
    `status` ENUM('OPEN', 'COVERED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `unmet_needs_status_keyword_idx`(`status`, `keyword`),
    INDEX `unmet_needs_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `unmet_needs` ADD CONSTRAINT `unmet_needs_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
