-- Remove the soft-delete-safe composite unique index.
-- MySQL requires the foreign key to be removed before dropping an index it depends on.
ALTER TABLE `modifier`
    DROP FOREIGN KEY `modifier_modifierGroupId_fkey`;

DROP INDEX `modifier_modifierGroupId_name_key` ON `modifier`;

ALTER TABLE `modifier`
    ADD CONSTRAINT `modifier_modifierGroupId_fkey`
    FOREIGN KEY (`modifierGroupId`) REFERENCES `modifiergroup`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;