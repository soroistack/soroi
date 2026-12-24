CREATE TABLE `event` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` integer NOT NULL,
	`project_id` text NOT NULL,
	`platform` text NOT NULL,
	`sdk` text,
	`level` text NOT NULL,
	`timestamp` integer NOT NULL,
	`release` text,
	`environment` text,
	`message` text,
	`exception` text,
	`request` text,
	`user` text,
	`tags` text NOT NULL,
	`breadcrumbs` text NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issue`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `event_issue_timestamp` ON `event` (`issue_id`,`timestamp`);--> statement-breakpoint
CREATE TABLE `issue` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	`title` text NOT NULL,
	`subtitle` text NOT NULL,
	`culprit` text,
	`level` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`event_count` integer DEFAULT 0 NOT NULL,
	`first_seen` integer NOT NULL,
	`last_seen` integer NOT NULL,
	`first_release` text,
	`last_release` text,
	`regressed_at` integer,
	`resolved_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `issue_project_fingerprint` ON `issue` (`project_id`,`fingerprint`);--> statement-breakpoint
CREATE INDEX `issue_project_last_seen` ON `issue` (`project_id`,`last_seen`);--> statement-breakpoint
CREATE TABLE `project` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`platform` text NOT NULL,
	`public_key` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_publicKey_unique` ON `project` (`public_key`);