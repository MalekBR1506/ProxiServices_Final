-- AlterTable
ALTER TABLE `users` ADD COLUMN `notifyBookingUpdates` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `notifyMessages` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `notifyReminders` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `notifyTips` BOOLEAN NOT NULL DEFAULT false;
