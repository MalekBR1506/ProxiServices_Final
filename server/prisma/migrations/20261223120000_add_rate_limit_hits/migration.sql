-- CreateTable
CREATE TABLE `rate_limit_hits` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(191) NOT NULL,
    `at` DATETIME(3) NOT NULL,

    INDEX `rate_limit_hits_key_at_idx`(`key`, `at`),
    INDEX `rate_limit_hits_at_idx`(`at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
