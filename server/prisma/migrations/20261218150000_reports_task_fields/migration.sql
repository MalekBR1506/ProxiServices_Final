-- The reasons of the tracker task I18 (issue #46). The new values are added first, so that the rows
-- already written can be moved to them before the old values are removed.
ALTER TABLE `reports` MODIFY `reason` ENUM('NO_SHOW', 'BAD_WORK', 'PRICE_DISPUTE', 'OTHER', 'QUALITY', 'PRICE', 'BEHAVIOUR') NOT NULL;
UPDATE `reports` SET `reason` = 'QUALITY' WHERE `reason` = 'BAD_WORK';
UPDATE `reports` SET `reason` = 'PRICE' WHERE `reason` = 'PRICE_DISPUTE';
ALTER TABLE `reports` MODIFY `reason` ENUM('NO_SHOW', 'QUALITY', 'PRICE', 'BEHAVIOUR', 'OTHER') NOT NULL;

-- The text of a report is its description (CHANGE keeps what is written).
ALTER TABLE `reports` CHANGE `message` `description` TEXT NOT NULL;

-- One OPEN report per person and booking is checked by the route, not by a unique index. The new
-- index is created first: the foreign key on reporterId always needs one.
CREATE INDEX `reports_reporterId_bookingId_idx` ON `reports`(`reporterId`, `bookingId`);
DROP INDEX `reports_reporterId_bookingId_key` ON `reports`;
