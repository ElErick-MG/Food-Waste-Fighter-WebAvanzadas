-- Core Service Initial Migration (Database per Service — Inventory, Categories, Recipes)
CREATE TABLE `Inventory` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,

    UNIQUE INDEX `Inventory_companyId_key`(`companyId`),
    UNIQUE INDEX `Inventory_id_companyId_key`(`id`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Category` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `color` VARCHAR(7) NULL,

    UNIQUE INDEX `Category_id_companyId_key`(`id`, `companyId`),
    UNIQUE INDEX `Category_companyId_name_key`(`companyId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `FoodItem` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `inventoryId` VARCHAR(30) NOT NULL,
    `categoryId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unit` VARCHAR(20) NOT NULL,
    `receivedDate` DATE NOT NULL,
    `expiresDate` DATE NOT NULL,
    `minimumStock` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `imageUrl` VARCHAR(500) NULL,

    INDEX `FoodItem_companyId_name_idx`(`companyId`, `name`),
    INDEX `FoodItem_companyId_expiresDate_idx`(`companyId`, `expiresDate`),
    INDEX `FoodItem_categoryId_companyId_idx`(`categoryId`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Recipe` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `preparation` TEXT NOT NULL,

    INDEX `Recipe_companyId_name_idx`(`companyId`, `name`),
    UNIQUE INDEX `Recipe_id_companyId_key`(`id`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RecipeIngredient` (
    `id` VARCHAR(30) NOT NULL,
    `companyId` VARCHAR(30) NOT NULL,
    `recipeId` VARCHAR(30) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `quantity` DECIMAL(12, 3) NOT NULL,
    `unit` VARCHAR(20) NOT NULL,

    INDEX `RecipeIngredient_recipeId_companyId_idx`(`recipeId`, `companyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `FoodItem` ADD CONSTRAINT `FoodItem_inventoryId_companyId_fkey` FOREIGN KEY (`inventoryId`, `companyId`) REFERENCES `Inventory`(`id`, `companyId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `FoodItem` ADD CONSTRAINT `FoodItem_categoryId_companyId_fkey` FOREIGN KEY (`categoryId`, `companyId`) REFERENCES `Category`(`id`, `companyId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `RecipeIngredient` ADD CONSTRAINT `RecipeIngredient_recipeId_companyId_fkey` FOREIGN KEY (`recipeId`, `companyId`) REFERENCES `Recipe`(`id`, `companyId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserved business invariants from first bimester
ALTER TABLE `FoodItem` ADD CONSTRAINT `FoodItem_nonnegative_stock` CHECK (`quantity` >= 0 AND `minimumStock` >= 0);
ALTER TABLE `FoodItem` ADD CONSTRAINT `FoodItem_valid_dates` CHECK (`expiresDate` >= `receivedDate`);
ALTER TABLE `RecipeIngredient` ADD CONSTRAINT `RecipeIngredient_positive_quantity` CHECK (`quantity` > 0);
