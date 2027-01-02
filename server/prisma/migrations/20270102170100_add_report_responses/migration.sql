-- AlterTable
ALTER TABLE `reports` ADD COLUMN `outcome` ENUM('NO_ACTION', 'WARNING', 'CREDIT', 'SUSPENSION') NULL;

-- CreateTable
CREATE TABLE `report_responses` (
    `id` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `responderId` VARCHAR(191) NOT NULL,
    `text` TEXT NOT NULL,
    `photos` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `report_responses_reportId_key`(`reportId`),
    INDEX `report_responses_responderId_idx`(`responderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `report_responses` ADD CONSTRAINT `report_responses_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `report_responses` ADD CONSTRAINT `report_responses_responderId_fkey` FOREIGN KEY (`responderId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
