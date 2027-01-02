-- AlterTable
ALTER TABLE `booking_messages` ADD COLUMN `hiddenByRecipientAt` DATETIME(3) NULL,
    ADD COLUMN `hiddenBySenderAt` DATETIME(3) NULL;
