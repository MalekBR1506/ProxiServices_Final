-- R15: the service area of a provider, optional (NULL: the search uses the radius, as before).
-- A circle { type: circle, center: [lng, lat], radiusKm } or a GeoJSON Polygon, checked by the
-- server. Only adds a nullable column: no data changes. Written by hand.

-- AlterTable
ALTER TABLE `provider_profiles` ADD COLUMN `serviceArea` JSON NULL;
