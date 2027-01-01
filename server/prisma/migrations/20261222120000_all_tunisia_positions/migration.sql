-- All of Tunisia (R28): a provider and a booking are placed by their position on the map, with the
-- governorate (one of the 24) and a display area derived from it. The old `delegation` column (one
-- of the 27 delegations of Greater Tunis) is moved to the new fields, then dropped at the end.
-- Hand-written from `prisma migrate diff` (schema before -> schema after), plus the data steps.

-- 1. New columns, all nullable: nothing existing breaks.
ALTER TABLE `provider_profiles` ADD COLUMN `governorate` ENUM('TUNIS', 'ARIANA', 'BEN_AROUS', 'MANOUBA', 'NABEUL', 'ZAGHOUAN', 'BIZERTE', 'BEJA', 'JENDOUBA', 'KEF', 'SILIANA', 'SOUSSE', 'MONASTIR', 'MAHDIA', 'SFAX', 'KAIROUAN', 'KASSERINE', 'SIDI_BOUZID', 'GABES', 'MEDENINE', 'TATAOUINE', 'GAFSA', 'TOZEUR', 'KEBILI') NULL,
    ADD COLUMN `area` VARCHAR(191) NULL;

ALTER TABLE `bookings` ADD COLUMN `latitude` DOUBLE NULL,
    ADD COLUMN `longitude` DOUBLE NULL,
    ADD COLUMN `governorate` ENUM('TUNIS', 'ARIANA', 'BEN_AROUS', 'MANOUBA', 'NABEUL', 'ZAGHOUAN', 'BIZERTE', 'BEJA', 'JENDOUBA', 'KEF', 'SILIANA', 'SOUSSE', 'MONASTIR', 'MAHDIA', 'SFAX', 'KAIROUAN', 'KASSERINE', 'SIDI_BOUZID', 'GABES', 'MEDENINE', 'TATAOUINE', 'GAFSA', 'TOZEUR', 'KEBILI') NULL,
    ADD COLUMN `area` VARCHAR(191) NULL;

-- 2. Keep the data of the providers: the delegation becomes the area, its governorate the
-- governorate. A provider without a position gets the centre of its delegation (the same
-- coordinates as server/prisma/data/delegations.ts). An empty or unknown delegation stays null.
UPDATE `provider_profiles` SET
    `area` = CASE `delegation`
        WHEN 'Tunis' THEN 'Tunis'
        WHEN 'Le Bardo' THEN 'Le Bardo'
        WHEN 'La Marsa' THEN 'La Marsa'
        WHEN 'Carthage' THEN 'Carthage'
        WHEN 'La Goulette' THEN 'La Goulette'
        WHEN 'Le Kram' THEN 'Le Kram'
        WHEN 'Sidi Bou Said' THEN 'Sidi Bou Said'
        WHEN 'Sidi Hassine' THEN 'Sidi Hassine'
        WHEN 'Ariana Ville' THEN 'Ariana Ville'
        WHEN 'La Soukra' THEN 'La Soukra'
        WHEN 'Raoued' THEN 'Raoued'
        WHEN 'Sidi Thabet' THEN 'Sidi Thabet'
        WHEN 'Ettadhamen' THEN 'Ettadhamen'
        WHEN 'Ben Arous' THEN 'Ben Arous'
        WHEN 'Radès' THEN 'Radès'
        WHEN 'Ezzahra' THEN 'Ezzahra'
        WHEN 'Mégrine' THEN 'Mégrine'
        WHEN 'Hammam Lif' THEN 'Hammam Lif'
        WHEN 'El Mourouj' THEN 'El Mourouj'
        WHEN 'Fouchana' THEN 'Fouchana'
        WHEN 'Mohamedia' THEN 'Mohamedia'
        WHEN 'Manouba' THEN 'Manouba'
        WHEN 'Den Den' THEN 'Den Den'
        WHEN 'Douar Hicher' THEN 'Douar Hicher'
        WHEN 'Oued Ellil' THEN 'Oued Ellil'
        WHEN 'Tebourba' THEN 'Tebourba'
        WHEN 'Djedeida' THEN 'Djedeida'
        ELSE NULL
    END,
    `governorate` = CASE `delegation`
        WHEN 'Tunis' THEN 'TUNIS'
        WHEN 'Le Bardo' THEN 'TUNIS'
        WHEN 'La Marsa' THEN 'TUNIS'
        WHEN 'Carthage' THEN 'TUNIS'
        WHEN 'La Goulette' THEN 'TUNIS'
        WHEN 'Le Kram' THEN 'TUNIS'
        WHEN 'Sidi Bou Said' THEN 'TUNIS'
        WHEN 'Sidi Hassine' THEN 'TUNIS'
        WHEN 'Ariana Ville' THEN 'ARIANA'
        WHEN 'La Soukra' THEN 'ARIANA'
        WHEN 'Raoued' THEN 'ARIANA'
        WHEN 'Sidi Thabet' THEN 'ARIANA'
        WHEN 'Ettadhamen' THEN 'ARIANA'
        WHEN 'Ben Arous' THEN 'BEN_AROUS'
        WHEN 'Radès' THEN 'BEN_AROUS'
        WHEN 'Ezzahra' THEN 'BEN_AROUS'
        WHEN 'Mégrine' THEN 'BEN_AROUS'
        WHEN 'Hammam Lif' THEN 'BEN_AROUS'
        WHEN 'El Mourouj' THEN 'BEN_AROUS'
        WHEN 'Fouchana' THEN 'BEN_AROUS'
        WHEN 'Mohamedia' THEN 'BEN_AROUS'
        WHEN 'Manouba' THEN 'MANOUBA'
        WHEN 'Den Den' THEN 'MANOUBA'
        WHEN 'Douar Hicher' THEN 'MANOUBA'
        WHEN 'Oued Ellil' THEN 'MANOUBA'
        WHEN 'Tebourba' THEN 'MANOUBA'
        WHEN 'Djedeida' THEN 'MANOUBA'
        ELSE NULL
    END;

