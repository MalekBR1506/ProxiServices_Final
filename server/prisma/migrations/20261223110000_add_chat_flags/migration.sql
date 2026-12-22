-- CreateTable
CREATE TABLE `chat_flags` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NOT NULL,
    `reason` ENUM('WRONG_TRADE', 'WRONG_LANGUAGE', 'RUDE', 'OTHER') NOT NULL,
    `comment` VARCHAR(300) NULL,
    `status` ENUM('OPEN', 'REVIEWED') NOT NULL DEFAULT 'OPEN',
    `adminNote` TEXT NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chat_flags_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `chat_flags_reason_idx`(`reason`),
    UNIQUE INDEX `chat_flags_userId_messageId_key`(`userId`, `messageId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `chat_flags` ADD CONSTRAINT `chat_flags_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chat_flags` ADD CONSTRAINT `chat_flags_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `chat_messages`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
