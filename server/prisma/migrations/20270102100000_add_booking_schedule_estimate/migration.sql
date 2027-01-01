-- The planning of a booking (R35): how long the job should take and the travel time of the provider,
-- in minutes. Both optional: the existing bookings keep NULL. Written by hand (nothing is removed).

-- AlterTable
ALTER TABLE `bookings` ADD COLUMN `estimatedDurationMin` INTEGER NULL,
    ADD COLUMN `travelTimeMin` INTEGER NULL;
