-- Add optional audit metadata for stock adjustments and wastage.
ALTER TABLE `stocktransaction`
    ADD COLUMN `reason` VARCHAR(191) NULL,
    ADD COLUMN `notes` VARCHAR(191) NULL;
