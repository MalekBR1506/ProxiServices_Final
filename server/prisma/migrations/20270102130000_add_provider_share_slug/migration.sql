-- R34: the share link of a provider ("Mon lien"). An optional, unique slug: existing providers keep
-- NULL until they open the card (the server makes the slug then). MariaDB allows many NULLs in a
-- unique index. Nothing is removed.
ALTER TABLE `provider_profiles` ADD COLUMN `shareSlug` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `provider_profiles_shareSlug_key` ON `provider_profiles`(`shareSlug`);
