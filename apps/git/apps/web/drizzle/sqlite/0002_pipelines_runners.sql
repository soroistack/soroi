CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`pipeline_id` integer NOT NULL,
	`repo_id` integer NOT NULL,
	`name` text NOT NULL,
	`stage` text NOT NULL,
	`stage_index` integer NOT NULL,
	`image` text DEFAULT '' NOT NULL,
	`script` text NOT NULL,
	`variables` text DEFAULT '{}' NOT NULL,
	`state` text NOT NULL,
	`runner_id` integer,
	`token_hash` text,
	`timeout_seconds` integer DEFAULT 3600 NOT NULL,
	`cancel_requested` integer DEFAULT false NOT NULL,
	`exit_code` integer,
	`log_size` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`last_log_at` integer,
	FOREIGN KEY (`pipeline_id`) REFERENCES `pipelines`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`runner_id`) REFERENCES `runners`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_tokenHash_unique` ON `jobs` (`token_hash`);--> statement-breakpoint
CREATE INDEX `jobs_by_pipeline` ON `jobs` (`pipeline_id`);--> statement-breakpoint
CREATE INDEX `jobs_pending` ON `jobs` (`state`,`id`);--> statement-breakpoint
CREATE INDEX `jobs_by_runner` ON `jobs` (`runner_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `pipelines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`repo_id` integer NOT NULL,
	`ref` text NOT NULL,
	`sha` text NOT NULL,
	`state` text NOT NULL,
	`trigger_user_id` text,
	`error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`trigger_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `pipelines_by_repo` ON `pipelines` (`repo_id`,`id`);--> statement-breakpoint
CREATE TABLE `runner_projects` (
	`runner_id` integer NOT NULL,
	`repo_id` integer NOT NULL,
	PRIMARY KEY(`runner_id`, `repo_id`),
	FOREIGN KEY (`runner_id`) REFERENCES `runners`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`repo_id`) REFERENCES `repos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `runner_tokens` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `runner_tokens_token_unique` ON `runner_tokens` (`token`);--> statement-breakpoint
CREATE TABLE `runners` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`labels` text DEFAULT '' NOT NULL,
	`executor` text DEFAULT '' NOT NULL,
	`version` text DEFAULT '' NOT NULL,
	`token_hash` text NOT NULL,
	`capacity` integer DEFAULT 1 NOT NULL,
	`owner_user_id` text,
	`scope` text DEFAULT 'all' NOT NULL,
	`last_seen_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `runners_tokenHash_unique` ON `runners` (`token_hash`);