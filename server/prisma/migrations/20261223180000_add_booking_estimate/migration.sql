-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `estimateDecidedAt` DATETIME(3) NULL,
    ADD COLUMN `estimateNote` VARCHAR(200) NULL,
    ADD COLUMN `estimateStatus` ENUM('PENDING', 'CONFIRMED', 'REFUSED') NULL,
    ADD COLUMN `estimatedPriceMaxMillimes` INTEGER NULL,
    ADD COLUMN `estimatedPriceMinMillimes` INTEGER NULL,
    ADD COLUMN `finalPriceReason` VARCHAR(200) NULL;
