CREATE TABLE `integrations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`base_url` text NOT NULL,
	`login` text NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `integrations_user_provider_base` ON `integrations` (`user_id`,`provider`,`base_url`);--> statement-breakpoint
ALTER TABLE `repos` ADD `mirror_token` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `mirror_synced_at` integer;--> statement-breakpoint
ALTER TABLE `repos` ADD `mirror_error` text DEFAULT '' NOT NULL;