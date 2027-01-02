-- R32: the index of the query that counts the bookings made in a week (the admin overview,
-- server/lib/admin/stats.ts: bookings WHERE createdAt >= ? AND createdAt < ?). Without it each count
-- reads the whole table. Only adds an index: no column and no data change. Written by hand.

-- CreateIndex
CREATE INDEX `bookings_createdAt_idx` ON `bookings`(`createdAt`);
