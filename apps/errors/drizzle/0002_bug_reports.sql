CREATE TABLE `report` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` text NOT NULL,
	`message` text NOT NULL,
	`email` text,
	`release` text,
	`environment` text,
	`platform` text NOT NULL,
	`sdk` text,
	`tags` text NOT NULL,
	`breadcrumbs` text NOT NULL,
	`last_event_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `report_project_created` ON `report` (`project_id`,`created_at`);