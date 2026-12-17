-- Repair existing billing/ad hoc drift and establish the Billing V1 schema.

ALTER TABLE `invoice`
    ADD COLUMN `status` ENUM('OPEN', 'PARTIALLY_PAID', 'PAID', 'VOID') NOT NULL DEFAULT 'OPEN',
    ADD COLUMN `amountPaid` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `amountDue` DECIMAL(10, 2) NULL,
    ADD COLUMN `changeAmount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `discountReason` VARCHAR(191) NULL,
    ADD COLUMN `taxRate` DECIMAL(5, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `createdById` VARCHAR(191) NULL,
    ADD COLUMN `voidedById` VARCHAR(191) NULL,
    ADD COLUMN `voidedAt` DATETIME(3) NULL,
    ADD COLUMN `voidReason` VARCHAR(191) NULL;

UPDATE `invoice`
SET `amountDue` = `totalAmount`
WHERE `amountDue` IS NULL;

ALTER TABLE `invoice`
    MODIFY COLUMN `amountDue` DECIMAL(10, 2) NOT NULL;

UPDATE `invoice`
SET `createdById` = (SELECT `id` FROM `employee` ORDER BY `createdAt` ASC LIMIT 1)
WHERE `createdById` IS NULL;

ALTER TABLE `invoice`
    MODIFY COLUMN `createdById` VARCHAR(191) NOT NULL,
    ADD INDEX `invoice_status_idx`(`status`),
    ADD INDEX `invoice_createdById_idx`(`createdById`),
    ADD INDEX `invoice_voidedById_idx`(`voidedById`);

ALTER TABLE `payment`
    ADD COLUMN `recordedById` VARCHAR(191) NULL,
    ADD COLUMN `reference` VARCHAR(191) NULL,
    ADD COLUMN `idempotencyKey` VARCHAR(191) NULL;

UPDATE `payment`
SET `recordedById` = (SELECT `id` FROM `employee` ORDER BY `createdAt` ASC LIMIT 1),
    `idempotencyKey` = CONCAT('legacy-', `id`)
WHERE `recordedById` IS NULL OR `idempotencyKey` IS NULL;

ALTER TABLE `payment`
    MODIFY COLUMN `recordedById` VARCHAR(191) NOT NULL,
    MODIFY COLUMN `idempotencyKey` VARCHAR(191) NOT NULL,
    ADD UNIQUE INDEX `payment_idempotencyKey_key`(`idempotencyKey`),
    ADD INDEX `payment_recordedById_idx`(`recordedById`);

CREATE TABLE `invoiceitem` (
    `id` VARCHAR(191) NOT NULL,
    `invoiceId` VARCHAR(191) NOT NULL,
    `orderItemId` VARCHAR(191) NULL,
    `variantId` VARCHAR(191) NULL,
    `itemName` VARCHAR(191) NOT NULL,
    `variantName` VARCHAR(191) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` DECIMAL(10, 2) NOT NULL,
    `modifierAmount` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    `lineSubtotal` DECIMAL(10, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `invoiceitem_invoiceId_idx`(`invoiceId`),
    INDEX `invoiceitem_orderItemId_idx`(`orderItemId`),
    INDEX `invoiceitem_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `invoiceitem`
    ADD CONSTRAINT `invoiceitem_invoiceId_fkey`
        FOREIGN KEY (`invoiceId`) REFERENCES `invoice`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `invoiceitem_orderItemId_fkey`
        FOREIGN KEY (`orderItemId`) REFERENCES `orderitem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT `invoiceitem_variantId_fkey`
        FOREIGN KEY (`variantId`) REFERENCES `menuvariant`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `invoice`
    DROP FOREIGN KEY `invoice_orderId_fkey`;
ALTER TABLE `invoice`
    ADD CONSTRAINT `invoice_orderId_fkey`
        FOREIGN KEY (`orderId`) REFERENCES `order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `invoice`
    DROP FOREIGN KEY `invoice_discountId_fkey`;
ALTER TABLE `invoice`
    ADD CONSTRAINT `invoice_discountId_fkey`
        FOREIGN KEY (`discountId`) REFERENCES `discount`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `invoice`
    DROP FOREIGN KEY `invoice_taxId_fkey`;
ALTER TABLE `invoice`
    ADD CONSTRAINT `invoice_taxId_fkey`
        FOREIGN KEY (`taxId`) REFERENCES `tax`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `invoice`
    ADD CONSTRAINT `invoice_createdById_fkey`
        FOREIGN KEY (`createdById`) REFERENCES `employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `invoice_voidedById_fkey`
        FOREIGN KEY (`voidedById`) REFERENCES `employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `payment`
    DROP FOREIGN KEY `payment_invoiceId_fkey`;
ALTER TABLE `payment`
    ADD CONSTRAINT `payment_invoiceId_fkey`
        FOREIGN KEY (`invoiceId`) REFERENCES `invoice`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `payment_recordedById_fkey`
        FOREIGN KEY (`recordedById`) REFERENCES `employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

DROP PROCEDURE IF EXISTS `restaurant_os_add_modifier_fk`;
CREATE PROCEDURE `restaurant_os_add_modifier_fk`()
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.referential_constraints
        WHERE constraint_schema = DATABASE()
          AND table_name = 'modifier'
          AND constraint_name = 'modifier_modifierGroupId_fkey'
    ) THEN
        ALTER TABLE `modifier`
            ADD CONSTRAINT `modifier_modifierGroupId_fkey`
            FOREIGN KEY (`modifierGroupId`) REFERENCES `modifiergroup`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END;
CALL `restaurant_os_add_modifier_fk`();
DROP PROCEDURE `restaurant_os_add_modifier_fk`;
