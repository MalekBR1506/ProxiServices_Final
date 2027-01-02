-- AlterTable
ALTER TABLE `reviews` ADD COLUMN `reply` TEXT NULL,
    ADD COLUMN `replyAt` DATETIME(3) NULL;
