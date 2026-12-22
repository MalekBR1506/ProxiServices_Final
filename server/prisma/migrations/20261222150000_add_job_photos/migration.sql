-- Written by hand, not generated or run by Prisma. Additive only: one new table with its index and its
-- foreign key to the bookings. No existing table is changed, no row is deleted.
-- A photo is private by default (isPublic = false): it can show the inside of a client's home.
-- CreateTable
CREATE TABLE `job_photos` (
    `id` VARCHAR(191) NOT NULL,
    `bookingId` VARCHAR(191) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `kind` ENUM('BEFORE', 'AFTER') NOT NULL,
    `isPublic` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `job_photos_bookingId_idx`(`bookingId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `job_photos` ADD CONSTRAINT `job_photos_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
