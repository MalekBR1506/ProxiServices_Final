-- CreateTable
CREATE TABLE `booking_counters` (
    `year` INTEGER NOT NULL,
    `lastSeq` INTEGER NOT NULL,

    PRIMARY KEY (`year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable: the column is added empty, filled for the existing bookings, then made required.
ALTER TABLE `bookings` ADD COLUMN `number` VARCHAR(16) NULL;

-- The existing bookings get DPN-<year on two digits>-<rank on six digits>: the year of createdAt in
-- Tunisia time (UTC+1), the rank by creation date (then id) inside that year.
UPDATE `bookings` AS b
JOIN (
    SELECT
        `id`,
        YEAR(DATE_ADD(`createdAt`, INTERVAL 1 HOUR)) AS y,
        ROW_NUMBER() OVER (
            PARTITION BY YEAR(DATE_ADD(`createdAt`, INTERVAL 1 HOUR))
            ORDER BY `createdAt`, `id`
        ) AS r
    FROM `bookings`
) AS ranked ON ranked.`id` = b.`id`
SET b.`number` = CONCAT('DPN-', LPAD(ranked.y MOD 100, 2, '0'), '-', LPAD(ranked.r, 6, '0'));

-- The counter of each year starts after the last number given above.
INSERT INTO `booking_counters` (`year`, `lastSeq`)
SELECT YEAR(DATE_ADD(`createdAt`, INTERVAL 1 HOUR)), COUNT(*)
FROM `bookings`
GROUP BY YEAR(DATE_ADD(`createdAt`, INTERVAL 1 HOUR));

-- AlterTable
ALTER TABLE `bookings` MODIFY `number` VARCHAR(16) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `bookings_number_key` ON `bookings`(`number`);
