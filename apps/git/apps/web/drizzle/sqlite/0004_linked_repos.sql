ALTER TABLE `repos` ADD `link_integration_id` integer REFERENCES integrations(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_provider` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_path` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_project_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_url` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_web_url` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_synced_at` integer;--> statement-breakpoint
ALTER TABLE `repos` ADD `link_error` text DEFAULT '' NOT NULL;