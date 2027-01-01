-- A delay on a booking (R35): the minutes, the reason (a short personal text, erased when an account
-- is deleted) and the answer of the client. All optional: the existing bookings keep NULL. Written by
-- hand (nothing is removed).

-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `delayAnswer` ENUM('ACCEPTED', 'OTHER_TIME', 'CANCELLED') NULL,
    ADD COLUMN `delayMin` INTEGER NULL,
    ADD COLUMN `delayReason` VARCHAR(200) NULL;
