-- Chat Service Initial Migration (Database per Service — ChatRoom, ChatMessage, UserDirectory)
CREATE TABLE `ChatRoom` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(80) NOT NULL,

    UNIQUE INDEX `ChatRoom_id_companyId_key`(`id`, `companyId`),
    UNIQUE INDEX `ChatRoom_companyId_name_key`(`companyId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ChatMessage` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `roomId` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(30) NOT NULL,
    `senderName` VARCHAR(120) NOT NULL,
    `content` VARCHAR(2000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatMessage_roomId_companyId_createdAt_id_idx`(`roomId`, `companyId`, `createdAt`, `id`),
    INDEX `ChatMessage_userId_companyId_idx`(`userId`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `UserDirectory` (
    `userId` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `role` VARCHAR(20) NOT NULL,
    `tokenVersion` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `UserDirectory_companyId_idx`(`companyId`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_roomId_companyId_fkey` FOREIGN KEY (`roomId`, `companyId`) REFERENCES `ChatRoom`(`id`, `companyId`) ON DELETE CASCADE ON UPDATE CASCADE;
