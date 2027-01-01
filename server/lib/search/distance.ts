// The distance now lives in lib/geo (shared by the search, the bookings and the profile). This file
// keeps the old import path working.
export { haversineKm, type Point } from '@/lib/geo/distance';