UPDATE `provider_profiles` SET
    `latitude` = CASE `delegation`
        WHEN 'Tunis' THEN 36.8002
        WHEN 'Le Bardo' THEN 36.8143
        WHEN 'La Marsa' THEN 36.8791
        WHEN 'Carthage' THEN 36.8548
        WHEN 'La Goulette' THEN 36.8159
        WHEN 'Le Kram' THEN 36.8348
        WHEN 'Sidi Bou Said' THEN 36.8711
        WHEN 'Sidi Hassine' THEN 36.7708
        WHEN 'Ariana Ville' THEN 36.8587
        WHEN 'La Soukra' THEN 36.875
        WHEN 'Raoued' THEN 36.9536
        WHEN 'Sidi Thabet' THEN 36.9085
        WHEN 'Ettadhamen' THEN 36.8338
        WHEN 'Ben Arous' THEN 36.7517
        WHEN 'Radès' THEN 36.7679
        WHEN 'Ezzahra' THEN 36.7404
        WHEN 'Mégrine' THEN 36.7703
        WHEN 'Hammam Lif' THEN 36.7314
        WHEN 'El Mourouj' THEN 36.7198
        WHEN 'Fouchana' THEN 36.6987
        WHEN 'Mohamedia' THEN 36.6797
        WHEN 'Manouba' THEN 36.8113
        WHEN 'Den Den' THEN 36.8053
        WHEN 'Douar Hicher' THEN 36.8237
        WHEN 'Oued Ellil' THEN 36.8298
        WHEN 'Tebourba' THEN 36.822
        WHEN 'Djedeida' THEN 36.8493
    END,
    `longitude` = CASE `delegation`
        WHEN 'Tunis' THEN 10.1858
        WHEN 'Le Bardo' THEN 10.1374
        WHEN 'La Marsa' THEN 10.3277
        WHEN 'Carthage' THEN 10.331
        WHEN 'La Goulette' THEN 10.3042
        WHEN 'Le Kram' THEN 10.3182
        WHEN 'Sidi Bou Said' THEN 10.3491
        WHEN 'Sidi Hassine' THEN 10.1103
        WHEN 'Ariana Ville' THEN 10.1882
        WHEN 'La Soukra' THEN 10.2454
        WHEN 'Raoued' THEN 10.1892
        WHEN 'Sidi Thabet' THEN 10.0425
        WHEN 'Ettadhamen' THEN 10.1061
        WHEN 'Ben Arous' THEN 10.2245
        WHEN 'Radès' THEN 10.2725
        WHEN 'Ezzahra' THEN 10.3029
        WHEN 'Mégrine' THEN 10.2316
        WHEN 'Hammam Lif' THEN 10.3364
        WHEN 'El Mourouj' THEN 10.2192
        WHEN 'Fouchana' THEN 10.1694
        WHEN 'Mohamedia' THEN 10.157
        WHEN 'Manouba' THEN 10.0947
        WHEN 'Den Den' THEN 10.1122
        WHEN 'Douar Hicher' THEN 10.0961
        WHEN 'Oued Ellil' THEN 10.0129
        WHEN 'Tebourba' THEN 9.859
        WHEN 'Djedeida' THEN 9.9353
    END
WHERE (`latitude` IS NULL OR `longitude` IS NULL)
    AND `delegation` IN ('Tunis', 'Le Bardo', 'La Marsa', 'Carthage', 'La Goulette', 'Le Kram', 'Sidi Bou Said', 'Sidi Hassine', 'Ariana Ville', 'La Soukra', 'Raoued', 'Sidi Thabet', 'Ettadhamen', 'Ben Arous', 'Radès', 'Ezzahra', 'Mégrine', 'Hammam Lif', 'El Mourouj', 'Fouchana', 'Mohamedia', 'Manouba', 'Den Den', 'Douar Hicher', 'Oued Ellil', 'Tebourba', 'Djedeida');

-- The old bookings have no position: they keep their address text, and their position stays null.

-- 3. Indexes.
CREATE INDEX `provider_profiles_governorate_idx` ON `provider_profiles`(`governorate`);

CREATE INDEX `bookings_governorate_idx` ON `bookings`(`governorate`);

-- 4. Last: the old delegation column, once its data is in the new fields.
DROP INDEX `provider_profiles_delegation_idx` ON `provider_profiles`;

ALTER TABLE `provider_profiles` DROP COLUMN `delegation`;
