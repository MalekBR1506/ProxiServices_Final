-- AlterTable
ALTER TABLE `booking_messages` ADD COLUMN `replyToId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `booking_messages_replyToId_idx` ON `booking_messages`(`replyToId`);

-- AddForeignKey
ALTER TABLE `booking_messages` ADD CONSTRAINT `booking_messages_replyToId_fkey` FOREIGN KEY (`replyToId`) REFERENCES `booking_messages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
