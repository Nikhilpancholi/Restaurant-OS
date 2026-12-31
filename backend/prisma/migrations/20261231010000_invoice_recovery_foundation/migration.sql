-- Keep the order foreign key indexed throughout the transition.
ALTER TABLE `invoice`
  ADD INDEX `invoice_orderId_status_idx` (`orderId`, `status`);

ALTER TABLE `invoice`
  ADD COLUMN `replacesInvoiceId` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  ADD UNIQUE INDEX `invoice_replacesInvoiceId_key` (`replacesInvoiceId`);

ALTER TABLE `invoice`
  ADD CONSTRAINT `invoice_replacesInvoiceId_fkey`
  FOREIGN KEY (`replacesInvoiceId`) REFERENCES `invoice` (`id`)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Keep this expression in custom SQL. NULL permits multiple historical voids.
ALTER TABLE `invoice`
  ADD COLUMN `nonVoidOrderId` VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  GENERATED ALWAYS AS (CASE WHEN `status` = 'VOID' THEN NULL ELSE `orderId` END) VIRTUAL;

ALTER TABLE `invoice`
  ADD UNIQUE INDEX `invoice_nonVoidOrderId_key` (`nonVoidOrderId`);

-- Never remove the legacy guard before the new unique index exists.
ALTER TABLE `invoice` DROP INDEX `invoice_orderId_key`;
