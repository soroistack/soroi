CREATE TABLE `commit_statuses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`repo_id` integer NOT NULL,
	`sha` text NOT NULL,
	`context` text NOT NULL,
	`state` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`target_url` text DEFAULT '' NOT NULL,
	`creator_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`creator_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `commit_statuses_repo_sha_context` ON `commit_statuses` (`repo_id`,`sha`,`context`);--> statement-breakpoint
CREATE TABLE `merge_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`repo_id` integer NOT NULL,
	`number` integer NOT NULL,
	`author_id` text,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`source_branch` text NOT NULL,
	`target_branch` text NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`head_sha` text DEFAULT '' NOT NULL,
	`base_sha` text DEFAULT '' NOT NULL,
	`merge_sha` text DEFAULT '' NOT NULL,
	`merged_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`closed_at` integer,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`merged_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `merge_requests_by_state` ON `merge_requests` (`repo_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX `merge_requests_repo_number` ON `merge_requests` (`repo_id`,`number`);--> statement-breakpoint
CREATE TABLE `mr_approvals` (
	`mr_id` integer NOT NULL,
	`user_id` text NOT NULL,
	`head_sha` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`mr_id`, `user_id`),
	FOREIGN KEY (`mr_id`) REFERENCES `merge_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `mr_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mr_id` integer NOT NULL,
	`author_id` text,
	`body` text NOT NULL,
	`path` text DEFAULT '' NOT NULL,
	`side` text DEFAULT '' NOT NULL,
	`line` integer DEFAULT 0 NOT NULL,
	`commit_sha` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`mr_id`) REFERENCES `merge_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `mr_comments_by_mr` ON `mr_comments` (`mr_id`);--> statement-breakpoint
CREATE TABLE `webhook_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`webhook_id` integer NOT NULL,
	`event` text NOT NULL,
	`status` integer DEFAULT 0 NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`webhook_id`) REFERENCES `webhooks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `webhook_deliveries_by_hook` ON `webhook_deliveries` (`webhook_id`,`id`);--> statement-breakpoint
CREATE TABLE `webhooks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`repo_id` integer NOT NULL,
	`url` text NOT NULL,
	`secret` text DEFAULT '' NOT NULL,
	`events` text DEFAULT 'push,merge_request' NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `repos` ADD `next_mr_number` integer DEFAULT 1 NOT NULL;