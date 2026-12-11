ALTER TABLE `project` ADD `soroi_key_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `project_soroiKeyId_unique` ON `project` (`soroi_key_id`);